/**
 * Notifications internes StageTrack (table `Notification` — PostgreSQL/Neon).
 * ---------------------------------------------------------------------------
 * Complément in-app des e-mails Gmail : chaque événement métier clé des SIX
 * espaces (Étudiant, Admin RH Entreprise, Tuteur, Admin Université, Chef de
 * Département, Maître de Mémoire) dépose une notification persistante,
 * consultable via la cloche <NotificationBell /> (poll léger de
 * /api/notifications toutes les 30 secondes).
 *
 * Règles :
 *  - Zéro blocage : createNotification avale ses erreurs — une notification
 *    manquante n'interrompt JAMAIS l'action métier qui la déclenche ;
 *  - notifyManyUsers pour les groupes (ADMIN_SCHOOL d'une université…) ;
 *  - les résolveurs `get…UserIds` traduisent une entité métier (stage,
 *    université) en identifiants User destinataires, sans `any`.
 */
import { db } from "@/lib/db";

/* ------------------------------ Types ------------------------------ */

/** Canaux métier d'une notification (badge + icône côté cloche). */
export type NotificationType =
  | "CANDIDATURE"
  | "ENTRETIEN"
  | "STAGE"
  | "CONVENTION"
  | "TACHE"
  | "JOURNAL"
  | "PRESENCE"
  | "MESSAGE"
  | "THESE"
  | "SOUTENANCE"
  | "EVALUATION"
  | "INCIDENT"
  | "TRANSFERT"
  | "DEMANDE"
  | "MEMBRE";

export interface NotificationInput {
  /** Destinataire (User.id — les vues par rôle filtrent via userId). */
  userId: string;
  type: NotificationType;
  /** Titre court (≤ 120 caractères). */
  title: string;
  /** Détail lisible (≤ 600 caractères). */
  message: string;
  /** Route interne de redirection au clic (ex. « /etudiant/mon-stage »). */
  link?: string | null;
}

export interface NotificationItem {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  link: string | null;
  read: boolean;
  createdAtISO: string;
  /** Libellé relatif français (« il y a 5 min », « hier »…). */
  agoLabel: string;
}

/* ------------------------------ Création ------------------------------ */

/** Crée une notification pour un utilisateur. @returns true si persistée. */
export async function createNotification(input: NotificationInput): Promise<boolean> {
  try {
    await db.notification.create({
      data: {
        userId: input.userId,
        type: input.type,
        title: input.title.slice(0, 120),
        message: input.message.slice(0, 600),
        link: input.link ?? null,
      },
    });
    return true;
  } catch {
    return false; // non bloquant — l'action métier continue
  }
}

/**
 * Envoie la même notification à plusieurs utilisateurs (doublons et valeurs
 * nulles filtrés). @returns le nombre de notifications réellement créées.
 */
export async function notifyManyUsers(
  userIds: readonly (string | null | undefined)[],
  input: Omit<NotificationInput, "userId">,
): Promise<number> {
  const unique = [
    ...new Set(userIds.filter((id): id is string => typeof id === "string" && id.length > 0)),
  ];
  let created = 0;
  for (const userId of unique) {
    const ok = await createNotification({ ...input, userId });
    if (ok) created += 1;
  }
  return created;
}

/* ------------------------------ Lecture ------------------------------ */

/** Taille de la liste renvoyée à la cloche (20 dernières). */
export const NOTIFICATIONS_PAGE_SIZE = 20;

function relativeLabel(then: number, now: number): string {
  const diffSec = Math.max(0, Math.floor((now - then) / 1000));
  if (diffSec < 60) return "à l'instant";
  const minutes = Math.floor(diffSec / 60);
  if (minutes < 60) return `il y a ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `il y a ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `il y a ${days} j`;
  return new Date(then).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

/** 20 dernières notifications de l'utilisateur + compteur de non-lues. */
export async function getUserNotifications(
  userId: string,
): Promise<{ notifications: NotificationItem[]; unreadCount: number }> {
  try {
    const [rows, unreadCount] = await Promise.all([
      db.notification.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        take: NOTIFICATIONS_PAGE_SIZE,
      }),
      db.notification.count({ where: { userId, read: false } }),
    ]);
    const now = Date.now();
    return {
      notifications: rows.map((n) => ({
        id: n.id,
        type: n.type as NotificationType,
        title: n.title,
        message: n.message,
        link: n.link,
        read: n.read,
        createdAtISO: n.createdAt.toISOString(),
        agoLabel: relativeLabel(n.createdAt.getTime(), now),
      })),
      unreadCount,
    };
  } catch {
    return { notifications: [], unreadCount: 0 }; // base indisponible → cloche vide
  }
}

