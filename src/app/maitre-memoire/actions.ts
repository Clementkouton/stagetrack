"use server";

/**
 * Server Actions de l'Espace Maître de Mémoire — encadrement privé du mémoire.
 * ----------------------------------------------------------------------------
 * Jalons académiques, corrections ciblées sur les versions, séances
 * d'encadrement (convocation Gmail) et cloisonnement strict : tout rôle
 * COMPANY est rejeté (« Accès réservé à l'encadrement académique »).
 * La validation du thème / le « Bon à Soutenir » réutilisent les actions
 * officielles de `@/app/etablissement/actions` (déjà scopées + notifiées).
 */
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getEtablissementContext } from "@/lib/etablissement-data";
import { createNotification } from "@/lib/notifications";
import { sendSupervisionSessionInvitation } from "@/lib/mailer";
import { logActivity } from "@/lib/activity-logger";

interface ActionResult {
  ok: boolean;
  error?: string;
}

const PRIVATE_DENY_MESSAGE = "Accès réservé à l'encadrement académique.";

/** Revalide les espaces concernés par l'encadrement. */
function revalidateEncadrement(): void {
  for (const path of [
    "/maitre-memoire/dashboard",
    "/maitre-memoire/memorants",
    "/maitre-memoire/evaluations",
    "/maitre-memoire/historique",
    "/maitre-memoire/suivi",
    "/maitre-memoire/messagerie",
    "/etudiant/mon-stage",
  ]) {
    revalidatePath(path);
  }
}

/** Garde : session ACADEMIC_SUPERVISOR uniquement (jamais COMPANY). */
async function requireSupervisor(): Promise<
  { ok: true; memberId: string; memberName: string } | { ok: false; error: string }
> {
  const ctx = await getEtablissementContext();
  if (!ctx) return { ok: false, error: "Session expirée — reconnectez-vous." };
  if (ctx.role !== "ACADEMIC_SUPERVISOR") return { ok: false, error: PRIVATE_DENY_MESSAGE };
  return { ok: true, memberId: ctx.memberId, memberName: ctx.memberName };
}

/** Vérifie que le stage est bien encadré par le membre connecté. */
async function internInScope(internshipId: string, memberId: string): Promise<boolean> {
  const intern = await db.intern.findUnique({ where: { id: internshipId }, select: { thesisSupervisorId: true } });
  return intern?.thesisSupervisorId === memberId;
}

/* ===================== JALONS ACADÉMIQUES (thesisMilestones) ===================== */

/** Indices manipulables manuellement : 1, 2, 3 (0 = thème validé, 4 = Bon à Soutenir, dérivés). */
const MANUAL_MILESTONE_INDEXES = [1, 2, 3] as const;
export type ManualMilestoneIndex = (typeof MANUAL_MILESTONE_INDEXES)[number];

const MILESTONE_LABELS: Record<number, string> = {
  0: "Thème validé",
  1: "Plan & Revue de littérature",
  2: "Travaux & Implémentation",
  3: "Rédaction complète",
  4: "Bon à Soutenir",
};

/** Coche / décoche un jalon académique (stocké en Json sur le stage). */
export async function toggleThesisMilestone(
  internshipId: string,
  index: number,
  checked: boolean,
): Promise<ActionResult> {
  const guard = await requireSupervisor();
  if (!guard.ok) return { ok: false, error: guard.error };
  if (!(MANUAL_MILESTONE_INDEXES as readonly number[]).includes(index)) {
    return {
      ok: false,
      error: `Le jalon « ${MILESTONE_LABELS[index] ?? index} » est dérivé automatiquement du circuit officiel.`,
    };
  }
  if (!(await internInScope(internshipId, guard.memberId))) {
    return { ok: false, error: "Ce mémoire n'est pas sous votre encadrement." };
  }

  try {
    const intern = await db.intern.findUnique({ where: { id: internshipId }, select: { thesisMilestones: true } });
    if (!intern) return { ok: false, error: "Stage introuvable." };
    const current = decodeMilestones(intern.thesisMilestones);
    current[index] = checked;
    await db.intern.update({
      where: { id: internshipId },
      data: { thesisMilestones: current.map((c) => (c ? "1" : "0")) },
    });
    revalidateEncadrement();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible de mettre à jour le jalon." };
  }
}

