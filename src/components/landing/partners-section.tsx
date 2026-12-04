"use client";

import { motion } from "framer-motion";
import {
  IconArrowRight,
  IconBriefcase,
  IconBuildingSkyscraper,
  IconLibrary,
  IconMapPin,
  IconSchool,
  IconUsersGroup,
} from "@tabler/icons-react";
import Link from "next/link";
import { useState } from "react";
import { Reveal, SectionBadge, SectionHeading } from "./shared";
import { initialsOf, type LandingCompanyItem, type LandingUniversityItem } from "@/lib/landing-data";

/* ------------------------------ Carte entreprise --------------------------- */

function CompanyCard({ company, index }: { company: LandingCompanyItem; index: number }) {
  const [logoFailed, setLogoFailed] = useState(false);
  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.5, delay: Math.min(index * 0.05, 0.3), ease: [0.22, 1, 0.36, 1] }}
      className="h-full"
    >
      <Link
        href={`/entreprises/${company.id}`}
        className="group flex h-full min-w-0 flex-col rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all duration-300 hover:-translate-y-1 hover:border-brand/30 hover:shadow-[0_16px_40px_-16px_rgba(11,57,60,0.25)]"
        aria-label={`Voir le profil public de ${company.name}`}
      >
        <div className="flex items-start gap-3.5">
          {company.logoUrl && !logoFailed ? (
            <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-sm">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={company.logoUrl}
                alt={`Logo ${company.name}`}
                className="h-full w-full object-contain p-1"
                onError={() => setLogoFailed(true)}
              />
            </span>
          ) : (
            <span
              aria-hidden
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand to-brand-dark text-[13px] font-extrabold text-white shadow-sm ring-1 ring-gold/40"
            >
              {initialsOf(company.name)}
            </span>
          )}
          <div className="min-w-0 flex-1">
            {/* break-words : un nom long (« Management Sciences for Health Bénin ») passe
                à la ligne au lieu d'être tronqué ou de pousser la carte hors écran */}
            <h3 className="break-words text-[15px] font-bold text-ink transition-colors group-hover:text-brand">
              {company.name}
            </h3>
            <p className="mt-0.5 flex items-center gap-1 truncate text-[12.5px] font-medium text-slate-700">
              <IconMapPin size={13} className="shrink-0 text-brand/60" />
              {company.city}
            </p>
          </div>
          <IconArrowRight
            size={16}
            className="mt-1 shrink-0 text-slate-300 transition-all duration-200 group-hover:translate-x-0.5 group-hover:text-brand"
          />
        </div>

        {/* line-clamp-3 + break-words : description bornée sur 3 lignes, jamais coupée au milieu d'un mot à droite */}
        <p className="mt-3.5 line-clamp-3 break-words text-pretty text-[13px] leading-relaxed text-body">
          {company.description}
        </p>

        {/* flex-wrap : les badges compteurs ne se superposent jamais sur petit écran */}
        <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-brand/10 bg-brand/10 px-2.5 py-1 text-[13.5px] font-semibold text-brand">
            <IconBriefcase size={12} />
            {company.openOffers} offre{company.openOffers > 1 ? "s" : ""} ouverte
            {company.openOffers > 1 ? "s" : ""}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-gold/30 bg-gold/10 px-2.5 py-1 text-[13.5px] font-semibold text-gold-dark">
            <IconUsersGroup size={12} />
            {company.internsCount} stagiaire{company.internsCount > 1 ? "s" : ""}
          </span>
        </div>
      </Link>
    </motion.div>
  );
}

/* ------------------------------ Carte université --------------------------- */

