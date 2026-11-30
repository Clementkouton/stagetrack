/**
 * Jetons de session StageTrack — JWT signé HS256 via `jose` (Edge-compatible).
 * ----------------------------------------------------------------------------
 * Le cookie `stagetrack_session` porte un JWT vérifié :
 *  - côté proxy (src/proxy.ts) pour la protection des routes ;
 *  - côté serveur (src/lib/session.ts) pour le filtrage par rôle des actions.
 * Le secret provient de AUTH_SECRET (.env) avec une valeur de développement
 * documentée pour que le projet démarre sans configuration supplémentaire.
 */
import { SignJWT, jwtVerify, type JWTPayload } from "jose";

export const SESSION_COOKIE = "stagetrack_session";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 7; // 7 jours

export type SessionRole = "STUDENT" | "COMPANY" | "UNIVERSITY" | "ADMIN";
/** Sous-rôle du membre université (uniquement quand role === "UNIVERSITY"). */
export type UniversityMemberRoleToken = "ADMIN_SCHOOL" | "HEAD_OF_DEPARTMENT" | "ACADEMIC_SUPERVISOR";

export interface SessionTokenPayload extends JWTPayload {
  sub: string; // User.id
  email: string;
  name: string;
  role: SessionRole;
  profileCompleted: boolean;
  memberRole?: UniversityMemberRoleToken; // role === "UNIVERSITY" uniquement
  /** role === "COMPANY" : true si le membre est ADMIN_RH (false pour un Tuteur). */
  companyAdmin?: boolean;
}

/**
 * Secret de signature HS256 — résolu paresseusement (à chaque usage).
 * EN PRODUCTION : AUTH_SECRET est OBLIGATOIRE et doit faire au moins 32
 * caractères — toute SIGNATURE / VÉRIFICATION de JWT échoue franchement
 * (aucun secret par défaut silencieux, aucun démarrage en mode dégradé).
 * La résolution à l'usage (et non à l'import) permet au build de se
 * terminer même sans secret, tout en refusant toute session en production
 * non configurée. En développement, une valeur de secours documentée permet
 * de démarrer sans configuration supplémentaire.
 */
function secretKey(): Uint8Array {
  const envSecret = process.env.AUTH_SECRET;
  if (process.env.NODE_ENV === "production") {
    if (!envSecret || envSecret.length < 32) {
      throw new Error(
        "[StageTrack] AUTH_SECRET manquant ou trop court (32 caractères minimum) — " +
          "refus de signer des sessions JWT en production.",
      );
    }
    return new TextEncoder().encode(envSecret);
  }
  const devSecret =
    envSecret && envSecret.length >= 16
      ? envSecret
      : "stagetrack-dev-secret-2026-change-me";
  return new TextEncoder().encode(devSecret);
}

/** Signe un JWT de session (7 jours, HS256). */
export async function signSessionToken(
  payload: Omit<SessionTokenPayload, "iat" | "exp">,
): Promise<string> {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuedAt()
    .setIssuer("stagetrack")
    .setExpirationTime(`${SESSION_MAX_AGE}s`)
    .sign(secretKey());
}

/** Vérifie un JWT de session. Retourne null si invalide / expiré. */
export async function verifySessionToken(token: string): Promise<SessionTokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, secretKey(), { issuer: "stagetrack" });
    if (typeof payload.sub !== "string" || typeof payload.role !== "string") return null;
    return payload as SessionTokenPayload;
  } catch {
    return null;
  }
}
