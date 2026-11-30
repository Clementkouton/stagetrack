/**
 * Transferts & PV Jury — arbitrage Direction des Stages.
 * Deux onglets : transferts inter-départements (demandes des Chefs de
 * Département à approuver / rejeter) et visa institutionnel des PV de jury
 * (soutenances tenues, circuit NONE → SUBMITTED → VISA_OK).
 */
import { getEtablissementContext } from "@/lib/etablissement-data";
import { getDefensePvs, getTransferRequests } from "@/lib/etablissement-coordination";
import { PvJuryClient, type PvJuryPayload } from "@/components/etablissement/pv-jury-client";
import { EtabDbError } from "@/components/etablissement/shell";

export const dynamic = "force-dynamic";

export default async function EtablissementPvJuryPage() {
  const ctx = await getEtablissementContext();
  if (!ctx) return <EtabDbError message="Base de données inaccessible." />;

  let transfers;
  let pvs;
  try {
    [transfers, pvs] = await Promise.all([getTransferRequests(ctx.universityId), getDefensePvs(ctx.universityId)]);
  } catch (error) {
    return <EtabDbError message={error instanceof Error ? error.message : "Erreur de base de données"} />;
  }

  const payload: PvJuryPayload = {
    universityAcronym: ctx.universityAcronym,
    transfers,
    pvs,
  };

  return <PvJuryClient payload={payload} />;
}
