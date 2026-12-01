/**
 * Messagerie (Maître de Mémoire) : fil de discussion avec chacun de ses
 * mémorants — sélecteur de canal par conversation :
 *  - 🔒 Discussion Privée Mémoire (Étudiant uniquement — confidentiel) ;
 *  - 🤝 Messagerie Tripartite (+ Maître de Stage en entreprise).
 */
import { getEtablissementContext, getEncadrementData } from "@/lib/etablissement-data";
import { MessagerieChannels } from "@/components/maitre-memoire/messagerie-client";
import { EtabDbError } from "@/components/etablissement/shell";

export const dynamic = "force-dynamic";

export default async function MaitreMessageriePage() {
  const ctx = await getEtablissementContext();
  if (!ctx) return <EtabDbError message="Base de données inaccessible." />;

  let rows;
  try {
    rows = await getEncadrementData(ctx);
  } catch (error) {
    return <EtabDbError message={error instanceof Error ? error.message : "Erreur de base de données"} />;
  }

  const stages = rows.map((s) => ({
    id: s.internId,
    label: `${s.studentName} — ${s.thesisTitle ?? "Thème à venir"}${s.status === "TERMINE" ? " (terminé)" : ""}`,
  }));

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4">
      <div>
        <h1 className="text-xl font-bold text-ink sm:text-2xl">Messagerie</h1>
        <p className="text-[13px] text-body">
          Deux canaux par conversation : la discussion privée du mémoire (strictement confidentielle) et la messagerie
          tripartite partagée avec le Maître de Stage en entreprise.
        </p>
      </div>
      {stages.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-[13px] text-body">
          Aucun mémorant ne vous est encore affecté — la messagerie s&apos;activera dès la
          première affectation par le Chef de Département.
        </p>
      ) : (
        <MessagerieChannels stages={stages} />
      )}
    </div>
  );
}
