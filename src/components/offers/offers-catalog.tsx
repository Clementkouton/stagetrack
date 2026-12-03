"use client";

/**
 * Catalogue public des offres de stage (/offres) — ouvert à tous.
 * -----------------------------------------------------------------
 * Recherche plein texte (mot-clé / compétence / entreprise) + filtres :
 * Ville, Domaine / Secteur, Mode de travail, Durée et Gratification.
 * Les offres externes agrégées portent le badge « Offre externe ».
 * Chaque carte propose Postuler (Vert Sapin) et Détails (fiche publique).
 * Pagination complète : 12 / 24 / 48 offres par page (12 par défaut),
 * retour automatique à la page 1 dès qu'un filtre change et remontée
 * fluide en haut de la section à chaque changement de page.
 */
import { AnimatePresence, motion } from "framer-motion";
import {
  IconAdjustmentsHorizontal,
  IconArrowRight,
  IconBriefcase,
  IconRotate,
  IconSearch,
  IconSearchOff,
} from "@tabler/icons-react";
import { useMemo, useRef, useState } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DataPagination } from "@/components/ui/data-pagination";
import type { LandingOfferItem } from "@/lib/landing-data";
import { workModeLabel } from "@/lib/landing-data";
import { cn } from "@/lib/utils";
import { PublicOfferCard } from "@/components/offers/offer-card";

/** Valeurs distinctes triées d'une liste d'offres. */
function distinct(values: string[]): string[] {
  return [...new Set(values.filter((v) => v && v.trim() !== ""))].sort((a, b) =>
    a.localeCompare(b, "fr"),
  );
}

/** Filtre gratification : Toutes / Rémunérée / À négocier. */
type GratificationFilter = "toutes" | "remuneree" | "a-negocier";

/** Tailles de page proposées sur le catalogue public. */
const PAGE_SIZES = [12, 24, 48] as const;

