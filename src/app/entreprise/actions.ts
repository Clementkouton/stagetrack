"use server";

/**
 * Server Actions Prisma du Dashboard Entreprise StageTrack (société KKiaPay).
 * Toutes les actions sont typées strictement (zéro `any`) et revalident les pages.
 */
import { revalidatePath } from "next/cache";
import { randomBytes, randomInt } from "node:crypto";
import { db } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/password";
import { getCompanyScope, getSessionUser, refreshSessionAfterProfileUpdate } from "@/lib/session";
import { attestationContent } from "@/lib/entreprise-templates";
import {
  sendInterviewConvocation,
  sendConventionPendingVisa,
  getChefEmailForIntern,
  sendInternshipIncidentAlert,
  sendAmendmentForVisa,
  sendDirectInternWelcome,
  sendTeamMemberCredentials,
  sendConventionReadyToSign,
} from "@/lib/mailer";
import { AMENDMENT_TYPE_LABELS } from "@/lib/coordination";
import { computeCurrentAcademicYear } from "@/lib/academic-year";
import { avatarSvgDataUrl } from "@/lib/avatar";
import { sanitizeText, sanitizeTextOrNull, sanitizeEmail } from "@/lib/sanitize";
import { ensureInternshipForCandidature } from "@/lib/internship-ensure";
import {
  createNotification,
  getChefUserIdsForIntern,
  getInternPartyUserIds,
  getSchoolAdminUserIds,
  notifyManyUsers,
} from "@/lib/notifications";

export interface ActionResult<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}

const COMPANY_SLUG = "entreprise";

function revalidateAll() {
  for (const path of [
    "/entreprise",
    "/entreprise/dashboard",
    "/entreprise/offres",
    "/entreprise/candidatures",
    "/entreprise/stagiaires",
    "/entreprise/suivi",
    "/entreprise/documents",
    "/entreprise/evaluations",
    "/entreprise/parametres",
    "/entreprise/historique",
    "/tuteur/dashboard",
    "/tuteur/stagiaires",
    "/tuteur/suivi",
    "/tuteur/historique",
  ]) {
    revalidatePath(path);
  }
}

/* ======================= GARDES DE PÉRIMÈTRE ========================
 * Session réelle : ADMIN_RH = toute la société ; TUTEUR = uniquement ses
 * stagiaires encadrés (intern.tutorId). Fallback : société démo KKiaPay. */
interface CompanyGuard {
  companyId: string;
  isAdmin: boolean;
  tutorId: string | null;
}

async function requireCompanyScope(): Promise<CompanyGuard | null> {
  const scope = await getCompanyScope();
  if (scope) return scope;
  // Repli société démo : UNIQUEMENT hors production (développement / démos).
  // En production, un membre sans rattachement TeamMember n'obtient aucun
  // périmètre — jamais un accès Admin RH par défaut (principe de moindre
  // privilège / anti-IDOR).
  if (process.env.NODE_ENV === "production") return null;
  const demo = await db.company.findUnique({ where: { name: "KKiaPay" }, select: { id: true } });
  if (!demo) return null;
  return { companyId: demo.id, isAdmin: true, tutorId: null };
}

/** Vérifie qu'un stagiaire appartient au périmètre du membre connecté. */
async function internInScope(internId: string): Promise<CompanyGuard | null> {
  const guard = await requireCompanyScope();
  if (!guard) return null;
  const intern = await db.intern.findUnique({
    where: { id: internId },
    select: { companyId: true, tutorId: true },
  });
  if (!intern || intern.companyId !== guard.companyId) return null;
  if (!guard.isAdmin && intern.tutorId !== guard.tutorId) return null;
  return guard;
}

/** Vérifie qu'une offre / candidature / convention appartient à la société. */
async function companyEntityInScope(
  entity: { companyId: string },
): Promise<CompanyGuard | null> {
  const guard = await requireCompanyScope();
  if (!guard) return null;
  return entity.companyId === guard.companyId ? guard : null;
}

/**
 * Garde commune Admin RH / Tuteur : le stagiaire appartient à la société du
 * membre connecté (sans filtre tutorId). Utilisée par les actions
 * transversales (avenants, incidents, huis clos, bilan mi-parcours…) où le
 * Tuteur / Maître de Stage ET l'Admin RH de la même entreprise peuvent agir.
 */
async function internInCompany(internId: string): Promise<CompanyGuard | null> {
  const guard = await requireCompanyScope();
  if (!guard) return null;
  const intern = await db.intern.findUnique({
    where: { id: internId },
    select: { companyId: true },
  });
  if (!intern || intern.companyId !== guard.companyId) return null;
  return guard;
}

/* ============================== OFFRES ============================== */

export interface OfferInput {
  title: string;
  sector: string;
  city: string;
  duration: string;
  workMode: string;
  contractType: string;
  gratification?: string;
  description: string;
  missions: string[];
  skills: string[];
  status?: "PUBLIEE" | "BROUILLON" | "POURVUE";
  aiGenerated?: boolean;
  /** Année académique de publication (ex. « 2026-2027 ») — défaut : année courante. */
  academicYear?: string;
  /** Université partenaire à qui réserver l'offre en priorité (partenariat ACTIVE requis). */
  exclusiveUniversityId?: string | null;
  /** Fin de la période de priorité (ISO) — optionnelle. */
  exclusiveUntilISO?: string | null;
}

const validateOfferInput = (input: OfferInput): string | null => {
  if (input.title.trim().length < 5) return "Le titre de l'offre doit contenir au moins 5 caractères.";
  if (!input.sector) return "Veuillez sélectionner un secteur d'activité.";
  if (!input.city) return "Veuillez sélectionner une ville.";
  if (!input.duration) return "Veuillez préciser la durée du stage.";
  if (input.description.trim().length < 20) return "La description doit contenir au moins 20 caractères.";
  if (input.missions.length === 0) return "Ajoutez au moins une mission.";
  if (input.skills.length === 0) return "Ajoutez au moins une compétence requise.";
  return null;
};

export async function createOffer(input: OfferInput): Promise<ActionResult> {
  const error = validateOfferInput(input);
  if (error) return { ok: false, error };
  const guard = await requireCompanyScope();
  if (!guard) return { ok: false, error: "Entreprise introuvable en base." };
  if (!guard.isAdmin) return { ok: false, error: "Seul un responsable RH peut publier une offre." };

  // Réservation prioritaire : le partenariat doit être ACTIF.
  let exclusiveUniversityId: string | null = null;
  let exclusiveUntil: Date | null = null;
  if (input.exclusiveUniversityId) {
    const partnership = await db.universityCompanyPartnership.findFirst({
      where: {
        companyId: guard.companyId,
        universityId: input.exclusiveUniversityId,
        status: "ACTIVE",
      },
      select: { id: true },
    });
    if (!partnership) {
      return { ok: false, error: "Aucun accord-cadre ACTIF avec cette université — réservation impossible." };
    }
    exclusiveUniversityId = input.exclusiveUniversityId;
    if (input.exclusiveUntilISO) {
      const until = new Date(input.exclusiveUntilISO);
      if (Number.isNaN(until.getTime())) return { ok: false, error: "Date de fin de priorité invalide." };
      exclusiveUntil = until;
    }
  }
  const academicYear = input.academicYear?.trim();
  if (academicYear && !/^\d{4}-\d{4}$/.test(academicYear)) {
    return { ok: false, error: "Format d'année académique invalide (attendu : 2026-2027)." };
  }

  try {
    const title = sanitizeText(input.title, 120);
    const description = sanitizeText(input.description, 8000);
    const missions = input.missions
      .map((mission) => sanitizeText(mission, 300))
      .filter(Boolean);
    const skills = input.skills
      .map((skill) => sanitizeText(skill, 80))
      .filter(Boolean);
    await db.offer.create({
      data: {
        companyId: guard.companyId,
        title,
        sector: input.sector,
        city: input.city,
        duration: input.duration,
        workMode: input.workMode || "SUR_SITE",
        contractType: input.contractType || "STAGE_ACADEMIQUE",
        gratification: sanitizeTextOrNull(input.gratification, 120),
        description,
        missions: missions.join("\n"),
        skills: skills.join("\n"),
        status: input.status ?? "PUBLIEE",
        aiGenerated: input.aiGenerated ?? false,
        academicYear: academicYear || computeCurrentAcademicYear(),
        exclusiveUniversityId,
        exclusiveUntil,
      },
    });
    revalidateAll();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible de créer l'offre (erreur base de données)." };
  }
}

