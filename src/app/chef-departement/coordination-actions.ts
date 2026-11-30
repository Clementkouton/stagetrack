"use server";

/**
 * Server Actions de Coordination du Chef de Département — StageTrack.
 * ---------------------------------------------------------------------------
 * Périmètre (Piliers 2 & 3) :
 *  - Notes de service du département (DepartmentAnnouncement) + compte à rebours ;
 *  - Affectations équilibrées des mémorants assistées par IA (Groq) avec repli
 *    déterministe round-robin ;
 *  - Relances « thème non validé » (Gmail → Maître de Mémoire) ;
 *  - Concertation pédagogique privée Chef ↔ Maître de Mémoire
 *    (InternalPedagogicalNote — invisible étudiant & entreprise) ;
 *  - Invitation officielle du Maître de Stage au jury + transmission du PV
 *    à la Direction des Stages (visa institutionnel) ;
 *  - Avenants de stage : visa / rejet (InternshipAmendment) ;
 *  - Demandes de transfert inter-départements (DepartmentTransferRequest).
 *
 * Cloisonnement départemental strict : chaque action recharge le stage ciblé
 * avec `departmentId` du Chef connecté avant toute écriture.
 */
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getEtablissementContext } from "@/lib/etablissement-data";
import { groqChat, buildSystemMessage } from "@/lib/groq";
import { createNotification, getSchoolAdminUserIds, notifyManyUsers } from "@/lib/notifications";
import {
  sendSupervisorReminder,
  sendJuryInvitationToTutor,
  sendAmendmentForSignature,
} from "@/lib/mailer";
import { AMENDMENT_TYPE_LABELS, daysSince } from "@/lib/coordination";

interface ActionResult {
  ok: boolean;
  error?: string;
}

type ActionResultWithData<T> = ActionResult & { data?: T };

/** Garde : session HEAD_OF_DEPARTMENT avec département rattaché. */
async function requireChef(): Promise<
  | { ok: true; departmentId: string; universityId: string; memberName: string; sessionUserId: string }
  | { ok: false; error: string }
> {
  const ctx = await getEtablissementContext();
  if (!ctx) return { ok: false, error: "Session expirée — reconnectez-vous." };
  if (ctx.role !== "HEAD_OF_DEPARTMENT" || !ctx.departmentId) {
    return { ok: false, error: "Accès réservé au Chef de Département." };
  }
  return {
    ok: true,
    departmentId: ctx.departmentId,
    universityId: ctx.universityId,
    memberName: ctx.memberName,
    sessionUserId: ctx.sessionUserId,
  };
}

function revalidateCoordination(): void {
  for (const path of [
    "/chef-departement/affichage",
    "/chef-departement/encadreurs",
    "/chef-departement/etudiants",
    "/chef-departement/soutenances",
    "/chef-departement/evaluations",
    "/chef-departement/historique",
    "/chef-departement/dashboard",
  ]) {
    revalidatePath(path);
  }
}

/** Charge un stage de la filière (scope départemental strict). */
async function loadScopedIntern(internshipId: string, departmentId: string) {
  return db.intern.findFirst({
    where: { id: internshipId, departmentId },
    select: {
      id: true,
      name: true,
      position: true,
      matricule: true,
      thesisTitle: true,
      thesisStatus: true,
      defenseStatus: true,
      defenseDate: true,
      defenseRoom: true,
      tutorInvitedToJury: true,
      pvVisaStatus: true,
      createdAt: true,
      departmentId: true,
      thesisSupervisor: { select: { user: { select: { id: true, fullName: true, email: true } } } },
      tutor: { select: { name: true, email: true, position: true, userId: true } },
      company: { select: { name: true } },
    },
  });
}

/* ============ 1. NOTES DE SERVICE (DepartmentAnnouncement) ============ */

export interface CreateAnnouncementInput {
  title: string;
  content: string;
  deadlineISO: string | null;
  audience: "SUPERVISORS_ONLY" | "ALL_DEPARTMENT";
}

