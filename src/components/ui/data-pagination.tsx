"use client";

/**
 * DataPagination — pagination réutilisable du portail StageTrack.
 * ---------------------------------------------------------------
 * - Compteur « Affichage de X à Y sur Z [itemLabel] » ;
 * - Boutons « Précédent » / « Suivant » + numéros de pages cliquables
 *   avec ellipses (1, 2, 3, …, N), page active en Bleu Royal (bg-brand) ;
 * - Remontée fluide en haut de la section (scrollRef) ou de la page
 *   à chaque changement de page.
 * Typage strict : aucune dépendance au contexte, 100 % contrôlé par le parent.
 */
import { useCallback } from "react";
import type { RefObject } from "react";
import { IconChevronLeft, IconChevronRight } from "@tabler/icons-react";
import { cn } from "@/lib/utils";

interface DataPaginationProps {
  /** Page active (1-indexée). */
  currentPage: number;
  /** Nombre total de pages (>= 1). */
  totalPages: number;
  /** Nombre total d'éléments filtrés (pour le compteur). */
  totalItems: number;
  /** Nombre d'éléments par page. */
  pageSize: number;
  /** Callback de changement de page (le parent met à jour son state). */
  onPageChange: (page: number) => void;
  /** Libellé des éléments, ex. « offres », « entreprises », « résultats ». */
  itemLabel?: string;
  /** Cible du défilement fluide au changement de page (défaut : haut de page). */
  scrollRef?: RefObject<HTMLElement | null>;
}

/** Construit la liste des numéros de pages avec ellipses : 1 … 4 5 6 … 12. */
function buildPageList(current: number, total: number): (number | "ellipsis-start" | "ellipsis-end")[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages: (number | "ellipsis-start" | "ellipsis-end")[] = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  if (start > 2) pages.push("ellipsis-start");
  for (let p = start; p <= end; p += 1) pages.push(p);
  if (end < total - 1) pages.push("ellipsis-end");
  pages.push(total);
  return pages;
}

export function DataPagination({
  currentPage,
  totalPages,
  totalItems,
  pageSize,
  onPageChange,
  itemLabel = "résultats",
  scrollRef,
}: DataPaginationProps) {
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const firstItem = (safePage - 1) * pageSize + 1;
  const lastItem = Math.min(safePage * pageSize, totalItems);
  const pageList = buildPageList(safePage, totalPages);

  const goTo = useCallback(
    (page: number) => {
      if (page < 1 || page > totalPages || page === safePage) return;
      onPageChange(page);
      // Remontée fluide en haut de la section (ou de la page par défaut).
      if (scrollRef?.current) {
        scrollRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
      } else {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    },
    [onPageChange, safePage, scrollRef, totalPages],
  );

  // Rien à paginer : le composant ne s'affiche pas.
  if (totalItems === 0 || totalPages <= 0) return null;

  return (
    <nav
      aria-label="Pagination des résultats"
      className="mt-8 flex flex-col items-center gap-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between"
    >
      {/* Compteur */}
      <p className="text-[13px] text-slate-600" aria-live="polite">
        Affichage de{" "}
        <span className="font-bold text-ink">
          {firstItem} à {lastItem}
        </span>{" "}
        sur <span className="font-bold text-brand">{totalItems}</span> {itemLabel}
      </p>

      {/* Contrôles */}
      <div className="flex items-center gap-1.5">
        {/* Précédent */}
        <button
          type="button"
          onClick={() => goTo(safePage - 1)}
          disabled={safePage <= 1}
          aria-label="Page précédente"
          className={cn(
            "inline-flex h-9 items-center gap-1 rounded-xl px-3 text-[13px] font-semibold transition-all duration-200",
            safePage <= 1
              ? "cursor-not-allowed bg-slate-50 text-slate-300"
              : "border border-slate-200/80 bg-white text-slate-700 hover:border-brand/30 hover:text-brand",
          )}
        >
          <IconChevronLeft size={15} />
          <span className="hidden sm:inline">Précédent</span>
        </button>

        {/* Numéros de pages avec ellipses */}
        <div className="flex items-center gap-1">
          {pageList.map((entry) => {
            if (entry === "ellipsis-start" || entry === "ellipsis-end") {
              return (
                <span
                  key={entry}
                  aria-hidden
                  className="flex h-9 w-6 items-center justify-center text-[13px] font-bold text-slate-400"
                >
                  …
                </span>
              );
            }
            const isActive = entry === safePage;
            return (
              <button
                key={entry}
                type="button"
                onClick={() => goTo(entry)}
                aria-current={isActive ? "page" : undefined}
                aria-label={`Page ${entry}`}
                className={cn(
                  "h-9 min-w-9 rounded-xl px-2 text-[13px] font-bold transition-all duration-200",
                  isActive
                    ? "bg-brand text-white shadow-md shadow-brand/25"
                    : "border border-slate-200/80 bg-white text-slate-700 hover:border-brand/30 hover:text-brand",
                )}
              >
                {entry}
              </button>
            );
          })}
        </div>

        {/* Suivant */}
        <button
          type="button"
          onClick={() => goTo(safePage + 1)}
          disabled={safePage >= totalPages}
          aria-label="Page suivante"
          className={cn(
            "inline-flex h-9 items-center gap-1 rounded-xl px-3 text-[13px] font-semibold transition-all duration-200",
            safePage >= totalPages
              ? "cursor-not-allowed bg-slate-50 text-slate-300"
              : "border border-slate-200/80 bg-white text-slate-700 hover:border-brand/30 hover:text-brand",
          )}
        >
          <span className="hidden sm:inline">Suivant</span>
          <IconChevronRight size={15} />
        </button>
      </div>
    </nav>
  );
}