export async function updateOfferStatus(offerId: string, status: "PUBLIEE" | "BROUILLON" | "POURVUE"): Promise<ActionResult> {
  try {
    const offer = await db.offer.findUnique({ where: { id: offerId }, select: { companyId: true } });
    const guard = offer ? await companyEntityInScope(offer) : null;
    if (!guard || !guard.isAdmin) return { ok: false, error: "Offre hors de votre périmètre ou action réservée au responsable RH." };
    await db.offer.update({ where: { id: offerId }, data: { status } });
    revalidateAll();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible de mettre à jour le statut de l'offre." };
  }
}

export async function deleteOffer(offerId: string): Promise<ActionResult> {
  try {
    const offer = await db.offer.findUnique({ where: { id: offerId }, select: { companyId: true } });
    const guard = offer ? await companyEntityInScope(offer) : null;
    if (!guard || !guard.isAdmin) return { ok: false, error: "Offre hors de votre périmètre ou action réservée au responsable RH." };
    const used = await db.candidature.count({ where: { offerId } });
    if (used > 0) {
      await db.offer.update({ where: { id: offerId }, data: { status: "BROUILLON" } });
      revalidateAll();
      return { ok: false, error: "Offre non supprimée : des candidatures y sont rattachées. Elle a été mise en brouillon." };
    }
    await db.offer.delete({ where: { id: offerId } });
    revalidateAll();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible de supprimer l'offre." };
  }
}

/* =========================== CANDIDATURES =========================== */

export type CandidatureStatus =
  | "NOUVELLE"
  | "PRESELECTIONNEE"
  | "ENTRETIEN_PLANIFIE"
  | "OFFRE_ENVOYEE"
  | "ACCEPTEE"
  | "REFUSEE";

/** Libellés français des statuts ATS pour les notifications étudiant. */
const CANDIDATURE_STATUS_LABELS: Record<CandidatureStatus, string> = {
  NOUVELLE: "reçue",
  PRESELECTIONNEE: "présélectionnée",
  ENTRETIEN_PLANIFIE: "convoquée à un entretien",
  OFFRE_ENVOYEE: "offre de stage envoyée",
  ACCEPTEE: "acceptée",
  REFUSEE: "refusée",
};

export async function moveCandidature(candidatureId: string, status: CandidatureStatus): Promise<ActionResult> {
  try {
    const candidature = await db.candidature.findUnique({ where: { id: candidatureId }, select: { companyId: true } });
    const guard = candidature ? await companyEntityInScope(candidature) : null;
    if (!guard) return { ok: false, error: "Candidature hors de votre périmètre." };
    await db.candidature.update({ where: { id: candidatureId }, data: { status } });

    /* Acceptation (glisser-déposer Kanban ou sélecteur rapide) : création
       IDEMPOTENTE du stage ACTIF + Convention via le helper partagé — il ne
       peut plus y avoir de décalage entre « Acceptée » et l'espace stage de
       l'étudiant (/etudiant/mon-stage immédiatement disponible). */
    if (status === "ACCEPTEE") {
      await ensureInternshipForCandidature(candidatureId);
    }

    // Notification interne à l'étudiant — en parallèle des e-mails (non bloquante).
    const target = await db.candidature.findUnique({
      where: { id: candidatureId },
      select: {
        student: { select: { userId: true } },
        offer: { select: { title: true } },
        company: { select: { name: true } },
      },
    });
    if (target?.student?.userId) {
      const offerTitle = target.offer?.title ?? "Stage";
      if (status === "ACCEPTEE") {
        void createNotification({
          userId: target.student.userId,
          type: "STAGE",
          title: "Candidature acceptée — stage actif",
          message: `Félicitations ! ${target.company.name} a accepté votre candidature pour « ${offerTitle} ». Votre espace stage est déjà actif : tâches, présences, journal et messagerie vous attendent.`,
          link: "/etudiant/mon-stage",
        }).catch(() => undefined);
      } else {
        void createNotification({
          userId: target.student.userId,
          type: "CANDIDATURE",
          title: "Candidature mise à jour",
          message: `Votre candidature « ${offerTitle} » chez ${target.company.name} est désormais : ${CANDIDATURE_STATUS_LABELS[status]}.`,
          link: "/etudiant/candidatures",
        }).catch(() => undefined);
      }
    }

    revalidateAll();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible de déplacer la candidature." };
  }
}

export async function scheduleInterview(candidatureId: string, interviewAtISO: string): Promise<ActionResult> {
  const date = new Date(interviewAtISO);
  if (Number.isNaN(date.getTime())) return { ok: false, error: "Date d'entretien invalide." };
  const candidature = await db.candidature.findUnique({ where: { id: candidatureId }, select: { companyId: true } });
  const guard = candidature ? await companyEntityInScope(candidature) : null;
  if (!guard) return { ok: false, error: "Candidature hors de votre périmètre." };
  try {
    const updated = await db.candidature.update({
      where: { id: candidatureId },
      data: { interviewAt: date, status: "ENTRETIEN_PLANIFIE" },
      select: {
        offer: { select: { title: true } },
        student: { select: { user: { select: { email: true, fullName: true } } } },
        company: { select: { name: true } },
      },
    });
    // Déclencheur e-mail ① — convocation à l'entretien (non bloquant).
    if (updated.student) {
      void sendInterviewConvocation({
        studentEmail: updated.student.user.email,
        studentName: updated.student.user.fullName,
        companyName: updated.company.name,
        offerTitle: updated.offer?.title ?? "Stage",
        interviewAt: date,
      }).catch(() => undefined);
    }
    revalidateAll();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible de planifier l'entretien." };
  }
}

export interface CandidateAnalysis {
  score: number;
  summary: string;
  questions: string[];
  model?: string;
  fallback?: boolean;
}

export async function saveCandidatureAnalysis(candidatureId: string, analysis: CandidateAnalysis): Promise<ActionResult> {
  const candidature = await db.candidature.findUnique({ where: { id: candidatureId }, select: { companyId: true } });
  const guard = candidature ? await companyEntityInScope(candidature) : null;
  if (!guard) return { ok: false, error: "Candidature hors de votre périmètre." };
  try {
    await db.candidature.update({
      where: { id: candidatureId },
      data: {
        aiScore: analysis.score,
        aiSummary: analysis.summary,
        aiQuestions: analysis.questions.join("\n"),
      },
    });
    revalidateAll();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible d'enregistrer l'analyse IA." };
  }
}

