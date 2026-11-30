/**
 * Évaluations & Attestations (Maître de Mémoire) : notes entreprises des
 * mémorants, grille d'évaluation du Rapporteur (rédaction /5, méthodologie /5,
 * résultats & discussion /5, rapport de lecture — remontée automatique dans le
 * PV de Jury du Chef de Département) et téléchargement des attestations
 * officielles PDF (QR Code).
 */
import type { Metadata } from "next";
import { getEtablissementContext, getEvaluationsData, type EvaluationRow } from "@/lib/etablissement-data";
import { getRapporteurRows } from "@/lib/maitre-coordination";
import { EvaluationsClient, type EvaluationsPayload } from "@/components/etablissement/evaluations-client";
import { RapporteurGrid } from "@/components/maitre-memoire/rapporteur-grid";
import { EtabDbError } from "@/components/etablissement/shell";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Évaluations & Attestations — Espace Maître de Mémoire — StageTrack",
  description:
    "Notes entreprises, grille d'évaluation du Rapporteur (total /15, rapport de lecture) et attestations officielles des mémorants encadrés.",
  robots: { index: false },
};

export default async function MaitreEvaluationsPage() {
  const ctx = await getEtablissementContext();
  if (!ctx) return <EtabDbError message="Base de données inaccessible." />;

  let rows: EvaluationRow[];
  let rapporteur;
  try {
    [rows, rapporteur] = await Promise.all([getEvaluationsData(ctx), getRapporteurRows(ctx)]);
  } catch (error) {
    return <EtabDbError message={error instanceof Error ? error.message : "Erreur de base de données"} />;
  }

  const payload: EvaluationsPayload = {
    isChef: false,
    departmentCode: ctx.departmentCode,
    universityAcronym: ctx.universityAcronym,
    evaluations: rows,
  };

  return (
    <div className="space-y-6 pb-6">
      <EvaluationsClient payload={payload} />
      <RapporteurGrid rows={rapporteur} />
    </div>
  );
}