/** Publie une note de service / compte à rebours pour la filière. */
export async function createDepartmentAnnouncement(input: CreateAnnouncementInput): Promise<ActionResult> {
  const chef = await requireChef();
  if (!chef.ok) return { ok: false, error: chef.error };

  const title = input.title.trim();
  const content = input.content.trim();
  if (title.length < 4) return { ok: false, error: "Le titre doit contenir au moins 4 caractères." };
  if (content.length < 10) return { ok: false, error: "Rédigez le contenu de la note (10 caractères minimum)." };
  if (input.audience !== "SUPERVISORS_ONLY" && input.audience !== "ALL_DEPARTMENT") {
    return { ok: false, error: "Audience invalide." };
  }

  let deadline: Date | null = null;
  if (input.deadlineISO && input.deadlineISO.trim() !== "") {
    deadline = new Date(input.deadlineISO);
    if (Number.isNaN(deadline.getTime())) return { ok: false, error: "Date limite invalide." };
  }

  try {
    await db.departmentAnnouncement.create({
      data: {
        departmentId: chef.departmentId,
        authorName: chef.memberName,
        title,
        content,
        deadline,
        targetAudience: input.audience,
      },
    });
    revalidateCoordination();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible de publier la note de service." };
  }
}

/** Supprime une note de service de la filière. */
export async function deleteDepartmentAnnouncement(announcementId: string): Promise<ActionResult> {
  const chef = await requireChef();
  if (!chef.ok) return { ok: false, error: chef.error };

  try {
    const announcement = await db.departmentAnnouncement.findFirst({
      where: { id: announcementId, departmentId: chef.departmentId },
      select: { id: true },
    });
    if (!announcement) return { ok: false, error: "Note de service introuvable dans votre département." };
    await db.departmentAnnouncement.delete({ where: { id: announcement.id } });
    revalidateCoordination();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible de supprimer la note de service." };
  }
}

/* ============ 2. AFFECTATIONS ÉQUILIBRÉES (IA Groq + repli) ============ */

export interface AssignmentSuggestion {
  studentId: string; // Identifiant du stage (Intern) — cible du db.intern.update
  supervisorId: string; // Identifiant du UniversityMember ACADEMIC_SUPERVISOR
  studentName: string;
  supervisorName: string;
  rationale: string;
}

const SUPERVISOR_MAX_WORKLOAD = 6;

/** JSON renvoyé par le modèle — validé avant usage. */
interface RawAssignment {
  studentId?: unknown;
  supervisorId?: unknown;
  rationale?: unknown;
}

/** Suggestions d'affectation équilibrée (IA Groq, repli round-robin). */
export async function suggestBalancedAssignments(): Promise<
  ActionResultWithData<{ suggestions: AssignmentSuggestion[]; usedAi: boolean }>
