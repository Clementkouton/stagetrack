/**
 * Mes Mémorants (Maître de Mémoire) : stages encadrés (actifs + terminés),
 * espace privé d'encadrement du mémoire — jalons, versions (ThesisRevision),
 * séances (SupervisionSession), analyse IA Groq, « Bon à Soutenir »,
 * discussion confidentielle ACADEMIC_PRIVATE, notes de service épinglées du
 * Chef de Département et coordination pédagogique (concertation privée,
 * co-validation du cahier des charges, bilan mi-parcours, huis clos).
 */
import { getEtablissementContext, getMemorantsPayload } from "@/lib/etablissement-data";
import { getCoordinationDetails, getSupervisorAnnouncements } from "@/lib/maitre-coordination";
import { MemorantsClient } from "@/components/maitre-memoire/memorants-client";
import { EtabDbError } from "@/components/etablissement/shell";

export const dynamic = "force-dynamic";

export default async function MaitreMemorantsPage() {
  const ctx = await getEtablissementContext();
  if (!ctx) return <EtabDbError message="Base de données inaccessible." />;

  let payload;
  let announcements;
  let coordination;
  try {
    payload = await getMemorantsPayload(ctx);
    [announcements, coordination] = await Promise.all([
      getSupervisorAnnouncements(ctx.departmentId),
      getCoordinationDetails(payload.stages.map((s) => s.internId)),
    ]);
  } catch (error) {
    return <EtabDbError message={error instanceof Error ? error.message : "Erreur de base de données"} />;
  }

  return <MemorantsClient payload={payload} announcements={announcements} coordination={coordination} />;
}