/* ------------------------------ Marquage lu ------------------------------ */

/** Marque UNE notification comme lue (propriétaire vérifié). */
export async function markNotificationRead(notificationId: string, userId: string): Promise<void> {
  try {
    await db.notification.updateMany({
      where: { id: notificationId, userId },
      data: { read: true },
    });
  } catch {
    // non bloquant
  }
}

/** Marque TOUTES les notifications de l'utilisateur comme lues. */
export async function markAllNotificationsRead(userId: string): Promise<void> {
  try {
    await db.notification.updateMany({ where: { userId, read: false }, data: { read: true } });
  } catch {
    // non bloquant
  }
}

/* --------------------- Résolveurs de destinataires --------------------- */

/** UserIds des ADMIN_SCHOOL (Direction des Stages) d'une université. */
export async function getSchoolAdminUserIds(universityId: string | null): Promise<string[]> {
  if (!universityId) return [];
  try {
    const members = await db.universityMember.findMany({
      where: { universityId, role: "ADMIN_SCHOOL" },
      select: { userId: true },
    });
    return members.map((m) => m.userId);
  } catch {
    return [];
  }
}

/**
 * UserIds du (des) Chef(s) de Département compétent(s) pour un stage :
 * chef du département du stagiaire, à défaut tout chef de l'université.
 */
export async function getChefUserIdsForIntern(internshipId: string): Promise<string[]> {
  try {
    const intern = await db.intern.findUnique({
      where: { id: internshipId },
      select: { departmentId: true, universityId: true },
    });
    if (!intern?.universityId) return [];
    const members = await db.universityMember.findMany({
      where: {
        role: "HEAD_OF_DEPARTMENT",
        universityId: intern.universityId,
        ...(intern.departmentId ? { departmentId: intern.departmentId } : {}),
      },
      select: { userId: true },
    });
    if (members.length > 0) return members.map((m) => m.userId);
    // Repli : n'importe quel chef de l'université (département non encore fixé).
    const fallback = await db.universityMember.findMany({
      where: { role: "HEAD_OF_DEPARTMENT", universityId: intern.universityId },
      select: { userId: true },
    });
    return fallback.map((m) => m.userId);
  } catch {
    return [];
  }
}

/**
 * Destinataires internes d'un stage en une seule requête : étudiant
 * (via StudentProfile.userId), tuteur entreprise (TeamMember.userId) et
 * Maître de Mémoire (UniversityMember.userId).
 */
export interface InternPartyUserIds {
  studentUserId: string | null;
  tutorUserId: string | null;
  supervisorUserId: string | null;
}

export async function getInternPartyUserIds(internshipId: string): Promise<InternPartyUserIds> {
  try {
    const intern = await db.intern.findUnique({
      where: { id: internshipId },
      select: {
        student: { select: { userId: true } },
        tutor: { select: { userId: true } },
        thesisSupervisor: { select: { userId: true } },
      },
    });
    return {
      studentUserId: intern?.student?.userId ?? null,
      tutorUserId: intern?.tutor?.userId ?? null,
      supervisorUserId: intern?.thesisSupervisor?.userId ?? null,
    };
  } catch {
    return { studentUserId: null, tutorUserId: null, supervisorUserId: null };
  }
}

/** UserIds des Admin RH actifs d'une société (destinataires entreprise). */
export async function getCompanyAdminUserIds(companyId: string | null): Promise<string[]> {
  if (!companyId) return [];
  try {
    const members = await db.teamMember.findMany({
      where: { companyId, role: "ADMIN_RH", active: true },
      select: { userId: true },
    });
    return members
      .map((m) => m.userId)
      .filter((id): id is string => typeof id === "string" && id.length > 0);
  } catch {
    return [];
  }
}

/** UserIds du (des) Chef(s) de Département d'un département précis. */
export async function getChefUserIdsForDepartmentId(departmentId: string | null): Promise<string[]> {
  if (!departmentId) return [];
  try {
    const members = await db.universityMember.findMany({
      where: { role: "HEAD_OF_DEPARTMENT", departmentId },
      select: { userId: true },
    });
    return members.map((m) => m.userId);
  } catch {
    return [];
  }
}