> {
  const chef = await requireChef();
  if (!chef.ok) return { ok: false, error: chef.error };

  try {
    const [interns, supervisors, department] = await Promise.all([
      db.intern.findMany({
        where: {
          departmentId: chef.departmentId,
          thesisSupervisorId: null,
          status: "ACTIF",
          studentId: { not: null },
        },
        select: {
          id: true,
          name: true,
          matricule: true,
          position: true,
          thesisTitle: true,
          thesisStatus: true,
          student: { select: { specialty: true, level: true } },
        },
        orderBy: { matricule: "asc" },
        take: 40,
      }),
      db.universityMember.findMany({
        where: {
          universityId: chef.universityId,
          role: "ACADEMIC_SUPERVISOR",
          OR: [{ departmentId: chef.departmentId }, { departmentId: null }],
        },
        select: {
          id: true,
          departmentId: true,
          title: true,
          user: { select: { fullName: true } },
          _count: { select: { supervisedInternships: true } },
        },
        orderBy: { createdAt: "asc" },
      }),
      db.department.findUnique({
        where: { id: chef.departmentId },
        select: { code: true, name: true, specialties: true },
      }),
    ]);

    if (interns.length === 0) {
      return { ok: false, error: "Tous les mémorants de votre filière ont déjà un Maître de Mémoire assigné." };
    }
    if (supervisors.length === 0) {
      return { ok: false, error: "Aucun Maître de Mémoire disponible — créez-en un d'abord (onglet Maîtres de Mémoire)." };
    }

    const supervisorNameOf = new Map(supervisors.map((s) => [s.id, s.user.fullName]));
    const validSupervisorIds = new Set(supervisors.map((s) => s.id));
    const validInternIds = new Set(interns.map((i) => i.id));

    const fallback = (): AssignmentSuggestion[] => {
      // Repli déterministe : encadreurs rattachés au département d'abord,
      // puis charge courante croissante (round-robin équilibré).
      const ordered = [...supervisors].sort((a, b) => {
        const aDept = a.departmentId === chef.departmentId ? 0 : 1;
        const bDept = b.departmentId === chef.departmentId ? 0 : 1;
        if (aDept !== bDept) return aDept - bDept;
        return a._count.supervisedInternships - b._count.supervisedInternships;
      });
      const load = new Map(ordered.map((s) => [s.id, s._count.supervisedInternships]));
      return interns.map((intern) => {
        let best = ordered[0];
        for (const s of ordered) {
          if ((load.get(s.id) ?? 0) < (load.get(best.id) ?? 0)) best = s;
        }
        load.set(best.id, (load.get(best.id) ?? 0) + 1);
        return {
          studentId: intern.id,
          supervisorId: best.id,
          studentName: intern.name,
          supervisorName: best.user.fullName,
          rationale: `Répartition équilibrée automatique — charge minimale (${best.user.fullName} : ${load.get(best.id)} mémoire(s) après affectation).`,
        };
      });
    };

    const studentLines = interns.map(
      (i) =>
        `- studentId: "${i.id}" | ${i.name} (${i.matricule}) | spécialité : ${i.student?.specialty ?? "non renseignée"} | niveau : ${i.student?.level ?? "—"} | poste : ${i.position}${i.thesisTitle ? ` | thème envisagé : ${i.thesisTitle}` : ""}`,
    );
    const supervisorLines = supervisors.map(
      (s) =>
        `- supervisorId: "${s.id}" | ${s.user.fullName}${s.title ? ` (${s.title})` : ""} | charge actuelle : ${s._count.supervisedInternships}/${SUPERVISOR_MAX_WORKLOAD} | rattaché au département : ${s.departmentId === chef.departmentId ? "OUI" : "NON (inter-filière)"}`,
    );

    const prompt = [
      `Tu aides le Chef du Département ${department?.code ?? ""} (${department?.name ?? ""}) à affecter ${interns.length} mémorant(s) sans encadreur.`,
      department?.specialties?.length ? `Spécialités officielles du département : ${department.specialties.join(", ")}.` : "",
      "",
      "MÉMORANTS SANS ENCADREUR :",
      ...studentLines,
      "",
      "MAÎTRES DE MÉMOIRE DISPONIBLES :",
      ...supervisorLines,
      "",
      "RÈGLES ABSOLUES :",
      `1. Respecte la spécialité de chaque étudiant (cohérence avec les spécialités du département et, si possible, avec le domaine d'expertise suggéré par le poste ou le thème).`,
      `2. Équilibre les charges : aucun encadreur ne doit dépasser ${SUPERVISOR_MAX_WORKLOAD} mémoires au total (charge actuelle + nouvelles affectations).`,
      "3. Privilégie les encadreurs rattachés au département.",
      "4. Chaque mémorant doit recevoir EXACTEMENT une affectation.",
      "",
      "Réponds EXCLUSIVEMENT avec un JSON valide (aucun texte autour, aucun bloc Markdown) au format exact :",
      '{"assignments":[{"studentId":"<id exact>","supervisorId":"<id exact>","rationale":"<1 phrase en français : cohérence spécialité + équilibrage>"}]}',
    ]
      .filter(Boolean)
      .join("\n");

    let suggestions: AssignmentSuggestion[] = [];
    let usedAi = false;
    try {
      const { content } = await groqChat("complex", [
        { role: "system", content: buildSystemMessage("Coordination pédagogique d'un département universitaire béninois.") },
        { role: "user", content: prompt },
      ]);
      const cleaned = content.replace(/```json/gi, "").replace(/```/g, "").trim();
      const start = cleaned.indexOf("{");
      const end = cleaned.lastIndexOf("}");
      if (start >= 0 && end > start) {
        const parsed: unknown = JSON.parse(cleaned.slice(start, end + 1));
        const rawList =
          parsed !== null && typeof parsed === "object" && Array.isArray((parsed as { assignments?: unknown }).assignments)
            ? ((parsed as { assignments: unknown[] }).assignments)
            : [];
        const seen = new Set<string>();
        for (const raw of rawList) {
          if (raw === null || typeof raw !== "object") continue;
          const candidate = raw as RawAssignment;
          const studentId = typeof candidate.studentId === "string" ? candidate.studentId : "";
          const supervisorId = typeof candidate.supervisorId === "string" ? candidate.supervisorId : "";
          const rationale = typeof candidate.rationale === "string" ? candidate.rationale.trim() : "";
          if (!validInternIds.has(studentId) || !validSupervisorIds.has(supervisorId) || seen.has(studentId)) continue;
          seen.add(studentId);
          suggestions.push({
            studentId,
            supervisorId,
            studentName: interns.find((i) => i.id === studentId)?.name ?? "Étudiant",
            supervisorName: supervisorNameOf.get(supervisorId) ?? "Encadreur",
            rationale: rationale.length >= 5 ? rationale : "Affectation suggérée par l'IA (cohérence de spécialité + équilibrage des charges).",
          });
        }
        if (suggestions.length > 0) usedAi = true;
      }
    } catch {
      // Groq indisponible → repli déterministe ci-dessous.
    }

    // Complète / remplace par le repli round-robin si l'IA n'a rien fourni d'exploitable.
    if (!usedAi) {
      suggestions = fallback();
    } else if (suggestions.length < interns.length) {
      const missing = interns.filter((i) => !suggestions.some((s) => s.studentId === i.id));
      suggestions.push(...fallback().filter((f) => missing.some((m) => m.id === f.studentId)));
    }

    return { ok: true, data: { suggestions, usedAi } };
  } catch {
    return { ok: false, error: "Impossible de calculer les suggestions d'affectation." };
  }
}

