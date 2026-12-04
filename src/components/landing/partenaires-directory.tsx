"use client";

/**
 * PartenairesDirectory — annuaire interactif des partenaires StageTrack.
 * -----------------------------------------------------------------------
 * Onglet Entreprises : recherche instantanée (nom, description, secteur,
 * ville) avec bouton croix, filtres Secteur / Ville / Disponibilité
 * (offres ouvertes, certifiées), tri (offres, stagiaires, A→Z, récentes),
 * compteur en direct, bouton de réinitialisation et pagination 12/page.
 * Onglet Universités & Instituts : recherche instantanée (nom ou sigle),
 * filtre par ville et pagination 9/page.
 * Corbeille : les listes reçues du serveur sont déjà filtrées (deletedAt: null).
 */
import { useMemo, useRef, useState } from "react";
import {
  IconArrowRight,
  IconBriefcase,
  IconBuildingSkyscraper,
  IconMapPin,
  IconRotate,
  IconSchool,
  IconSearch,
  IconSearchOff,
  IconX,
} from "@tabler/icons-react";
import Link from "next/link";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { DataPagination } from "@/components/ui/data-pagination";
import { cn } from "@/lib/utils";

export interface PartnerCompanyItem {
  id: string;
  name: string;
  sector: string;
  city: string;
  description: string;
  website: string | null;
  logoUrl: string | null;
  isVerified: boolean;
  openOffers: number;
  interns: number;
  createdAtISO: string;
}

export interface PartnerUniversityItem {
  id: string;
  name: string;
  acronym: string;
  city: string | null;
  logoUrl: string | null;
}

/** Filtre de disponibilité / statut des entreprises. */
type AvailabilityFilter = "toutes" | "avec-offres" | "certifiees";

/** Tri des entreprises. */
type CompanySort = "offres" | "stagiaires" | "alpha" | "recentes";

/** Valeurs distinctes triées (ordre alphabétique français). */
function distinct(values: string[]): string[] {
  return [...new Set(values.filter((v) => v && v.trim() !== ""))].sort((a, b) =>
    a.localeCompare(b, "fr"),
  );
}

/** Initiales de secours quand le logo est absent. */
function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("");
}

const COMPANIES_PAGE_SIZE = 12;
const UNIVERSITIES_PAGE_SIZE = 9;

export function PartenairesDirectory({
  companies,
  universities,
}: {
  companies: PartnerCompanyItem[];
  universities: PartnerUniversityItem[];
}) {
  return (
    <Tabs defaultValue="entreprises" className="w-full">
      {/* Onglets */}
      <TabsList className="h-11 w-full max-w-xl rounded-2xl border border-slate-200/80 bg-slate-50 p-1 sm:w-auto">
        <TabsTrigger
          value="entreprises"
          className="h-9 gap-2 rounded-xl px-4 text-[13px] font-bold data-[state=active]:bg-brand data-[state=active]:text-white data-[state=active]:shadow-md data-[state=active]:shadow-brand/25"
        >
          <IconBuildingSkyscraper size={15} />
          Entreprises partenaires
          <span className="rounded-full bg-black/5 px-1.5 text-[11px] data-[state=active]:bg-white/15">
            {companies.length}
          </span>
        </TabsTrigger>
        <TabsTrigger
          value="universites"
          className="h-9 gap-2 rounded-xl px-4 text-[13px] font-bold data-[state=active]:bg-brand data-[state=active]:text-white data-[state=active]:shadow-md data-[state=active]:shadow-brand/25"
        >
          <IconSchool size={15} />
          Universités &amp; Instituts
          <span className="rounded-full bg-black/5 px-1.5 text-[11px] data-[state=active]:bg-white/15">
            {universities.length}
          </span>
        </TabsTrigger>
      </TabsList>

      {/* ------------------------------ Onglet Entreprises ------------------------------ */}
      <TabsContent value="entreprises" className="mt-6">
        <CompaniesTab companies={companies} />
      </TabsContent>

      {/* ------------------------------ Onglet Universités ------------------------------ */}
      <TabsContent value="universites" className="mt-6">
        <UniversitiesTab universities={universities} />
      </TabsContent>
    </Tabs>
  );
}

