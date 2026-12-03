/**
 * Session StageTrack côté serveur (App Router / Server Actions / Route Handlers).
 * ------------------------------------------------------------------------------
 * `getSessionUser()` est la source de vérité unique : elle vérifie le JWT du
 * cookie `stagetrack_session` puis recharge l'utilisateur depuis PostgreSQL/Neon.
 * Les helpers de périmètre (`getStudentScope`, `getCompanyScope`,
 * `getUniversityScope`) alimentent le filtrage par rôle de toutes les
 * Server Actions : isAdmin vs tutorId côté Entreprise ; ADMIN_SCHOOL vs
 * departmentId vs thesisSupervisorId côté Université.
 *
 * ROBUSTESSE (anti-déconnexion silencieuse) :
 *  - deux tentatives de lecture base espacées de 400 ms absorbent la latence
 *    Neon (cold start du compute, pooler saturé) sans faire échouer le rendu ;
 *  - si la base reste injoignable, `getSessionUser()` lève
 *    `SessionDbUnavailableError` — les layouts affichent alors l'écran
 *    « SessionDbError » et la session n'est JAMAIS détruite : l'utilisateur
 *    retente dans quelques secondes sans repasser par /auth ;
 *  - `null` est réservé aux cas définitifs : cookie absent, JWT invalide ou
 *    expiré, compte inexistant, suspendu ou mis à la corbeille.
 *
 * AUTO-RÉPARATION : un compte `role = UNIVERSITY` dont la ligne
 * `UniversityMember` manque (comptes « Direction des Stages » créés par
 * d'anciens seeds, ex. seed-demo-mass-v3) est réconcilié à la volée : la
 * `UniversityProfile` détenue par l'utilisateur est détectée et le membre
 * ADMIN_SCHOOL correspondant est créé de façon idempotente. Sans cela, la
 * garde du layout `/etablissement` évaluait `universityMember` à null et
 * déconnectait l'utilisateur en boucle juste après une connexion réussie.
 */
import { cache } from "react";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import {
  SESSION_COOKIE,
  SESSION_MAX_AGE,
  signSessionToken,
  verifySessionToken,
  type SessionRole,
  type UniversityMemberRoleToken,
} from "@/lib/jwt";
import type { SessionUser } from "@/lib/session-types";

export type { SessionRole, UniversityMemberRoleToken, SessionUser };

/** Erreur levée quand la base reste injoignable après nouvel essai. */
export class SessionDbUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SessionDbUnavailableError";
  }
}

/* ------------------------------ Lecture base ------------------------------ */

/** Sélection canonique de l'utilisateur de session (forme de SessionUser). */
const SESSION_USER_SELECT = {
  id: true,
  email: true,
  fullName: true,
  role: true,
  profileCompleted: true,
  avatarUrl: true,
  isSuspended: true,
  deletedAt: true,
  studentProfile: {
    select: { id: true, matricule: true, universityId: true, departmentId: true },
  },
  teamMember: {
    select: {
      id: true,
      companyId: true,
      role: true,
      company: { select: { id: true, name: true } },
    },
  },
  universityMember: {
    select: {
      id: true,
      role: true,
      title: true,
      universityId: true,
      departmentId: true,
      university: { select: { id: true, name: true, acronym: true } },
      department: { select: { id: true, name: true, code: true } },
    },
  },
} as const;

interface SessionUserRow {
  id: string;
  email: string;
  fullName: string;
  role: string;
  profileCompleted: boolean;
  avatarUrl: string | null;
  isSuspended: boolean;
  deletedAt: Date | null;
  studentProfile: {
    id: string;
    matricule: string;
    universityId: string | null;
    departmentId: string | null;
  } | null;
  teamMember: {
    id: string;
    companyId: string;
    role: string;
    company: { id: string; name: string };
  } | null;
  universityMember: {
    id: string;
    role: string;
    title: string | null;
    universityId: string;
    departmentId: string | null;
    university: { id: string; name: string; acronym: string };
    department: { id: string; name: string; code: string } | null;
  } | null;
}

