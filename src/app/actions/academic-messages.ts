"use server";

/**
 * Server Actions de l'Espace Privé d'Encadrement du Mémoire — canal
 * `ACADEMIC_PRIVATE` (Étudiant ↔ Maître de Mémoire UNIQUEMENT).
 * -------------------------------------------------------------
 * CLOISONNEMENT STRICT :
 *  - tout appelant de rôle `COMPANY` (Tuteur / Maître de Stage, Admin RH) est
 *    rejeté immédiatement avec l'erreur « Accès réservé à l'encadrement
 *    académique » — même s'il est acteur du stage en question ;
 *  - seuls le stagiaire du stage (StudentProfile) et le Maître de Mémoire
 *    assigné (thesisSupervisorId) peuvent lire ou écrire dans ce fil ;
 *  - l'Admin RH et l'administration scolaire n'ont aucun accès (confidentialité
 *    pédagogique de bout en bout).
 */
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { createNotification } from "@/lib/notifications";

export interface AcademicMessageRow {
  id: string;
  senderUserId: string;
  senderName: string;
  senderRoleLabel: string;
  content: string;
  attachmentUrl: string | null;
  createdAtISO: string;
}

export interface AcademicThreadPayload {
  ok: boolean;
  error?: string;
  internshipId?: string;
  stageLabel?: string;
  messages?: AcademicMessageRow[];
  currentUserId?: string;
}

/** Étiquettes d'expéditeur du canal privé. */
const ROLE_STUDENT = "Étudiant";
const ROLE_SUPERVISOR = "Maître de Mémoire";

interface PrivateActor {
  userId: string;
  fullName: string;
  roleLabel: string;
  isStudent: boolean;
  isSupervisor: boolean;
}

/**
 * Vérifie que l'appelant est l'étudiant du stage OU le Maître de Mémoire
 * assigné. Rejette explicitement COMPANY avec le message officiel.
 */
async function requirePrivateActor(
  internshipId: string,
): Promise<{ ok: true; intern: PrivateActorSuccess; actor: PrivateActor } | { ok: false; error: string }> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Non authentifié." };

  // Cloisonnement n° 1 — aucun compte entreprise, même acteur du stage.
  if (user.role === "COMPANY") {
    return { ok: false, error: "Accès réservé à l'encadrement académique." };
  }

  const intern = await db.intern.findUnique({
    where: { id: internshipId },
    select: {
      id: true,
      position: true,
      company: { select: { name: true } },
      studentId: true,
      thesisSupervisorId: true,
      student: { select: { user: { select: { id: true, fullName: true } } } },
    },
  });
  if (!intern) return { ok: false, error: "Stage introuvable." };

  const isStudent = intern.student?.user.id === user.id;
  const isSupervisor = intern.thesisSupervisorId !== null && user.universityMember?.id === intern.thesisSupervisorId;
  if (!isStudent && !isSupervisor) {
    return { ok: false, error: "Accès réservé à l'encadrement académique." };
  }

  return {
    ok: true,
    intern: { id: intern.id, position: intern.position, companyName: intern.company.name },
    actor: {
      userId: user.id,
      fullName: user.fullName,
      roleLabel: isStudent ? ROLE_STUDENT : ROLE_SUPERVISOR,
      isStudent,
      isSupervisor,
    },
  };
}

interface PrivateActorSuccess {
  id: string;
  position: string;
  companyName: string;
}

/** Charge le fil privé de l'étudiant connecté (son stage actif ou le plus récent). */
export async function loadPrivateThread(): Promise<AcademicThreadPayload> {
  try {
    const user = await getSessionUser();
    if (!user) return { ok: false, error: "Non authentifié." };
    if (user.role === "COMPANY") return { ok: false, error: "Accès réservé à l'encadrement académique." };

    const studentProfileId = user.studentProfile?.id;
    const supervisorMemberId = user.universityMember?.id;
    const intern = await db.intern.findFirst({
      where: studentProfileId
        ? { studentId: studentProfileId }
        : supervisorMemberId
          ? { thesisSupervisorId: supervisorMemberId }
          : { id: "__none__" },
      orderBy: [{ status: "asc" }, { startDate: "desc" }],
      select: { id: true, position: true, company: { select: { name: true } } },
    });
    if (!intern) return { ok: false, error: "Aucun stage d'encadrement rattaché à votre profil." };

    return loadPrivateThreadFor(intern.id);
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Erreur de base de données" };
  }
}

