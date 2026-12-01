/**
 * Messagerie Tripartite (Tuteur / Maître de Stage) : fil de discussion avec
 * chacun de ses stagiaires (et leur Maître de Mémoire le cas échéant).
 */
import { db } from "@/lib/db";
import { getEntrepriseInternWhere } from "@/lib/entreprise-data";
import { TripartiteChat } from "@/components/espace-membre/tripartite-chat";

export const dynamic = "force-dynamic";

export default async function TuteurMessageriePage() {
  const internWhere = await getEntrepriseInternWhere();
  const interns = await db.intern.findMany({
    where: internWhere,
    orderBy: [{ status: "asc" }, { name: "asc" }],
    select: { id: true, name: true, position: true, status: true },
  });

  const stages = interns.map((i) => ({
    id: i.id,
    label: `${i.name} — ${i.position}${i.status === "TERMINE" ? " (terminé)" : ""}`,
  }));

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4">
      <div>
        <h1 className="text-xl font-bold text-ink sm:text-2xl">Messagerie Tripartite</h1>
        <p className="text-[13px] text-body">
          Échangez directement avec vos stagiaires (et leur Maître de Mémoire) autour du stage
          et du mémoire — un fil par stagiaire, visible par les trois parties.
        </p>
      </div>
      {stages.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-[13px] text-body">
          Aucun stagiaire ne vous est encore assigné — la messagerie s&apos;activera dès votre
          premier encadré.
        </p>
      ) : (
        <TripartiteChat mode="selector" stages={stages} />
      )}
    </div>
  );
}