export interface ConvertInput {
  candidatureId: string;
  tutorId: string;
  startDateISO: string;
  totalWeeks: number;
}

export async function convertCandidatureToIntern(input: ConvertInput): Promise<ActionResult<{ internId: string }>> {
  const start = new Date(input.startDateISO);
  if (Number.isNaN(start.getTime())) return { ok: false, error: "Date de début de stage invalide." };
  if (!input.tutorId) return { ok: false, error: "Veuillez assigner un tuteur de stage." };
  if (input.totalWeeks < 1 || input.totalWeeks > 52) return { ok: false, error: "La durée du stage doit être entre 1 et 52 semaines." };
  const candidaturePre = await db.candidature.findUnique({ where: { id: input.candidatureId }, select: { companyId: true } });
  const guardPre = candidaturePre ? await companyEntityInScope(candidaturePre) : null;
  if (!guardPre || !guardPre.isAdmin) return { ok: false, error: "Conversion réservée au responsable RH de la société." };
  try {
    const candidature = await db.candidature.findUnique({
      where: { id: input.candidatureId },
      include: {
        offer: true,
        intern: true,
        student: { select: { userId: true } },
      },
    });
    if (!candidature) return { ok: false, error: "Candidature introuvable." };
    if (candidature.intern) return { ok: false, error: "Ce candidat est déjà converti en stagiaire actif." };

    /* Création IDEMPOTENTE via le helper partagé (src/lib/internship-ensure.ts) :
       status "ACTIF" forcé (accès immédiat à /etudiant/mon-stage), liens
       studentId / universityId / departmentId / academicYear issus du profil
       ACTUEL de l'étudiant, et Convention tripartite (ou bipartite) créée avec
       un verificationCode unique si absente. */
    const ensured = await ensureInternshipForCandidature(candidature.id, {
      tutorId: input.tutorId,
      startDate: start,
      totalWeeks: input.totalWeeks,
    });
    if (!ensured) return { ok: false, error: "Impossible de convertir la candidature en stagiaire actif." };
    await db.candidature.update({ where: { id: input.candidatureId }, data: { status: "ACCEPTEE" } });

    // Déclencheur 7 : notification à l'étudiant — convention à signer (non bloquant).
    const hostCompany = await db.company.findUnique({
      where: { id: candidature.companyId },
      select: { name: true },
    });
    void sendConventionReadyToSign({
      studentEmail: candidature.email,
      studentName: candidature.studentName,
      companyName: hostCompany?.name ?? "l'entreprise d'accueil",
      position: candidature.offer?.title ?? "Stage",
      reference: `Stage ${new Date().getFullYear()} — ${candidature.studentName}`,
    }).catch(() => undefined);

    // Notifications internes (non bloquantes) : étudiant + tuteur assigné.
    if (candidature.student?.userId) {
      void createNotification({
        userId: candidature.student.userId,
        type: "STAGE",
        title: "Votre stage est actif",
        message: `${hostCompany?.name ?? "Votre entreprise d'accueil"} vous accueille comme ${candidature.offer?.title ?? "stagiaire"}. Tâches, feuilles de présence, journal de bord et messagerie tripartite sont disponibles.`,
        link: "/etudiant/mon-stage",
      }).catch(() => undefined);
    }
    const tutor = await db.teamMember.findUnique({
      where: { id: input.tutorId },
      select: { userId: true, name: true },
    });
    if (tutor?.userId) {
      void createNotification({
        userId: tutor.userId,
        type: "STAGE",
        title: "Nouveau stagiaire assigné",
        message: `${candidature.studentName} (${candidature.offer?.title ?? "Stagiaire"}) vous est assigné comme tuteur / maître de stage. Retrouvez le suivi dans vos stagiaires.`,
        link: "/tuteur/stagiaires",
      }).catch(() => undefined);
    }

    revalidateAll();
    return { ok: true, data: { internId: ensured.internId } };
  } catch {
    return { ok: false, error: "Impossible de convertir la candidature en stagiaire actif." };
  }
}

/* ============================ STAGIAIRES ============================ */

export async function toggleOnboardingItem(internId: string, itemIndex: number, done: boolean): Promise<ActionResult> {
  const guard = await internInScope(internId);
  if (!guard) return { ok: false, error: "Stagiaire hors de votre périmètre." };
  try {
    const intern = await db.intern.findUnique({ where: { id: internId } });
    if (!intern) return { ok: false, error: "Stagiaire introuvable." };
    const items = intern.onboarding.split("\n").filter(Boolean);
    if (itemIndex < 0 || itemIndex >= items.length) return { ok: false, error: "Élément de checklist introuvable." };
    const [num, label] = items[itemIndex].split("|");
    items[itemIndex] = `${num}|${label}|${done ? "[x]" : "[ ]"}`;
    await db.intern.update({ where: { id: internId }, data: { onboarding: items.join("\n") } });
    revalidateAll();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible de mettre à jour la checklist d'onboarding." };
  }
}

export async function toggleVivierTag(internId: string, vivier: boolean): Promise<ActionResult> {
  const guard = await internInScope(internId);
  if (!guard) return { ok: false, error: "Stagiaire hors de votre périmètre." };
  try {
    await db.intern.update({ where: { id: internId }, data: { vivierTag: vivier } });
    revalidateAll();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible de mettre à jour le tag vivier." };
  }
}

export async function terminateIntern(internId: string): Promise<ActionResult> {
  const guard = await internInScope(internId);
  if (!guard) return { ok: false, error: "Stagiaire hors de votre périmètre." };
  try {
    await db.intern.update({ where: { id: internId }, data: { status: "TERMINE" } });
    revalidateAll();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible de clôturer le stage." };
  }
}

/* =========================== TÂCHES / SUIVI ========================= */

export interface TaskInput {
  internId: string;
  title: string;
  description?: string;
  week: number;
}

/** Cycle de vie d'une tâche : TODO → IN_PROGRESS → IN_REVIEW → DONE. */
export type TaskStatus = "TODO" | "IN_PROGRESS" | "IN_REVIEW" | "DONE";

export async function createTask(input: TaskInput): Promise<ActionResult> {
  if (input.title.trim().length < 3) return { ok: false, error: "Le titre de la tâche doit contenir au moins 3 caractères." };
  const guard = await internInScope(input.internId);
  if (!guard) return { ok: false, error: "Stagiaire hors de votre périmètre." };
  try {
    await db.internshipTask.create({
      data: {
        internId: input.internId,
        title: input.title.trim(),
        description: input.description?.trim() || null,
        week: input.week,
        status: "TODO",
      },
    });
    revalidateAll();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible de créer la tâche." };
  }
}

export interface AiTask {
  title: string;
  description: string;
}

export async function saveAiTasks(internId: string, week: number, tasks: AiTask[]): Promise<ActionResult<{ count: number }>> {
  if (tasks.length === 0) return { ok: false, error: "Aucune tâche à enregistrer." };
  const guard = await internInScope(internId);
  if (!guard) return { ok: false, error: "Stagiaire hors de votre périmètre." };
  try {
    await db.internshipTask.createMany({
      data: tasks.slice(0, 10).map((t) => ({
        internId,
        title: t.title.slice(0, 140),
        description: t.description.slice(0, 400) || null,
        week,
        status: "TODO" as TaskStatus,
        aiSuggested: true,
      })),
    });
    revalidateAll();
    return { ok: true, data: { count: tasks.length } };
  } catch {
    return { ok: false, error: "Impossible d'enregistrer les tâches suggérées par l'IA." };
  }
}