export function OffersCatalog({
  offers,
  studentAuthed,
}: {
  offers: LandingOfferItem[];
  studentAuthed: boolean;
}) {
  const [query, setQuery] = useState("");
  const [city, setCity] = useState("Toutes");
  const [sector, setSector] = useState("Tous");
  const [workMode, setWorkMode] = useState("tous");
  const [duration, setDuration] = useState("toutes");
  const [gratification, setGratification] = useState<GratificationFilter>("toutes");
  const [pageSize, setPageSize] = useState<number>(12);
  const [page, setPage] = useState(1);
  const resultsTopRef = useRef<HTMLDivElement | null>(null);

  const options = useMemo(() => {
    const local = offers.filter((o) => !o.external);
    return {
      cities: distinct(offers.map((o) => o.city)),
      sectors: distinct(offers.map((o) => o.sector)),
      workModes: distinct(offers.map((o) => o.workMode)),
      durations: distinct(offers.map((o) => o.duration)),
      hasGratified: local.some((o) => (o.gratification ?? "").trim() !== ""),
    };
  }, [offers]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return offers.filter((offer) => {
      const matchesQuery =
        q === "" ||
        offer.title.toLowerCase().includes(q) ||
        offer.company.name.toLowerCase().includes(q) ||
        offer.sector.toLowerCase().includes(q) ||
        offer.skills.some((skill) => skill.toLowerCase().includes(q));
      const matchesCity = city === "Toutes" || offer.city === city;
      const matchesSector = sector === "Tous" || offer.sector === sector;
      const matchesWorkMode =
        workMode === "tous" || offer.workMode === workMode;
      const matchesDuration = duration === "toutes" || offer.duration === duration;
      const grat = (offer.gratification ?? "").trim();
      const matchesGratification =
        gratification === "toutes" ||
        (gratification === "remuneree" && grat !== "") ||
        (gratification === "a-negocier" && grat === "");
      return (
        matchesQuery &&
        matchesCity &&
        matchesSector &&
        matchesWorkMode &&
        matchesDuration &&
        matchesGratification
      );
    });
  }, [offers, query, city, sector, workMode, duration, gratification]);

  /** Toute modification de filtre ramène à la page 1. */
  const backToFirstPage = (): void => setPage(1);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paged = useMemo(
    () => filtered.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filtered, safePage, pageSize],
  );

  const hasActiveFilters =
    query.trim() !== "" ||
    city !== "Toutes" ||
    sector !== "Tous" ||
    workMode !== "tous" ||
    duration !== "toutes" ||
    gratification !== "toutes";

  const resetFilters = (): void => {
    setQuery("");
    setCity("Toutes");
    setSector("Tous");
    setWorkMode("tous");
    setDuration("toutes");
    setGratification("toutes");
    setPage(1);
  };

  const selectTrigger =
    "h-11 w-full min-w-0 rounded-xl border-slate-200/80 bg-slate-50/60 text-[13px] text-ink focus-visible:ring-brand/20 [&>span]:truncate";

  return (
    <div>
      {/* Barre de recherche + filtres */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
        <div className="grid gap-3 lg:grid-cols-3">
          {/* Recherche libre */}
          <label className="relative block lg:col-span-2">
            <span className="sr-only">Rechercher un stage par mot-clé ou compétence</span>
            <IconSearch
              size={17}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                backToFirstPage();
              }}
              placeholder="Mot-clé, compétence, entreprise… (ex. React, comptabilité, Orange)"
              className="h-11 w-full rounded-xl border border-slate-200/80 bg-slate-50/60 pl-10 pr-3 text-[13px] text-ink placeholder:text-slate-400 transition-colors focus:border-brand/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand/15"
            />
          </label>

          {/* Filtre Ville */}
          <Select
            value={city}
            onValueChange={(v) => {
              setCity(v);
              backToFirstPage();
            }}
          >
            <SelectTrigger className={selectTrigger} aria-label="Filtrer par ville">
              <SelectValue placeholder="Ville" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="Toutes">Toutes les villes</SelectItem>
              {options.cities.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {/* Filtre Domaine / Secteur */}
          <Select
            value={sector}
            onValueChange={(v) => {
              setSector(v);
              backToFirstPage();
            }}
          >
            <SelectTrigger className={selectTrigger} aria-label="Filtrer par domaine ou secteur">
              <SelectValue placeholder="Secteur" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="Tous">Tous les secteurs</SelectItem>
              {options.sectors.map((s) => (
                <SelectItem key={s} value={s}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Filtre Mode de travail */}
          <Select
            value={workMode}
            onValueChange={(v) => {
              setWorkMode(v);
              backToFirstPage();
            }}
          >
            <SelectTrigger className={selectTrigger} aria-label="Filtrer par mode de travail">
              <SelectValue placeholder="Mode de travail" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="tous">Tous les modes</SelectItem>
              {options.workModes.map((m) => (
                <SelectItem key={m} value={m}>
                  {workModeLabel(m)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Filtre Durée */}
          <Select
            value={duration}
            onValueChange={(v) => {
              setDuration(v);
              backToFirstPage();
            }}
          >
            <SelectTrigger className={selectTrigger} aria-label="Filtrer par durée">
              <SelectValue placeholder="Durée" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="toutes">Toutes les durées</SelectItem>
              {options.durations.map((d) => (
                <SelectItem key={d} value={d}>
                  {d}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Filtre Gratification */}
          <Select
            value={gratification}
            onValueChange={(v) => {
              setGratification(v as GratificationFilter);
              backToFirstPage();
            }}
          >
            <SelectTrigger className={selectTrigger} aria-label="Filtrer par gratification">
              <SelectValue placeholder="Gratification" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="toutes">Toutes les gratifications</SelectItem>
              {options.hasGratified && (
                <SelectItem value="remuneree">Avec gratification</SelectItem>
              )}
              <SelectItem value="a-negocier">À négocier</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2">
            <IconAdjustmentsHorizontal size={14} className="text-slate-400" />
            <p className="text-xs text-slate-700" aria-live="polite">
              <span className="font-bold text-brand">{filtered.length}</span> offre
              {filtered.length > 1 ? "s" : ""} correspond
              {filtered.length > 1 ? "ent" : ""} à votre recherche
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {/* Taille de page : 12 / 24 / 48 */}
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-slate-500">Par page :</span>
              <Select
                value={String(pageSize)}
                onValueChange={(v) => {
                  setPageSize(Number(v));
                  backToFirstPage();
                }}
              >
                <SelectTrigger
                  className="h-9 w-[74px] rounded-xl border-slate-200/80 bg-slate-50/60 text-[13px] font-bold text-ink focus-visible:ring-brand/20 [&>span]:truncate"
                  aria-label="Nombre d'offres par page"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PAGE_SIZES.map((size) => (
                    <SelectItem key={size} value={String(size)}>
                      {size}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <button
              type="button"
              onClick={resetFilters}
              disabled={!hasActiveFilters}
              className={cn(
                "inline-flex h-9 items-center justify-center gap-1.5 rounded-xl px-4 text-[13px] font-semibold transition-all duration-200",
                hasActiveFilters
                  ? "bg-brand/5 text-brand hover:bg-brand/10"
                  : "cursor-not-allowed bg-slate-50 text-slate-300",
              )}
            >
              <IconRotate size={15} />
              Réinitialiser
            </button>
          </div>
        </div>
      </div>

      {/* Ancre de remontée fluide au changement de page */}
      <div ref={resultsTopRef} aria-hidden className="scroll-mt-24" />

      {/* Résultats paginés */}
      {paged.length > 0 ? (
        <motion.div layout className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          <AnimatePresence mode="popLayout">
            {paged.map((offer, index) => (
              <PublicOfferCard
                key={offer.id}
                offer={offer}
                index={index}
                studentAuthed={studentAuthed}
              />
            ))}
          </AnimatePresence>
        </motion.div>
      ) : (
        <div className="mt-8 flex flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-white/70 px-6 py-14 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand/5 text-brand">
            <IconSearchOff size={26} />
          </span>
          <h3 className="mt-4 text-lg font-bold text-ink">Aucune offre ne correspond</h3>
            <p className="mt-1.5 max-w-sm text-[13px] text-body">
            Essayez d&apos;élargir votre recherche : changez de mot-clé ou réinitialisez
            les filtres actifs pour voir les {offers.length} offres disponibles.
          </p>
          <button
            type="button"
            onClick={resetFilters}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-[13px] font-semibold text-white shadow-md shadow-brand/20 transition-colors hover:bg-brand-dark"
          >
            <IconRotate size={15} />
            Réinitialiser les filtres
          </button>
        </div>
      )}

      {/* Pagination complète */}
      <DataPagination
        currentPage={safePage}
        totalPages={totalPages}
        totalItems={filtered.length}
        pageSize={pageSize}
        onPageChange={setPage}
        itemLabel="offres"
        scrollRef={resultsTopRef}
      />

      {offers.length > 0 && (
        <p className="mt-8 flex items-center justify-center gap-2 text-center text-xs text-slate-400">
          <IconBriefcase size={14} />
          {offers.length} offres au total — les opportunités externes s&apos;ouvrent sur le
          site source dans un nouvel onglet
          <IconArrowRight size={12} />
        </p>
      )}
    </div>
  );
}
