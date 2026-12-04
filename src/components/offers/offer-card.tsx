"use client";

/**
 * Carte d'offre publique partagée (landing + catalogue /offres + similaires).
 * Logo réel, badges (secteur / exclusivité / externe), métadonnées clés et
 * DEUX actions : Postuler (Vert Sapin) + Détails (contour, fiche /offres/[id]).
 */
import { motion } from "framer-motion";
import {
  IconBriefcase,
  IconCash,
  IconClock,
  IconExternalLink,
  IconLock,
  IconMapPin,
} from "@tabler/icons-react";
import { contractTypeLabel, workModeLabel, type LandingOfferItem } from "@/lib/landing-data";
import { CompanyAvatar, DetailsButton, PostulerButton } from "@/components/offers/shared";

export function PublicOfferCard({
  offer,
  index,
  studentAuthed,
}: {
  offer: LandingOfferItem;
  index: number;
  studentAuthed: boolean;
}) {
  return (
    <motion.article
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ duration: 0.45, delay: Math.min(index * 0.05, 0.25), ease: [0.22, 1, 0.36, 1] }}
      className="group flex h-full flex-col rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all duration-300 hover:-translate-y-1 hover:border-brand/25 hover:shadow-[0_16px_40px_-16px_rgba(11,57,60,0.25)]"
    >
      {/* En-tête : logo réel + infos */}
      <div className="flex items-start gap-3.5">
        <CompanyAvatar name={offer.company.name} logoUrl={offer.company.logoUrl} />
        <div className="min-w-0 flex-1">
          <h3 className="text-pretty text-[15px] font-bold leading-snug text-ink transition-colors group-hover:text-brand">
            {offer.title}
          </h3>
          <p className="mt-0.5 truncate text-[13px] font-medium text-slate-700">
            {offer.company.name}
          </p>
        </div>
      </div>

      {/* Badges : secteur + exclusivité / externe */}
      <div className="mt-4 flex flex-wrap items-center gap-1.5">
        <span className="inline-flex items-center rounded-full border border-brand/10 bg-brand/10 px-2.5 py-1 text-[13.5px] font-semibold text-brand">
          {offer.sector}
        </span>
        {offer.exclusiveAcronym && (
          <span className="inline-flex items-center gap-1 rounded-full border border-gold/40 bg-gold/10 px-2.5 py-1 text-[13.5px] font-semibold text-gold-dark">
            <IconLock size={12} />
            Exclusif {offer.exclusiveAcronym}
          </span>
        )}
        {offer.external && (
          <span className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-slate-100 px-2.5 py-1 text-[13.5px] font-semibold text-slate-800">
            <IconExternalLink size={12} />
            Offre externe
          </span>
        )}
      </div>

      {/* Métadonnées */}
      <dl className="mt-4 grid grid-cols-1 gap-x-3 gap-y-2.5 text-[13px] sm:grid-cols-2">
        <div className="flex items-center gap-1.5 text-slate-700">
          <IconMapPin size={15} className="shrink-0 text-brand/70" />
          <dd className="truncate font-medium">{offer.city}</dd>
        </div>
        <div className="flex items-center gap-1.5 text-slate-700">
          <IconClock size={15} className="shrink-0 text-brand/70" />
          <dd className="font-medium">{offer.duration}</dd>
        </div>
        <div className="flex items-center gap-1.5 text-slate-700">
          <IconBriefcase size={15} className="shrink-0 text-brand/70" />
          <dd className="truncate font-medium">{workModeLabel(offer.workMode)}</dd>
        </div>
        <div className="flex items-center gap-1.5 text-slate-700">
          <IconCash size={15} className="shrink-0 text-brand/70" />
          <dd className="truncate font-medium">{offer.gratification || "À négocier"}</dd>
        </div>
      </dl>

      {/* Compétences */}
      {offer.skills.length > 0 && (
        <div className="mt-3.5 flex flex-wrap gap-1.5">
          {offer.skills.slice(0, 3).map((skill) => (
            <span
              key={skill}
              className="rounded-md bg-slate-100 px-2 py-1 text-[13.5px] font-medium text-slate-700"
            >
              {skill}
            </span>
          ))}
        </div>
      )}

      {/* Actions : Postuler (Vert Sapin) + Détails (contour) */}
      <div className="mt-auto flex items-center gap-2 border-t border-slate-100 pt-5">
        <PostulerButton offer={offer} studentAuthed={studentAuthed} />
        <DetailsButton offer={offer} />
      </div>
      <p className="mt-2.5 text-[13.5px] text-slate-400">
        {offer.postedLabel} · {contractTypeLabel(offer.contractType)}
      </p>
    </motion.article>
  );
}
