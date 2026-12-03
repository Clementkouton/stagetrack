/**
 * Chargements Prisma (Neon) des pages publiques d'offres — module SERVEUR.
 * ---------------------------------------------------------------------------
 * - `loadLandingData()` : KPIs réels + les 6 dernières offres de la landing
 *   (complétées par des opportunités externes si moins de 6 locales) ;
 * - `loadAllPublicOffers()` : catalogue intégral pour /offres (locales +
 *   externes badgées) ;
 * - `loadOfferDetail()` / `loadSimilarOffers()` : fiche publique /offres/[id].
 * Robustesse : en cas d'indisponibilité de la base, la page se dégrade en
 * listes vides sans jamais planter.
 */
import { db } from "@/lib/db";
import { fetchExternalOffers } from "@/lib/external-offers";
import type {
  LandingCompanyItem,
  LandingData,
  LandingOfferItem,
  LandingUniversityItem,
} from "@/lib/landing-data";
import type { Offer, Prisma } from "@prisma/client";

const LANDING_OFFERS_DISPLAY = 6;

/** Catalogue public : uniquement les offres publiées, non signalées et non mises à la corbeille. */
const PUBLIC_OFFER_WHERE = { status: "PUBLIEE", isFlagged: false, deletedAt: null } satisfies Prisma.OfferWhereInput;

/** Include Prisma complet d'une carte d'offre publique (entreprise active uniquement). */
const offerInclude = {
  company: { select: { id: true, name: true, city: true, logoUrl: true, website: true } },
  exclusiveUniversity: { select: { acronym: true } },
} satisfies Prisma.OfferInclude;

type OfferWithCompany = Prisma.OfferGetPayload<{ include: typeof offerInclude }>;

/** « Publiée il y a 3 jours » — date ISO → libellé relatif français. */
function postedLabelOf(iso: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "Récemment publiée";
  const days = Math.max(0, Math.floor((Date.now() - then) / 86_400_000));
  if (days === 0) return "Publiée aujourd'hui";
  if (days === 1) return "Publiée hier";
  if (days < 30) return `Publiée il y a ${days} jours`;
  const months = Math.floor(days / 30);
  return months <= 1 ? "Publiée il y a 1 mois" : `Publiée il y a ${months} mois`;
}

/** Offre Prisma → carte sérialisable côté client. */
function toLandingItem(offer: OfferWithCompany): LandingOfferItem {
  return {
    id: offer.id,
    title: offer.title,
    sector: offer.sector,
    city: offer.city,
    duration: offer.duration,
    workMode: offer.workMode,
    contractType: offer.contractType,
    gratification: offer.gratification,
    description: offer.description,
    missions: offer.missions.split("\n").map((m) => m.trim()).filter(Boolean),
    skills: offer.skills.split("\n").map((s) => s.trim()).filter(Boolean),
    company: {
      id: offer.company.id,
      name: offer.company.name,
      city: offer.company.city,
      logoUrl: offer.company.logoUrl,
      website: offer.company.website,
    },
    exclusiveAcronym: offer.exclusiveUniversity?.acronym ?? null,
    priorityUntilISO: offer.exclusiveUntil?.toISOString() ?? null,
    external: false,
    url: null,
    postedISO: offer.createdAt.toISOString(),
    postedLabel: postedLabelOf(offer.createdAt.toISOString()),
  };
}

/** Opportunités externes agrégées (Remotive / Arbeitnow) → cartes. Ne lève jamais. */
async function fetchExternalsAsItems(max: number): Promise<LandingOfferItem[]> {
  try {
    const externals = await fetchExternalOffers({ skills: [], fieldOfStudy: "" });
    return externals.slice(0, max).map((ext) => ({
      id: ext.id,
      title: ext.title,
      sector: ext.sector,
      city: ext.city,
      duration: ext.duration,
      workMode: ext.workMode,
      contractType: ext.contractType,
      gratification: ext.gratification,
      description: ext.description,
      missions: ext.missions,
      skills: ext.skills,
      company: {
        id: null,
        name: ext.company.name,
        city: ext.company.city,
        logoUrl: null,
        website: ext.company.website,
      },
      exclusiveAcronym: null,
      priorityUntilISO: null,
      external: true,
      url: ext.url,
      postedISO: ext.postedISO,
      postedLabel: postedLabelOf(ext.postedISO),
    }));
  } catch (error) {
    console.error(
      "[offres] Agrégation externe indisponible :",
      error instanceof Error ? error.message : error,
    );
    return [];
  }
}

