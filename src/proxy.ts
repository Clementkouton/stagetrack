/**
 * Proxy de protection des routes StageTrack (Next.js 16 — ex middleware).
 * ------------------------------------------------------------------------
 * Vérifie le JWT `stagetrack_session` (jose, Edge-compatible) sur les SIX
 * espaces privés (un dossier d'URL dédié par profil) :
 *
 *   /etudiant           → STUDENT
 *   /entreprise         → COMPANY  + companyAdmin true  (Admin RH)
 *   /tuteur             → COMPANY  + companyAdmin false (Tuteur / Maître de Stage)
 *   /etablissement      → UNIVERSITY + ADMIN_SCHOOL       (Direction des Stages)
 *   /chef-departement   → UNIVERSITY + HEAD_OF_DEPARTMENT (Chef de Département)
 *   /maitre-memoire     → UNIVERSITY + ACADEMIC_SUPERVISOR (Maître de Mémoire)
 *
 * Règles :
 *  1. Aucun token → redirection vers /auth (avec ?next=…).
 *  2. Profil ≠ espace → redirection vers le dossier dédié du profil connecté ;
 *     les anciennes URLs (/entreprise pour un tuteur, /etablissement pour un
 *     chef ou un maître de mémoire) sont redirigées vers leur équivalent du
 *     nouvel espace (migration propre sans lien mort).
 *  3. profileCompleted === false → verrouillage sur la page d'onboarding du
 *     dossier (?onboarding=1) jusqu'à l'enregistrement.
 * Aucun accès base ici : tout se fait depuis le payload du token.
 */
import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySessionToken, type SessionTokenPayload } from "@/lib/jwt";

interface SpaceRule {
  role: SessionTokenPayload["role"];
  /** Sous-rôle université attendu (undefined = indifférent). */
  memberRole?: "ADMIN_SCHOOL" | "HEAD_OF_DEPARTMENT" | "ACADEMIC_SUPERVISOR";
  /** true = Admin RH, false = Tuteur (undefined = indifférent). */
  companyAdmin?: boolean;
}

/** Dossiers d'URL des 6 espaces StageTrack. */
type Space = "etudiant" | "entreprise" | "tuteur" | "etablissement" | "chef-departement" | "maitre-memoire";

const SPACE_RULES: Record<Space, SpaceRule> = {
  etudiant: { role: "STUDENT" },
  entreprise: { role: "COMPANY", companyAdmin: true },
  tuteur: { role: "COMPANY", companyAdmin: false },
  etablissement: { role: "UNIVERSITY" },
  "chef-departement": { role: "UNIVERSITY", memberRole: "HEAD_OF_DEPARTMENT" },
  "maitre-memoire": { role: "UNIVERSITY", memberRole: "ACADEMIC_SUPERVISOR" },
};



/** Pages d'onboarding autorisées tant que profileCompleted === false. */
const ONBOARDING_PATHS: Record<Space, string> = {
  etudiant: "/etudiant/profil",
  entreprise: "/entreprise/parametres",
  tuteur: "/tuteur/profil",
  etablissement: "/etablissement/parametres",
  "chef-departement": "/chef-departement/profil",
  "maitre-memoire": "/maitre-memoire/profil",
};

/** Page d'accueil du dossier dédié au profil connecté. */
function homePath(payload: SessionTokenPayload): string {
  if (payload.role === "STUDENT") return "/etudiant/dashboard";
  if (payload.role === "COMPANY") {
    return payload.companyAdmin === false ? "/tuteur/dashboard" : "/entreprise/dashboard";
  }
  switch (payload.memberRole) {
    case "ACADEMIC_SUPERVISOR":
      return "/maitre-memoire/dashboard";
    case "HEAD_OF_DEPARTMENT":
      return "/chef-departement/dashboard";
    default:
      return "/etablissement/dashboard";
  }
}

/**
 * Correspondances héritées : une URL de l'ANCIEN dossier visitée par le bon
 * profil (ex. un Tuteur sur /entreprise/dashboard) est traduite vers le
 * nouveau dossier dédié — migration transparente, zéro lien mort.
 * Retourne le chemin cible, ou null si la page n'a pas d'équivalent.
 */
