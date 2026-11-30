/**
 * Historique & Archives (Maître de Mémoire) : toutes les promotions de
 * mémorants encadrés — sujet soutenu, statut du mémoire, note finale /20 +
 * mention, date de soutenance, version finale du mémoire (masquée si huis
 * clos), export CSV et impression.
 */
import type { Metadata } from "next";
import { academicYearOptions, computeCurrentAcademicYear } from "@/lib/academic-year";
import { getEtablissementContext } from "@/lib/etablissement-data";
import { getSupervisorHistorique, type HistoriqueRow } from "@/lib/maitre-coordination";
import { HistoriqueClient, type HistoriquePayload } from "@/components/maitre-memoire/historique-client";
import { EtabDbError } from "@/components/etablissement/shell";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Historique & Archives — Espace Maître de Mémoire — StageTrack",
  description:
    "Archives personnelles du Maître de Mémoire : promotions précédentes de mémorants, sujets soutenus, notes finales /20 et mentions, dates de soutenance, versions finales des mémoires, export CSV et impression.",
  robots: { index: false },
};

export default async function MaitreHistoriquePage() {
  const ctx = await getEtablissementContext();
  if (!ctx) return <EtabDbError message="Base de données inaccessible." />;

  let rows: HistoriqueRow[];
  try {
    rows = await getSupervisorHistorique(ctx);
  } catch (error) {
    return <EtabDbError message={error instanceof Error ? error.message : "Erreur de base de données"} />;
  }

  // Promotions proposées : année courante + 3 précédentes, fusionnées avec
  // les années réellement présentes dans les archives (tri descendant).
  const currentYear = computeCurrentAcademicYear();
  const dataYears = Array.from(new Set<string>(rows.map((r) => r.academicYear)));
  const yearOptions: string[] = Array.from(
    new Set<string>([...academicYearOptions(currentYear), ...dataYears]),
  ).sort((a, b) => b.localeCompare(a));
  const defaultYear: string = dataYears.includes(currentYear) ? currentYear : dataYears[0] ?? "ALL";

  const payload: HistoriquePayload = {
    universityAcronym: ctx.universityAcronym,
    memberName: ctx.memberName,
    memberTitle: ctx.memberTitle,
    yearOptions,
    defaultYear,
    rows,
  };

  return <HistoriqueClient payload={payload} />;
}