/** Décode les jalons stockés (Json "0"/"1") en booléens — longueur fixe 5 (usage interne). */
function decodeMilestones(raw: unknown): boolean[] {
  const base = [false, false, false, false, false];
  if (!Array.isArray(raw)) return base;
  for (let i = 0; i < 5; i += 1) {
    base[i] = raw[i] === "1" || raw[i] === 1 || raw[i] === true;
  }
  return base;
}

/* ============ CORRECTIONS CIBLÉES & ANALYSE IA SUR LES VERSIONS ============ */

/** Enregistre les corrections ciblées (supervisorNote) d'une version déposée. */
export async function annotateThesisRevision(revisionId: string, supervisorNote: string): Promise<ActionResult> {
  const guard = await requireSupervisor();
  if (!guard.ok) return { ok: false, error: guard.error };
  const text = supervisorNote.trim();
  if (text.length < 5) return { ok: false, error: "Décrivez vos corrections (5 caractères minimum)." };

  try {
    const revision = await db.thesisRevision.findUnique({
      where: { id: revisionId },
      select: {
        internship: {
          select: {
            thesisSupervisorId: true,
            student: { select: { user: { select: { id: true } } } },
          },
        },
      },
    });
    if (!revision) return { ok: false, error: "Version introuvable." };
    if (revision.internship.thesisSupervisorId !== guard.memberId) {
      return { ok: false, error: PRIVATE_DENY_MESSAGE };
    }
    await db.thesisRevision.update({ where: { id: revisionId }, data: { supervisorNote: text } });
    // Notification interne : corrections demandées à l'étudiant.
    const studentUserId = revision.internship.student?.user?.id ?? null;
    if (studentUserId) {
      void createNotification({
        userId: studentUserId,
        type: "THESE",
        title: "Corrections demandées",
        message: `${guard.memberName} a annoté votre version du mémoire : ${text.slice(0, 140)}`,
        link: "/etudiant/mon-stage",
      }).catch(() => undefined);
    }
    revalidateEncadrement();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible d'enregistrer les corrections." };
  }
}

/** Attache l'analyse académique IA (Groq) à une version du mémoire. */
export async function saveRevisionAiAnalysis(revisionId: string, aiAnalysis: string): Promise<ActionResult> {
  const guard = await requireSupervisor();
  if (!guard.ok) return { ok: false, error: guard.error };
  const text = aiAnalysis.trim();
  if (text.length < 30) return { ok: false, error: "Analyse trop courte pour être archivée." };

  try {
    const revision = await db.thesisRevision.findUnique({
      where: { id: revisionId },
      select: { internship: { select: { thesisSupervisorId: true } } },
    });
    if (!revision) return { ok: false, error: "Version introuvable." };
    if (revision.internship.thesisSupervisorId !== guard.memberId) {
      return { ok: false, error: PRIVATE_DENY_MESSAGE };
    }
    await db.thesisRevision.update({ where: { id: revisionId }, data: { aiAnalysis: text } });
    revalidateEncadrement();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible d'archiver l'analyse IA." };
  }
}

/* ===================== SÉANCES D'ENCADREMENT (SupervisionSession) ===================== */

export interface ScheduleSessionInput {
  internshipId: string;
  scheduledAtISO: string;
  mode: "PRESENTIEL" | "VISIO";
  locationOrUrl: string;
  agenda: string;
}