export interface ApplyAssignmentInput {
  studentId: string;
  supervisorId: string;
}

/** Applique les affectations suggérées (db.intern.update → thesisSupervisorId). */
export async function applyAssignmentSuggestions(
  assignments: ApplyAssignmentInput[],
): Promise<ActionResultWithData<{ applied: number }>> {
  const chef = await requireChef();
  if (!chef.ok) return { ok: false, error: chef.error };
  if (!Array.isArray(assignments) || assignments.length === 0) {
    return { ok: false, error: "Aucune affectation à appliquer." };
  }
  if (assignments.length > 40) return { ok: false, error: "Trop d'affectations en une seule fois (40 maximum)." };

  try {
    const supervisorIds = assignments.map((a) => a.supervisorId);
    const validSupervisors = await db.universityMember.findMany({
      where: {
        id: { in: supervisorIds },
        universityId: chef.universityId,
        role: "ACADEMIC_SUPERVISOR",
      },
      select: { id: true },
    });
    const validIds = new Set(validSupervisors.map((s) => s.id));

    let applied = 0;
    for (const assignment of assignments) {
      if (!validIds.has(assignment.supervisorId)) continue;
      const updated = await db.intern.updateMany({
        where: {
          id: assignment.studentId,
          departmentId: chef.departmentId,
          thesisSupervisorId: null,
        },
        data: { thesisSupervisorId: assignment.supervisorId },
      });
      applied += updated.count;
    }
    if (applied === 0) return { ok: false, error: "Aucune affectation appliquée — vérifiez la liste (déjà assignés ?)." };

    revalidateCoordination();
    return { ok: true, data: { applied } };
  } catch {
    return { ok: false, error: "Impossible d'appliquer les affectations." };
  }
}

/* ============ 3. RELANCE « THÈME NON VALIDÉ » (Gmail) ============ */

/** Relance le Maître de Mémoire d'un mémorant en retard de thème. */
export async function sendThesisReminder(internshipId: string): Promise<ActionResult> {
  const chef = await requireChef();
  if (!chef.ok) return { ok: false, error: chef.error };

  try {
    const intern = await loadScopedIntern(internshipId, chef.departmentId);
    if (!intern) return { ok: false, error: "Ce dossier n'appartient pas à votre département." };
    if (!intern.thesisSupervisor) {
      return { ok: false, error: "Aucun Maître de Mémoire assigné — affectez d'abord un encadreur." };
    }

    const days = daysSince(intern.createdAt);
    await sendSupervisorReminder({
      supervisorEmail: intern.thesisSupervisor.user.email,
      supervisorName: intern.thesisSupervisor.user.fullName,
      studentName: intern.name,
      thesisTitle: intern.thesisTitle ?? intern.position,
      daysSinceAssignment: days,
      chefName: chef.memberName,
    });
    // Notification interne : rappel « thème non validé » au Maître de Mémoire.
    if (intern.thesisSupervisor.user.id) {
      void createNotification({
        userId: intern.thesisSupervisor.user.id,
        type: "THESE",
        title: "Rappel — thème non validé",
        message: `Le thème du mémoire de ${intern.name} (${intern.thesisTitle ?? intern.position}) est en attente de validation depuis ${days} jours.`,
        link: "/maitre-memoire/memorants",
      }).catch(() => undefined);
    }
    await db.intern.update({
      where: { id: intern.id },
      data: { lastReminderSentAt: new Date() },
    });

    revalidateCoordination();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible d'envoyer la relance." };
  }
}