export async function updateTaskStatus(taskId: string, status: TaskStatus): Promise<ActionResult> {
  const task = await db.internshipTask.findUnique({ where: { id: taskId }, select: { internId: true } });
  const guard = task ? await internInScope(task.internId) : null;
  if (!guard) return { ok: false, error: "Tâche hors de votre périmètre." };
  try {
    await db.internshipTask.update({ where: { id: taskId }, data: { status } });
    // Validation d'une tâche par le maître de stage → notification étudiant.
    if (status === "DONE") {
      const loaded = await db.internshipTask.findUnique({
        where: { id: taskId },
        select: { title: true, intern: { select: { student: { select: { userId: true } } } } },
      });
      const studentUserId = loaded?.intern.student?.userId;
      if (studentUserId) {
        void createNotification({
          userId: studentUserId,
          type: "TACHE",
          title: "Tâche validée",
          message: `Votre tâche « ${loaded?.title ?? "" } » a été validée par votre maître de stage.`,
          link: "/etudiant/mon-stage",
        }).catch(() => undefined);
      }
    }
    revalidateAll();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible de mettre à jour la tâche." };
  }
}

export async function deleteTask(taskId: string): Promise<ActionResult> {
  const task = await db.internshipTask.findUnique({ where: { id: taskId }, select: { internId: true } });
  const guard = task ? await internInScope(task.internId) : null;
  if (!guard) return { ok: false, error: "Tâche hors de votre périmètre." };
  try {
    await db.internshipTask.delete({ where: { id: taskId } });
    revalidateAll();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible de supprimer la tâche." };
  }
}

/** Retour du tuteur sur un journal hebdomadaire (WeeklyJournal.tutorFeedback). */
export async function addJournalFeedback(journalId: string, feedback: string): Promise<ActionResult> {
  const text = feedback.trim();
  if (text.length < 5) return { ok: false, error: "Le retour doit contenir au moins 5 caractères." };
  const journal = await db.weeklyJournal.findUnique({
    where: { id: journalId },
    select: { internId: true },
  });
  const journalInternId = journal?.internId ?? null;
  const guard = journalInternId ? await internInScope(journalInternId) : null;
  if (!guard) return { ok: false, error: "Journal hors de votre périmètre." };
  try {
    await db.weeklyJournal.update({ where: { id: journalId }, data: { tutorFeedback: text } });
    // Notification étudiant : retour du tuteur sur le journal (non bloquante).
    const parties = journalInternId ? await getInternPartyUserIds(journalInternId) : null;
    if (parties?.studentUserId) {
      void createNotification({
        userId: parties.studentUserId,
        type: "JOURNAL",
        title: "Retour sur votre journal de bord",
        message: "Votre maître de stage a laissé un commentaire sur votre bilan hebdomadaire.",
        link: "/etudiant/mon-stage",
      }).catch(() => undefined);
    }
    revalidateAll();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible d'enregistrer le retour sur le journal." };
  }
}

export async function validatePresenceSheet(sheetId: string, approve: boolean): Promise<ActionResult> {
  const sheet = await db.presenceSheet.findUnique({ where: { id: sheetId }, select: { internId: true } });
  const sheetInternId = sheet?.internId ?? null;
  const guard = sheetInternId ? await internInScope(sheetInternId) : null;
  if (!guard) return { ok: false, error: "Feuille de présence hors de votre périmètre." };
  try {
    await db.presenceSheet.update({
      where: { id: sheetId },
      data: { status: approve ? "VALIDEE" : "REJETEE" },
    });
    // Notification étudiant : feuille de présence traitée (non bloquante).
    const parties = sheetInternId ? await getInternPartyUserIds(sheetInternId) : null;
    if (parties?.studentUserId) {
      void createNotification({
        userId: parties.studentUserId,
        type: "PRESENCE",
        title: approve ? "Feuille de présence validée" : "Feuille de présence rejetée",
        message: approve
          ? "Votre feuille de présence a été validée par votre maître de stage."
          : "Votre feuille de présence a été rejetée — corrigez puis soumettez à nouveau.",
        link: "/etudiant/mon-stage",
      }).catch(() => undefined);
    }
    revalidateAll();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible de traiter la feuille de présence." };
  }
}

/* ======================= DOCUMENTS / CONVENTIONS ==================== */

export async function signConvention(conventionId: string, party: "company" | "student" | "university"): Promise<ActionResult> {
  const convention = await db.convention.findUnique({
    where: { id: conventionId },
    select: { companyId: true, intern: { select: { universityId: true } } },
  });
  const guard = convention ? await companyEntityInScope(convention) : null;
  if (!guard) return { ok: false, error: "Convention hors de votre périmètre." };
  if (party !== "company" && !guard.isAdmin) {
    return { ok: false, error: "Seul le responsable RH valide les signatures autres que celle de l'entreprise." };
  }
  try {
    const data =
      party === "company"
        ? { signedCompany: true }
        : party === "student"
          ? { signedStudent: true }
          : { signedUniversity: true };
    const updated = await db.convention.update({
      where: { id: conventionId },
      data,
      select: {
        id: true,
        signedStudent: true,
        signedCompany: true,
        signedUniversity: true,
        internId: true,
        reference: true,
        studentName: true,
        company: { select: { name: true } },
        intern: {
          select: {
            universityId: true,
            student: { select: { userId: true } },
          },
        },
      },
    });
    // Convention BIPARTITE (stagiaire hors université, internship.universityId
    // === null) : le circuit se limite aux 2 signatures Entreprise ↔ Stagiaire —
    // dès que les deux sont réunies, la convention passe à l'état final SIGNEE
    // sans visa Chef de Département ni signature Direction des Stages.
    const bipartite = convention?.intern?.universityId == null;
    const fullySigned = bipartite
      ? updated.signedStudent && updated.signedCompany
      : updated.signedStudent && updated.signedCompany && updated.signedUniversity;
    await db.convention.update({
      where: { id: conventionId },
      data: { status: fullySigned ? "SIGNEE" : "EN_ATTENTE" },
    });
    // Déclencheur e-mail ② — signatures étudiant + entreprise réunies :
    // la convention attend le visa pédagogique du Chef de Département (non bloquant).
    if (updated.signedStudent && updated.signedCompany && !fullySigned && updated.internId) {
      const chef = await getChefEmailForIntern(updated.internId);
      if (chef) {
        void sendConventionPendingVisa({
          chefEmail: chef.email,
          chefName: chef.name,
          studentName: updated.studentName,
          companyName: updated.company.name,
          reference: updated.reference,
        }).catch(() => undefined);
      }
      // Notification interne : visa pédagogique attendu du Chef de Département.
      const chefUserIds = await getChefUserIdsForIntern(updated.internId);
      await notifyManyUsers(chefUserIds, {
        type: "CONVENTION",
        title: "Visa pédagogique requis",
        message: `La convention ${updated.reference} de ${updated.studentName} (${updated.company.name}) attend votre visa pédagogique.`,
        link: "/chef-departement/conventions",
      });
    }
    // Convention entièrement signée : confirmation étudiant + Direction des Stages.
    if (fullySigned && updated.intern?.student?.userId) {
      void createNotification({
        userId: updated.intern.student.userId,
        type: "CONVENTION",
        title: "Convention entièrement signée",
        message: `Votre convention ${updated.reference} est signée par toutes les parties — PDF officiel avec QR Code disponible dans vos documents.`,
        link: "/etudiant/documents",
      }).catch(() => undefined);
    }
    if (fullySigned) {
      const adminUserIds = await getSchoolAdminUserIds(updated.intern?.universityId ?? null);
      await notifyManyUsers(adminUserIds, {
        type: "CONVENTION",
        title: "Convention entièrement signée",
        message: `La convention ${updated.reference} (${updated.studentName} — ${updated.company.name}) est désormais entièrement signée.`,
        link: "/etablissement/conventions",
      });
    }
    revalidateAll();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible d'enregistrer la signature." };
  }
}