/** Charge les KPIs + listes de la landing. Ne lève jamais (degraded = true). */
export async function loadLandingData(): Promise<LandingData> {
  try {
    const [offersCount, companiesCount, universitiesCount, studentsCount, activeInternshipsCount] =
      await Promise.all([
        db.offer.count({ where: PUBLIC_OFFER_WHERE }),
        db.company.count({ where: { deletedAt: null } }),
        db.universityProfile.count({ where: { deletedAt: null } }),
        db.studentProfile.count(),
        db.intern.count({ where: { status: "ACTIF", deletedAt: null } }),
      ]);

    const [localOffers, companies, universities] = await Promise.all([
      db.offer.findMany({
        where: PUBLIC_OFFER_WHERE,
        include: offerInclude,
        orderBy: { createdAt: "desc" },
        take: LANDING_OFFERS_DISPLAY,
      }),
      db.company.findMany({
        where: { deletedAt: null },
        orderBy: { createdAt: "desc" },
        take: 12,
        select: {
          id: true,
          name: true,
          sector: true,
          city: true,
          description: true,
          logoUrl: true,
          website: true,
          _count: {
            select: {
              offers: { where: { status: "PUBLIEE", deletedAt: null } },
              interns: { where: { deletedAt: null } },
            },
          },
        },
      }),
      db.universityProfile.findMany({
        where: { deletedAt: null },
        orderBy: { createdAt: "asc" },
        take: 12,
        select: { id: true, name: true, acronym: true, city: true, logoUrl: true },
      }),
    ]);

    const offers: LandingOfferItem[] = localOffers.map(toLandingItem);

    // Complétion : si moins de 6 offres locales, on agrège des opportunités
    // externes (dégradation silencieuse si les API sont indisponibles).
    if (offers.length < LANDING_OFFERS_DISPLAY) {
      const externals = await fetchExternalsAsItems(LANDING_OFFERS_DISPLAY - offers.length);
      offers.push(...externals);
    }

    return {
      stats: {
        offers: offersCount,
        companies: companiesCount,
        universities: universitiesCount,
        students: studentsCount,
        activeInternships: activeInternshipsCount,
      },
      offers,
      companies: companies.map(
        (company): LandingCompanyItem => ({
          id: company.id,
          name: company.name,
          sector: company.sector,
          city: company.city,
          description: company.description,
          logoUrl: company.logoUrl,
          website: company.website,
          openOffers: company._count.offers,
          internsCount: company._count.interns,
        }),
      ),
      universities: universities.map(
        (u): LandingUniversityItem => ({
          id: u.id,
          name: u.name,
          acronym: u.acronym,
          city: u.city,
          logoUrl: u.logoUrl,
        }),
      ),
      degraded: false,
    };
  } catch (error) {
    console.error(
      "[landing] Base indisponible — page dégradée :",
      error instanceof Error ? error.message : error,
    );
    return {
      stats: { offers: 0, companies: 0, universities: 0, students: 0, activeInternships: 0 },
      offers: [],
      companies: [],
      universities: [],
      degraded: true,
    };
  }
}

/* ------------------------------ Catalogue /offres -------------------------- */

export interface PublicOffersData {
  /** Toutes les offres publiées (locales) + opportunités externes badgées. */
  offers: LandingOfferItem[];
  /** Nombre total d'offres locales publiées (KPI). */
  totalLocal: number;
  degraded: boolean;
}

/** Catalogue intégral des offres publiques (locales + externes). Ne lève jamais. */
export async function loadAllPublicOffers(): Promise<PublicOffersData> {
  try {
    const [localOffers, totalLocal] = await Promise.all([
      db.offer.findMany({
        where: PUBLIC_OFFER_WHERE,
        include: offerInclude,
        orderBy: { createdAt: "desc" },
        take: 300,
      }),
      db.offer.count({ where: PUBLIC_OFFER_WHERE }),
    ]);
    const offers = localOffers.map(toLandingItem);
    // Les externes complètent toujours le catalogue (badgées « Offre externe »).
    const externals = await fetchExternalsAsItems(60);
    offers.push(...externals);
    return { offers, totalLocal, degraded: false };
  } catch (error) {
    console.error(
      "[offres] Base indisponible — catalogue dégradé :",
      error instanceof Error ? error.message : error,
    );
    return { offers: [], totalLocal: 0, degraded: true };
  }
}

/* ------------------------------ Détail /offres/[id] ------------------------ */

/** Fiche publique d'une offre locale publiée (null si absente / externe). */
export async function loadOfferDetail(id: string): Promise<LandingOfferItem | null> {
  try {
    const offer = await db.offer.findFirst({
      where: { id, ...PUBLIC_OFFER_WHERE },
      include: offerInclude,
    });
    return offer ? toLandingItem(offer) : null;
  } catch (error) {
    console.error(
      "[offres] Lecture de l'offre impossible :",
      error instanceof Error ? error.message : error,
    );
    return null;
  }
}

/** 3–4 offres similaires : même secteur ou même ville, publiées, hors courante. */
export async function loadSimilarOffers(
  current: LandingOfferItem,
  limit = 4,
): Promise<LandingOfferItem[]> {
  try {
    const similars = await db.offer.findMany({
      where: {
        ...PUBLIC_OFFER_WHERE,
        id: { not: current.id },
        OR: [{ sector: current.sector }, { city: current.city }],
      },
      include: offerInclude,
      orderBy: { createdAt: "desc" },
      take: limit,
    });
    return similars.map(toLandingItem);
  } catch (error) {
    console.error(
      "[offres] Offres similaires indisponibles :",
      error instanceof Error ? error.message : error,
    );
    return [];
  }
}

/** Type brut Prisma d'une offre (pour les lectures ponctuelles du serveur). */
export type { Offer };
