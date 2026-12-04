/**
 * Tableau de bord du Maître de Mémoire : KPI personnels (mémorants suivis,
 * thèmes à valider, versions de rapports à corriger, « Bons à Soutenir »
 * délivrés) + file d'actions prioritaires sur les mémoires.
 */
import Link from "next/link";
import {
  IconBooks,
  IconClipboardCheck,
  IconFileText,
  IconSparkles,
  IconUsersGroup,
} from "@tabler/icons-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getEtablissementContext, getEncadrementData } from "@/lib/etablissement-data";
import { EtabDbError } from "@/components/etablissement/shell";

export const dynamic = "force-dynamic";

export default async function MaitreDashboardPage() {
  const ctx = await getEtablissementContext();
  if (!ctx) return <EtabDbError message="Base de données inaccessible." />;

  let stages;
  try {
    stages = await getEncadrementData(ctx);
  } catch (error) {
    return <EtabDbError message={error instanceof Error ? error.message : "Erreur de base de données"} />;
  }

  const aValider = stages.filter((s) => s.thesisStatus === "A_VALIDER").length;
  const aCorriger = stages.filter((s) => s.thesisStatus === "REVISION_REQUESTED").length;
  const approuves = stages.filter((s) => s.thesisStatus === "TOPIC_APPROVED").length;
  const bonsDelivres = stages.filter((s) => s.thesisStatus === "READY_TO_DEFEND").length;
  const actifs = stages.filter((s) => s.status === "ACTIF").length;

  const kpis = [
    { label: "Mémorants suivis", value: stages.length, hint: `${actifs} stage(s) actif(s)`, icon: IconUsersGroup },
    { label: "Thèmes à valider", value: aValider, hint: "soumissions en attente d'avis", icon: IconFileText, alert: aValider > 0 },
    { label: "Versions à corriger", value: aCorriger, hint: "révisions demandées en cours", icon: IconBooks },
    { label: "« Bons à Soutenir » délivrés", value: bonsDelivres, hint: `${approuves} thème(s) approuvé(s) en cours`, icon: IconClipboardCheck },
  ];

  const urgentes = stages
    .filter((s) => s.thesisStatus === "A_VALIDER" || s.thesisStatus === "REVISION_REQUESTED")
    .slice(0, 6);

  return (
    <div className="mx-auto space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-ink sm:text-2xl">Tableau de bord</h1>
          <p className="text-[13px] text-body">
            {ctx.universityAcronym} — {ctx.memberTitle ?? "Maître de Mémoire"} · {ctx.memberName}
          </p>
        </div>
        <Badge variant="outline" className="border-gold/40 bg-gold-50 text-[13.5px] text-gold-dark">
          Espace Maître de Mémoire
        </Badge>
      </div>

      {/* --------------------------- KPI --------------------------- */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((kpi) => (
          <Card key={kpi.label} className={kpi.alert ? "border-gold/50 shadow-sm ring-1 ring-gold/30" : "border-slate-200/80 shadow-sm"}>
            <CardContent className="p-4 sm:p-5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50">
                <kpi.icon size={18} className="text-brand" />
              </span>
              <p className="mt-3 text-2xl font-bold tracking-tight text-ink sm:text-3xl">{kpi.value}</p>
              <p className="mt-0.5 text-xs font-semibold text-ink">{kpi.label}</p>
              <p className="text-[13.5px] text-body">{kpi.hint}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* --------------------- Actions prioritaires --------------------- */}
      <Card className="border-slate-200/80 shadow-sm">
        <CardContent className="p-4 sm:p-5">
          <h2 className="flex items-center gap-2 text-[13px] font-bold text-ink">
            <IconSparkles size={16} className="text-gold" />
            Mémoires à traiter en priorité
          </h2>
          <p className="text-xs text-body">
            Thèmes à valider ou corrections attendues — rendez-vous dans « Mes Mémorants » pour agir.
          </p>
          <div className="mt-3 space-y-2">
            {urgentes.length === 0 ? (
              <div className="flex min-h-20 items-center justify-center rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-body">
                Rien à traiter — tous vos mémorants avancent normalement.
              </div>
            ) : (
              urgentes.map((s) => (
                <Link
                  key={s.internId}
                  href="/maitre-memoire/memorants"
                  className="group flex items-center gap-3 rounded-xl border border-slate-200/80 bg-white px-3 py-2.5 shadow-sm transition-colors hover:border-gold/40 hover:bg-gold-50"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gold/15">
                    <IconFileText size={15} className="text-gold-dark" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-semibold text-ink">{s.studentName}</span>
                    <span className="block truncate text-[13.5px] text-body">{s.thesisTitle ?? "Thème non soumis"}</span>
                  </span>
                  <Badge variant="outline" className="shrink-0 border-gold/40 bg-gold-50 text-[12px] font-bold text-gold-dark">
                    {s.thesisStatus === "A_VALIDER" ? "Thème à valider" : "Révision demandée"}
                  </Badge>
                </Link>
              ))
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
