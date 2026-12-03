/**
 * Profil public d'une entreprise — /entreprises/[id].
 * ------------------------------------------------------------------
 * Fiche vitrine ouverte (sans connexion) alimentée par la base réelle :
 * logo officiel, secteur, ville, adresse (site web), présentation complète,
 * nombre de stagiaires déjà accompagnés et liste des offres de stage
 * actuellement ouvertes (consultation détaillée + postulation).
 * Retour possible vers / et /partenaires.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { initialsOf, type LandingOfferItem } from "@/lib/landing-data";
import { NavbarWithSession } from "@/components/landing/navbar-server";
import { Footer } from "@/components/landing/footer";
import { CompanyOffersBrowser } from "@/components/landing/company-offers-browser";
import {
  IconArrowLeft,
  IconBriefcase,
  IconBuildingSkyscraper,
  IconExternalLink,
  IconMapPin,
  IconUsersGroup,
} from "@tabler/icons-react";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ id: string }>;
}

/* Chargement indépendant du rendu : Next 16 déduit generateMetadata de la page.
   Entreprise mise à la corbeille (soft delete stagetrack-admin) → 404. */
async function loadCompany(id: string) {
  try {
    return await db.company.findFirst({
      where: { id, deletedAt: null },
      select: {
        id: true,
        name: true,
        sector: true,
        city: true,
        description: true,
        website: true,
        logoUrl: true,
        createdAt: true,
        _count: {
          select: {
            offers: { where: { status: "PUBLIEE", deletedAt: null } },
            interns: { where: { deletedAt: null } },
          },
        },
      },
    });
  } catch {
    return null;
  }
}

/** Offres actuellement publiées par l'entreprise (sérialisées pour le client). */
async function loadCompanyOffers(companyId: string): Promise<LandingOfferItem[]> {
  try {
    const offers = await db.offer.findMany({
      where: { companyId, status: "PUBLIEE", isFlagged: false, deletedAt: null },
      include: {
        company: { select: { id: true, name: true, city: true, logoUrl: true, website: true } },
        exclusiveUniversity: { select: { acronym: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    return offers.map((offer) => ({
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
      postedLabel: new Intl.DateTimeFormat("fr-FR", {
        day: "numeric", month: "long", year: "numeric",
      }).format(offer.createdAt),
    }));
  } catch {
    return [];
  }
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const company = await loadCompany(id);
  if (!company) return { title: "Entreprise introuvable — StageTrack" };
  return {
    title: `${company.name} — Profil public StageTrack`,
    description: `${company.name} (${company.sector}, ${company.city}) accueille des stagiaires sur StageTrack. Découvrez sa présentation et ses offres de stage ouvertes.`,
  };
}

export default async function CompanyPublicProfilePage({ params }: PageProps) {
  const { id } = await params;
  const [company, sessionUser] = await Promise.all([loadCompany(id), getSessionUser()]);
  if (!company) notFound();
  const offers = await loadCompanyOffers(company.id);
  const studentAuthed = sessionUser?.role === "STUDENT";

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <NavbarWithSession />
      <main className="flex-1 pb-16 pt-28 sm:pt-32">
        <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
          {/* Retours */}
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/"
              className="group inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white px-3.5 py-2 text-[13px] font-semibold text-slate-800 transition-colors hover:border-brand/30 hover:text-brand"
            >
              <IconArrowLeft size={15} className="transition-transform group-hover:-translate-x-0.5" />
              Accueil
            </Link>
            <Link
              href="/partenaires"
              className="group inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white px-3.5 py-2 text-[13px] font-semibold text-slate-800 transition-colors hover:border-brand/30 hover:text-brand"
            >
              <IconArrowLeft size={15} className="transition-transform group-hover:-translate-x-0.5" />
              Entreprises partenaires
            </Link>
          </div>

          {/* En-tête entreprise */}
          <header className="mt-6 overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-sm">
            <div className="h-24 bg-gradient-to-r from-brand  bg-brand " aria-hidden  />
            <div className="px-6 pb-7 sm:px-8">
              <div className="-mt-12 flex flex-col items-start gap-5 sm:flex-row sm:items-end rounded-2xl bg-white p-3">
                {company.logoUrl ? (
                  <span className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-md">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={company.logoUrl}
                      alt={`Logo ${company.name}`}
                      className="h-full w-full object-contain p-1.5"
                    />
                  </span>
                ) : (
                  <span className="flex h-24 w-24 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-brand to-brand-dark text-2xl font-extrabold text-white shadow-md ring-1 ring-gold/40">
                    {initialsOf(company.name)}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <h1 className="text-balance text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
                    {company.name}
                  </h1>
                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13.5px] font-medium text-slate-700">
                    <span className="inline-flex items-center gap-1.5">
                      <IconBuildingSkyscraper size={15} className="text-brand/70" />
                      {company.sector}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <IconMapPin size={15} className="text-brand/70" />
                      {company.city}
                    </span>
                    {company.website && (
                      <a
                        href={company.website.startsWith("http") ? company.website : `https://${company.website}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 font-semibold text-brand hover:underline"
                      >
                        <IconExternalLink size={15} />
                        Site web officiel
                      </a>
                    )}
                  </div>
                </div>
              </div>

              {/* KPIs */}
              <div className="mt-6 grid gap-3.5 sm:grid-cols-2">
                <div className="rounded-2xl border border-brand/15 bg-brand/5 px-4 py-3.5">
                  <p className="flex items-center gap-2 text-[12.5px] font-semibold uppercase tracking-wide text-brand">
                    <IconBriefcase size={15} />
                    Offres de stage ouvertes
                  </p>
                  <p className="mt-1 text-2xl font-extrabold text-ink">
                    {company._count.offers}
                  </p>
                </div>
                <div className="rounded-2xl border border-gold/30 bg-gold/10 px-4 py-3.5">
                  <p className="flex items-center gap-2 text-[12.5px] font-semibold uppercase tracking-wide text-gold-dark">
                    <IconUsersGroup size={15} />
                    Stagiaires accompagnés sur StageTrack
                  </p>
                  <p className="mt-1 text-2xl font-extrabold text-ink">
                    {company._count.interns}
                  </p>
                </div>
              </div>
            </div>
          </header>

          {/* Présentation */}
          <section className="mt-6 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm sm:p-8">
            <h2 className="text-lg font-bold text-ink">Présentation de l&apos;entreprise</h2>
            <p className="mt-3 whitespace-pre-line text-pretty text-[14.5px] leading-relaxed text-body">
              {company.description}
            </p>
            <p className="mt-4 text-xs text-slate-400">
              Membre du réseau StageTrack depuis le{" "}
              {new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric" }).format(
                company.createdAt,
              )}
              .
            </p>
          </section>

          {/* Offres ouvertes (navigation interactive) */}
          <section className="mt-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-ink">
                Offres de stage actuellement ouvertes
              </h2>
              <span className="rounded-full bg-brand/10 px-3 py-1 text-xs font-bold text-brand">
                {company._count.offers} disponible{company._count.offers > 1 ? "s" : ""}
              </span>
            </div>
            <div className="mt-4">
              <CompanyOffersBrowser offers={offers} studentAuthed={studentAuthed} />
            </div>
          </section>
        </div>
      </main>
      <Footer />
    </div>
  );
}