function legacyPath(payload: SessionTokenPayload, pathname: string): string | null {
  if (payload.role === "COMPANY" && payload.companyAdmin === false) {
    const rest = pathname.replace(/^\/entreprise\/?/, "");
    if (!pathname.startsWith("/entreprise")) return null;
    const map: Record<string, string> = {
      dashboard: "/tuteur/dashboard",
      stagiaires: "/tuteur/stagiaires",
      suivi: "/tuteur/suivi",
      evaluations: "/tuteur/evaluations",
      parametres: "/tuteur/profil",
    };
    if (rest === "") return "/tuteur/dashboard";
    return map[rest] ?? null; // offres / candidatures / documents → null (accueil tuteur)
  }
  if (payload.role === "UNIVERSITY") {
    if (!pathname.startsWith("/etablissement")) return null;
    const rest = pathname.replace(/^\/etablissement\/?/, "") || "dashboard";
    if (payload.memberRole === "HEAD_OF_DEPARTMENT") {
      const map: Record<string, string> = {
        dashboard: "/chef-departement/dashboard",
        etudiants: "/chef-departement/etudiants",
        conventions: "/chef-departement/conventions",
        encadreurs: "/chef-departement/encadreurs",
        suivi: "/chef-departement/suivi",
        evaluations: "/chef-departement/evaluations",
        parametres: "/chef-departement/profil",
      };
      return map[rest] ?? null;
    }
    if (payload.memberRole === "ACADEMIC_SUPERVISOR") {
      const map: Record<string, string> = {
        dashboard: "/maitre-memoire/dashboard",
        encadrement: "/maitre-memoire/memorants",
        suivi: "/maitre-memoire/suivi",
        evaluations: "/maitre-memoire/evaluations",
        parametres: "/maitre-memoire/profil",
      };
      return map[rest] ?? null;
    }
  }
  return null;
}

function spaceOf(pathname: string): Space | null {
  for (const space of Object.keys(SPACE_RULES) as Space[]) {
    if (pathname === `/${space}` || pathname.startsWith(`/${space}/`)) return space;
  }
  return null;
}

export default async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const space = spaceOf(pathname);
  if (!space) return NextResponse.next();

  const token = request.cookies.get(SESSION_COOKIE)?.value;

  // 1. Non authentifié ou token invalide → /auth (la page cible est mémorisée).
  const payload = token ? await verifySessionToken(token) : null;
  if (!payload) {
    const url = request.nextUrl.clone();
    url.pathname = "/auth";
    url.search = `?next=${encodeURIComponent(pathname + search)}`;
    const response = NextResponse.redirect(url);
    if (token) response.cookies.delete(SESSION_COOKIE); // token expiré/corrompu
    return response;
  }

  const rule = SPACE_RULES[space];
  const roleMatches =
    payload.role === rule.role &&
  (rule.memberRole === undefined
    ? payload.memberRole !== "HEAD_OF_DEPARTMENT" &&
    payload.memberRole !== "ACADEMIC_SUPERVISOR"
    : payload.memberRole === rule.memberRole) &&
  (rule.companyAdmin === undefined || payload.companyAdmin === rule.companyAdmin);


  // 2. Le profil n'a pas les droits pour ce dossier :
  //    - si une URL équivalente existe dans son propre dossier → y rediriger
  //      (migration transparente des anciennes URLs) ;
  //    - sinon → renvoyer à l'accueil de son espace dédié.
if (!roleMatches) {
  const target = legacyPath(payload, pathname) ?? homePath(payload);
  if (target !== pathname) {
    const url = request.nextUrl.clone();
    url.pathname = target;
    url.search = "";
    return NextResponse.redirect(url);
  }
}


  // 3. Onboarding obligatoire tant que le profil n'est pas complété.
  const onboardingPath = ONBOARDING_PATHS[space];
  const isOnboardingPage =
    pathname === onboardingPath || pathname.startsWith(`${onboardingPath}/`);
  if (payload.profileCompleted === false) {
    if (isOnboardingPage) return NextResponse.next();
    const url = request.nextUrl.clone();
    url.pathname = onboardingPath;
    url.search = "?onboarding=1";
    return NextResponse.redirect(url);
  }

  // 4. Profil complété : nettoyage du paramètre d'onboarding résiduel.
  if (isOnboardingPage && request.nextUrl.searchParams.get("onboarding") === "1") {
    const url = request.nextUrl.clone();
    url.search = "";
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/etudiant/:path*",
    "/entreprise/:path*",
    "/tuteur/:path*",
    "/etablissement/:path*",
    "/chef-departement/:path*",
    "/maitre-memoire/:path*",
  ],
};
