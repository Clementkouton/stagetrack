"use client";

/**
 * Section « Offres de stage vérifiées » de la Landing Page.
 * -----------------------------------------------------------
 * Limite stricte à 6 offres récentes (chargées depuis Neon/Prisma,
 * complétées par des offres externes si nécessaire côté serveur).
 * Chaque carte expose DEUX boutons distincts (sans modale) :
 *   - Postuler (Vert Sapin) : étudiant connecté → /etudiant/offres?apply=…,
 *     visiteur → /auth avec retour post-connexion, externe → site source ;
 *   - Détails (contour) : page publique dédiée /offres/[id].
 * Bouton de bas de section : « Voir toutes les offres de stage
 * (N affichées sur TOTAL) » vers le catalogue public /offres.
 */
import { IconArrowRight, IconBriefcase, IconBuildingSkyscraper, IconSchool, IconUsers, IconBriefcase2, IconCertificate } from "@tabler/icons-react";
import Link from "next/link";
import type { LandingOfferItem, LandingStats } from "@/lib/landing-data";
import { Reveal, SectionBadge, SectionHeading } from "./shared";
import { PublicOfferCard } from "@/components/offers/offer-card";

export function OffersSection({
  offers,
  totalOffers,
  studentAuthed,
  stats,
}: {
  /** Les 6 offres récentes (décidées côté serveur). */
  offers: LandingOfferItem[];
  /** Nombre total d'offres publiées (libellé du CTA). */
  totalOffers: number;
  studentAuthed: boolean;
  /** Compteurs réels (Neon) affichés sous le CTA — jamais 0 si la base est peuplée. */
  stats?: LandingStats;
}) {
  return (
    <section id="offres" className="scroll-mt-24 bg-slate-50 py-20 sm:py-24">
      <div className="mx-auto w-full max-w-[1600px] px-4 sm:px-6 lg:px-8">
        <SectionHeading
          badge={
            <SectionBadge icon={<IconBriefcase size={14} />}>
              Offres de stage vérifiées
            </SectionBadge>
          }
          title={
            <>
              Explorez les dernières{" "}
              <span className="text-brand">offres de stage vérifiées</span>
            </>
          }
          subtitle="Consultez la fiche complète du poste puis postulez gratuitement en un clic. Le catalogue complet, avec recherche et filtres, est ouvert à tous."
        />

        {/* Grille : 6 offres maximum */}
        {offers.length > 0 ? (
          <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {offers.map((offer, index) => (
              <PublicOfferCard
                key={offer.id}
                offer={offer}
                index={index}
                studentAuthed={studentAuthed}
              />
            ))}
          </div>
        ) : (
          <div className="mt-10 flex flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-white/70 px-6 py-14 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand/5 text-brand">
              <IconBriefcase size={26} />
            </span>
            <h3 className="mt-4 text-lg font-bold text-ink">
              Aucune offre publiée pour l&apos;instant
            </h3>
              <p className="mt-1.5 max-w-sm text-[13px] text-body">
              Les entreprises partenaires publient régulièrement de nouvelles offres de stage.
              Revenez très vite ou inscrivez-vous pour être informé.
            </p>
          </div>
        )}

        {/* CTA bas de section : catalogue public complet */}
        <Reveal delay={0.15} className="mt-10 flex justify-center">
          <Link
            href="/offres"
            className="group inline-flex items-center gap-2 rounded-xl border-2 border-brand/20 bg-white px-6 py-3 text-[13px] font-semibold text-brand transition-all duration-200 hover:border-brand hover:bg-brand/5"
          >
            Voir toutes les offres de stage
            <span className="rounded-full bg-brand/10 px-2.5 py-0.5 text-xs font-bold text-brand">
              {offers.length} affichée{offers.length > 1 ? "s" : ""} sur {totalOffers}
            </span>
            <IconArrowRight
              size={16}
              className="transition-transform duration-200 group-hover:translate-x-0.5"
            />
          </Link>
        </Reveal>

        {/* Compteurs réels de la plateforme (base Neon, temps réel) */}
        {stats && (
          <Reveal delay={0.25} className="mt-8">
            <div className="mx-auto grid max-w-4xl grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              <LandingCounter
                icon={<IconBriefcase2 size={15} />}
                value={stats.offers}
                label="Offres publiées"
              />
              <LandingCounter
                icon={<IconBuildingSkyscraper size={15} />}
                value={stats.companies}
                label="Entreprises"
              />
              <LandingCounter
                icon={<IconUsers size={15} />}
                value={stats.students}
                label="Étudiants"
              />
              <LandingCounter
                icon={<IconCertificate size={15} />}
                value={stats.activeInternships}
                label="Stages actifs"
              />
              <LandingCounter
                icon={<IconSchool size={15} />}
                value={stats.universities}
                label="Établissements"
              />
            </div>
          </Reveal>
        )}
      </div>
    </section>
  );
}

/** Compteur réel : libellé + valeur issue de la base Neon au fil de l'eau. */
function LandingCounter({
  icon,
  value,
  label,
}: {
  icon: React.ReactNode;
  value: number;
  label: string;
}) {
  return (
    <div className="flex flex-col items-center gap-1 rounded-2xl border border-slate-200/80 bg-white px-3 py-4 text-center shadow-sm shadow-slate-100">
      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand/5 text-brand">
        {icon}
      </span>
      <p className="text-xl font-extrabold tracking-tight text-ink">
        {value.toLocaleString("fr-FR").replace(/\u202f|\u00a0/g, " ")}
      </p>
      <p className="text-[11.5px] font-medium uppercase tracking-wide text-slate-500">{label}</p>
    </div>
  );
}