/** Planifie une séance d'encadrement + convocation Gmail à l'étudiant. */
export async function scheduleSupervisionSession(input: ScheduleSessionInput): Promise<ActionResult> {
  const guard = await requireSupervisor();
  if (!guard.ok) return { ok: false, error: guard.error };
  if (!(await internInScope(input.internshipId, guard.memberId))) {
    return { ok: false, error: "Ce mémoire n'est pas sous votre encadrement." };
  }

  const scheduledAt = new Date(input.scheduledAtISO);
  if (Number.isNaN(scheduledAt.getTime())) return { ok: false, error: "Date et heure invalides." };
  if (scheduledAt.getTime() < Date.now() - 60_000) {
    return { ok: false, error: "La séance doit être planifiée dans le futur." };
  }
  const location = input.locationOrUrl.trim();
  if (location.length < 3) {
    return { ok: false, error: input.mode === "VISIO" ? "Renseignez le lien de visioconférence." : "Renseignez la salle ou le lieu." };
  }
  const agenda = input.agenda.trim();
  if (agenda.length < 10) return { ok: false, error: "Précisez l'ordre du jour (10 caractères minimum)." };

  try {
    const intern = await db.intern.findUnique({
      where: { id: input.internshipId },
      select: { student: { select: { user: { select: { id: true, email: true, fullName: true } } } } },
    });
    if (!intern?.student) return { ok: false, error: "Étudiant introuvable pour ce stage." };

    await db.supervisionSession.create({
      data: {
        internshipId: input.internshipId,
        scheduledAt,
        mode: input.mode,
        locationOrUrl: location,
        agenda,
      },
    });

    void sendSupervisionSessionInvitation({
      studentEmail: intern.student.user.email,
      studentName: intern.student.user.fullName,
      supervisorName: guard.memberName,
      scheduledAt,
      mode: input.mode,
      locationOrUrl: location,
      agenda,
    }).catch(() => undefined);

    // Notification interne : séance d'encadrement planifiée pour l'étudiant.
    if (intern.student.user.id) {
      void createNotification({
        userId: intern.student.user.id,
        type: "SOUTENANCE",
        title: "Séance d'encadrement planifiée",
        message: `${guard.memberName} a planifié une séance (${input.mode.toLowerCase()}) le ${scheduledAt.toLocaleDateString("fr-FR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })} — ordre du jour : ${agenda.slice(0, 100)}`,
        link: "/etudiant/mon-stage",
      }).catch(() => undefined);
    }

    revalidateEncadrement();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible de planifier la séance." };
  }
}

export interface UpdateSessionInput {
  sessionId: string;
  minutes?: string;
  completed?: boolean;
}

/** Saisit le compte-rendu et/ou clôture une séance d'encadrement. */
export async function updateSupervisionSession(input: UpdateSessionInput): Promise<ActionResult> {
  const guard = await requireSupervisor();
  if (!guard.ok) return { ok: false, error: guard.error };

  try {
    const session = await db.supervisionSession.findUnique({
      where: { id: input.sessionId },
      select: { internship: { select: { thesisSupervisorId: true } } },
    });
    if (!session) return { ok: false, error: "Séance introuvable." };
    if (session.internship.thesisSupervisorId !== guard.memberId) {
      return { ok: false, error: PRIVATE_DENY_MESSAGE };
    }
    const minutes = input.minutes?.trim();
    await db.supervisionSession.update({
      where: { id: input.sessionId },
      data: {
        ...(minutes !== undefined && minutes !== "" ? { minutes } : {}),
        ...(input.completed !== undefined ? { completed: input.completed } : {}),
      },
    });
    revalidateEncadrement();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible de mettre à jour la séance." };
  }
}

/* ================= COORDINATION PÉDAGOGIQUE (Chef ↔ Maître de Mémoire) ================= */

/**
 * Ajoute une note de concertation pédagogique privée (Chef de Département ↔
 * Maître de Mémoire) sur un mémorant encadré — strictement invisible pour
 * l'étudiant et l'entreprise.
 */
export async function addSupervisorPedagogicalNote(internshipId: string, content: string): Promise<ActionResult> {
  const guard = await requireSupervisor();
  if (!guard.ok) return { ok: false, error: guard.error };
  const text = content.trim();
  if (text.length < 5) return { ok: false, error: "La note est trop courte (5 caractères minimum)." };
  if (!(await internInScope(internshipId, guard.memberId))) {
    return { ok: false, error: "Ce mémoire n'est pas sous votre encadrement." };
  }

  try {
    const member = await db.universityMember.findUnique({
      where: { id: guard.memberId },
      select: { userId: true },
    });
    await db.internalPedagogicalNote.create({
      data: {
        internshipId,
        senderUserId: member?.userId ?? guard.memberId,
        senderName: guard.memberName,
        senderRoleLabel: "Maître de Mémoire",
        content: text,
      },
    });
    revalidateEncadrement();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible d'enregistrer la note de concertation." };
  }
}

