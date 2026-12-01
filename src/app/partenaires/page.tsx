/**
 * Page publique /partenaires — annuaire des entreprises partenaires StageTrack.
 * ------------------------------------------------------------------------------
 * Vitrine ouverte (sans connexion) : logo officiel, ville, secteur, description
 * et nombre d'offres de stage actuellement publiées par chaque entreprise.
 * Les entreprises sans offre active restent listées : le partenariat est une
 * information en soi. Lien « Voir nos offres » vers l'espace étudiant.
 * Navbar : entrée « Partenaires » (NAV_LINKS).
 */
import Link from "next/link";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { NavbarWithSession } from "@/components/landing/navbar-server";
import { Footer } from "@/components/landing/footer";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  IconArrowRight,
  IconBriefcase,
  IconBuildingSkyscraper,
  IconMapPin,
  IconSearch,
} from "@tabler/icons-react";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Entreprises partenaires — StageTrack",
  description:
    "Découvrez les entreprises partenaires de StageTrack au Bénin : leurs secteurs, leurs villes et leurs offres de stage ouvertes. Rejoignez le réseau gratuitement.",
};

/** Initiales de secours quand le logo est absent. */
function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("");
}

interface PartnerCard {
  id: string;
  name: string;
  sector: string;
  city: string;
  description: string;
  website: string | null;
  logoUrl: string | null;
  openOffers: number;
  interns: number;
}

async function loadPartners(): Promise<{ ok: true; partners: PartnerCard[] } | { ok: false; error: string }> {
  try {
    const companies = await db.company.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        sector: true,
        city: true,
        description: true,
        website: true,
        logoUrl: true,
        _count: {
          select: {
            offers: { where: { status: "PUBLIEE" } },
            interns: true,
          },
        },
      },
    });

    const partners: PartnerCard[] = companies
      .map((company) => ({
        id: company.id,
        name: company.name,
        sector: company.sector,
        city: company.city,
        description: company.description,
        website: company.website,
        logoUrl: company.logoUrl,
        openOffers: company._count.offers,
        interns: company._count.interns,
      }))
      .sort((a, b) => b.openOffers - a.openOffers || a.name.localeCompare(b.name));

    return { ok: true, partners };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Erreur de base de données" };
  }
}

export default async function PartenairesPage() {
  const result = await loadPartners();
  const partners = result.ok ? result.partners : [];
  const cities = [...new Set(partners.map((p) => p.city))].sort();
  const sectors = [...new Set(partners.map((p) => p.sector))].sort();
  const totalOffers = partners.reduce((sum, p) => sum + p.openOffers, 0);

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
              Les entreprises qui recrutent avec StageTrack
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
                  <p className="text-lg font-extrabold leading-none text-ink">{partners.length}</p>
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

        {/* ------------------------------ Catalogue ------------------------------ */}
        <section className="mx-auto w-full max-w-[1600px] px-4 py-10 sm:px-6 lg:px-8">
          {sectors.length > 0 ? (
            <div className="mb-6 flex flex-wrap items-center gap-2">
              <span className="flex items-center gap-1 text-xs font-bold uppercase tracking-wide text-slate-400">
                <IconSearch size={13} /> Secteurs :
              </span>
              {sectors.map((sector) => (
                <Badge key={sector} variant="secondary" className="rounded-lg bg-slate-100 text-[13.5px] text-slate-800">
                  {sector}
                </Badge>
              ))}
            </div>
          ) : null}

          {!result.ok ? (
            <Card className="border-slate-200/80">
              <CardContent className="flex flex-col items-center gap-2 p-10 text-center">
                <IconBuildingSkyscraper size={32} className="text-slate-300" />
                <p className="text-[13px] font-semibold text-ink">Annuaire momentanément indisponible</p>
                <p className="text-xs text-body">{result.ok ? "" : result.error}</p>
              </CardContent>
            </Card>
          ) : partners.length === 0 ? (
            <Card className="border-slate-200/80">
              <CardContent className="flex flex-col items-center gap-2 p-10 text-center">
                <IconBuildingSkyscraper size={32} className="text-slate-300" />
                  <p className="text-[13px] font-semibold text-ink">Aucune entreprise partenaire pour l&apos;instant</p>
                <p className="text-xs text-body">
                  Votre entreprise recrute ? Créez votre compte et publiez votre première offre en quelques minutes.
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {partners.map((partner) => (
                <Card key={partner.id} className="flex flex-col border-slate-200/80 shadow-sm transition-shadow hover:shadow-md">
                  <CardContent className="flex flex-1 flex-col gap-3 p-5">
                    <div className="flex items-center gap-3">
                      <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-brand/20 bg-brand-50">
                        {partner.logoUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={partner.logoUrl} alt={`Logo ${partner.name}`} className="h-full w-full object-contain p-1.5" />
                        ) : (
                          <span className="text-base font-extrabold text-brand">{initialsOf(partner.name)}</span>
                        )}
                      </span>
                      <div className="min-w-0">
                        <Link
                          href={`/entreprises/${partner.id}`}
                          className="truncate text-[13px] font-bold text-ink transition-colors hover:text-brand"
                        >
                          {partner.name}
                        </Link>
                        <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-body">
                          <span className="flex items-center gap-1">
                            <IconMapPin size={12} /> {partner.city}
                          </span>
                          <span aria-hidden>·</span>
                          <span>{partner.sector}</span>
                        </p>
                      </div>
                    </div>
                    <p className="line-clamp-3 text-xs leading-relaxed text-body">{partner.description}</p>
                    <div className="mt-auto flex items-center justify-between gap-2 pt-1">
                      {partner.openOffers > 0 ? (
                        <Badge variant="outline" className="gap-1 border-brand/25 bg-brand-50 text-[13.5px] font-bold text-brand">
                          <IconBriefcase size={12} /> {partner.openOffers} offre{partner.openOffers > 1 ? "s" : ""} ouverte{partner.openOffers > 1 ? "s" : ""}
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="border-slate-200 text-[13.5px] text-slate-400">
                          Aucune offre active
                        </Badge>
                      )}
                      <Link
                        href={`/entreprises/${partner.id}`}
                        className="flex items-center gap-1 text-[13.5px] font-bold text-brand transition-colors hover:text-brand-dark"
                      >
                        Profil public <IconArrowRight size={12} />
                      </Link>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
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
              <Link href="/auth">
                <Button className="h-11 gap-2 rounded-xl bg-gold px-6 text-[13px] font-bold text-brand hover:bg-gold-dark">
                  Rejoindre le réseau <IconArrowRight size={16} />
                </Button>
              </Link>
              <Link href="/etudiant/offres">
                <Button
                  variant="outline"
                  className="h-11 gap-2 rounded-xl border-white/30 bg-transparent px-6 text-[13px] font-semibold text-white hover:bg-white/10 hover:text-white"
                >
                  Voir les offres de stage
                </Button>
              </Link>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
