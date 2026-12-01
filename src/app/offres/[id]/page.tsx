/**
 * Page publique /offres/[id] — fiche détaillée d'une offre de stage.
 * --------------------------------------------------------------------
 * Fil d'Ariane + retour, en-tête complet (logo, poste, ville, durée, mode de
 * travail, gratification, dates, fiche publique de l'entreprise), description
 * / missions / compétences, encadré d'action sticky (Postuler + partage) et
 * section « Offres similaires » (même secteur ou même ville).
 */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  IconArrowLeft,
  IconArrowRight,
  IconBriefcase,
  IconBuildingSkyscraper,
  IconCash,
  IconCheck,
  IconChevronRight,
  IconClock,
  IconExternalLink,
  IconListDetails,
  IconLock,
  IconMapPin,
  IconUserSearch,
} from "@tabler/icons-react";
import { getSessionUser } from "@/lib/session";
import { loadOfferDetail, loadSimilarOffers } from "@/lib/landing-data.server";
import { contractTypeLabel, workModeLabel, type LandingOfferItem } from "@/lib/landing-data";
import { NavbarWithSession } from "@/components/landing/navbar-server";
import { Footer } from "@/components/landing/footer";
import { CompanyAvatar } from "@/components/offers/shared";
import { OfferDetailActions } from "@/components/offers/offer-detail-actions";
import { PublicOfferCard } from "@/components/offers/offer-card";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ id: string }>;
}

/** Formate une date ISO en français long (ex. « 12 mars 2026 »). */
function formatDateFr(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" }).format(date);
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const offer = await loadOfferDetail(id);
  if (!offer) return { title: "Offre introuvable — StageTrack" };
  return {
    title: `${offer.title} — ${offer.company.name} | StageTrack`,
    description: offer.description.slice(0, 160),
  };
}

