"use server";

/**
 * Server Actions de la Messagerie Tripartite StageTrack.
 * -------------------------------------------------------
 * Fil de discussion par stage (Internship) réunissant l'Étudiant, son
 * Tuteur / Maître de Stage (entreprise) et son Maître de Mémoire
 * (université). Modèle `StageMessage` (schema.prisma).
 *
 * CLOISONNEMENT STRICT — ce module est dédié au canal `TRIPARTITE` :
 * toutes les requêtes filtrent obligatoirement
 * `where: { internshipId, channel: "TRIPARTITE" }`. Le canal confidentiel
 * `ACADEMIC_PRIVATE` (Étudiant ↔ Maître de Mémoire) est géré exclusivement
 * par `academic-messages.ts` — inaccessible au rôle COMPANY.
 */
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { stripDangerousHtml } from "@/lib/sanitize";
import { getSessionUser } from "@/lib/session";
import { createNotification } from "@/lib/notifications";

export interface StageMessageRow {
  id: string;
  senderUserId: string;
  senderName: string;
  senderRoleLabel: string;
  content: string;
  attachmentUrl: string | null;
  createdAtISO: string;
}

export interface StageThreadPayload {
  ok: boolean;
  error?: string;
  internshipId?: string;
  stageLabel?: string;
  messages?: StageMessageRow[];
  /** Identifiant de l'utilisateur courant (bulles alignées à droite). */
  currentUserId?: string;
}

/** Résout le stage du membre connecté selon son rôle (1 stage par profil). */
async function resolveInternshipForSession(): Promise<{
  internshipId: string;
  stageLabel: string;
  userId: string;
  name: string;
  roleLabel: string;
} | null> {
  const user = await getSessionUser();
  if (!user) return null;

  if (user.role === "STUDENT") {
    const intern = await db.intern.findFirst({
      where: { studentId: user.studentProfile?.id ?? "__none__" },
      orderBy: [{ status: "asc" }, { startDate: "desc" }],
      select: { id: true, position: true, company: { select: { name: true } } },
    });
    if (!intern) return null;
    return {
      internshipId: intern.id,
      stageLabel: `${intern.position} — ${intern.company.name}`,
      userId: user.id,
      name: user.fullName,
      roleLabel: "Étudiant",
    };
  }

  if (user.role === "COMPANY" && user.teamMember) {
    const intern = await db.intern.findFirst({
      where: user.teamMember.role === "ADMIN_RH"
        ? { companyId: user.teamMember.companyId }
        : { companyId: user.teamMember.companyId, tutorId: user.teamMember.id },
      orderBy: [{ status: "asc" }, { startDate: "desc" }],
      select: { id: true, position: true, student: { select: { user: { select: { fullName: true } } } } },
    });
    if (!intern) return null;
    return {
      internshipId: intern.id,
      stageLabel: `${intern.position} — ${intern.student?.user.fullName ?? "Stagiaire"}`,
      userId: user.id,
      name: user.fullName,
      roleLabel: "Tuteur / Maître de Stage",
    };
  }

  if (user.role === "UNIVERSITY" && user.universityMember) {
    const intern = await db.intern.findFirst({
      where: { thesisSupervisorId: user.universityMember.id },
      orderBy: [{ status: "asc" }, { startDate: "desc" }],
      select: { id: true, position: true, student: { select: { user: { select: { fullName: true } } } } },
    });
    if (!intern) return null;
    return {
      internshipId: intern.id,
      stageLabel: `${intern.position} — ${intern.student?.user.fullName ?? "Mémorant"}`,
      userId: user.id,
      name: user.fullName,
      roleLabel: "Maître de Mémoire",
    };
  }

  return null;
}