/* ============ 4. CONCERTATION PÉDAGOGIQUE (notes privées) ============ */

/** Publie une note de concertation privée Chef ↔ Maître de Mémoire. */
export async function addPedagogicalNote(internshipId: string, content: string): Promise<ActionResult> {
  const chef = await requireChef();
  if (!chef.ok) return { ok: false, error: chef.error };
  const text = content.trim();
  if (text.length < 5) return { ok: false, error: "Rédigez la note de concertation (5 caractères minimum)." };
  if (text.length > 4000) return { ok: false, error: "Note trop longue (4000 caractères maximum)." };

  try {
    const intern = await db.intern.findFirst({
      where: { id: internshipId, departmentId: chef.departmentId },
      select: { id: true },
    });
    if (!intern) return { ok: false, error: "Ce dossier n'appartient pas à votre département." };
    await db.internalPedagogicalNote.create({
      data: {
        internshipId: intern.id,
        senderUserId: chef.sessionUserId,
        senderName: chef.memberName,
        senderRoleLabel: "Chef de Département",
        content: text,
      },
    });
    revalidateCoordination();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible d'enregistrer la note de concertation." };
  }
}

/* ============ 5. INVITATION DU MAÎTRE DE STAGE AU JURY ============ */

/** Invite officiellement le Maître de Stage (tuteur entreprise) au jury. */
export async function inviteTutorToJury(internshipId: string): Promise<ActionResult> {
  const chef = await requireChef();
  if (!chef.ok) return { ok: false, error: chef.error };

  try {
    const intern = await loadScopedIntern(internshipId, chef.departmentId);
    if (!intern) return { ok: false, error: "Ce dossier n'appartient pas à votre département." };
    if (!intern.defenseDate) {
      return { ok: false, error: "Programmez d'abord la soutenance (onglet Soutenances & Requêtes)." };
    }
    if (intern.tutorInvitedToJury) {
      return { ok: false, error: "Le Maître de Stage a déjà été invité à ce jury." };
    }
    if (!intern.tutor || !intern.tutor.email) {
      return { ok: false, error: "Aucun Maître de Stage (tuteur entreprise) n'est rattaché à ce stage — invitation impossible." };
    }

    await sendJuryInvitationToTutor({
      tutorEmail: intern.tutor.email,
      tutorName: intern.tutor.name,
      studentName: intern.name,
      thesisTitle: intern.thesisTitle ?? intern.position,
      defenseDate: intern.defenseDate,
      room: intern.defenseRoom ?? "Salle à confirmer",
      supervisorName: intern.thesisSupervisor?.user.fullName ?? "Rapporteur désigné",
    });
    // Notification interne : invitation officielle du Maître de Stage au jury.
    if (intern.tutor.userId) {
      void createNotification({
        userId: intern.tutor.userId,
        type: "SOUTENANCE",
        title: "Invitation au jury de soutenance",
        message: `Vous êtes officiellement invité au jury de soutenance de ${intern.name} (${intern.thesisTitle ?? intern.position}).`,
        link: "/tuteur/dashboard",
      }).catch(() => undefined);
    }
    await db.intern.update({
      where: { id: intern.id },
      data: { tutorInvitedToJury: true },
    });

    revalidateCoordination();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible d'envoyer l'invitation au jury." };
  }
}

/* ============ 6. TRANSMISSION DU PV (visa institutionnel) ============ */

/** Transmet le PV de soutenance à la Direction des Stages (pvVisaStatus → SUBMITTED). */
export async function submitPvForVisa(internshipId: string): Promise<ActionResult> {
  const chef = await requireChef();
  if (!chef.ok) return { ok: false, error: chef.error };

  try {
    const intern = await loadScopedIntern(internshipId, chef.departmentId);
    if (!intern) return { ok: false, error: "Ce dossier n'appartient pas à votre département." };
    if (intern.defenseStatus !== "DEFENDED") {
      return { ok: false, error: "La note finale doit être publiée (soutenance effectuée) avant la transmission du PV." };
    }
    if (intern.pvVisaStatus !== "NONE") {
      return { ok: false, error: "Ce PV a déjà été transmis à la Direction des Stages." };
    }
    await db.intern.update({
      where: { id: intern.id },
      data: { pvVisaStatus: "SUBMITTED" },
    });
    revalidateCoordination();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible de transmettre le PV." };
  }
}

