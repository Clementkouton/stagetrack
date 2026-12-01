"use client";

/**
 * <AnnouncementsBanner /> — bandeau épinglé des notes de service publiées par
 * le Chef de Département (DepartmentAnnouncement ciblant l'encadrement) :
 * titre, contenu, auteur, cible et compte à rebours J-X avant échéance.
 * Style or académique, responsive, défilement si plusieurs notes.
 */
import { IconCalendarDue, IconPin, IconSpeakerphone } from "@tabler/icons-react";
import { Badge } from "@/components/ui/badge";
import type { AnnouncementItem } from "@/lib/maitre-coordination";
import { formatDateFr } from "@/lib/entreprise-format";
import { cn } from "@/lib/utils";

export function AnnouncementsBanner({ announcements }: { announcements: AnnouncementItem[] }) {
  if (announcements.length === 0) return null;

  return (
    <section aria-label="Notes de service du département" className="space-y-1.5">
      <p className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-widest text-gold-dark">
        <IconPin size={12} />
        Notes de service épinglées — Département
      </p>
      <div className="max-h-96 space-y-2 overflow-y-auto pr-1 [scrollbar-color:var(--color-gold)_transparent] [scrollbar-width:thin]">
        {announcements.map((a) => (
          <article
            key={a.id}
            className="flex items-start gap-3 rounded-xl border border-gold/40 bg-gold-50/80 p-3.5 shadow-sm"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gold/20 text-gold-dark">
              <IconSpeakerphone size={17} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <h3 className="text-[13px] font-bold leading-snug text-ink">{a.title}</h3>
                {a.countdown ? (
                  <Badge
                    variant="outline"
                    className={cn(
                      "shrink-0 rounded-md text-[11px] font-bold",
                      a.isExpired
                        ? "border-slate-300 bg-white text-slate-700"
                        : "border-gold/50 bg-white text-gold-dark",
                    )}
                  >
                    <IconCalendarDue size={10} className="mr-0.5" />
                    {a.countdown}
                  </Badge>
                ) : null}
                <Badge
                  variant="outline"
                  className="hidden shrink-0 rounded-md border-gold/30 bg-white/70 text-[11px] font-semibold text-gold-dark sm:inline-flex"
                >
                  {a.audienceLabel}
                </Badge>
              </div>
              <p className="mt-1 whitespace-pre-line text-[12px] leading-relaxed text-body">{a.content}</p>
              <p className="mt-1.5 text-[12px] font-medium text-slate-700">
                Publié par {a.authorName} · {formatDateFr(a.createdAtISO)}
                {a.deadlineISO ? ` · échéance : ${formatDateFr(a.deadlineISO)}` : ""}
              </p>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
