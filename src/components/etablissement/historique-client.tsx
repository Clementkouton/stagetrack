"use client";

/**
 * Historique & Archives (client) — archives globales par année académique :
 * KPIs de la période, tableau comparatif inter-promotions, conventions
 * archivées, export CSV « Bilan annuel de l'établissement » et impression.
 */
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  IconCalendarStats,
  IconClipboardCheck,
  IconFileSpreadsheet,
  IconGavel,
  IconHistory,
  IconPercentage,
  IconPrinter,
  IconTrendingUp,
  IconUsers,
} from "@tabler/icons-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { downloadCsv } from "@/lib/csv";
import type { ArchivedConventionRow, HistoryKpis, HistoryYearStats } from "@/lib/etablissement-coordination";
import { cn } from "@/lib/utils";

export interface HistoriquePayload {
  universityName: string;
  universityAcronym: string;
  yearOptions: string[];
  selectedYear: string; // "ALL" ou une année académique
  kpis: HistoryKpis;
  yearStats: HistoryYearStats[];
  conventions: ArchivedConventionRow[];
}

function KpiCard({
  icon: Icon,
  label,
  value,
  hint,
}: {
  icon: React.ComponentType<{ size?: number | string; className?: string; stroke?: number }>;
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm">
      <div className="flex items-center gap-2">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-50">
          <Icon size={16} className="text-brand" />
        </span>
        <p className="text-[13.5px] font-bold uppercase tracking-wider text-slate-700">{label}</p>
      </div>
      <p className="mt-2 text-2xl font-bold text-ink">{value}</p>
      <p className="text-[13.5px] text-body">{hint}</p>
    </div>
  );
}

