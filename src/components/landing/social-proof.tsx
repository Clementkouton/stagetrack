"use client";

import {
  IconBriefcase,
  IconBuildingSkyscraper,
  IconGift,
  IconLibrary,
  IconSchool,
  IconTargetArrow,
} from "@tabler/icons-react";
import { CountUp, Reveal } from "./shared";
import type { LandingStats } from "@/lib/landing-data";

/** Franchit le seuil de présentation (1500 → « +1 500 ») pour les compteurs. */
const SHOW_PLUS_BEYOND = 1500;

interface StatItemModel {
  icon: React.ElementType;
  value: number;
  suffix: string;
  prefix?: string;
  label: string;
  sub: string;
  tone: string;
  ring: string;
}

/** KPIs RÉELS — alimentés par PostgreSQL / Neon (loadLandingData). */
function statsFromProps(stats: LandingStats): StatItemModel[] {
  return [
    {
      icon: IconGift,
      value: 100,
      suffix: " %",
      label: "Gratuit & Sans frais cachés",
      sub: "Pour les étudiants, les entreprises et les écoles",
      tone: "bg-gold/10 text-gold-dark",
      ring: "ring-gold/25",
    },
    {
      icon: IconBriefcase,
      value: stats.offers,
      suffix: "",
      prefix: stats.offers >= SHOW_PLUS_BEYOND ? "+" : "",
      label: "Offres de stage publiées",
      sub: "Vérifiées par les entreprises sur StageTrack",
      tone: "bg-brand/10 text-brand",
      ring: "ring-brand/25",
    },
    {
      icon: IconBuildingSkyscraper,
      value: stats.companies,
      suffix: "",
      prefix: stats.companies >= SHOW_PLUS_BEYOND ? "+" : "",
      label: "Entreprises inscrites",
      sub: "Qui publient et gèrent leurs stagiaires",
      tone: "bg-brand/10 text-brand",
      ring: "ring-brand/25",
    },
    {
      icon: IconSchool,
      value: stats.students,
      suffix: "",
      prefix: stats.students >= SHOW_PLUS_BEYOND ? "+" : "",
      label: "Étudiants inscrits",
      sub: "De la candidature à l'attestation finale",
      tone: "bg-brand/10 text-brand",
      ring: "ring-brand/25",
    },
    {
      icon: IconTargetArrow,
      value: stats.activeInternships,
      suffix: "",
      prefix: stats.activeInternships >= SHOW_PLUS_BEYOND ? "+" : "",
      label: "Stages actifs en ce moment",
      sub: "Suivis en temps réel par leurs tuteurs",
      tone: "bg-brand/10 text-brand",
      ring: "ring-brand/25",
    },
    {
      icon: IconLibrary,
      value: stats.universities,
      suffix: "",
      prefix: stats.universities >= SHOW_PLUS_BEYOND ? "+" : "",
      label: "Universités & instituts partenaires",
      sub: "Qui suivent leurs cohortes en temps réel",
      tone: "bg-gold/10 text-gold-dark",
      ring: "ring-gold/25",
    },
  ];
}

function StatItem({ stat, index }: { stat: StatItemModel; index: number }) {
  return (
    <Reveal
      delay={Math.min(index * 0.06, 0.3)}
      className="flex flex-col items-center gap-3 text-center sm:items-start sm:text-left"
    >
      <span
        className={`flex h-11 w-11 items-center justify-center rounded-xl ring-1 ${stat.tone} ${stat.ring}`}
      >
        <stat.icon size={20} />
      </span>
      <p className="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
        {stat.prefix ?? ""}
        <CountUp to={stat.value} suffix={stat.suffix} />
      </p>
      <div>
        <p className="text-[13px] font-bold text-ink sm:text-[15px]">{stat.label}</p>
        <p className="mt-1 text-xs leading-relaxed text-slate-700 sm:text-[13px]">{stat.sub}</p>
      </div>
    </Reveal>
  );
}

export function SocialProof({ stats }: { stats: LandingStats }) {
  const items = statsFromProps(stats);
  return (
    <section className="bg-white py-16 sm:py-20">
      <div className="mx-auto w-full max-w-[1600px] px-4 sm:px-6 lg:px-8">
        <div className="grid gap-10 rounded-3xl border border-slate-200/80 bg-gradient-to-br from-white via-white to-brand-50/60 px-6 py-12 sm:grid-cols-2 sm:px-10 lg:grid-cols-3 lg:gap-8 xl:grid-cols-6">
          {items.map((stat, index) => (
            <StatItem key={stat.label} stat={stat} index={index} />
          ))}
        </div>
      </div>
    </section>
  );
}
