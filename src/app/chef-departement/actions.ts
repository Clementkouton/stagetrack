"use server";

/**
 * Server Actions du Chef de Département — Circuit officiel de dépôt final,
 * requêtes administratives & soutenances.
 * ---------------------------------------------------------------------------
 * Cloisonnement départemental strict : seuls les stages rattachés au
 * `departmentId` du Chef connecté sont manipulables, et seules les requêtes
 * `DepartmentRequest` de sa filière sont traitables.
 */
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getEtablissementContext } from "@/lib/etablissement-data";
import { createNotification } from "@/lib/notifications";
import { logActivity } from "@/lib/activity-logger";
import {
  sendDefenseConvocation,
  sendDefenseGradePublished,
  sendDepartmentRequestReply,
} from "@/lib/mailer";

interface ActionResult {
  ok: boolean;
  error?: string;
}

/** Garde : session HEAD_OF_DEPARTMENT avec département rattaché. */
async function requireChef(): Promise<
  { ok: true; departmentId: string; memberName: string } | { ok: false; error: string }
> {
  const ctx = await getEtablissementContext();
  if (!ctx) return { ok: false, error: "Session expirée — reconnectez-vous." };
  if (ctx.role !== "HEAD_OF_DEPARTMENT" || !ctx.departmentId) {
    return { ok: false, error: "Accès réservé au Chef de Département." };
  }
  return { ok: true, departmentId: ctx.departmentId, memberName: ctx.memberName };
}

/** Calcule la mention officielle à partir de la note /20 (usage interne). */
function computeMention(grade: number): string {
  if (grade >= 16) return "Très Bien";
  if (grade >= 14) return "Bien";
  if (grade >= 12) return "Assez Bien";
  if (grade >= 10) return "Passable";
  return "Insuffisant";
}

/** Charge un stage de la filière avec les champs utiles au circuit soutenance. */
async function loadScopedIntern(internshipId: string, departmentId: string) {
  return db.intern.findFirst({
    where: { id: internshipId, departmentId },
    select: {
      id: true,
      name: true,
      position: true,
      thesisTitle: true,
      defenseStatus: true,
      finalReportUrl: true,
      departmentId: true,
      thesisSupervisorId: true,
      thesisSupervisor: { select: { user: { select: { id: true, fullName: true, email: true } } } },
      student: { select: { user: { select: { id: true, email: true, fullName: true } } } },
      company: { select: { name: true } },
    },
  });
}

function revalidateSoutenances(): void {
  for (const path of [
    "/chef-departement/soutenances",
    "/chef-departement/dashboard",
    "/chef-departement/evaluations",
    "/etudiant/documents",
    "/etudiant",
  ]) {
    revalidatePath(path);
  }
}

/* ============ 1. CONTRÔLE DE RECEVABILITÉ DU DOSSIER ============ */

/** Valide le dossier déposé (DefenseStatus → VALIDATED_FOR_JURY). */
export async function validateDefenseDossier(internshipId: string): Promise<ActionResult> {
  const chef = await requireChef();
  if (!chef.ok) return { ok: false, error: chef.error };

  try {
    const intern = await loadScopedIntern(internshipId, chef.departmentId);
    if (!intern) return { ok: false, error: "Ce dépôt n'appartient pas à votre département." };
    if (!intern.finalReportUrl) return { ok: false, error: "Aucun rapport final déposé pour ce dossier." };
    if (intern.defenseStatus === "DEFENDED") {
      return { ok: false, error: "Soutenance déjà effectuée — note finale publiée." };
    }
    if (intern.defenseStatus === "SCHEDULED") {
      return { ok: false, error: "Soutenance déjà programmée — annulez la re-programmation via la même modale." };
    }
    await db.intern.update({
      where: { id: internshipId },
      data: { defenseStatus: "VALIDATED_FOR_JURY", departmentRemark: null },
    });
    // Journal d'activité partagé (console admin stagetrack-admin) — validation pédagogique du dossier.
    void logActivity({
      category: "HEAD_OF_DEPT",
      actorUserId: null,
      actorName: chef.memberName,
      action: "DEFENSE_DOSSIER_VALIDATED",
      description: `Dossier de soutenance validé par ${chef.memberName} (Chef de Département) — stage ${intern.name} (${intern.position}) prêt pour la programmation.`,
      targetType: "Intern",
      targetId: internshipId,
    });
    revalidateSoutenances();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible de valider le dossier." };
  }
}