/** Charge le fil tripartite du stage de l'utilisateur connecté. */
export async function loadStageThread(): Promise<StageThreadPayload> {
  try {
    const actor = await resolveInternshipForSession();
    if (!actor) return { ok: false, error: "Aucun stage rattaché à votre profil pour l'instant." };

    const messages = await db.stageMessage.findMany({
      where: { internshipId: actor.internshipId, channel: "TRIPARTITE" },
      orderBy: { createdAt: "asc" },
      take: 200,
    });

    return {
      ok: true,
      internshipId: actor.internshipId,
      stageLabel: actor.stageLabel,
      currentUserId: actor.userId,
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

/**
 * Charge le fil tripartite d'un stage précis (tuteur ou maître de mémoire :
 * multi-stagiaires). Le fil ACADEMIC_PRIVATE n'est PAS exposé ici.
 */
export async function loadStageThreadFor(internshipId: string): Promise<StageThreadPayload> {
  try {
    const user = await getSessionUser();
    if (!user) return { ok: false, error: "Non authentifié." };

    const intern = await db.intern.findUnique({
      where: { id: internshipId },
      select: {
        id: true,
        position: true,
        studentId: true,
        companyId: true,
        universityId: true,
        tutorId: true,
        thesisSupervisorId: true,
        student: { select: { user: { select: { id: true, fullName: true } } } },
      },
    });
    if (!intern) return { ok: false, error: "Stage introuvable." };

    // Les 3 acteurs du stage + Admin RH de l'entreprise + direction du département.
    const isStudent = user.studentProfile?.id === intern.studentId;
    const isTutor = user.teamMember?.id === intern.tutorId;
    const isSupervisor = user.universityMember?.id === intern.thesisSupervisorId;
    const isCompanyAdmin =
      user.teamMember?.companyId === intern.companyId && user.teamMember?.role === "ADMIN_RH";
    const isSchoolAdmin =
      user.universityMember?.universityId === intern.universityId &&
      user.universityMember?.role !== "ACADEMIC_SUPERVISOR";
    if (!isStudent && !isTutor && !isSupervisor && !isCompanyAdmin && !isSchoolAdmin) {
      return { ok: false, error: "Accès refusé à cette messagerie." };
    }

    const messages = await db.stageMessage.findMany({
      where: { internshipId, channel: "TRIPARTITE" },
      orderBy: { createdAt: "asc" },
      take: 200,
    });

    return {
      ok: true,
      internshipId,
      stageLabel: `${intern.position} — ${intern.student?.user.fullName ?? "Stagiaire"}`,
      currentUserId: user.id,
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

/** Envoie un message dans le fil tripartite d'un stage (les 3 acteurs uniquement). */
export async function sendStageMessage(
  internshipId: string,
  content: string,
): Promise<{ ok: boolean; error?: string }> {
  // Assainissement anti-XSS stocké : neutralise <script>, onerror=, javascript:…
  const cleaned = stripDangerousHtml(content).slice(0, 4000);
  if (!cleaned) return { ok: false, error: "Le message est vide." };

  try {
    const user = await getSessionUser();
    if (!user) return { ok: false, error: "Non authentifié." };

    const intern = await db.intern.findUnique({
      where: { id: internshipId },
      select: {
        studentId: true,
        companyId: true,
        tutorId: true,
        thesisSupervisorId: true,
        student: { select: { user: { select: { id: true } } } },
        tutor: { select: { userId: true } },
        thesisSupervisor: { select: { userId: true } },
      },
    });
    if (!intern) return { ok: false, error: "Stage introuvable." };

    const isStudent = intern.student?.user.id === user.id;
    const isTutor = user.teamMember?.id === intern.tutorId && user.teamMember?.companyId === intern.companyId;
    const isSupervisor = user.universityMember?.id === intern.thesisSupervisorId;
    if (!isStudent && !isTutor && !isSupervisor) {
      return { ok: false, error: "Seuls l'étudiant, le tuteur et le maître de mémoire échangent sur ce fil." };
    }

    const roleLabel = isStudent ? "Étudiant" : isTutor ? "Tuteur / Maître de Stage" : "Maître de Mémoire";

    await db.stageMessage.create({
      data: {
        internshipId,
        channel: "TRIPARTITE",
        senderUserId: user.id,
        senderName: user.fullName,
        senderRoleLabel: roleLabel,
        content: cleaned,
      },
    });

    // Rafraîchit les fils chez les trois espaces.
    for (const path of [
      "/etudiant/mon-stage",
      "/tuteur/messagerie",
      "/tuteur/stagiaires",
      "/maitre-memoire/messagerie",
      "/maitre-memoire/memorants",
    ]) {
      revalidatePath(path);
    }

    /* Notifications internes : chaque destinataire du fil (hors émetteur)
       reçoit une alerte avec un lien adapté à SON espace. */
    const preview = cleaned.slice(0, 140);
    if (intern.student?.user.id && intern.student.user.id !== user.id) {
      void createNotification({
        userId: intern.student.user.id,
        type: "MESSAGE",
        title: `Nouveau message — ${roleLabel}`,
        message: `${user.fullName} : ${preview}`,
        link: "/etudiant/mon-stage",
      }).catch(() => undefined);
    }
    if (intern.tutor?.userId && user.teamMember?.id !== intern.tutorId) {
      void createNotification({
        userId: intern.tutor.userId,
        type: "MESSAGE",
        title: `Nouveau message — ${roleLabel}`,
        message: `${user.fullName} : ${preview}`,
        link: "/tuteur/messagerie",
      }).catch(() => undefined);
    }
    if (intern.thesisSupervisor?.userId && user.universityMember?.id !== intern.thesisSupervisorId) {
      void createNotification({
        userId: intern.thesisSupervisor.userId,
        type: "MESSAGE",
        title: `Nouveau message — ${roleLabel}`,
        message: `${user.fullName} : ${preview}`,
        link: "/maitre-memoire/messagerie",
      }).catch(() => undefined);
    }
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Envoi impossible." };
  }
}