export async function generateAttestation(internId: string): Promise<ActionResult<{ reference: string; content: string; attestationId: string }>> {
  const guard = await internInScope(internId);
  if (!guard) return { ok: false, error: "Stagiaire hors de votre périmètre." };
  try {
    const intern = await db.intern.findUnique({ where: { id: internId }, include: { attestation: true } });
    if (!intern) return { ok: false, error: "Stagiaire introuvable." };
    if (intern.attestation) {
      return { ok: true, data: { reference: intern.attestation.reference, content: intern.attestation.content, attestationId: intern.attestation.id } };
    }
    const company = await db.company.findUnique({ where: { id: intern.companyId } });
    const count = await db.attestation.count();
    const reference = `ATT-${new Date().getFullYear()}-${String(count + 1).padStart(3, "0")}`;
    const content = attestationContent({
      companyName: company?.name ?? "KKiaPay",
      city: company?.city ?? "Cotonou",
      studentName: intern.name,
      matricule: intern.matricule,
      university: intern.university,
      position: intern.position,
      startDate: intern.startDate,
      endDate: intern.endDate,
      tutorName: "Marcelle Ahouansou",
    });
    const created = await db.attestation.create({ data: { internId, reference, content } });
    revalidateAll();
    return { ok: true, data: { reference, content, attestationId: created.id } };
  } catch {
    return { ok: false, error: "Impossible de générer l'attestation de fin de stage." };
  }
}

/* =========================== ÉVALUATIONS ============================ */

export interface EvaluationInput {
  internId: string;
  technique: number;
  ponctualite: number;
  autonomie: number;
  espritEquipe: number;
  appreciation: string;
  recommandation: "FORTEMENT_RECOMMANDE" | "RECOMMANDE" | "NEUTRE" | "NON_RECOMMANDE";
  finalized: boolean;
}

export async function saveEvaluation(input: EvaluationInput): Promise<ActionResult> {
  const ratings = [input.technique, input.ponctualite, input.autonomie, input.espritEquipe];
  if (ratings.some((r) => r < 0 || r > 5)) return { ok: false, error: "Les notes doivent être comprises entre 0 et 5." };
  if (input.finalized && input.appreciation.trim().length < 30) {
    return { ok: false, error: "L'appréciation doit contenir au moins 30 caractères pour finaliser l'évaluation." };
  }
  const guard = await internInScope(input.internId);
  if (!guard) return { ok: false, error: "Stagiaire hors de votre périmètre." };
  try {
    await db.evaluation.upsert({
      where: { internId: input.internId },
      create: {
        internId: input.internId,
        technique: input.technique,
        ponctualite: input.ponctualite,
        autonomie: input.autonomie,
        espritEquipe: input.espritEquipe,
        appreciation: input.appreciation.trim(),
        recommandation: input.recommandation,
        finalized: input.finalized,
      },
      update: {
        technique: input.technique,
        ponctualite: input.ponctualite,
        autonomie: input.autonomie,
        espritEquipe: input.espritEquipe,
        appreciation: input.appreciation.trim(),
        recommandation: input.recommandation,
        finalized: input.finalized,
      },
    });
    // Évaluation finalisée → notification étudiant + Maître de Mémoire (non bloquante).
    if (input.finalized) {
      const parties = await getInternPartyUserIds(input.internId);
      const intern = await db.intern.findUnique({
        where: { id: input.internId },
        select: { name: true, position: true },
      });
      if (parties.studentUserId) {
        void createNotification({
          userId: parties.studentUserId,
          type: "EVALUATION",
          title: "Évaluation de stage finalisée",
          message: "Votre évaluation de fin de stage a été finalisée par votre maître de stage — consultez le retour dans votre espace.",
          link: "/etudiant/mon-stage",
        }).catch(() => undefined);
      }
      if (parties.supervisorUserId && intern) {
        void createNotification({
          userId: parties.supervisorUserId,
          type: "EVALUATION",
          title: "Évaluation entreprise finalisée",
          message: `L'évaluation entreprise de ${intern.name} (${intern.position}) vient d'être finalisée par le maître de stage.`,
          link: "/maitre-memoire/evaluations",
        }).catch(() => undefined);
      }
    }
    revalidateAll();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible d'enregistrer l'évaluation." };
  }
}

/* ======================= PROFIL PERSONNEL TUTEUR ======================= */

export interface TutorProfileInput {
  position: string;
  phone: string;
  avatarUrl?: string;
  currentPassword: string;
  newPassword: string;
}

/**
 * Profil du membre connecté (Tuteur / Maître de Stage) : fonction, téléphone,
 * avatar (photo data URL ou SVG généré) et mot de passe. Enregistre
 * l'onboarding (profileCompleted = true) et re-signe le JWT.
 */
export async function updateTutorProfile(input: TutorProfileInput): Promise<ActionResult> {
  const user = await getSessionUser();
  if (!user || user.role !== "COMPANY" || !user.teamMember) {
    return { ok: false, error: "Session entreprise introuvable — reconnectez-vous." };
  }
  const position = input.position.trim();
  if (position.length < 3) return { ok: false, error: "La fonction est requise (3 caractères minimum)." };
  if (input.newPassword.length < 8) {
    return { ok: false, error: "Le nouveau mot de passe doit contenir au moins 8 caractères." };
  }
  if (!/[A-Za-z]/.test(input.newPassword) || !/[0-9]/.test(input.newPassword)) {
    return { ok: false, error: "Le nouveau mot de passe doit contenir au moins une lettre et un chiffre." };
  }
  try {
    const row = await db.user.findUnique({
      where: { id: user.id },
      select: { id: true, passwordHash: true },
    });
    if (!row) return { ok: false, error: "Compte introuvable." };
    const valid = await verifyPassword(input.currentPassword, row.passwordHash);
    if (!valid) return { ok: false, error: "Le mot de passe actuel est incorrect." };

    await db.teamMember.update({
      where: { id: user.teamMember.id },
      data: { position, phone: input.phone.trim() || null },
    });
    await db.user.update({
      where: { id: row.id },
      data: {
        passwordHash: await hashPassword(input.newPassword),
        avatarUrl: input.avatarUrl?.trim() || null,
        profileCompleted: true,
      },
    });
    await refreshSessionAfterProfileUpdate(row.id);
    revalidateAll();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible d'enregistrer votre profil." };
  }
}

/* ============================ PARAMÈTRES ============================ */

export interface CompanyProfileInput {
  name: string;
  sector: string;
  city: string;
  description: string;
  website?: string;
  /** Logo officiel (URL Vercel Blob ou data URL) — obligatoire. */
  logoUrl?: string;
}

