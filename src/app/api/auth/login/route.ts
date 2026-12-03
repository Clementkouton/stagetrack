/**
 * POST /api/auth/login — Connexion StageTrack (scrypt + JWT).
 * Identifiant : email (tous espaces) ou numéro matricule (espace étudiant).
 * Le corps peut préciser `space` ("etudiant" | "entreprise" | "etablissement")
 * pour contrôler la cohérence du rôle et calculer la redirection.
 */
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { verifyPassword } from "@/lib/password";
import { setSessionCookie } from "@/lib/session";
import { getSystemConfig } from "@/lib/system-config";
import { logActivity } from "@/lib/activity-logger";
import type { UniversityMemberRoleToken } from "@/lib/jwt";
import {
  LOGIN_BLOCKED_MESSAGE,
  RATE_LIMITS,
  clientIpOf,
  hitRateLimit,
  loginKey,
  resetRateLimit,
} from "@/lib/rate-limit";

export const runtime = "nodejs";

const loginSchema = z.object({
  identifier: z.string().trim().min(3, "Identifiant requis."),
  password: z.string().min(1, "Mot de passe requis."),
  space: z.enum(["etudiant", "entreprise", "etablissement"]).optional(),
});

const ROLE_BY_SPACE = {
  etudiant: "STUDENT",
  entreprise: "COMPANY",
  etablissement: "UNIVERSITY",
} as const;

/**
 * Destination de première connexion : chaque profil possède son dossier
 * dédié — l'onboarding se fait sur la page profil/paramètres de CE dossier.
 */
function onboardingRedirect(
  role: string,
  memberRole?: UniversityMemberRoleToken,
  companyAdmin?: boolean,
): string {
  if (role === "STUDENT") return "/etudiant/profil?onboarding=1";
  if (role === "COMPANY") {
    return companyAdmin === false ? "/tuteur/profil?onboarding=1" : "/entreprise/parametres?onboarding=1";
  }
  switch (memberRole) {
    case "HEAD_OF_DEPARTMENT":
      return "/chef-departement/profil?onboarding=1";
    case "ACADEMIC_SUPERVISOR":
      return "/maitre-memoire/profil?onboarding=1";
    default:
      return "/etablissement/parametres?onboarding=1";
  }
}

/** Destination après connexion : le dashboard du dossier dédié au profil. */
function homeRedirect(
  role: string,
  memberRole?: UniversityMemberRoleToken,
  companyAdmin?: boolean,
): string {
  if (role === "STUDENT") return "/etudiant/dashboard";
  if (role === "COMPANY") {
    return companyAdmin === false ? "/tuteur/dashboard" : "/entreprise/dashboard";
  }
  switch (memberRole) {
    case "HEAD_OF_DEPARTMENT":
      return "/chef-departement/dashboard";
    case "ACADEMIC_SUPERVISOR":
      return "/maitre-memoire/dashboard";
    default:
      return "/etablissement/dashboard";
  }
}

interface AuthUserRow {
  id: string;
  email: string;
  fullName: string;
  role: string;
  profileCompleted: boolean;
  passwordHash: string;
  isSuspended: boolean;
  suspendedReason: string | null;
  deletedAt: Date | null;
  universityMember: { role: string } | null;
  teamMember: { role: string } | null;
}

const AUTH_USER_SELECT = {
  id: true, email: true, fullName: true, role: true, profileCompleted: true,
  passwordHash: true, isSuspended: true, suspendedReason: true, deletedAt: true,
  universityMember: { select: { role: true } }, teamMember: { select: { role: true } },
} as const;

function findUserByEmail(email: string): Promise<AuthUserRow | null> {
  return db.user.findUnique({ where: { email }, select: AUTH_USER_SELECT });
}

function findUserById(id: string): Promise<AuthUserRow | null> {
  return db.user.findUnique({ where: { id }, select: AUTH_USER_SELECT }) as Promise<AuthUserRow | null>;
}