export default async function OfferDetailPage({ params }: PageProps) {
  const { id } = await params;
  const [offer, sessionUser] = await Promise.all([loadOfferDetail(id), getSessionUser()]);
  if (!offer) notFound();

  const studentAuthed = sessionUser?.role === "STUDENT";
  const similars = await loadSimilarOffers(offer, 4);
  const priorityUntil = formatDateFr(offer.priorityUntilISO);
  const publishedOn = formatDateFr(offer.postedISO);

  const metaItems: { icon: typeof IconMapPin; label: string; value: string }[] = [
    { icon: IconMapPin, label: "Ville", value: offer.city },
    { icon: IconClock, label: "Durée", value: offer.duration },
    { icon: IconBriefcase, label: "Mode de travail", value: workModeLabel(offer.workMode) },
    { icon: IconListDetails, label: "Contrat", value: contractTypeLabel(offer.contractType) },
    {
      icon: IconCash,
      label: "Gratification",
      value: offer.gratification?.trim() ? offer.gratification : "À négocier",
    },
    {
      icon: IconClock,
      label: "Date limite",
      value: priorityUntil ? `Priorité jusqu'au ${priorityUntil}` : "Postes à pourvoir — candidatures ouvertes",
    },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <NavbarWithSession />
      <main className="flex-1 pb-20 pt-28 lg:pt-32">
        <div className="mx-auto w-full max-w-[1600px] px-4 sm:px-6 lg:px-8">
          {/* Fil d'Ariane + retour */}
          <nav aria-label="Fil d'Ariane" className="flex flex-wrap items-center gap-1.5 text-[13px] text-slate-700">
            <Link href="/" className="font-medium transition-colors hover:text-brand">
              Accueil
            </Link>
            <IconChevronRight size={14} className="text-slate-300" />
            <Link href="/offres" className="font-medium transition-colors hover:text-brand">
              Offres
            </Link>
            <IconChevronRight size={14} className="text-slate-300" />
            <span aria-current="page" className="max-w-[280px] truncate font-bold text-brand sm:max-w-md">
              {offer.title}
            </span>
          </nav>
          <Link
            href="/offres"
            className="mt-3 inline-flex items-center gap-1.5 text-[13px] font-semibold text-brand transition-colors hover:text-brand-dark"
          >
            <IconArrowLeft size={15} />
            Retour au catalogue
          </Link>

          {/* En-tête de l'offre */}
          <header className="mt-6 overflow-hidden rounded-3xl border border-slate-200/80 bg-gradient-to-br from-brand-50 via-white to-gold-50 shadow-sm">
            <div className="p-6 sm:p-8">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
                <CompanyAvatar
                  name={offer.company.name}
                  logoUrl={offer.company.logoUrl}
                  size={72}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center rounded-full border border-brand/15 bg-brand/10 px-3 py-1 text-xs font-semibold text-brand">
                      {offer.sector}
                    </span>
                    {offer.exclusiveAcronym && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-gold/40 bg-gold/10 px-3 py-1 text-xs font-semibold text-gold-dark">
                        <IconLock size={13} />
                        Offre prioritaire {offer.exclusiveAcronym}
                      </span>
                    )}
                    {offer.external && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-800">
                        <IconExternalLink size={13} />
                        Offre externe
                      </span>
                    )}
                  </div>
                  <h1 className="mt-3 text-pretty text-2xl font-extrabold leading-tight text-ink sm:text-3xl">
                    {offer.title}
                  </h1>
                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-slate-700">
                    <span className="font-semibold text-ink">{offer.company.name}</span>
                    <span className="inline-flex items-center gap-1">
                      <IconMapPin size={14} className="text-brand/70" />
                      {offer.city}
                    </span>
                    {publishedOn && <span>Publiée le {publishedOn}</span>}
                  </div>
                </div>
              </div>

              {/* Informations clés */}
              <dl className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {metaItems.map((item) => (
                  <div key={item.label} className="rounded-xl border border-slate-200/70 bg-white/80 p-3">
                    <dt className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-slate-400">
                      <item.icon size={13} className="text-brand/70" />
                      {item.label}
                    </dt>
                    <dd className="mt-1 text-[12.5px] font-bold leading-snug text-ink">
                      {item.value}
                    </dd>
                  </div>
                ))}
              </dl>

              {/* Fiche publique de l'entreprise */}
              {!offer.external && offer.company.id && (
                <div className="mt-6 flex flex-col items-start justify-between gap-3 rounded-xl border border-slate-200/70 bg-white/80 p-4 sm:flex-row sm:items-center">
                  <div className="flex items-center gap-3">
                    <CompanyAvatar
                      name={offer.company.name}
                      logoUrl={offer.company.logoUrl}
                      size={44}
                    />
                    <div>
                      <p className="text-[13px] font-bold text-ink">{offer.company.name}</p>
                      <p className="text-xs text-slate-700">{offer.company.city}</p>
                    </div>
                  </div>
                  <Link
                    href={`/entreprises/${offer.company.id}`}
                    className="group inline-flex items-center gap-1.5 rounded-xl border border-brand/25 bg-white px-2 py-1 text-[13px] font-semibold text-brand transition-colors hover:border-brand hover:bg-brand/5"
                  >
                    <IconBuildingSkyscraper size={15} />
                    Voir la fiche publique de l&apos;entreprise
                    <IconArrowRight
                      size={14}
                      className="transition-transform duration-200 group-hover:translate-x-0.5"
                    />
                  </Link>
                </div>
              )}
            </div>
          </header>

          {/* Corps : contenu + encadré sticky */}
          <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_360px]">
            <div className="space-y-8">
              {/* Description */}
              <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm sm:p-7">
                <h2 className="text-lg font-bold text-ink">Description du poste</h2>
                <p className="mt-3 whitespace-pre-line text-pretty text-[14.5px] leading-relaxed text-body">
                  {offer.description}
                </p>
              </section>

              {/* Missions */}
              {offer.missions.length > 0 && (
                <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm sm:p-7">
                  <h2 className="text-lg font-bold text-ink">Missions détaillées</h2>
                  <ul className="mt-3 space-y-2.5">
                    {offer.missions.map((mission) => (
                      <li
                        key={mission}
                        className="flex items-start gap-2.5 text-[14.5px] leading-relaxed text-body"
                      >
                        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand/10 text-brand">
                          <IconCheck size={13} stroke={2.6} />
                        </span>
                        {mission}
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {/* Profil recherché / compétences */}
              {offer.skills.length > 0 && (
                <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm sm:p-7">
                  <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
                    <IconUserSearch size={18} className="text-brand" />
                    Profil recherché &amp; compétences
                  </h2>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {offer.skills.map((skill) => (
                      <span
                        key={skill}
                        className="rounded-lg bg-brand/8 px-3 py-1.5 text-[12.5px] font-semibold text-brand"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                </section>
              )}
            </div>

            {/* Encadré d'action sticky */}
            <aside className="lg:sticky lg:top-24 lg:self-start">
              <div className="rounded-2xl border border-brand/15 bg-gradient-to-b from-brand-50 to-white p-6 shadow-lg shadow-brand/10">
                <p className="text-center text-xs font-bold uppercase tracking-wider text-brand">
                  {offer.external ? "Opportunité externe" : "Prêt à postuler ?"}
                </p>
                <p className="mt-2 text-center text-pretty text-[13.5px] leading-relaxed text-body">
                  {offer.external
                    ? "Cette offre provient d'un partenaire externe : la candidature s'effectue sur son site officiel."
                    : "Créez votre compte étudiant gratuit ou connectez-vous : votre candidature part en un clic, avec votre profil et votre CV."}
                </p>
                <div className="mt-5">
                  <OfferDetailActions offer={offer} studentAuthed={studentAuthed} />
                </div>
              </div>
            </aside>
          </div>

          {/* Offres similaires */}
          {similars.length > 0 && (
            <section className="mt-14" aria-labelledby="offres-similaires-titre">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <h2 id="offres-similaires-titre" className="text-xl font-extrabold text-ink">
                    Offres similaires
                  </h2>
                  <p className="mt-1 text-[13px] text-body">
                    Autres opportunités dans le secteur « {offer.sector} » ou à {offer.city}.
                  </p>
                </div>
                <Link
                  href="/offres"
                  className="hidden shrink-0 items-center gap-1.5 text-[13px] font-semibold text-brand transition-colors hover:text-brand-dark sm:inline-flex"
                >
                  Tout voir
                  <IconArrowRight size={15} />
                </Link>
              </div>
              <div className="mt-6 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                {similars.map((similar: LandingOfferItem, index: number) => (
                  <PublicOfferCard
                    key={similar.id}
                    offer={similar}
                    index={index}
                    studentAuthed={studentAuthed}
                  />
                ))}
              </div>
            </section>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}
