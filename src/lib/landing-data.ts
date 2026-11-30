/**
 * Types & helpers partagés de la Landing Page StageTrack.
 * --------------------------------------------------------
 * Module PUR (aucune dépendance serveur) : safe à importer depuis les
 * composants clients. Les chargements Prisma vivent dans
 * `src/lib/landing-data.server.ts`.
 */

/* ------------------------------ Types publics ----------------------------- */

/** Carte d'offre de la landing (locale ou externe) — sérialisable côté client. */
export interface LandingOfferItem {
  id: string;
  title: string;
  sector: string;
  city: string;
  duration: string;
  workMode: string; // SUR_SITE | HYBRIDE | TELETRAVAIL
  contractType: string;
  gratification: string | null;
  description: string;
  missions: string[];
  skills: string[];
  company: {
    /** null pour une offre externe agrégée (profil public indisponible). */
    id: string | null;
    name: string;
    city: string;
    logoUrl: string | null;
    website: string | null;
  };
  /** Sigle de l'université bénéficiaire de l'exclusivité, sinon null. */
  exclusiveAcronym: string | null;
  /** Fin de la fenêtre de candidature prioritaire (ISO), sinon null. */
  priorityUntilISO: string | null;
  /** Offre externe (postulation sur le site source, nouvel onglet). */
  external: boolean;
  /** Lien source pour une offre externe. */
  url: string | null;
  postedISO: string;
  postedLabel: string;
}

/** Carte entreprise de la landing — cliquable vers /entreprises/[id]. */
export interface LandingCompanyItem {
  id: string;
  name: string;
  sector: string;
  city: string;
  description: string;
  logoUrl: string | null;
  website: string | null;
  openOffers: number;
  internsCount: number;
}

/** Carte université / institut partenaire. */
export interface LandingUniversityItem {
  id: string;
  name: string;
  acronym: string;
  city: string | null;
  logoUrl: string | null;
}

/** KPIs réels de la plateforme. */
export interface LandingStats {
  offers: number;
  companies: number;
  universities: number;
  students: number;
  activeInternships: number;
}

export interface LandingData {
  stats: LandingStats;
  offers: LandingOfferItem[];
  companies: LandingCompanyItem[];
  universities: LandingUniversityItem[];
  degraded: boolean;
}

/* ------------------------------- Helpers --------------------------------- */

/** Libellé français du mode de travail. */
export function workModeLabel(workMode: string): string {
  switch (workMode) {
    case "SUR_SITE":
      return "Sur site";
    case "HYBRIDE":
      return "Hybride";
    case "TELETRAVAIL":
      return "Télétravail";
    default:
      return workMode;
  }
}

/** Libellé français du type de contrat. */
export function contractTypeLabel(contractType: string): string {
  switch (contractType) {
    case "STAGE_ACADEMIQUE":
      return "Stage académique";
    case "PRE_EMBAUCHE":
      return "Stage pré-embauche";
    default:
      return contractType;
  }
}

/** Initiales de secours quand le logo est absent. */
export function initialsOf(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]!.toUpperCase())
      .join("") || "ST"
  );
}
