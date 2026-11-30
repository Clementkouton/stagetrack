/**
 * Historique & Archives — bilan global par année académique.
 * Sélecteur de promotion, KPIs de la période, tableau comparatif
 * inter-promotions, conventions archivées, export CSV « Bilan annuel de
 * l'établissement » et impression.
 */
import { getEtablissementContext } from "@/lib/etablissement-data";
import { academicYearOptions } from "@/lib/academic-year";
import { getHistoriqueData, type HistoriqueData } from "@/lib/etablissement-coordination";
import { HistoriqueClient, type HistoriquePayload } from "@/components/etablissement/historique-client";
import { EtabDbError } from "@/components/etablissement/shell";

export const dynamic = "force-dynamic";

export default async function EtablissementHistoriquePage({
  searchParams,
}: {
  searchParams: Promise<{ annee?: string }>;
}) {
  const ctx = await getEtablissementContext();
  if (!ctx) return <EtabDbError message="Base de données inaccessible." />;

  const options = academicYearOptions();
  const { annee } = await searchParams;
  const selectedYear = annee && (annee === "ALL" || options.includes(annee)) ? annee : "ALL";

  let data: HistoriqueData;
  try {
    data = await getHistoriqueData(ctx.universityId, selectedYear);
  } catch (error) {
    return <EtabDbError message={error instanceof Error ? error.message : "Erreur de base de données"} />;
  }

  const payload: HistoriquePayload = {
    universityName: ctx.universityName,
    universityAcronym: ctx.universityAcronym,
    yearOptions: options,
    selectedYear,
    kpis: data.kpis,
    yearStats: data.yearStats,
    conventions: data.conventions,
  };

  return <HistoriqueClient payload={payload} />;
}