/** Charge le fil privé d'un stage précis (étudiant ou maître de mémoire). */
export async function loadPrivateThreadFor(internshipId: string): Promise<AcademicThreadPayload> {
  try {
    const guard = await requirePrivateActor(internshipId);
    if (!guard.ok) return { ok: false, error: guard.error };

    const messages = await db.stageMessage.findMany({
      where: { internshipId, channel: "ACADEMIC_PRIVATE" },
      orderBy: { createdAt: "asc" },
      take: 200,
    });

    return {
      ok: true,
      internshipId,
      stageLabel: `${guard.intern.position} — ${guard.intern.companyName}`,
      currentUserId: guard.actor.userId,
      messages: messages.map((m) => ({
        id: m.id,
        senderUserId: m.senderUserId,
        senderName: m.senderName,
        senderRoleLabel: m.senderRoleLabel,
        content: m.content,
        attachmentUrl: m.attachmentUrl,
        createdAtISO: m.createdAt.toISOString(),
      })),
    };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Erreur de base de données" };
  }
}

/** Envoie un message dans le fil privé (PDF joint optionnel via /api/upload). */
export async function sendPrivateMessage(
  internshipId: string,
  content: string,
  attachmentUrl?: string,
): Promise<{ ok: boolean; error?: string }> {
  const trimmed = content.trim();
  if (!trimmed && !attachmentUrl) return { ok: false, error: "Le message est vide." };
  if (trimmed.length > 4000) return { ok: false, error: "Message trop long (4000 caractères maximum)." };
  if (attachmentUrl && !/^(https?:\/\/|data:application\/pdf|data:image\/)/.test(attachmentUrl.trim())) {
    return { ok: false, error: "Pièce jointe invalide — téléversez un fichier." };
  }

  try {
    const guard = await requirePrivateActor(internshipId);
    if (!guard.ok) return { ok: false, error: guard.error };

    await db.stageMessage.create({
      data: {
        internshipId,
        channel: "ACADEMIC_PRIVATE",
        senderUserId: guard.actor.userId,
        senderName: guard.actor.fullName,
        senderRoleLabel: guard.actor.roleLabel,
        content: trimmed || "📎 Pièce jointe partagée.",
        attachmentUrl: attachmentUrl?.trim() || null,
      },
    });

    for (const path of ["/etudiant/mon-stage", "/maitre-memoire/messagerie", "/maitre-memoire/memorants"]) {
      revalidatePath(path);
    }

    // Notification interne : le destinataire du fil privé est alerté.
    const threadIntern = await db.intern.findUnique({
      where: { id: internshipId },
      select: {
        student: { select: { user: { select: { id: true } } } },
        thesisSupervisor: { select: { userId: true } },
      },
    });
    const preview = (trimmed || "Pièce jointe partagée.").slice(0, 140);
    const isStudentSender = guard.actor.roleLabel === "Étudiant";
    if (isStudentSender && threadIntern?.thesisSupervisor?.userId) {
      void createNotification({
        userId: threadIntern.thesisSupervisor.userId,
        type: "MESSAGE",
        title: "Message privé — encadrement du mémoire",
        message: `${guard.actor.fullName} : ${preview}`,
        link: "/maitre-memoire/messagerie",
      }).catch(() => undefined);
    }
    if (!isStudentSender && threadIntern?.student?.user.id) {
      void createNotification({
        userId: threadIntern.student.user.id,
        type: "MESSAGE",
        title: "Message privé — encadrement du mémoire",
        message: `${guard.actor.fullName} : ${preview}`,
        link: "/etudiant/mon-stage",
      }).catch(() => undefined);
    }
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Envoi impossible." };
  }
}