export async function POST(request: NextRequest) {
  // Mode maintenance activé depuis la console admin stagetrack-admin :
  // toute nouvelle connexion est refusée avec le message officiel.
  const { maintenanceMode, maintenanceMessage } = await getSystemConfig();
  if (maintenanceMode) {
    return NextResponse.json({ ok: false, error: maintenanceMessage }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Requête invalide." }, { status: 400 });
  }
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? "Requête invalide." },
      { status: 400 },
    );
  }
  const { identifier, password } = parsed.data;
  const space = parsed.data.space ?? "etudiant";

  /* --------- Anti brute-force : 5 échecs / 15 min / IP + identifiant --------- */
  const ip = clientIpOf(request);
  const rateKey = loginKey(ip, identifier);
  const rate = hitRateLimit(
    rateKey,
    RATE_LIMITS.LOGIN.limit,
    RATE_LIMITS.LOGIN.windowMs,
  );
  if (!rate.allowed) {
    return NextResponse.json(
      { ok: false, error: LOGIN_BLOCKED_MESSAGE },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } },
    );
  }

  try {
    // Résolution du compte : matricule étudiant OU email (normalisé).
    let user: AuthUserRow | null = null;
    const normalized = identifier.trim().toLowerCase();
    const looksLikeEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized);

    if (!looksLikeEmail && space === "etudiant") {
      const profile = await db.studentProfile.findFirst({
        where: { matricule: { equals: identifier.trim(), mode: "insensitive" } },
        select: { userId: true },
      });
      if (profile) user = await findUserById(profile.userId);
    }
    if (!user) user = await findUserByEmail(normalized);

    if (!user) {
      return NextResponse.json(
        { ok: false, error: "Aucun compte trouvé avec cet identifiant." },
        { status: 401 },
      );
    }

    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      return NextResponse.json({ ok: false, error: "Mot de passe incorrect." }, { status: 401 });
    }

    // Compte suspendu par la supervision admin : connexion refusée avec le
    // motif consigné lors de la suspension (403 après vérification du mot de
    // passe pour ne rien divulguer aux tentatives non autorisées).
    if (user.isSuspended) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Votre compte a été suspendu par l\'administration StageTrack. Motif : " +
            (user.suspendedReason ?? "Non précisé"),
        },
        { status: 403 },
      );
    }

    // Compte mis à la corbeille (soft delete stagetrack-admin) : connexion
    // refusée avec le message officiel — le compte n'existe plus côté portail.
    if (user.deletedAt !== null) {
      return NextResponse.json(
        { ok: false, error: "Ce compte a été désactivé par l'administration." },
        { status: 403 },
      );
    }

    // Connexion réussie : le compteur d'échecs de cette clé est remis à zéro.
    resetRateLimit(rateKey);

    // Cohérence rôle ↔ espace demandé.
    const expectedRole = ROLE_BY_SPACE[space];
    if (user.role !== expectedRole) {
      return NextResponse.json(
        {
          ok: false,
          error:
            user.role === "STUDENT"
              ? "Ce compte est un compte étudiant — utilisez l'espace Étudiant."
              : user.role === "COMPANY"
                ? "Ce compte est un compte entreprise — utilisez l'espace Entreprise."
                : "Ce compte est un compte établissement — utilisez l'espace Université.",
        },
        { status: 403 },
      );
    }

    const memberRole: UniversityMemberRoleToken | undefined =
      user.role === "UNIVERSITY" && user.universityMember
        ? (user.universityMember.role as UniversityMemberRoleToken)
        : undefined;
    const companyAdmin = user.role === "COMPANY" ? user.teamMember?.role === "ADMIN_RH" : undefined;

    await setSessionCookie({
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      profileCompleted: user.profileCompleted,
      memberRole,
      companyAdmin,
    });

    // Journal d'activité partagé (console admin stagetrack-admin) — connexion réussie.
    const actorCategory =
      user.role === "STUDENT"
        ? ("STUDENT" as const)
        : user.role === "COMPANY"
          ? ("COMPANY_ADMIN" as const)
          : memberRole === "HEAD_OF_DEPARTMENT"
            ? ("HEAD_OF_DEPT" as const)
            : memberRole === "ACADEMIC_SUPERVISOR"
              ? ("SUPERVISOR" as const)
              : ("UNIVERSITY_ADMIN" as const);
    void logActivity({
      category: actorCategory,
      actorUserId: user.id,
      actorName: user.fullName,
      actorEmail: user.email,
      action: "AUTH_LOGIN",
      description: `Connexion réussie à l'espace ${space === "etudiant" ? "Étudiant" : space === "entreprise" ? "Entreprise" : "Université"}.`,
    });

    // La destination dépend du PROFIL RÉEL (Admin RH vs Tuteur, Admin École vs
    // Chef vs Maître de Mémoire) — chaque profil rejoint son dossier dédié.
    const redirect = !user.profileCompleted
      ? onboardingRedirect(user.role, memberRole, companyAdmin)
      : homeRedirect(user.role, memberRole, companyAdmin);

    return NextResponse.json({ ok: true, redirect, profileCompleted: user.profileCompleted });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erreur de connexion.";
    return NextResponse.json({ ok: false, error: `Connexion impossible : ${message}` }, { status: 500 });
  }
}
