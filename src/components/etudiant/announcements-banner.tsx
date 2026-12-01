"use client";

/**
 * Bandeau « Notes de service » du département (Pilier 2 n°1, côté étudiant).
 * ---------------------------------------------------------------------------
 * Cartes épinglées style Or Académique publiées par le Chef de Département :
 * titre, contenu, auteur et compte à rebours J-X (calculé côté serveur et
 * reçu ici sous forme de chaîne déjà formatée — props sérialisables).
 */
import {
  IconCalendarClock,
  IconPinned,
  IconSpeakerphone,
} from "@tabler/icons-react";
import { Badge } from "@/components/ui/badge";
import type { AnnouncementItem } from "@/lib/etudiant-data";
import { cn } from "@/lib/utils";

export function AnnouncementsBanner({ items }: { items: AnnouncementItem[] }) {
  if (items.length === 0) return null;

  return (
    <section aria-label="Notes de service du département" className="space-y-3">
      <div className="flex items-center gap-2">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gold-50 text-gold-dark">
          <IconSpeakerphone size={17} />
        </span>
        <div>
          <h2 className="text-[13px] font-bold uppercase tracking-wide text-ink">Notes de service</h2>
          <p className="text-xs text-body">Communications officielles du Chef de Département</p>
        </div>
        <Badge variant="outline" className="ml-auto shrink-0 border-gold/40 bg-gold-50 text-[13.5px] font-bold text-gold-dark">
          <IconPinned size={12} className="mr-1" />
          {items.length} épinglée{items.length > 1 ? "s" : ""}
        </Badge>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        {items.map((item) => (
          <article
            key={item.id}
            className="flex flex-col gap-2 rounded-2xl border border-gold/35 bg-gold-50/70 p-4 shadow-sm"
          >
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-[13px] font-bold leading-snug text-ink">{item.title}</h3>
              {item.countdown ? (
                <Badge
                  variant="outline"
                  className={cn(
                    "shrink-0 gap-1 border text-[13.5px] font-bold",
                    item.deadlineActive
                      ? "border-gold bg-gold text-white"
                      : "border-slate-300 bg-slate-100 text-slate-700",
                  )}
                >
                  <IconCalendarClock size={12} />
                  {item.countdown}
                </Badge>
              ) : null}
            </div>
            <p className="whitespace-pre-line text-xs leading-relaxed text-body">{item.content}</p>
            <div className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-0.5 pt-1 text-[13.5px] text-slate-700">
              <span className="font-semibold text-ink">{item.authorName}</span>
              <span aria-hidden>·</span>
              <span>Publié le {item.publishedLabel}</span>
              {item.deadlineLabel ? (
                <>
                  <span aria-hidden>·</span>
                  <span>Échéance : {item.deadlineLabel}</span>
                </>
              ) : null}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
