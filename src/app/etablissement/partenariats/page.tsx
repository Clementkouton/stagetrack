/**
 * Partenariats & Accords — Université ↔ Entreprise (Direction des Stages).
 * Liste des accords-cadres de l'établissement, liaison d'une entreprise
 * partenaire, activation / mise en attente / suppression et compteur d'offres
 * exclusives « en cours » par partenaire actif.
 */
import { getEtablissementContext } from "@/lib/etablissement-data";
import { getPartnershipsData, type PartnershipsData } from "@/lib/etablissement-coordination";
import { PartenariatsClient, type PartenariatsPayload } from "@/components/etablissement/partenariats-client";
import { EtabDbError } from "@/components/etablissement/shell";

export const dynamic = "force-dynamic";

export default async function EtablissementPartenariatsPage() {
  const ctx = await getEtablissementContext();
  if (!ctx) return <EtabDbError message="Base de données inaccessible." />;

  let data: PartnershipsData;
  try {
    data = await getPartnershipsData(ctx.universityId);
  } catch (error) {
    return <EtabDbError message={error instanceof Error ? error.message : "Erreur de base de données"} />;
  }

  const payload: PartenariatsPayload = {
    universityAcronym: ctx.universityAcronym,
    partnerships: data.partnerships,
    companies: data.companies,
    activeCount: data.activeCount,
    pendingCount: data.pendingCount,
    totalExclusiveOffers: data.totalExclusiveOffers,
  };

  return <PartenariatsClient payload={payload} />;
}