/* ============ 7. AVENANTS DE STAGE (visa / rejet) ============ */

/** Vise (departmentApproved=true + Gmail Direction) ou rejette (suppression) un avenant. */
export async function decideAmendment(amendmentId: string, approved: boolean): Promise<ActionResult> {
  const chef = await requireChef();
  if (!chef.ok) return { ok: false, error: chef.error };

  try {
    const amendment = await db.internshipAmendment.findFirst({
      where: { id: amendmentId, internship: { departmentId: chef.departmentId } },
      include: {
        internship: {
          select: {
            id: true,
            name: true,
            position: true,
            company: { select: { name: true } },
          },
        },
        newTutor: { select: { name: true } },
      },
    });
    if (!amendment) return { ok: false, error: "Avenant introuvable dans votre département." };
    if (amendment.departmentApproved) {
      return { ok: false, error: "Cet avenant a déjà été visé par votre département." };
    }

    if (!approved) {
      await db.internshipAmendment.delete({ where: { id: amendment.id } });
      revalidateCoordination();
      return { ok: true };
    }

    await db.internshipAmendment.update({
      where: { id: amendment.id },
      data: { departmentApproved: true },
    });

    // Notification Gmail : signature finale attendue de la Direction des Stages.
    const admin = await db.universityMember.findFirst({
      where: { universityId: chef.universityId, role: "ADMIN_SCHOOL" },
      include: { user: { select: { email: true, fullName: true } } },
      orderBy: { createdAt: "asc" },
    });
    if (admin) {
      const typeLabel = AMENDMENT_TYPE_LABELS[amendment.type] ?? amendment.type;
      void sendAmendmentForSignature({
        adminEmail: admin.user.email,
        adminName: admin.user.fullName,
        studentName: amendment.internship.name,
        companyName: amendment.internship.company.name,
        typeLabel,
        chefName: chef.memberName,
      }).catch(() => undefined);
    }
    // Notification interne : signature finale de l'avenant attendue (Direction).
    await notifyManyUsers(await getSchoolAdminUserIds(chef.universityId), {
      type: "CONVENTION",
      title: "Avenant à signer",
      message: `Avenant visé par le Chef de Département pour ${amendment.internship.name} (${amendment.internship.company.name}) — signature Direction des Stages attendue.`,
      link: "/etablissement/conventions",
    });

    revalidateCoordination();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible de traiter l'avenant." };
  }
}

/* ============ 8. TRANSFERT INTER-DÉPARTEMENTS ============ */

/** Demande le transfert d'un étudiant de la filière vers un autre département de la même université. */
export async function requestTransfer(studentId: string, toDepartmentId: string, reason: string): Promise<ActionResult> {
  const chef = await requireChef();
  if (!chef.ok) return { ok: false, error: chef.error };
  const text = reason.trim();
  if (text.length < 15) {
    return { ok: false, error: "Justifiez la demande de transfert (15 caractères minimum)." };
  }
  if (studentId === toDepartmentId || !toDepartmentId) {
    return { ok: false, error: "Sélectionnez le département cible." };
  }

  try {
    const student = await db.studentProfile.findFirst({
      where: { id: studentId, departmentId: chef.departmentId },
      select: { id: true, user: { select: { fullName: true } } },
    });
    if (!student) {
      return { ok: false, error: "Cet étudiant n'appartient pas à votre département." };
    }
    const target = await db.department.findFirst({
      where: { id: toDepartmentId, universityId: chef.universityId },
      select: { id: true, code: true },
    });
    if (!target) {
      return { ok: false, error: "Le département cible est introuvable dans votre université." };
    }
    if (target.id === chef.departmentId) {
      return { ok: false, error: "Le département cible est déjà celui de l'étudiant." };
    }

    // Évite les demandes en doublon pour le même étudiant et la même cible.
    const existing = await db.departmentTransferRequest.findFirst({
      where: {
        studentId: student.id,
        fromDepartmentId: chef.departmentId,
        toDepartmentId: target.id,
        status: "PENDING",
      },
      select: { id: true },
    });
    if (existing) {
      return { ok: false, error: "Une demande de transfert identique est déjà en attente d'arbitrage." };
    }

    await db.departmentTransferRequest.create({
      data: {
        studentId: student.id,
        fromDepartmentId: chef.departmentId,
        toDepartmentId: target.id,
        reason: text,
        status: "PENDING",
      },
    });

    revalidateCoordination();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible de créer la demande de transfert." };
  }
}