export async function saveCompanyProfile(input: CompanyProfileInput): Promise<ActionResult> {
  if (input.name.trim().length < 2) return { ok: false, error: "Le nom de l'entreprise est requis." };
  if (input.description.trim().length < 30) return { ok: false, error: "La description de la vitrine doit contenir au moins 30 caractères." };
  const logoUrl = input.logoUrl?.trim() || null;
  if (!logoUrl) return { ok: false, error: "Le logo officiel de l'entreprise est obligatoire — téléversez-le dans le bloc dédié." };
  if (logoUrl.length > 10_000_000) return { ok: false, error: "Logo trop volumineux (10 Mo maximum)." };
  const guard = await requireCompanyScope();
  if (!guard) return { ok: false, error: "Entreprise introuvable." };
  if (!guard.isAdmin) return { ok: false, error: "Seul un responsable RH peut modifier la vitrine de l'entreprise." };
  try {
    await db.company.update({
      where: { id: guard.companyId },
      data: {
        name: input.name.trim(),
        sector: input.sector,
        city: input.city,
        description: input.description.trim(),
        website: input.website?.trim() || null,
        logoUrl,
      },
    });
    revalidatePath("/partenaires");
    // Onboarding complété : JWT re-signé (profileCompleted = true).
    const sessionUser = await getSessionUser();
    if (sessionUser?.teamMember?.companyId === guard.companyId) {
      await db.user.update({ where: { id: sessionUser.id }, data: { profileCompleted: true } });
      await refreshSessionAfterProfileUpdate(sessionUser.id);
    }
    revalidateAll();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible d'enregistrer la vitrine entreprise." };
  }
}

export interface TeamMemberInput {
  name: string;
  email: string;
  role: "ADMIN_RH" | "TUTEUR";
  phone?: string;
  position?: string;
}

export interface TeamMemberCredentials {
  name: string;
  email: string;
  tempPassword: string;
}

/**
 * Ajoute un membre (Tuteur ou Admin RH) et crée son compte de connexion :
 * un User (rôle COMPANY) est généré avec un mot de passe temporaire affiché
 * dans la fenêtre « Copier les identifiants ». Première connexion = mot de
 * passe à changer via l'onboarding (profileCompleted = false).
 */
export async function addTeamMember(input: TeamMemberInput): Promise<ActionResult<TeamMemberCredentials>> {
  if (input.name.trim().length < 3) return { ok: false, error: "Le nom du membre doit contenir au moins 3 caractères." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email)) return { ok: false, error: "Adresse email professionnelle invalide." };
  const guard = await requireCompanyScope();
  if (!guard || !guard.isAdmin) return { ok: false, error: "Seul un responsable RH peut gérer l'équipe." };
  try {
    const company = await db.company.findUnique({ where: { id: guard.companyId }, select: { id: true, name: true } });
    if (!company) return { ok: false, error: "Entreprise introuvable." };
    const email = input.email.trim().toLowerCase();
    const exists = await db.teamMember.findUnique({ where: { email }, select: { id: true } });
    if (exists) return { ok: false, error: "Un membre avec cet email existe déjà." };
    const userTaken = await db.user.findUnique({ where: { email }, select: { id: true } });
    if (userTaken) return { ok: false, error: "Un compte StageTrack utilise déjà cet email." };

    const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    const bytes = randomBytes(8);
    const tempPassword = `StageTrack@${alphabet[bytes[0] % alphabet.length]}${alphabet[bytes[1] % alphabet.length]}${String(((bytes[2] << 8) | bytes[3]) % 10000).padStart(4, "0")}!`;

    const user = await db.user.create({
      data: {
        email,
        passwordHash: await hashPassword(tempPassword),
        fullName: input.name.trim(),
        role: "COMPANY",
        profileCompleted: false, // première connexion : onboarding obligatoire
      },
      select: { id: true },
    });
    await db.teamMember.create({
      data: {
        companyId: company.id,
        userId: user.id,
        name: input.name.trim(),
        email,
        role: input.role,
        position: input.position?.trim() || (input.role === "TUTEUR" ? "Tuteur / Maître de Stage" : "Administrateur RH"),
        phone: input.phone?.trim() || null,
      },
    });

    // Déclencheur 3 : envoi des identifiants d'accès au nouveau membre (non bloquant).
    void sendTeamMemberCredentials({
      to: email,
      memberName: input.name.trim(),
      companyName: company.name,
      roleLabel: input.role === "TUTEUR" ? "Tuteur / Maître de Stage" : "Administrateur RH",
      tempPassword,
    }).catch(() => undefined);

    revalidateAll();
    return {
      ok: true,
      data: { name: input.name.trim(), email, tempPassword },
    };
  } catch {
    return { ok: false, error: "Impossible d'ajouter le membre de l'équipe." };
  }
}

export async function removeTeamMember(memberId: string): Promise<ActionResult> {
  const guard = await requireCompanyScope();
  if (!guard || !guard.isAdmin) return { ok: false, error: "Seul un responsable RH peut gérer l'équipe." };
  try {
    const member = await db.teamMember.findUnique({ where: { id: memberId }, select: { companyId: true } });
    if (!member || member.companyId !== guard.companyId) {
      return { ok: false, error: "Membre hors de votre société." };
    }
    const assigned = await db.intern.count({ where: { tutorId: memberId } });
    if (assigned > 0) return { ok: false, error: "Ce tuteur supervise des stagiaires actifs : réassignez-les avant de le retirer." };
    await db.teamMember.delete({ where: { id: memberId } });
    revalidateAll();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible de retirer ce membre." };
  }
}

/* ============ AXE 2 — AVENANTS DE STAGE (Université ↔ Entreprise) ============ */

/** Types d'avenant de stage (InternshipAmendment.type). */
export type AmendmentType = "PROLONGATION" | "TUTOR_CHANGE" | "MISSIONS_UPDATE";

export interface AmendmentInput {
  /** Identifiant du stagiaire (Intern.id). */
  internshipId: string;
  type: AmendmentType;
  details: string;
  /** Nouvelle date de fin (ISO) — obligatoire pour une PROLONGATION. */
  newEndDateISO?: string | null;
  /** Nouveau tuteur (TeamMember.id) — obligatoire pour un TUTOR_CHANGE. */
  newTutorId?: string | null;
}

/**
 * Propose un avenant de stage (prolongation / changement de tuteur / mise à
 * jour des missions). Circuit : proposition Entreprise → visa du Chef de
 * Département (e-mail immédiat) → signature de la Direction des Stages.
 * Accessible au Tuteur / Maître de Stage ET à l'Admin RH de la même société.
 */
