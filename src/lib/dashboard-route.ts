/**
 * Route d'accueil (dashboard) selon le rôle de l'utilisateur connecté.
 * ---------------------------------------------------------------
 * Helper PUR (aucune dépendance serveur) : utilisable depuis les
 * composants clients (Navbar) comme depuis le serveur.
 */
import type { SessionUser } from "@/lib/session-types";

/** Table de correspondance rôle → dashboard. */
export function dashboardRouteFor(user: SessionUser): string {
  switch (user.role) {
    case "STUDENT":
      return "/etudiant/dashboard";
    case "COMPANY":
      // ADMIN_RH et TUTEUR partagent l'espace entreprise (filtrage interne).
      return "/entreprise/dashboard";
    case "UNIVERSITY":
      switch (user.universityMember?.role) {
        case "HEAD_OF_DEPARTMENT":
          return "/chef-departement/dashboard";
        case "ACADEMIC_SUPERVISOR":
          return "/maitre-memoire/dashboard";
        case "ADMIN_SCHOOL":
        default:
          return "/etablissement/dashboard";
      }
    case "ADMIN":
      return "/etablissement/dashboard";
    default:
      return "/auth";
  }
}