/** Signale une pièce manquante / correction (DefenseStatus → MISSING_DOCS + motif). */
export async function markDefenseMissingDocs(internshipId: string, remark: string): Promise<ActionResult> {
  const chef = await requireChef();
  if (!chef.ok) return { ok: false, error: chef.error };
  const text = remark.trim();
  if (text.length < 10) return { ok: false, error: "Décrivez la pièce manquante ou la correction attendue (10 caractères minimum)." };

  try {
    const intern = await loadScopedIntern(internshipId, chef.departmentId);
    if (!intern) return { ok: false, error: "Ce dépôt n'appartient pas à votre département." };
    if (!intern.finalReportUrl) return { ok: false, error: "Aucun rapport final déposé pour ce dossier." };
    if (intern.defenseStatus === "DEFENDED" || intern.defenseStatus === "SCHEDULED") {
      return { ok: false, error: "Le dossier est déjà au stade soutenance — signalement impossible." };
    }
    await db.intern.update({
      where: { id: internshipId },
      data: { defenseStatus: "MISSING_DOCS", departmentRemark: text },
    });
    revalidateSoutenances();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible d'enregistrer le signalement." };
  }
}

/* ============ 2. PROGRAMMATION DE LA SOUTENANCE (convocation Gmail) ============ */

export interface ScheduleDefenseInput {
  internshipId: string;
  defenseDateISO: string;
  defenseRoom: string;
  juryPresident: string;
  juryExaminer: string;
}

/**
 * Programme la soutenance : le Maître de Mémoire est automatiquement inscrit
 * comme Rapporteur du jury. Convocation Gmail envoyée à l'étudiant et au
 * Maître de Mémoire.
 */
export async function scheduleDefense(input: ScheduleDefenseInput): Promise<ActionResult> {
  const chef = await requireChef();
  if (!chef.ok) return { ok: false, error: chef.error };

  const defenseDate = new Date(input.defenseDateISO);
  if (Number.isNaN(defenseDate.getTime())) return { ok: false, error: "Date et heure invalides." };
  if (defenseDate.getTime() < Date.now() - 60_000) {
    return { ok: false, error: "La soutenance doit être programmée dans le futur." };
  }
  const room = input.defenseRoom.trim();
  const president = input.juryPresident.trim();
  const examiner = input.juryExaminer.trim();
  if (room.length < 2) return { ok: false, error: "Renseignez la salle (ou le lien visio)." };
  if (president.length < 4) return { ok: false, error: "Renseignez le Président du jury." };
  if (examiner.length < 4) return { ok: false, error: "Renseignez l'Examinateur." };

  try {
    const intern = await loadScopedIntern(input.internshipId, chef.departmentId);
    if (!intern) return { ok: false, error: "Ce dossier n'appartient pas à votre département." };
    if (!intern.thesisSupervisor) {
      return { ok: false, error: "Aucun Maître de Mémoire assigné — il doit être inscrit comme Rapporteur." };
    }
    if (intern.defenseStatus !== "VALIDATED_FOR_JURY" && intern.defenseStatus !== "SCHEDULED") {
      return { ok: false, error: "Validez d'abord la recevabilité du dossier (dossier complet)." };
    }

    const supervisorName = intern.thesisSupervisor.user.fullName;
    await db.intern.update({
      where: { id: input.internshipId },
      data: {
        defenseStatus: "SCHEDULED",
        defenseDate,
        defenseRoom: room,
        juryPresident: president,
        juryExaminer: examiner,
        departmentRemark: null,
      },
    });
    // Journal d'activité partagé — programmation de la soutenance.
    void logActivity({
      category: "HEAD_OF_DEPT",
      actorUserId: null,
      actorName: chef.memberName,
      action: "DEFENSE_SCHEDULED",
      description: `Soutenance programmée par ${chef.memberName} (Chef de Département) pour ${intern.name} : ${defenseDate.toLocaleString("fr-FR")}, salle ${room}, jury : ${president} (Président) / ${examiner} (Examinateur) / ${supervisorName} (Rapporteur).`,
      targetType: "Intern",
      targetId: input.internshipId,
    });

    const thesisTitle = intern.thesisTitle ?? intern.position;
    if (intern.student) {
      void sendDefenseConvocation({
        recipientEmail: intern.student.user.email,
        recipientName: intern.student.user.fullName,
        recipientIsStudent: true,
        studentName: intern.student.user.fullName,
        thesisTitle,
        defenseDate,
        room,
        juryPresident: president,
        juryExaminer: examiner,
        supervisorName,
      }).catch(() => undefined);
    }
    void sendDefenseConvocation({
      recipientEmail: intern.thesisSupervisor.user.email,
      recipientName: supervisorName,
      recipientIsStudent: false,
      studentName: intern.name,
      thesisTitle,
      defenseDate,
      room,
      juryPresident: president,
      juryExaminer: examiner,
      supervisorName,
    }).catch(() => undefined);

    // Notifications internes : soutenance programmée → étudiant + Rapporteur.
    if (intern.student?.user.id) {
      void createNotification({
        userId: intern.student.user.id,
        type: "SOUTENANCE",
        title: "Soutenance programmée",
        message: `Votre soutenance « ${thesisTitle} » est programmée le ${defenseDate.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })} — salle ${room}.`,
        link: "/etudiant/mon-stage",
      }).catch(() => undefined);
    }
    if (intern.thesisSupervisor.user.id) {
      void createNotification({
        userId: intern.thesisSupervisor.user.id,
        type: "SOUTENANCE",
        title: "Soutenance programmée",
        message: `La soutenance de ${intern.name} (« ${thesisTitle} ») est programmée le ${defenseDate.toLocaleDateString("fr-FR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })} — vous êtes Rapporteur.`,
        link: "/maitre-memoire/suivi",
      }).catch(() => undefined);
    }

    revalidateSoutenances();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible de programmer la soutenance." };
  }
}

