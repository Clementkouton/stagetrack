/**
 * Page publique /partenaires — annuaire StageTrack (entreprises + universités).
 * ------------------------------------------------------------------------------
 * Vitrine ouverte (sans connexion) en deux onglets :
 *  1. Entreprises partenaires : recherche instantanée (nom, description,
 *     secteur, ville), filtres Secteur / Ville / Disponibilité d'offres /
 *     Certification, tri (offres ouvertes, stagiaires accueillis, A→Z,
 *     plus récentes) et pagination 12 par page ;
 *  2. Universités & Instituts : recherche instantanée (nom ou sigle),
 *     filtre par ville et pagination 9 par page.
 * Corbeille (soft delete stagetrack-admin) : seules les entreprises et
 * établissements actifs (deletedAt: null) alimentent l'annuaire.
 * Navbar : entrée « Partenaires » (NAV_LINKS).
 */
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { NavbarWithSession } from "@/components/landing/navbar-server";
import { Footer } from "@/components/landing/footer";
import { Badge } from "@/components/ui/badge";
import { IconBuildingSkyscraper, IconBriefcase, IconMapPin, IconSchool } from "@tabler/icons-react";
import { PartenairesDirectory, type PartnerCompanyItem, type PartnerUniversityItem } from "@/components/landing/partenaires-directory";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Entreprises & universités partenaires — StageTrack",
  description:
    "Découvrez les entreprises partenaires de StageTrack au Bénin : leurs secteurs, leurs villes et leurs offres de stage ouvertes. Rejoignez le réseau gratuitement.",
};

interface DirectoryData {
  ok: true;
  companies: PartnerCompanyItem[];
  universities: PartnerUniversityItem[];
}

async function loadDirectory(): Promise<DirectoryData | { ok: false; error: string }> {
  try {
    const [companies, universities] = await Promise.all([
      // Corbeille stagetrack-admin : entreprises actives uniquement.
      db.company.findMany({
        where: { deletedAt: null },
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
          sector: true,
          city: true,
          description: true,
          website: true,
          logoUrl: true,
          isVerified: true,
          createdAt: true,
          _count: {
            select: {
              offers: { where: { status: "PUBLIEE", deletedAt: null } },
              interns: { where: { deletedAt: null } },
            },
          },
        },
      }),
      // Corbeille stagetrack-admin : établissements actifs uniquement.
      db.universityProfile.findMany({
        where: { deletedAt: null },
        orderBy: { acronym: "asc" },
        select: { id: true, name: true, acronym: true, city: true, logoUrl: true },
      }),
    ]);

    return {
      ok: true,
      companies: companies.map((company) => ({
        id: company.id,
        name: company.name,
        sector: company.sector,
        city: company.city,
        description: company.description,
        website: company.website,
        logoUrl: company.logoUrl,
        isVerified: company.isVerified,
        openOffers: company._count.offers,
        interns: company._count.interns,
        createdAtISO: company.createdAt.toISOString(),
      })),
      universities: universities.map((u) => ({
        id: u.id,
        name: u.name,
        acronym: u.acronym,
        city: u.city,
        logoUrl: u.logoUrl,
      })),
    };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Erreur de base de données" };
  }
}

export default async function PartenairesPage() {
  const result = await loadDirectory();
  const companies = result.ok ? result.companies : [];
  const universities = result.ok ? result.universities : [];
  const cities = [...new Set(companies.map((p) => p.city))].sort();
  const totalOffers = companies.reduce((sum, p) => sum + p.openOffers, 0);

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <NavbarWithSession />
      <main className="flex-1 pt-20 lg:pt-24">
        {/* ------------------------------ En-tête ------------------------------ */}
        <section className="border-b border-slate-200/70 bg-gradient-to-b from-brand-50/70 to-white">
          <div className="mx-auto w-full max-w-[1600px] px-4 py-12 sm:px-6 lg:px-8">
            <Badge variant="outline" className="border-brand/25 bg-white text-[13.5px] font-bold text-brand">
              Réseau StageTrack
            </Badge>
            <h1 className="mt-3 max-w-3xl text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
              Les entreprises et universités qui recrutent avec StageTrack
            </h1>
            <p className="mt-3 max-w-2xl text-[13px] leading-relaxed text-body sm:text-base">
              Des entreprises béninoises et internationales publient leurs offres de stage sur StageTrack, suivent leurs
              stagiaires et délivrent des attestations vérifiables. Chaque logo est celui d&apos;une vitrine officielle.
            </p>
            <div className="mt-6 flex flex-wrap gap-6 text-[13px]">
              <div className="flex items-center gap-2">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand/10 text-brand">
                  <IconBuildingSkyscraper size={18} />
                </span>
                <div>
                  <p className="text-lg font-extrabold leading-none text-ink">{companies.length}</p>
                  <p className="text-xs text-body">entreprises partenaires</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gold/15 text-gold-dark">
                  <IconBriefcase size={18} />
                </span>
                <div>
                  <p className="text-lg font-extrabold leading-none text-ink">{totalOffers}</p>
                  <p className="text-xs text-body">offres de stage ouvertes</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand/10 text-brand">
                  <IconSchool size={18} />
                </span>
                <div>
                  <p className="text-lg font-extrabold leading-none text-ink">{universities.length}</p>
                  <p className="text-xs text-body">universités & instituts</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand/10 text-brand">
                  <IconMapPin size={18} />
                </span>
                <div>
                  <p className="text-lg font-extrabold leading-none text-ink">{cities.length}</p>
                  <p className="text-xs text-body">villes couvertes</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ------------------------------ Annuaire interactif ------------------------------ */}
        <section className="mx-auto w-full max-w-[1600px] px-4 py-10 sm:px-6 lg:px-8">
          {!result.ok ? (
            <div className="rounded-2xl border border-slate-200/80 bg-white p-10 text-center shadow-sm">
              <IconBuildingSkyscraper size={32} className="mx-auto text-slate-300" />
              <p className="mt-2 text-[13px] font-semibold text-ink">Annuaire momentanément indisponible</p>
              <p className="text-xs text-body">{result.ok ? "" : result.error}</p>
            </div>
          ) : (
            <PartenairesDirectory companies={companies} universities={universities} />
          )}
        </section>

        {/* ------------------------------ Appel à action ------------------------------ */}
        <section className="mx-auto w-full max-w-[1600px] px-4 pb-14 sm:px-6 lg:px-8">
          <div className="rounded-3xl bg-brand px-6 py-10 text-center text-white sm:px-10">
            <h2 className="text-xl font-extrabold sm:text-2xl">Votre entreprise recrute des stagiaires ?</h2>
            <p className="mx-auto mt-2 max-w-xl text-[13px] leading-relaxed text-white/80">
              Publiez vos offres, sélectionnez les meilleurs candidats et pilotez vos stagiaires — gratuitement, comme
              toutes les fonctionnalités StageTrack.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <a
                href="/auth"
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-gold px-6 text-[13px] font-bold text-brand transition-colors hover:bg-gold-dark"
              >
                Rejoindre le réseau
              </a>
              <a
                href="/etudiant/offres"
                className="inline-flex h-11 items-center gap-2 rounded-xl border border-white/30 bg-transparent px-6 text-[13px] font-semibold text-white transition-colors hover:bg-white/10"
              >
                Voir les offres de stage
              </a>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