/**
 * Co-validation du cahier des charges côté Maître de Mémoire : attest de la
 * faisabilité technique & scientifique du sujet (le Maître de Stage valide
 * sa propre partie depuis l'espace Tuteur).
 */
export async function approveScopingSupervisor(internshipId: string): Promise<ActionResult> {
  const guard = await requireSupervisor();
  if (!guard.ok) return { ok: false, error: guard.error };
  if (!(await internInScope(internshipId, guard.memberId))) {
    return { ok: false, error: "Ce mémoire n'est pas sous votre encadrement." };
  }

  try {
    await db.intern.update({
      where: { id: internshipId },
      data: { scopingApprovedBySupervisor: true },
    });
    revalidateEncadrement();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible d'enregistrer la co-validation." };
  }
}

/**
 * Rédige ou met à jour le bilan mi-parcours partagé entre les deux encadrants
 * (visible également par le Chef de Département, jamais par l'étudiant).
 */
export async function saveMidtermReview(internshipId: string, note: string): Promise<ActionResult> {
  const guard = await requireSupervisor();
  if (!guard.ok) return { ok: false, error: guard.error };
  const text = note.trim();
  if (text.length < 10) return { ok: false, error: "Le bilan mi-parcours est trop court (10 caractères minimum)." };
  if (!(await internInScope(internshipId, guard.memberId))) {
    return { ok: false, error: "Ce mémoire n'est pas sous votre encadrement." };
  }

  try {
    await db.intern.update({
      where: { id: internshipId },
      data: { midtermReviewNote: text },
    });
    revalidateEncadrement();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible d'enregistrer le bilan mi-parcours." };
  }
}

export interface RapporteurEvaluationInput {
  internshipId: string;
  /** Qualité de la rédaction /5. */
  writing: number;
  /** Méthodologie /5. */
  method: number;
  /** Résultats & discussion /5. */
  results: number;
  /** Rapport de lecture du Rapporteur (archivé dans le PV de Jury). */
  report: string;
}

/** Valide une note de grille du Rapporteur : entier compris entre 0 et 5. */
function validRapporteurScore(value: number): boolean {
  return Number.isInteger(value) && value >= 0 && value <= 5;
}

/**
 * Enregistre la grille d'évaluation du Rapporteur (3 notes /5 + rapport de
 * lecture) — remontée automatiquement dans le PV de Jury du Chef de
 * Département.
 */
export async function saveRapporteurEvaluation(input: RapporteurEvaluationInput): Promise<ActionResult> {
  const guard = await requireSupervisor();
  if (!guard.ok) return { ok: false, error: guard.error };
  if (!validRapporteurScore(input.writing) || !validRapporteurScore(input.method) || !validRapporteurScore(input.results)) {
    return { ok: false, error: "Les trois notes doivent être des entiers entre 0 et 5." };
  }
  const report = input.report.trim();
  if (report.length < 30) return { ok: false, error: "Rédigez le rapport de lecture (30 caractères minimum)." };
  if (!(await internInScope(input.internshipId, guard.memberId))) {
    return { ok: false, error: "Ce mémoire n'est pas sous votre encadrement." };
  }

  try {
    await db.intern.update({
      where: { id: input.internshipId },
      data: {
        rapporteurWritingScore: input.writing,
        rapporteurMethodScore: input.method,
        rapporteurResultsScore: input.results,
        rapporteurReport: report,
      },
    });
    // Journal d'activité partagé (console admin stagetrack-admin) — évaluation du Rapporteur.
    void logActivity({
      category: "SUPERVISOR",
      actorUserId: null,
      actorName: guard.memberName,
      action: "RAPPORTEUR_EVALUATION_SUBMITTED",
      description: `Grille du Rapporteur enregistrée par ${guard.memberName} (Maître de Mémoire) — stage ${input.internshipId} : rédaction ${input.writing}/5, méthodologie ${input.method}/5, résultats ${input.results}/5.`,
      targetType: "Intern",
      targetId: input.internshipId,
    });
    revalidateEncadrement();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible d'enregistrer la grille du Rapporteur." };
  }
}
