/**
 * Évaluations & Jury (Chef de Département) : notes des maîtres de stage,
 * vérification du « Bon à Soutenir » et export CSV du PV de Jury par
 * spécialité et niveau.
 */
import { getEtablissementContext, getEvaluationsData, type EvaluationRow } from "@/lib/etablissement-data";
import { EvaluationsClient, type EvaluationsPayload } from "@/components/etablissement/evaluations-client";
import { EtabDbError } from "@/components/etablissement/shell";

export const dynamic = "force-dynamic";

export default async function ChefEvaluationsPage() {
  const ctx = await getEtablissementContext();
  if (!ctx) return <EtabDbError message="Base de données inaccessible." />;

  let rows: EvaluationRow[];
  try {
    rows = await getEvaluationsData(ctx);
  } catch (error) {
    return <EtabDbError message={error instanceof Error ? error.message : "Erreur de base de données"} />;
  }

  const payload: EvaluationsPayload = {
    isChef: true,
    departmentCode: ctx.departmentCode,
    universityAcronym: ctx.universityAcronym,
    evaluations: rows,
  };

  return <EvaluationsClient payload={payload} />;
}