export async function createInternshipAmendment(input: AmendmentInput): Promise<ActionResult> {
  const guard = await internInCompany(input.internshipId);
  if (!guard) return { ok: false, error: "Stagiaire hors de votre périmètre." };
  const details = input.details.trim();
  if (details.length < 10) return { ok: false, error: "Décrivez l'avenant en 10 caractères minimum." };

  let newEndDate: Date | null = null;
  if (input.type === "PROLONGATION") {
    if (!input.newEndDateISO) return { ok: false, error: "Indiquez la nouvelle date de fin du stage." };
    const date = new Date(input.newEndDateISO);
    if (Number.isNaN(date.getTime())) return { ok: false, error: "Nouvelle date de fin invalide." };
    newEndDate = date;
  }

  let newTutorId: string | null = null;
  if (input.type === "TUTOR_CHANGE") {
    if (!input.newTutorId) return { ok: false, error: "Sélectionnez le nouveau tuteur de stage." };
    const tutor = await db.teamMember.findFirst({
      where: { id: input.newTutorId, companyId: guard.companyId, active: true },
      select: { id: true, name: true },
    });
    if (!tutor) return { ok: false, error: "Le tuteur sélectionné n'appartient pas à votre société." };
    newTutorId = tutor.id;
  }

  try {
    await db.internshipAmendment.create({
      data: {
        internshipId: input.internshipId,
        type: input.type,
        details,
        newEndDate,
        newTutorId,
      },
    });
    // Déclencheur e-mail — visa du Chef de Département (non bloquant).
    const intern = await db.intern.findUnique({
      where: { id: input.internshipId },
      select: { name: true, company: { select: { name: true } } },
    });
    const chef = await getChefEmailForIntern(input.internshipId);
    if (intern && chef) {
      void sendAmendmentForVisa({
        chefEmail: chef.email,
        chefName: chef.name,
        companyName: intern.company.name,
        studentName: intern.name,
        typeLabel: AMENDMENT_TYPE_LABELS[input.type] ?? input.type,
        details,
      }).catch(() => undefined);
    }
    // Notification interne : avenant à viser par le Chef de Département.
    const chefUserIds = await getChefUserIdsForIntern(input.internshipId);
    await notifyManyUsers(chefUserIds, {
      type: "CONVENTION",
      title: "Avenant de stage à viser",
      message: `Un avenant (${AMENDMENT_TYPE_LABELS[input.type] ?? input.type}) proposé par ${intern?.company.name ?? "l'entreprise"} pour ${intern?.name ?? "un stagiaire"} attend votre visa pédagogique.`,
      link: "/chef-departement/conventions",
    });
    revalidateAll();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible d'enregistrer l'avenant." };
  }
}

/* ============ AXE 2 — INCIDENTS DE STAGE (Université ↔ Entreprise) ============ */

export type IncidentSeverity = "MEDIUM" | "HIGH";

/**
 * Signale un incident de stage à l'établissement : crée le signalement puis
 * alerte par e-mail la Direction des Stages (ADMIN_SCHOOL de l'université du
 * stagiaire) ET le Chef de Département. Le signataire est le membre connecté.
 */
export async function reportInternshipIncident(
  internshipId: string,
  severity: IncidentSeverity,
  description: string,
): Promise<ActionResult> {
  const guard = await internInCompany(internshipId);
  if (!guard) return { ok: false, error: "Stagiaire hors de votre périmètre." };
  if (severity !== "MEDIUM" && severity !== "HIGH") return { ok: false, error: "Gravité invalide." };
  const text = description.trim();
  if (text.length < 10) return { ok: false, error: "Décrivez l'incident en 10 caractères minimum." };

  const sessionUser = await getSessionUser();
  if (!sessionUser) return { ok: false, error: "Session introuvable — reconnectez-vous." };
  const reportedByName = sessionUser.fullName;

  try {
    const intern = await db.intern.findUnique({
      where: { id: internshipId },
      select: { name: true, universityId: true, company: { select: { name: true } } },
    });
    if (!intern) return { ok: false, error: "Stagiaire introuvable." };

    await db.internshipIncident.create({
      data: {
        internshipId,
        reportedByName,
        severity,
        description: text,
      },
    });

    // Destinataires : ADMIN_SCHOOL de l'université du stagiaire + Chef de Département.
    const admins = intern.universityId
      ? await db.universityMember.findMany({
          where: { role: "ADMIN_SCHOOL", universityId: intern.universityId },
          include: { user: { select: { email: true, fullName: true } } },
          orderBy: { createdAt: "asc" },
        })
      : [];
    const chef = await getChefEmailForIntern(internshipId);
    const recipients = [
      ...admins.map((a) => ({ email: a.user.email, name: a.user.fullName })),
      ...(chef ? [chef] : []),
    ];
    for (const recipient of recipients) {
      void sendInternshipIncidentAlert({
        recipientEmail: recipient.email,
        recipientName: recipient.name,
        companyName: intern.company.name,
        reportedByName,
        studentName: intern.name,
        severity,
        description: text,
      }).catch(() => undefined);
    }
    // Notifications internes : Direction des Stages + Chef de Département.
    const adminUserIds = await getSchoolAdminUserIds(intern.universityId);
    await notifyManyUsers(adminUserIds, {
      type: "INCIDENT",
      title: severity === "HIGH" ? "Incident grave signalé" : "Incident de stage signalé",
      message: `${intern.company.name} a signalé un incident pour ${intern.name} : ${text.slice(0, 180)}`,
      link: "/etablissement/suivi",
    });
    const chefUserIds = await getChefUserIdsForIntern(internshipId);
    await notifyManyUsers(chefUserIds, {
      type: "INCIDENT",
      title: severity === "HIGH" ? "Incident grave signalé" : "Incident de stage signalé",
      message: `${intern.company.name} a signalé un incident pour ${intern.name} : ${text.slice(0, 180)}`,
      link: "/chef-departement/suivi",
    });
    revalidateAll();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible d'enregistrer le signalement d'incident." };
  }
}

/* ==== AXE 3 — ENTREPRISE ↔ MAÎTRE DE MÉMOIRE (huis clos, co-validation…) ==== */

/**
 * Bascule la clause de confidentialité du mémoire (« soutenance à huis clos »).
 * Partagée avec le Maître de Mémoire et visible dans tout le circuit.
 */
export async function setConfidentialThesis(internshipId: string, value: boolean): Promise<ActionResult> {
  const guard = await internInCompany(internshipId);
  if (!guard) return { ok: false, error: "Stagiaire hors de votre périmètre." };
  try {
    await db.intern.update({
      where: { id: internshipId },
      data: { isConfidentialThesis: value },
    });
    revalidateAll();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible de mettre à jour la clause de confidentialité." };
  }
}

/**
 * Co-validation du cahier des charges côté Entreprise (Maître de Stage).
 * Le Maître de Mémoire appose sa propre validation (scopingApprovedBySupervisor).
 */
export async function approveScopingTutor(internshipId: string): Promise<ActionResult> {
  const guard = await internInCompany(internshipId);
  if (!guard) return { ok: false, error: "Stagiaire hors de votre périmètre." };
  try {
    await db.intern.update({
      where: { id: internshipId },
      data: { scopingApprovedByTutor: true },
    });
    revalidateAll();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible de valider le cahier des charges." };
  }
}

/**
 * Bilan mi-parcours partagé Entreprise (Maître de Stage) ↔ Maître de Mémoire.
 * Texte vide = efface le bilan ; sinon 10 caractères minimum.
 */
export async function saveMidtermReviewTutor(internshipId: string, note: string): Promise<ActionResult> {
  const guard = await internInCompany(internshipId);
  if (!guard) return { ok: false, error: "Stagiaire hors de votre périmètre." };
  const text = note.trim();
  if (text.length > 0 && text.length < 10) {
    return { ok: false, error: "Le bilan mi-parcours doit contenir au moins 10 caractères (ou être vide)." };
  }
  if (text.length > 4000) return { ok: false, error: "Le bilan mi-parcours est limité à 4 000 caractères." };
  try {
    await db.intern.update({
      where: { id: internshipId },
      data: { midtermReviewNote: text.length > 0 ? text : null },
    });
    revalidateAll();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible d'enregistrer le bilan mi-parcours." };
  }
}

/* ===== RECRUTEMENT DIRECT — STAGIAIRE HORS CURSUS UNIVERSITAIRE ===== */

export interface DirectInternInput {
  fullName: string;
  email: string;
  phone?: string;
  /** Référence stagiaire (ex. PRO-2026-0142) — générée si absente. */
  matricule?: string;
  title: string;
  department: string;
  tutorId: string;
  startDateISO: string;
  endDateISO: string;
}