/* ============ 3. PUBLICATION DE LA NOTE FINALE (mention automatique) ============ */

export interface PublishGradeInput {
  internshipId: string;
  grade: number;
}

/** Publie la note finale /20 avec mention automatique + notification Gmail. */
export async function publishDefenseGrade(input: PublishGradeInput): Promise<ActionResult> {
  const chef = await requireChef();
  if (!chef.ok) return { ok: false, error: chef.error };
  const { grade } = input;
  if (!Number.isFinite(grade) || grade < 0 || grade > 20) {
    return { ok: false, error: "La note doit être comprise entre 0 et 20." };
  }

  try {
    const intern = await loadScopedIntern(input.internshipId, chef.departmentId);
    if (!intern) return { ok: false, error: "Ce dossier n'appartient pas à votre département." };
    if (intern.defenseStatus !== "SCHEDULED" && intern.defenseStatus !== "DEFENDED") {
      return { ok: false, error: "Programmez d'abord la soutenance avant de publier la note." };
    }
    const mention = computeMention(grade);
    await db.intern.update({
      where: { id: input.internshipId },
      data: { defenseStatus: "DEFENDED", finalDefenseGrade: grade, finalMention: mention },
    });
    if (intern.student) {
      void sendDefenseGradePublished({
        studentEmail: intern.student.user.email,
        studentName: intern.student.user.fullName,
        thesisTitle: intern.thesisTitle ?? intern.position,
        grade,
        mention,
      }).catch(() => undefined);
    }
    // Notifications internes : note finale publiée → étudiant + Rapporteur.
    if (intern.student?.user.id) {
      void createNotification({
        userId: intern.student.user.id,
        type: "SOUTENANCE",
        title: "Note finale publiée",
        message: `Votre note de soutenance est publiée : ${grade}/20 — mention ${mention}. Félicitations !`,
        link: "/etudiant/historique",
      }).catch(() => undefined);
    }
    if (intern.thesisSupervisor?.user.id) {
      void createNotification({
        userId: intern.thesisSupervisor.user.id,
        type: "SOUTENANCE",
        title: "Note finale publiée",
        message: `La note finale de ${intern.name} a été publiée par le Chef de Département : ${grade}/20 (${mention}).`,
        link: "/maitre-memoire/evaluations",
      }).catch(() => undefined);
    }
    revalidateSoutenances();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible de publier la note finale." };
  }
}

/* ============ 4. REQUÊTES ÉTUDIANTES (réponse officielle + Gmail) ============ */

export interface ReplyDepartmentRequestInput {
  requestId: string;
  approved: boolean;
  adminReply: string;
}

/** Approuve ou rejette une requête officielle d'un étudiant de la filière. */
export async function replyDepartmentRequest(input: ReplyDepartmentRequestInput): Promise<ActionResult> {
  const chef = await requireChef();
  if (!chef.ok) return { ok: false, error: chef.error };
  const reply = input.adminReply.trim();
  if (reply.length < 10) return { ok: false, error: "Rédigez la réponse officielle (10 caractères minimum)." };

  try {
    const request = await db.departmentRequest.findFirst({
      where: { id: input.requestId, departmentId: chef.departmentId },
      include: {
        student: { select: { userId: true, user: { select: { email: true, fullName: true } } } },
        department: { select: { code: true } },
      },
    });
    if (!request) return { ok: false, error: "Requête introuvable dans votre département." };
    if (request.status !== "PENDING") {
      return { ok: false, error: "Cette requête a déjà été traitée." };
    }

    await db.departmentRequest.update({
      where: { id: request.id },
      data: { status: input.approved ? "APPROVED" : "REJECTED", adminReply: reply },
    });
    void sendDepartmentRequestReply({
      studentEmail: request.student.user.email,
      studentName: request.student.user.fullName,
      subject: request.subject,
      approved: input.approved,
      reply,
    }).catch(() => undefined);
    // Notification interne : réponse officielle à la requête étudiante.
    if (request.student.userId) {
      void createNotification({
        userId: request.student.userId,
        type: "DEMANDE",
        title: input.approved ? "Requête approuvée" : "Requête traitée",
        message: `Votre requête « ${request.subject} » a été traitée par le Chef de Département : ${reply.slice(0, 140)}`,
        link: "/etudiant/documents",
      }).catch(() => undefined);
    }

    revalidateSoutenances();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible de répondre à la requête." };
  }
}