function readSessionUserRow(userId: string): Promise<SessionUserRow | null> {
  return db.user.findUnique({
    where: { id: userId },
    select: SESSION_USER_SELECT,
  }) as Promise<SessionUserRow | null>;
}

/** Projection stricte ligne base → SessionUser (zéro `any`). */
function toSessionUser(row: SessionUserRow): SessionUser {
  return {
    id: row.id,
    email: row.email,
    fullName: row.fullName,
    role: row.role as SessionRole,
    profileCompleted: row.profileCompleted,
    avatarUrl: row.avatarUrl,
    studentProfile: row.studentProfile,
    teamMember: row.teamMember,
    universityMember: row.universityMember,
  };
}

const SESSION_DB_RETRY_DELAY_MS = 400;

const sleep = (ms: number): Promise<void> =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Auto-réparation idempotente : crée la ligne UniversityMember ADMIN_SCHOOL
 * manquante pour un compte UNIVERSITÉ possédant une UniversityProfile.
 * Retourne true si une ligne a été créée (l'appelant recharge alors la ligne).
 */
async function healMissingUniversityMember(userId: string): Promise<boolean> {
  const profile = await db.universityProfile.findUnique({
    where: { userId },
    select: { id: true },
  });
  if (!profile) return false; // pas d'établissement rattaché → rien à réparer
  await db.universityMember.upsert({
    where: { userId },
    create: {
      userId,
      universityId: profile.id,
      role: "ADMIN_SCHOOL",
      title: "Direction des Stages",
    },
    update: {},
  });
  return true;
}

/** Lit la session courante (vérification JWT + rechargement base). Cached par requête. */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const payload = await verifySessionToken(token);
  if (!payload) return null;

  let lastError: unknown = null;
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      let row = await readSessionUserRow(payload.sub);

      // Auto-réparation : compte université sans UniversityMember (seeds
      // historiques). La ligne est créée puis la lecture est refaite pour
      // renvoyer une session complète (membre + université + département).
      if (row && row.role === "UNIVERSITY" && row.universityMember === null) {
        const healed = await healMissingUniversityMember(row.id);
        if (healed) row = await readSessionUserRow(payload.sub);
      }

      if (!row) return null;
      // Compte suspendu par la supervision admin (stagetrack-admin) : la session
      // devient immédiatement invalide — toute requête revient à un état déconnecté.
      if (row.isSuspended) return null;
      // Compte mis à la corbeille (soft delete stagetrack-admin) : même traitement —
      // l'utilisateur supprimé ne doit plus accéder à aucun espace du portail.
      if (row.deletedAt !== null) return null;
      return toSessionUser(row);
    } catch (error) {
      lastError = error;
      if (attempt < 2) {
        console.warn(
          `[session] Latence Neon détectée (tentative ${attempt}/2), nouvel essai dans ${SESSION_DB_RETRY_DELAY_MS} ms…`,
          error,
        );
        await sleep(SESSION_DB_RETRY_DELAY_MS);
      }
    }
  }

  // Base définitivement injoignable : on LÈVE une erreur typée au lieu de
  // renvoyer null — les layouts affichent l'écran d'indisponibilité et la
  // session (cookie JWT) est PRÉSERVÉE. Aucune déconnexion silencieuse.
  console.error(
    "[session] Base de données définitivement indisponible — session préservée, aucune déconnexion :",
    lastError,
  );
  throw new SessionDbUnavailableError(
    "La base de données de session est momentanément indisponible. Votre session est intacte — réessayez dans quelques instants.",
  );
});