function UniversityCard({ university, index }: { university: LandingUniversityItem; index: number }) {
  const [logoFailed, setLogoFailed] = useState(false);
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96 }}
      whileInView={{ opacity: 1, scale: 1 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.45, delay: Math.min(index * 0.05, 0.3), ease: [0.22, 1, 0.36, 1] }}
      className="flex items-center gap-3.5 rounded-2xl border border-slate-200/80 bg-white px-4 py-3.5 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-gold/40 hover:shadow-md"
    >
      {university.logoUrl && !logoFailed ? (
        <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200/80 bg-white">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={university.logoUrl}
            alt={`Logo ${university.name}`}
            className="h-full w-full object-contain p-0.5"
            onError={() => setLogoFailed(true)}
          />
        </span>
      ) : (
        <span
          aria-hidden
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-gold/30 bg-gold/10 text-gold-dark"
        >
          <IconLibrary size={20} />
        </span>
      )}
      <div className="min-w-0">
        <p className="truncate text-[13.5px] font-bold text-ink">{university.name}</p>
        <p className="truncate text-[13px] font-semibold uppercase tracking-wide text-gold-dark">
          {university.acronym}
          {university.city ? ` · ${university.city}` : ""}
        </p>
      </div>
    </motion.div>
  );
}

/* ------------------------------- Section ----------------------------------- */

export function PartnersSection({
  companies,
  universities,
}: {
  companies: LandingCompanyItem[];
  universities: LandingUniversityItem[];
}) {
  return (
    <section id="entreprises" className="scroll-mt-24 bg-white py-20 sm:py-24">
      <div className="mx-auto w-full max-w-[1600px] px-4 sm:px-6 lg:px-8">
        <SectionHeading
          badge={
            <SectionBadge variant="gold" icon={<IconBuildingSkyscraper size={14} />}>
              Écosystème réel — alimenté par la base StageTrack
            </SectionBadge>
          }
          title={
            <>
              Les entreprises et universités{" "}
              <span className="text-brand">déjà inscrits sur la plateforme</span>
            </>
          }
          subtitle="Chaque entreprise inscrite possède une fiche publique : ses offres ouvertes, ses stagiaires accompagnés. Cliquez pour explorer."
        />

        {/* Entreprises inscrites */}
        {companies.length > 0 ? (
          <div className="mt-12 grid min-w-0 gap-5 sm:grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
            {companies.map((company, index) => (
              <CompanyCard key={company.id} company={company} index={index} />
            ))}
          </div>
        ) : (
          <div className="mt-12 rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 px-6 py-12 text-center">
            <IconBuildingSkyscraper size={28} className="mx-auto text-slate-300" />
              <p className="mt-3 text-[13px] font-semibold text-ink">
              Les premières entreprises inscrites apparaîtront ici en temps réel.
            </p>
            <Link
              href="/auth?role=entreprise&mode=inscription"
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-[13px] font-semibold text-white shadow-md shadow-brand/20 transition-colors hover:bg-brand-dark"
            >
              <IconBuildingSkyscraper size={15} />
              Inscrire mon entreprise — Gratuit
            </Link>
          </div>
        )}

        <div className={companies.length > 0 ? "mt-8 flex justify-center" : "mt-0 flex justify-center"}>
          <Link
            href="/partenaires"
            className="group inline-flex items-center gap-2 rounded-xl border-2 border-brand/20 bg-white px-6 py-3 text-[13px] font-semibold text-brand transition-all duration-200 hover:border-brand hover:bg-brand/5"
          >
            Voir l&apos;annuaire complet des partenaires
            <IconArrowRight size={16} className="transition-transform duration-200 group-hover:translate-x-0.5" />
          </Link>
        </div>

        {/* Universités & instituts partenaires */}
        {universities.length > 0 && (
          <div className="w-full min-w-0">
            <Reveal className="mt-12 sm:mt-16">
              <div className="flex flex-wrap items-center justify-center gap-2 text-center">
                <IconSchool size={18} className="shrink-0 text-gold-dark" />
                <h3 className="text-lg font-bold tracking-tight text-ink sm:text-xl">
                  Universités &amp; Instituts partenaires
                </h3>
              </div>
              <p className="mx-auto mt-2 max-w-2xl text-center text-[13px] leading-relaxed text-body">
                Direction des Stages, chefs de département et maîtres de mémoire suivent leurs
                cohortes en temps réel sur StageTrack.
              </p>
            </Reveal>
            <div className="mt-8 grid w-full min-w-0 grid-cols-1 gap-3.5 sm:grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
              {universities.map((university, index) => (
                <div key={university.id} className="min-w-0">
                  <UniversityCard university={university} index={index} />
                </div>
              ))}
            </div>
          </div>
        )}

      </div>
    </section>
  );
}