export function HistoriqueClient({ payload }: { payload: HistoriquePayload }) {
  const { toast } = useToast();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const periodLabel =
    payload.selectedYear === "ALL" ? "Toutes promotions" : `Promotion ${payload.selectedYear}`;

  const changeYear = (year: string) => {
    startTransition(() => {
      window.location.assign(year === "ALL" ? "/etablissement/historique" : `/etablissement/historique?annee=${year}`);
    });
  };

  const exportBilan = () => {
    downloadCsv(
      `Bilan-${payload.universityAcronym}-${payload.selectedYear}`,
      ["Promotion", "Étudiants placés", "Soutenances tenues", "Taux de réussite (%)", "Moyenne des notes /20"],
      payload.yearStats.map((row) => [
        row.academicYear,
        row.placements,
        row.defenses,
        row.successRate,
        row.averageGrade === null ? "—" : row.averageGrade,
      ]),
    );
    toast({
      title: "Bilan annuel exporté",
      description: `« Bilan annuel de l'établissement — ${periodLabel} » téléchargé en CSV.`,
    });
  };

  const currentYear = payload.yearOptions[0] ?? "";
  const printBilan = () => {
    window.print();
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-ink sm:text-2xl">Historique &amp; Archives</h1>
          <p className="text-[13px] text-body">
            Bilan consolidé de {payload.universityName} par année académique : placements, conventions, soutenances et
            réussite des promotions.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={payload.selectedYear} onValueChange={changeYear}>
            <SelectTrigger className="h-9 w-[220px] rounded-xl bg-white text-xs font-semibold" aria-label="Sélectionner une promotion">
              <SelectValue placeholder="Promotion" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Toutes les promotions</SelectItem>
              {payload.yearOptions.map((year) => (
                <SelectItem key={year} value={year}>
                  Promotion {year}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            type="button"
            onClick={exportBilan}
            className="h-9 gap-1.5 rounded-xl bg-brand px-4 text-xs font-semibold text-white hover:bg-brand-dark"
          >
            <IconFileSpreadsheet size={14} />
            Exporter le bilan (CSV)
          </Button>
          <Button
            type="button"
            onClick={printBilan}
            variant="outline"
            className="h-9 gap-1.5 rounded-xl border-slate-200/80 bg-white px-4 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            <IconPrinter size={14} />
            Imprimer
          </Button>
        </div>
      </div>

      {isPending && (
        <p className="text-xs font-semibold text-gold-dark" role="status">
          Chargement des archives…
        </p>
      )}

      {/* KPIs de la période */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <KpiCard
          icon={IconUsers}
          label="Étudiants placés"
          value={String(payload.kpis.placements)}
          hint={payload.kpis.periodLabel}
        />
        <KpiCard
          icon={IconClipboardCheck}
          label="Conventions signées"
          value={String(payload.kpis.signedConventions)}
          hint={payload.kpis.periodLabel}
        />
        <KpiCard
          icon={IconGavel}
          label="Soutenances tenues"
          value={String(payload.kpis.defenses)}
          hint="Dossiers DEFENDED"
        />
        <KpiCard
          icon={IconPercentage}
          label="Taux de réussite"
          value={`${payload.kpis.successRate} %`}
          hint="Notes finales ≥ 10/20"
        />
        <KpiCard
          icon={IconTrendingUp}
          label="Moyenne des notes"
          value={payload.kpis.averageGrade === null ? "—" : `${payload.kpis.averageGrade}/20`}
          hint="Jurys de la période"
        />
      </div>

      {/* Comparaison inter-promotions */}
      <Card className="border-slate-200/80 shadow-sm print:break-inside-avoid">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base font-bold text-ink">
            <IconCalendarStats size={18} className="text-brand" />
            Comparaison inter-promotions
          </CardTitle>
          <CardDescription className="text-xs text-body">
            Placements, soutenances et réussite de chaque promotion — l&apos;année académique en cours est mise en avant.
          </CardDescription>
        </CardHeader>
        <CardContent className="w-full overflow-x-auto">
          <Table className="min-w-[640px]">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="text-[13.5px] font-bold uppercase tracking-wider text-slate-700">Promotion</TableHead>
                <TableHead className="text-[13.5px] font-bold uppercase tracking-wider text-slate-700">Placements</TableHead>
                <TableHead className="text-[13.5px] font-bold uppercase tracking-wider text-slate-700">Soutenances</TableHead>
                <TableHead className="text-[13.5px] font-bold uppercase tracking-wider text-slate-700">Taux de réussite</TableHead>
                <TableHead className="text-[13.5px] font-bold uppercase tracking-wider text-slate-700">Moyenne /20</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {payload.yearStats.map((row) => {
                const isCurrent = row.academicYear === currentYear;
                return (
                  <TableRow key={row.academicYear} className={cn(isCurrent && "bg-brand-50/70")}>
                    <TableCell className="text-[13px] font-semibold text-ink">
                      <span className="inline-flex items-center gap-2">
                        {row.academicYear}
                        {isCurrent && (
                          <Badge className="rounded-md bg-brand px-2 py-0.5 text-[12px] font-bold text-white hover:bg-brand">
                            En cours
                          </Badge>
                        )}
                        {payload.selectedYear === row.academicYear && (
                          <Badge variant="outline" className="rounded-md border-gold/40 px-2 py-0.5 text-[12px] font-bold text-gold-dark">
                            Sélection
                          </Badge>
                        )}
                      </span>
                    </TableCell>
                    <TableCell className="text-[13px] text-body">{row.placements}</TableCell>
                    <TableCell className="text-[13px] text-body">{row.defenses}</TableCell>
                    <TableCell className="text-[13px] text-body">{row.successRate} %</TableCell>
                    <TableCell className="text-[13px] font-semibold text-ink">
                      {row.averageGrade === null ? "—" : `${row.averageGrade}/20`}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Conventions archivées */}
      <Card className="border-slate-200/80 shadow-sm">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base font-bold text-ink">
            <IconHistory size={18} className="text-brand" />
            Conventions archivées
          </CardTitle>
          <CardDescription className="text-xs text-body">
            {payload.selectedYear === "ALL"
              ? "Toutes les conventions enregistrées par les départements de l'établissement."
              : `Conventions enregistrées durant l'année académique ${payload.selectedYear} (septembre ${payload.selectedYear.split("-")[0]} → août ${payload.selectedYear.split("-")[1]}).`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {payload.conventions.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-slate-300 py-10 text-center">
              <IconClipboardCheck size={28} className="text-slate-400" />
              <p className="text-[13px] font-semibold text-ink">Aucune convention archivée sur la période</p>
              <p className="max-w-md text-xs text-body">
                Les conventions créées par vos départements durant la période sélectionnée s&apos;archivent
                automatiquement ici.
              </p>
            </div>
          ) : (
            <div className="max-h-96 overflow-auto rounded-xl border border-slate-200/80 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-slate-300 [&::-webkit-scrollbar-track]:bg-slate-100 [&::-webkit-scrollbar]:w-1.5">
              <Table className="min-w-[640px]">
                <TableHeader className="sticky top-0 bg-white/95 backdrop-blur">
                  <TableRow className="hover:bg-transparent">
                      <TableHead className="text-[13.5px] font-bold uppercase tracking-wider text-slate-700">Référence</TableHead>
                      <TableHead className="text-[13.5px] font-bold uppercase tracking-wider text-slate-700">Étudiant</TableHead>
                      <TableHead className="text-[13.5px] font-bold uppercase tracking-wider text-slate-700">Entreprise</TableHead>
                      <TableHead className="text-[13.5px] font-bold uppercase tracking-wider text-slate-700">Dépt.</TableHead>
                      <TableHead className="text-[13.5px] font-bold uppercase tracking-wider text-slate-700">Poste</TableHead>
                      <TableHead className="text-[13.5px] font-bold uppercase tracking-wider text-slate-700">Période</TableHead>
                      <TableHead className="text-[13.5px] font-bold uppercase tracking-wider text-slate-700">Statut</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {payload.conventions.map((convention) => (
                    <TableRow key={convention.id}>
                      <TableCell className="whitespace-nowrap text-xs font-semibold text-ink">{convention.reference}</TableCell>
                      <TableCell className="text-xs text-body">{convention.studentName}</TableCell>
                      <TableCell className="text-xs text-body">{convention.companyName}</TableCell>
                      <TableCell className="text-xs text-body">{convention.departmentCode ?? "—"}</TableCell>
                      <TableCell className="text-xs text-body">{convention.position}</TableCell>
                      <TableCell className="whitespace-nowrap text-[13.5px] text-slate-700">
                        {convention.startDateLabel} → {convention.endDateLabel}
                      </TableCell>
                      <TableCell>
                        {convention.statusLabel === "Signée" ? (
                          <Badge className="rounded-md bg-emerald-600 px-2 py-0.5 text-[12px] font-bold text-white hover:bg-emerald-600">
                            Signée
                          </Badge>
                        ) : (
                          <Badge className="rounded-md bg-gold px-2 py-0.5 text-[12px] font-bold text-white hover:bg-gold">
                            En attente
                          </Badge>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