export interface DirectInternCredentials {
  fullName: string;
  email: string;
  /** Référence stagiaire servant d'identifiant de connexion. */
  reference: string;
  tempPassword: string;
}

/** Génère une référence stagiaire PRO-AAAA-XXXX (4 caractères alphanumériques sûrs). */
function generateProReference(): string {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 4; i++) suffix += alphabet[randomInt(alphabet.length)];
  return `PRO-${new Date().getFullYear()}-${suffix}`;
}

/** Mot de passe temporaire conforme à la charte (8+ caractères, lettres + chiffres). */
function generateTempPassword(): string {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const bytes = randomBytes(8);
  const suffix = `${alphabet[bytes[0] % alphabet.length]}${alphabet[bytes[1] % alphabet.length]}${String(((bytes[2] << 8) | bytes[3]) % 10000).padStart(4, "0")}`;
  return `StageTrack@${suffix}!`;
}

const PRO_SCHOOL_LABEL = "Stage professionnel (Hors université)";

/**
 * Recrutement direct d'un stagiaire professionnel / perfectionnement / hors
 * cursus universitaire — réservé à l'Admin RH. Crée en une transaction :
 *   1. le compte User (STUDENT, profil complété, avatar SVG de marque) ;
 *   2. le StudentProfile sans université ni département (universityId: null) ;
 *   3. le stage Intern actif (universityId: null → circuit bipartite) ;
 *   4. la Convention BIPARTITE pré-signée par l'entreprise (verificationCode).
 * Un e-mail Gmail de bienvenue transmet les identifiants au stagiaire.
 */
export async function createDirectIntern(input: DirectInternInput): Promise<ActionResult<DirectInternCredentials>> {
  // Assainissement des champs libres (anti-XSS stocké) + normalisation.
  const fullName = sanitizeText(input.fullName, 80);
  const email = sanitizeEmail(input.email);
  const title = sanitizeText(input.title, 120);
  const department = sanitizeText(input.department, 80);

  if (fullName.length < 3) return { ok: false, error: "Le nom complet du stagiaire doit contenir au moins 3 caractères." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "Adresse email personnelle invalide." };
  if (title.length < 3) return { ok: false, error: "L'intitulé du poste / stage doit contenir au moins 3 caractères." };
  if (department.length < 2) return { ok: false, error: "Précisez le service / département interne." };

  const start = new Date(input.startDateISO);
  const end = new Date(input.endDateISO);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return { ok: false, error: "Dates de début et de fin obligatoires." };
  }
  if (end.getTime() <= start.getTime()) {
    return { ok: false, error: "La date de fin doit être postérieure à la date de début." };
  }

  const guard = await requireCompanyScope();
  if (!guard || !guard.isAdmin) {
    return { ok: false, error: "Seul un responsable RH peut ajouter un stagiaire directement." };
  }

  // Tuteur : doit être un membre actif de la société.
  const tutor = await db.teamMember.findFirst({
    where: { id: input.tutorId, companyId: guard.companyId, active: true },
    select: { id: true, name: true },
  });
  if (!tutor) return { ok: false, error: "Veuillez sélectionner un Tuteur / Maître de Stage de l'entreprise." };

  // Référence : normalisée ou générée (PRO-AAAA-XXXX).
  const rawRef = input.matricule?.trim().toUpperCase();
  const reference = rawRef && rawRef.length > 0 ? rawRef : generateProReference();
  if (!/^PRO-[0-9]{4}-[A-Z0-9]{3,8}$/.test(reference)) {
    return { ok: false, error: "Référence stagiaire invalide — format attendu : PRO-2026-XXXX." };
  }

  try {
    // Unicité email (comptes StageTrack) et référence (profils + dossiers stage).
    const userTaken = await db.user.findUnique({ where: { email }, select: { id: true } });
    if (userTaken) return { ok: false, error: "Un compte StageTrack utilise déjà cet email." };
    const refTaken = await db.studentProfile.findUnique({ where: { matricule: reference }, select: { id: true } });
    if (refTaken) return { ok: false, error: "Cette référence stagiaire est déjà utilisée : modifiez-la ou laissez-la se générer automatiquement." };

    const company = await db.company.findUnique({
      where: { id: guard.companyId },
      select: { id: true, name: true },
    });
    if (!company) return { ok: false, error: "Entreprise introuvable." };

    const tempPassword = generateTempPassword();
    const totalWeeks = Math.max(1, Math.min(52, Math.ceil((end.getTime() - start.getTime()) / (7 * 86400000))));
    const academicYear = computeCurrentAcademicYear();

    // Transaction : User → StudentProfile → Intern → Convention bipartite.
    const created = await db.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email,
          passwordHash: await hashPassword(tempPassword),
          fullName,
          role: "STUDENT",
          profileCompleted: true, // créé par le RH : pas d'onboarding académique
          avatarUrl: avatarSvgDataUrl(fullName, "Stagiaire Professionnel"),
        },
        select: { id: true },
      });
      const profile = await tx.studentProfile.create({
        data: {
          userId: user.id,
          matricule: reference,
          universityId: null, // hors cursus universitaire
          departmentId: null,
          schoolName: PRO_SCHOOL_LABEL,
          level: "Stage Professionnel",
          phone: input.phone?.trim() || null,
          skills: [],
        },
        select: { id: true },
      });
      const intern = await tx.intern.create({
        data: {
          companyId: company.id,
          studentId: profile.id,
          universityId: null,
          departmentId: null,
          name: fullName,
          matricule: reference,
          university: PRO_SCHOOL_LABEL,
          email,
          position: title,
          tutorId: tutor.id,
          academicYear,
          startDate: start,
          endDate: end,
          totalWeeks,
          status: "ACTIF",
          onboarding: [
            "Accès aux locaux et badge",
            "Configuration du poste de travail",
            "Réunion de cadrage avec le Maître de Stage",
            "Signature de la convention bipartite",
            "Présentation de l'équipe et des outils",
          ]
            .map((label, i) => `${i + 1}|${label}|[ ]`)
            .join("\n"),
        },
        select: { id: true },
      });
      const count = await tx.convention.count();
      const convention = await tx.convention.create({
        data: {
          companyId: company.id,
          internId: intern.id,
          reference: `CONV-${new Date().getFullYear()}-${String(count + 1).padStart(4, "0")}`,
          studentName: fullName,
          university: PRO_SCHOOL_LABEL,
          position: title,
          status: "EN_ATTENTE", // finalisée dès la signature du stagiaire (circuit bipartite)
          signedCompany: true, // pré-signée par l'entreprise à la création
          signedStudent: false,
          signedUniversity: false,
          pedagogicalApproved: false,
          departmentId: null,
          startDate: start,
          endDate: end,
        },
        select: { id: true, reference: true },
      });
      return { internId: intern.id, conventionRef: convention.reference };
    });

    // E-mail de bienvenue (non bloquant : l'échec SMTP n'annule pas la création).
    void sendDirectInternWelcome({
      internEmail: email,
      internName: fullName,
      companyName: company.name,
      position: title,
      reference,
      tempPassword,
      startDate: start,
      endDate: end,
    }).catch(() => undefined);

    revalidateAll();
    return {
      ok: true,
      data: { fullName, email, reference, tempPassword },
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message.includes("Unique constraint")) {
      return { ok: false, error: "Un compte ou une référence identique existe déjà (email / référence stagiaire)." };
    }
    return { ok: false, error: "Impossible de créer le stagiaire : vérifiez les informations saisies." };
  }
}