/** (Re)signe le cookie de session pour l'utilisateur donné — appelé après login ou rafraîchissement du profil. */
export async function setSessionCookie(user: {
  id: string;
  email: string;
  fullName: string;
  role: string;
  profileCompleted: boolean;
  memberRole?: UniversityMemberRoleToken;
  companyAdmin?: boolean;
}): Promise<void> {
  const token = await signSessionToken({
    sub: user.id,
    email: user.email,
    name: user.fullName,
    role: user.role as SessionRole,
    profileCompleted: user.profileCompleted,
    memberRole: user.memberRole,
    companyAdmin: user.companyAdmin,
  });
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
}

/** Déconnecte : suppression du cookie. */
export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
  store.delete("stg_etab_member"); // sélecteur de session démo établissement (historique)
}

/* ------------------------------ Périmètres ------------------------------ */

export interface StudentScope {
  studentId: string;
  matricule: string;
  universityId: string | null;
  departmentId: string | null;
}

/** Périmètre étudiant : le StudentProfile de l'utilisateur connecté (sinon null). */
export async function getStudentScope(): Promise<StudentScope | null> {
  const user = await getSessionUser();
  if (!user || user.role !== "STUDENT" || !user.studentProfile) return null;
  return {
    studentId: user.studentProfile.id,
    matricule: user.studentProfile.matricule,
    universityId: user.studentProfile.universityId,
    departmentId: user.studentProfile.departmentId,
  };
}

export interface CompanyScope {
  companyId: string;
  companyName: string;
  /** ADMIN_RH : accès complet à la société. */
  isAdmin: boolean;
  /** TUTEUR : identifiant TeamMember pour filtrer les stagiaires encadrés (intern.tutorId). */
  tutorId: string | null;
}

/** Périmètre entreprise : société du membre connecté + droits (isAdmin vs tutorId). */
export async function getCompanyScope(): Promise<CompanyScope | null> {
  const user = await getSessionUser();
  if (!user || user.role !== "COMPANY" || !user.teamMember) return null;
  return {
    companyId: user.teamMember.companyId,
    companyName: user.teamMember.company.name,
    isAdmin: user.teamMember.role === "ADMIN_RH",
    tutorId: user.teamMember.role === "ADMIN_RH" ? null : user.teamMember.id,
  };
}

export interface UniversityScope {
  memberId: string;
  memberRole: UniversityMemberRoleToken;
  title: string | null;
  universityId: string;
  universityName: string;
  universityAcronym: string;
  departmentId: string | null;
  departmentCode: string | null;
}

/**
 * Périmètre université : membre connecté (Admin École / Chef / Maître de Mémoire).
 * Les données sont filtrées par departmentId (chef) ou thesisSupervisorId
 * (maître de mémoire) dans les actions et lectures de l'espace établissement.
 */
export async function getUniversityScope(): Promise<UniversityScope | null> {
  const user = await getSessionUser();
  if (!user || user.role !== "UNIVERSITY" || !user.universityMember) return null;
  const member = user.universityMember;
  return {
    memberId: member.id,
    memberRole: member.role as UniversityMemberRoleToken,
    title: member.title,
    universityId: member.universityId,
    universityName: member.university.name,
    universityAcronym: member.university.acronym,
    departmentId: member.departmentId,
    departmentCode: member.department?.code ?? null,
  };
}

/**
 * Re-signe le cookie de session après une mise à jour de profil
 * (profileCompleted passé à true) pour que le proxy débloque l'accès
 * au dashboard sans nouvelle connexion.
 */
export async function refreshSessionAfterProfileUpdate(userId: string): Promise<void> {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      fullName: true,
      role: true,
      profileCompleted: true,
      universityMember: { select: { role: true } },
      teamMember: { select: { role: true } },
    },
  });
  if (!user) return;
  await setSessionCookie({
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    profileCompleted: user.profileCompleted,
    memberRole: user.universityMember?.role as UniversityMemberRoleToken | undefined,
    companyAdmin: user.role === "COMPANY" ? user.teamMember?.role === "ADMIN_RH" : undefined,
  });
}