/* ============================== Onglet Entreprises ============================== */

function CompaniesTab({ companies }: { companies: PartnerCompanyItem[] }) {
  const [query, setQuery] = useState("");
  const [sector, setSector] = useState("tous");
  const [city, setCity] = useState("toutes");
  const [availability, setAvailability] = useState<AvailabilityFilter>("toutes");
  const [sort, setSort] = useState<CompanySort>("offres");
  const [page, setPage] = useState(1);
  const sectionTopRef = useRef<HTMLDivElement | null>(null);

  const options = useMemo(
    () => ({
      sectors: distinct(companies.map((c) => c.sector)),
      cities: distinct(companies.map((c) => c.city)),
    }),
    [companies],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = companies.filter((company) => {
      const matchesQuery =
        q === "" ||
        company.name.toLowerCase().includes(q) ||
        company.description.toLowerCase().includes(q) ||
        company.sector.toLowerCase().includes(q) ||
        company.city.toLowerCase().includes(q);
      const matchesSector = sector === "tous" || company.sector === sector;
      const matchesCity = city === "toutes" || company.city === city;
      const matchesAvailability =
        availability === "toutes" ||
        (availability === "avec-offres" && company.openOffers > 0) ||
        (availability === "certifiees" && company.isVerified);
      return matchesQuery && matchesSector && matchesCity && matchesAvailability;
    });

    return list.sort((a, b) => {
      switch (sort) {
        case "stagiaires":
          return b.interns - a.interns || a.name.localeCompare(b.name, "fr");
        case "alpha":
          return a.name.localeCompare(b.name, "fr");
        case "recentes":
          return b.createdAtISO.localeCompare(a.createdAtISO) || a.name.localeCompare(b.name, "fr");
        case "offres":
        default:
          return b.openOffers - a.openOffers || a.name.localeCompare(b.name, "fr");
      }
    });
  }, [companies, query, sector, city, availability, sort]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / COMPANIES_PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paged = useMemo(
    () => filtered.slice((safePage - 1) * COMPANIES_PAGE_SIZE, safePage * COMPANIES_PAGE_SIZE),
    [filtered, safePage],
  );

  /** Toute modification de filtre ramène à la page 1. */
  const backToFirstPage = (): void => setPage(1);

  const hasActiveFilters =
    query.trim() !== "" ||
    sector !== "tous" ||
    city !== "toutes" ||
    availability !== "toutes" ||
    sort !== "offres";

  const resetFilters = (): void => {
    setQuery("");
    setSector("tous");
    setCity("toutes");
    setAvailability("toutes");
    setSort("offres");
    setPage(1);
  };

  const selectTrigger =
    "h-11 w-full min-w-0 rounded-xl border-slate-200/80 bg-slate-50/60 text-[13px] text-ink focus-visible:ring-brand/20 [&>span]:truncate";

  return (
    <div>
      {/* Barre de recherche + filtres */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
        <div className="grid gap-3 lg:grid-cols-2">
          {/* Recherche instantanée avec bouton croix */}
          <label className="relative block">
            <span className="sr-only">Rechercher une entreprise par nom, description, secteur ou ville</span>
            <IconSearch
              size={17}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                backToFirstPage();
              }}
              placeholder="Rechercher : nom, mot-clé, secteur, ville… (ex. MTN, Lokossa, BTP)"
              className="h-11 w-full rounded-xl border border-slate-200/80 bg-slate-50/60 pl-10 pr-10 text-[13px] text-ink placeholder:text-slate-400 transition-colors focus:border-brand/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand/15"
            />
            {query.trim() !== "" && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  backToFirstPage();
                }}
                aria-label="Effacer la recherche"
                className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg bg-slate-100 text-slate-500 transition-colors hover:bg-slate-200 hover:text-slate-700"
              >
                <IconX size={14} />
              </button>
            )}
          </label>

          {/* Filtre Secteur d'activité */}
          <Select
            value={sector}
            onValueChange={(v) => {
              setSector(v);
              backToFirstPage();
            }}
          >
            <SelectTrigger className={selectTrigger} aria-label="Filtrer par secteur d'activité">
              <SelectValue placeholder="Secteur d'activité" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="tous">Tous les secteurs</SelectItem>
              {options.sectors.map((s) => (
                <SelectItem key={s} value={s}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
              <SelectItem value="toutes">Toutes les villes</SelectItem>
              {options.cities.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Filtre Disponibilité d'offres / Statut */}
          <Select
            value={availability}
            onValueChange={(v) => {
              setAvailability(v as AvailabilityFilter);
              backToFirstPage();
            }}
          >
            <SelectTrigger className={selectTrigger} aria-label="Filtrer par disponibilité d'offres ou statut">
              <SelectValue placeholder="Disponibilité" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="toutes">Toutes les entreprises</SelectItem>
              <SelectItem value="avec-offres">Avec offres de stage ouvertes</SelectItem>
              <SelectItem value="certifiees">Entreprises certifiées</SelectItem>
            </SelectContent>
          </Select>

          {/* Tri */}
          <Select
            value={sort}
            onValueChange={(v) => {
              setSort(v as CompanySort);
              backToFirstPage();
            }}
          >
            <SelectTrigger className={selectTrigger} aria-label="Trier les entreprises">
              <SelectValue placeholder="Trier par" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="offres">Plus d&apos;offres ouvertes</SelectItem>
              <SelectItem value="stagiaires">Plus de stagiaires accueillis</SelectItem>
              <SelectItem value="alpha">Ordre alphabétique (A → Z)</SelectItem>
              <SelectItem value="recentes">Plus récentes</SelectItem>
            </SelectContent>
          </Select>

          {/* Réinitialisation (visible dès qu'un filtre est actif) */}
          <button
            type="button"
            onClick={resetFilters}
            className={cn(
              "inline-flex h-11 items-center justify-center gap-1.5 rounded-xl px-4 text-[13px] font-semibold transition-all duration-200",
              hasActiveFilters
                ? "bg-brand/5 text-brand hover:bg-brand/10"
                : "cursor-not-allowed bg-slate-50 text-slate-300",
            )}
          >
            <IconRotate size={15} />
            Réinitialiser les filtres
          </button>
        </div>

        {/* Compteur en direct */}
        <div className="mt-3 flex items-center gap-2 px-1">
          <IconBuildingSkyscraper size={14} className="text-slate-400" />
          <p className="text-xs text-slate-700" aria-live="polite">
            <span className="font-bold text-brand">{filtered.length}</span> entreprise
            {filtered.length > 1 ? "s" : ""} trouvée{filtered.length > 1 ? "s" : ""}
          </p>
        </div>
      </div>

      {/* Ancre de remontée fluide au changement de page */}
      <div ref={sectionTopRef} aria-hidden className="scroll-mt-24" />

      {/* Résultats paginés */}
      {paged.length > 0 ? (
        <div className="mt-8 grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {paged.map((partner) => (
            <CompanyCard key={partner.id} partner={partner} />
          ))}
        </div>
      ) : (
        <div className="mt-8 flex flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-white/70 px-6 py-14 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand/5 text-brand">
            <IconSearchOff size={26} />
          </span>
          <h3 className="mt-4 text-lg font-bold text-ink">Aucune entreprise ne correspond</h3>
          <p className="mt-1.5 max-w-sm text-[13px] text-body">
            Essayez d&apos;élargir votre recherche ou réinitialisez les filtres actifs pour voir
            les {companies.length} entreprises du réseau.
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

      {/* Pagination 12 / page */}
      <DataPagination
        currentPage={safePage}
        totalPages={totalPages}
        totalItems={filtered.length}
        pageSize={COMPANIES_PAGE_SIZE}
        onPageChange={setPage}
        itemLabel="entreprises"
        scrollRef={sectionTopRef}
      />
    </div>
  );
}

/** Carte entreprise : logo, ville, secteur, badge certification, compteurs. */
function CompanyCard({ partner }: { partner: PartnerCompanyItem }) {
  return (
    <Card className="flex min-w-0 flex-col border-slate-200/80 shadow-sm transition-shadow hover:shadow-md">
      <CardContent className="flex flex-1 flex-col gap-3 p-5">
        <div className="flex items-center gap-3">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-brand/20 bg-brand-50">
            {partner.logoUrl ? (
              <img src={partner.logoUrl} alt={`Logo ${partner.name}`} className="h-full w-full object-contain p-1.5" />
            ) : (
              <span className="text-base font-extrabold text-brand">{initialsOf(partner.name)}</span>
            )}
          </span>
          <div className="min-w-0 flex-1">
            {/* break-words : nom long jamais tronqué ni poussé hors écran sur mobile */}
            <Link
              href={`/entreprises/${partner.id}`}
              className="break-words text-[13px] font-bold text-ink transition-colors hover:text-brand"
            >
              {partner.name}
            </Link>
            <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-body">
              <span className="flex items-center gap-1">
                <IconMapPin size={12} /> {partner.city}
              </span>
              <span aria-hidden>·</span>
              <span className="truncate">{partner.sector}</span>
            </p>
          </div>
        </div>
        {partner.isVerified && (
          <Badge
            variant="outline"
            className="w-fit gap-1 border-gold/40 bg-gold/10 text-[12px] font-bold text-gold-dark"
          >
            Entreprise certifiée
          </Badge>
        )}
        <p className="line-clamp-3 break-words text-xs leading-relaxed text-body">{partner.description}</p>
        {/* flex-wrap : badge compteur et lien « Profil public » restent lisibles à 360 px */}
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1">
          {partner.openOffers > 0 ? (
            <Badge variant="outline" className="gap-1 border-brand/25 bg-brand-50 text-[13.5px] font-bold text-brand">
              <IconBriefcase size={12} /> {partner.openOffers} offre{partner.openOffers > 1 ? "s" : ""} ouverte
              {partner.openOffers > 1 ? "s" : ""}
            </Badge>
          ) : (
            <Badge variant="outline" className="border-slate-200 text-[13.5px] text-slate-400">
              Aucune offre active
            </Badge>
          )}
          <Link
            href={`/entreprises/${partner.id}`}
            className="flex items-center gap-1 text-[13.5px] font-bold text-brand transition-colors hover:text-brand-dark"
          >
            Profil public <IconArrowRight size={12} />
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}

/* ============================== Onglet Universités ============================== */

function UniversitiesTab({ universities }: { universities: PartnerUniversityItem[] }) {
  const [query, setQuery] = useState("");
  const [city, setCity] = useState("toutes");
  const [page, setPage] = useState(1);
  const sectionTopRef = useRef<HTMLDivElement | null>(null);

  const cities = useMemo(
    () => distinct(universities.map((u) => u.city ?? "").filter(Boolean)),
    [universities],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return universities.filter((u) => {
      const matchesQuery =
        q === "" ||
        u.name.toLowerCase().includes(q) ||
        u.acronym.toLowerCase().includes(q);
      const matchesCity = city === "toutes" || (u.city ?? "") === city;
      return matchesQuery && matchesCity;
    });
  }, [universities, query, city]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / UNIVERSITIES_PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paged = useMemo(
    () => filtered.slice((safePage - 1) * UNIVERSITIES_PAGE_SIZE, safePage * UNIVERSITIES_PAGE_SIZE),
    [filtered, safePage],
  );

  const backToFirstPage = (): void => setPage(1);

  const hasActiveFilters = query.trim() !== "" || city !== "toutes";

  const resetFilters = (): void => {
    setQuery("");
    setCity("toutes");
    setPage(1);
  };

  const selectTrigger =
    "h-11 w-full min-w-0 rounded-xl border-slate-200/80 bg-slate-50/60 text-[13px] text-ink focus-visible:ring-brand/20 [&>span]:truncate";

  return (
    <div>
      {/* Barre de recherche + filtre ville */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
        <div className="grid gap-3 lg:grid-cols-2">
          {/* Recherche instantanée : nom ou sigle */}
          <label className="relative block">
            <span className="sr-only">Rechercher un établissement par nom ou sigle</span>
            <IconSearch
              size={17}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                backToFirstPage();
              }}
              placeholder="Rechercher : nom ou sigle (ex. INSTI, IFRI, ENEAM, EPAC, UAC, UNSTIM)…"
              className="h-11 w-full rounded-xl border border-slate-200/80 bg-slate-50/60 pl-10 pr-10 text-[13px] text-ink placeholder:text-slate-400 transition-colors focus:border-brand/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand/15"
            />
            {query.trim() !== "" && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  backToFirstPage();
                }}
                aria-label="Effacer la recherche"
                className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg bg-slate-100 text-slate-500 transition-colors hover:bg-slate-200 hover:text-slate-700"
              >
                <IconX size={14} />
              </button>
            )}
          </label>

          {/* Filtre Ville */}
          <Select
            value={city}
            onValueChange={(v) => {
              setCity(v);
              backToFirstPage();
            }}
          >
            <SelectTrigger className={selectTrigger} aria-label="Filtrer les établissements par ville">
              <SelectValue placeholder="Ville" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="toutes">Toutes les villes</SelectItem>
              {cities.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Compteur + réinitialisation */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 px-1">
          <p className="flex items-center gap-2 text-xs text-slate-700" aria-live="polite">
            <IconSchool size={14} className="text-slate-400" />
            <span>
              <span className="font-bold text-brand">{filtered.length}</span> établissement
              {filtered.length > 1 ? "s" : ""} trouvé{filtered.length > 1 ? "s" : ""}
            </span>
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className={cn(
              "inline-flex h-9 items-center justify-center gap-1.5 rounded-xl px-4 text-[13px] font-semibold transition-all duration-200",
              hasActiveFilters
                ? "bg-brand/5 text-brand hover:bg-brand/10"
                : "cursor-not-allowed bg-slate-50 text-slate-300",
            )}
          >
            <IconRotate size={15} />
            Réinitialiser les filtres
          </button>
        </div>
      </div>

      {/* Ancre de remontée fluide au changement de page */}
      <div ref={sectionTopRef} aria-hidden className="scroll-mt-24" />

      {/* Résultats paginés */}
      {paged.length > 0 ? (
        <div className="mt-8 grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {paged.map((university) => (
            <Card
              key={university.id}
              className="flex min-w-0 flex-col border-slate-200/80 shadow-sm transition-shadow hover:shadow-md"
            >
              <CardContent className="flex flex-1 flex-col gap-3 p-5">
                <div className="flex items-center gap-3">
                  <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-brand/20 bg-brand-50">
                    {university.logoUrl ? (
                      <img
                        src={university.logoUrl}
                        alt={`Logo ${university.name}`}
                        className="h-full w-full object-contain p-1.5"
                      />
                    ) : (
                      <span className="text-sm font-extrabold text-brand">{university.acronym.slice(0, 4)}</span>
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="break-words text-[13px] font-bold text-ink">{university.name}</p>
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-body">
                      {university.city && (
                        <span className="flex items-center gap-1">
                          <IconMapPin size={12} /> {university.city}
                        </span>
                      )}
                    </p>
                  </div>
                </div>
                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1">
                  <Badge
                    variant="outline"
                    className="gap-1 border-brand/25 bg-brand-50 text-[13.5px] font-bold text-brand"
                  >
                    <IconSchool size={12} /> {university.acronym}
                  </Badge>
                  <span className="text-xs font-semibold text-slate-400">Établissement partenaire</span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <div className="mt-8 flex flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-white/70 px-6 py-14 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand/5 text-brand">
            <IconSearchOff size={26} />
          </span>
          <h3 className="mt-4 text-lg font-bold text-ink">Aucun établissement ne correspond</h3>
          <p className="mt-1.5 max-w-sm text-[13px] text-body">
            Essayez un autre sigle ou réinitialisez les filtres actifs pour voir les{" "}
            {universities.length} établissements partenaires.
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

      {/* Pagination 9 / page */}
      <DataPagination
        currentPage={safePage}
        totalPages={totalPages}
        totalItems={filtered.length}
        pageSize={UNIVERSITIES_PAGE_SIZE}
        onPageChange={setPage}
        itemLabel="établissements"
        scrollRef={sectionTopRef}
      />
    </div>
  );
}
