"use client";

/**
 * Navigateur d'offres du profil public entreprise (/entreprises/[id]).
 * Reçoit les offres sérialisées du Server Component, permet la consultation
 * détaillée (Dialog) et la postulation : étudiant connecté → /etudiant/offres
 * avec pré-ouverture ; visiteur → /auth avec retour automatique (?next=).
 */
import { useState } from "react";
import { motion } from "framer-motion";
import {
  IconArrowRight,
  IconBriefcase,
  IconCash,
  IconCheck,
  IconClock,
  IconLock,
  IconMapPin,
  IconSearchOff,
} from "@tabler/icons-react";
import { cn } from "@/lib/utils";
import {
  contractTypeLabel,
  workModeLabel,
  type LandingOfferItem,
} from "@/lib/landing-data";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

function applyHref(offerId: string, studentAuthed: boolean): string {
  return studentAuthed
    ? `/etudiant/offres?apply=${offerId}`
    : `/auth?role=etudiant&mode=connexion&next=${encodeURIComponent(`/etudiant/offres?apply=${offerId}`)}`;
}

export function CompanyOffersBrowser({
  offers,
  studentAuthed,
}: {
  offers: LandingOfferItem[];
  studentAuthed: boolean;
}) {
  const [selected, setSelected] = useState<LandingOfferItem | null>(null);

  if (offers.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
        <span className="flex mx-auto h-14 w-14 items-center justify-center rounded-2xl bg-brand/5 text-brand">
          <IconSearchOff size={26} />
        </span>
        <h3 className="mt-4 text-base font-bold text-ink">
          Aucune offre publiée pour le moment
        </h3>
        <p className="mt-1.5 text-[13px] text-body">
          Cette entreprise n&apos;a pas d&apos;offre de stage ouverte actuellement —
          revenez bientôt ou explorez les offres des autres entreprises partenaires.
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="grid gap-4 md:grid-cols-2">
        {offers.map((offer, index) => (
          <motion.article
            key={offer.id}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: Math.min(index * 0.05, 0.25), ease: [0.22, 1, 0.36, 1] }}
            className="group flex cursor-pointer flex-col rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-brand/30 hover:shadow-lg"
            onClick={() => setSelected(offer)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                setSelected(offer);
              }
            }}
            aria-label={`Voir les détails de l'offre ${offer.title}`}
          >
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-pretty text-[15px] font-bold leading-snug text-ink transition-colors group-hover:text-brand">
                {offer.title}
              </h3>
              {offer.exclusiveAcronym && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-gold/40 bg-gold/10 px-2.5 py-1 text-[13.5px] font-semibold text-gold-dark">
                  <IconLock size={12} />
                  Exclusif {offer.exclusiveAcronym}
                </span>
              )}
            </div>

            <dl className="mt-3.5 grid grid-cols-1 gap-x-3 gap-y-2 text-[13px] sm:grid-cols-2">
              <div className="flex items-center gap-1.5 text-slate-700">
                <IconMapPin size={14} className="shrink-0 text-brand/70" />
                <dd className="truncate font-medium">{offer.city}</dd>
              </div>
              <div className="flex items-center gap-1.5 text-slate-700">
                <IconClock size={14} className="shrink-0 text-brand/70" />
                <dd className="truncate font-medium">{offer.duration}</dd>
              </div>
              <div className="flex items-center gap-1.5 text-slate-700">
                <IconBriefcase size={14} className="shrink-0 text-brand/70" />
                <dd className="truncate font-medium">{workModeLabel(offer.workMode)}</dd>
              </div>
              <div className="flex items-center gap-1.5 text-slate-700">
                <IconCash size={14} className="shrink-0 text-brand/70" />
                <dd className="truncate font-medium">{offer.gratification || "À négocier"}</dd>
              </div>
            </dl>

            {offer.skills.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {offer.skills.slice(0, 3).map((skill) => (
                  <span key={skill} className="rounded-md bg-slate-100 px-2 py-1 text-[13.5px] font-medium text-slate-700">
                    {skill}
                  </span>
                ))}
              </div>
            )}

            <div className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-3.5">
              <a
                href={applyHref(offer.id, studentAuthed)}
                onClick={(e) => e.stopPropagation()}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand px-3 py-2.5 text-[13px] font-semibold text-white shadow-sm transition-colors hover:bg-brand-dark"
              >
                <IconCheck size={15} stroke={2.4} />
                Postuler à cette offre
              </a>
              <span className="shrink-0 text-[13.5px] text-slate-400">{offer.postedLabel}</span>
            </div>
          </motion.article>
        ))}
      </div>

      {/* Fiche détaillée */}
      <Dialog open={selected !== null} onOpenChange={(open) => (!open ? setSelected(null) : undefined)}>
        <DialogContent className="max-h-[90vh] sm:max-w-2xl overflow-y-auto rounded-2xl border-slate-200/80 p-0">
          {selected && (
            <>
              <DialogHeader className="space-y-0 border-b border-slate-100 bg-slate-50/70 p-6 text-left">
                <DialogTitle className="text-pretty text-lg font-bold leading-snug text-ink sm:text-xl">
                  {selected.title}
                </DialogTitle>
                <DialogDescription className="mt-1 text-[13px] font-medium text-slate-700">
                  {selected.company.name} · {selected.city} · {workModeLabel(selected.workMode)} ·{" "}
                  {contractTypeLabel(selected.contractType)}
                </DialogDescription>
                <DialogClose className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-800" />
              </DialogHeader>
              <div className="space-y-5 p-6">
                <p className="whitespace-pre-line text-pretty text-[14px] leading-relaxed text-body">
                  {selected.description}
                </p>
                {selected.missions.length > 0 && (
                  <section>
                    <h4 className="text-[13px] font-bold text-ink">Missions principales</h4>
                    <ul className="mt-2 space-y-1.5">
                      {selected.missions.map((mission) => (
                        <li key={mission} className="flex items-start gap-2 text-[14px] leading-relaxed text-body">
                          <IconCheck size={15} className="mt-0.5 shrink-0 text-brand" />
                          {mission}
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
                {selected.skills.length > 0 && (
                  <section>
                    <h4 className="text-[13px] font-bold text-ink">Profil recherché & compétences</h4>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {selected.skills.map((skill) => (
                        <span key={skill} className={cn("rounded-md bg-brand/8 px-2.5 py-1 text-[12px] font-semibold text-brand")}>
                          {skill}
                        </span>
                      ))}
                    </div>
                  </section>
                )}
                <div className="flex flex-col gap-2.5 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs text-slate-400">{selected.postedLabel}</p>
                  <a
                    href={applyHref(selected.id, studentAuthed)}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand px-5 py-3 text-[13px] font-semibold text-white shadow-md shadow-brand/20 transition-colors hover:bg-brand-dark"
                  >
                    Postuler à cette offre
                    <IconArrowRight size={15} />
                  </a>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
