"use client";

/**
 * <HistoriqueClient /> — Historique & Archives (Chef de Département).
 *
 *  - sélecteur d'année académique (promotions passées + « Toutes ») ;
 *  - tableau des PV historiques de la filière : note entreprise /20, note
 *    Rapporteur /15, note finale /20, mention, date de soutenance, visa du PV ;
 *  - bibliothèque des mémoires (PDF final — huis clos respecté) ;
 *  - export CSV (downloadCsv) + impression print-friendly du bilan.
 */
import { useMemo, useState } from "react";
import {
  IconClock,
  IconDownload,
  IconExternalLink,
  IconGavel,
  IconHistory,
  IconLock,
  IconPrinter,
} from "@tabler/icons-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { downloadCsv } from "@/lib/csv";
import { formatDateFr } from "@/lib/entreprise-format";
import { cn } from "@/lib/utils";

export interface ArchiveRow {
  internId: string;
  studentName: string;
  matricule: string;
  academicYear: string;
  level: string | null;
  specialty: string | null;
  companyName: string;
  thesisTitle: string | null;
  isConfidentialThesis: boolean;
  finalReportUrl: string | null;
  defenseStatus: string;
  defenseDateISO: string | null;
  companyCriteria: {
    technique: number;
    ponctualite: number;
    autonomie: number;
    espritEquipe: number;
    finalized: boolean;
  } | null;
  companyGrade20: number | null;
  rapporteurTotal15: number | null;
  rapporteur: { writing: number | null; method: number | null; results: number | null };
  finalDefenseGrade: number | null;
  finalMention: string | null;
  pvVisaStatus: string; // NONE | SUBMITTED | VISA_OK
}

export interface HistoriquePayload {
  universityAcronym: string;
  departmentCode: string | null;
  departmentName: string | null;
  years: string[];
  currentYear: string;
  archives: ArchiveRow[];
}

const PV_VISA_LABELS: Record<string, { label: string; cls: string }> = {
  NONE: { label: "Non transmis", cls: "border-slate-300 bg-slate-100 text-slate-700" },
  SUBMITTED: { label: "Attente visa Direction", cls: "border-gold/40 bg-gold-50 text-gold-dark" },
  VISA_OK: { label: "PV visé par la Direction", cls: "border-emerald-300 bg-emerald-100 text-emerald-800" },
};

export function HistoriqueClient({ payload }: { payload: HistoriquePayload }) {
  const { toast } = useToast();
  const [year, setYear] = useState<string>("ALL");

  const filtered = useMemo(
    () => (year === "ALL" ? payload.archives : payload.archives.filter((a) => a.academicYear === year)),
    [payload.archives, year],
  );

  const defended = filtered.filter((a) => a.defenseStatus === "DEFENDED");
  const library = filtered.filter((a) => a.finalReportUrl !== null);

  const exportCsv = () => {
    if (defended.length === 0) {
      toast({
        title: "Export vide",
        description: "Aucun PV définitif (soutenance effectuée) pour cette sélection.",
        variant: "destructive",
      });
      return;
    }
    const headers = [
      "Année académique",
      "Étudiant",
      "Matricule",
      "Promotion (niveau)",
      "Spécialité",
      "Entreprise",
      "Thème",
      "Note entreprise /20",
      "Technique /5",
      "Ponctualité /5",
      "Autonomie /5",
      "Esprit d'équipe /5",
      "Rapporteur /15",
      "Note finale /20",
      "Mention",
      "Date soutenance",
      "Statut PV",
    ];
    const rows = defended.map((a) => [
      a.academicYear,
      a.studentName,
      a.matricule,
      a.level ?? "",
      a.specialty ?? "",
      a.companyName,
      a.thesisTitle ?? "",
      a.companyGrade20 !== null ? a.companyGrade20.toFixed(2) : "",
      a.companyCriteria ? String(a.companyCriteria.technique) : "",
      a.companyCriteria ? String(a.companyCriteria.ponctualite) : "",
      a.companyCriteria ? String(a.companyCriteria.autonomie) : "",
      a.companyCriteria ? String(a.companyCriteria.espritEquipe) : "",
      a.rapporteurTotal15 !== null ? String(a.rapporteurTotal15) : "",
      a.finalDefenseGrade !== null ? a.finalDefenseGrade.toFixed(2) : "",
      a.finalMention ?? "",
      a.defenseDateISO ? formatDateFr(a.defenseDateISO) : "",
      PV_VISA_LABELS[a.pvVisaStatus]?.label ?? a.pvVisaStatus,
    ]);
    downloadCsv(
      `PV-Historique-${payload.departmentCode ?? payload.universityAcronym}-${year === "ALL" ? "toutes-promotions" : year}-${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows,
    );
    toast({ title: "Export CSV téléchargé", description: `${defended.length} PV exporté(s) — ouverture directe dans Excel.` });
  };

  const printBilan = () => {
    window.print();
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {/* Masque la navigation lors de l'impression du bilan. */}
      <style
        dangerouslySetInnerHTML={{
          __html:
            '@media print{div[data-slot="sidebar"],header.sticky,button[class*="fixed"]{display:none !important}main{padding:0 !important}}',
        }}
      />

      <div className="flex flex-wrap items-start justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-xl font-bold text-ink sm:text-2xl">Historique &amp; Archives</h1>
          <p className="text-[13px] text-body">
            PV de soutenance et mémoires des promotions de votre filière{" "}
            {payload.departmentCode ? `(${payload.departmentCode})` : ""} — sélectionnez une année académique pour
            replonger dans une promotion.
          </p>
        </div>
        <Badge className="shrink-0 gap-1.5 rounded-xl bg-brand px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-dark">
          <IconHistory size={14} className="text-gold" />
          {filtered.length} dossier(s) · {defended.length} PV définitif(s)
        </Badge>
      </div>

      {/* ------------------- Sélecteur d'année + actions ------------------- */}
      <Card className="border-slate-200/80 shadow-sm print:hidden">
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="flex items-center gap-2">
            <IconClock size={16} className="shrink-0 text-brand" />
            <Select value={year} onValueChange={setYear}>
              <SelectTrigger className="h-9 w-64 rounded-xl text-xs" aria-label="Année académique">
                <SelectValue placeholder="Année académique" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Toutes les promotions</SelectItem>
                {payload.years.map((y) => (
                  <SelectItem key={y} value={y}>
                    Promotion {y}
                    {y === payload.currentYear ? " (en cours)" : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex gap-2">
            <Button
              onClick={exportCsv}
              variant="outline"
              disabled={defended.length === 0}
              className="h-9 gap-1.5 rounded-xl border-brand/30 px-3.5 text-xs font-semibold text-brand hover:bg-brand-50"
            >
              <IconDownload size={14} /> Export CSV (PV)
            </Button>
            <Button
              onClick={printBilan}
              disabled={filtered.length === 0}
              className="h-9 gap-1.5 rounded-xl bg-brand px-3.5 text-xs font-semibold text-white hover:bg-brand-dark"
            >
              <IconPrinter size={14} /> Imprimer le bilan
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* ------------------- Tableau des PV historiques ------------------- */}
      {filtered.length === 0 ? (
        <Card className="border-dashed border-slate-300 shadow-sm">
          <CardContent className="flex flex-col items-center py-12 text-center">
            <IconHistory size={28} className="text-slate-300" />
            <p className="mt-3 text-[13px] font-semibold text-ink">Aucune archive pour cette sélection</p>
            <p className="mt-1 max-w-md text-xs leading-relaxed text-body">
              Les dossiers de stage de vos promotions apparaîtront ici dès la première affectation, année académique
              par année académique.
            </p>
          </CardContent>
        </Card>
      ) : (
        <Card className="border-slate-200/80 shadow-sm print:border-none print:shadow-none">
          <CardContent className="p-0">
            <div className="max-h-[28rem] overflow-auto rounded-xl print:max-h-none print:overflow-visible">
              <Table className="min-w-[640px] print:min-w-0">
                <TableHeader className="sticky top-0 bg-slate-50">
                  <TableRow className="hover:bg-transparent">
                      <TableHead className="text-xs font-semibold text-slate-700">Étudiant</TableHead>
                      <TableHead className="text-xs font-semibold text-slate-700">Promotion</TableHead>
                      <TableHead className="hidden text-xs font-semibold text-slate-700 md:table-cell">Entreprise</TableHead>
                      <TableHead className="hidden text-xs font-semibold text-slate-700 lg:table-cell">Thème</TableHead>
                      <TableHead className="text-center text-xs font-semibold text-slate-700">Entreprise /20</TableHead>
                      <TableHead className="text-center text-xs font-semibold text-slate-700">Rapporteur /15</TableHead>
                      <TableHead className="text-center text-xs font-semibold text-slate-700">Finale /20</TableHead>
                      <TableHead className="hidden text-center text-xs font-semibold text-slate-700 sm:table-cell">Mention</TableHead>
                      <TableHead className="hidden text-xs font-semibold text-slate-700 lg:table-cell">Date soutenance</TableHead>
                      <TableHead className="text-right text-xs font-semibold text-slate-700">Statut PV</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((a) => {
                    const visa = PV_VISA_LABELS[a.pvVisaStatus] ?? PV_VISA_LABELS.NONE;
                    return (
                      <TableRow key={a.internId}>
                        <TableCell>
                          <p className="text-[13px] font-semibold text-ink">{a.studentName}</p>
                          <p className="text-[13.5px] text-body">{a.matricule}</p>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="rounded-lg border-brand/25 bg-brand-50 text-[13.5px] font-semibold text-brand">
                            {a.academicYear}
                          </Badge>
                          <p className="mt-1 text-[13.5px] text-body">{a.level ?? "—"}</p>
                        </TableCell>
                        <TableCell className="hidden md:table-cell">
                          <p className="max-w-40 truncate text-xs text-ink">{a.companyName}</p>
                          <p className="text-[13.5px] text-body">{a.specialty ?? "—"}</p>
                        </TableCell>
                        <TableCell className="hidden max-w-52 lg:table-cell">
                          <p className="truncate text-xs text-ink">{a.thesisTitle ?? "Mémoire"}</p>
                          {a.isConfidentialThesis ? (
                            <p className="mt-0.5 flex items-center gap-1 text-[12px] font-bold text-red-500">
                              <IconLock size={10} /> Huis clos
                            </p>
                          ) : null}
                        </TableCell>
                        <TableCell className="text-center">
                          <span className={cn("text-[13px] font-bold", a.companyGrade20 !== null ? "text-ink" : "text-slate-300")}>
                            {a.companyGrade20 !== null ? a.companyGrade20.toFixed(2) : "—"}
                          </span>
                          {a.companyCriteria ? (
                            <p className="text-[12px] text-body">
                              {a.companyCriteria.technique}·{a.companyCriteria.ponctualite}·{a.companyCriteria.autonomie}·
                              {a.companyCriteria.espritEquipe} /5
                            </p>
                          ) : null}
                        </TableCell>
                        <TableCell className="text-center">
                          <span className={cn("text-[13px] font-bold", a.rapporteurTotal15 !== null ? "text-ink" : "text-slate-300")}>
                            {a.rapporteurTotal15 !== null ? `${a.rapporteurTotal15}` : "—"}
                          </span>
                          {a.rapporteurTotal15 === null && (a.rapporteur.writing !== null || a.rapporteur.method !== null || a.rapporteur.results !== null) ? (
                            <p className="text-[12px] text-body">grille incomplète</p>
                          ) : null}
                        </TableCell>
                        <TableCell className="text-center">
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[13px] font-bold",
                              a.finalDefenseGrade !== null ? "bg-brand-50 text-brand" : "text-slate-300",
                            )}
                          >
                            {a.finalDefenseGrade !== null ? (
                              <>
                                <IconGavel size={12} /> {a.finalDefenseGrade.toFixed(2)}
                              </>
                            ) : (
                              "—"
                            )}
                          </span>
                        </TableCell>
                        <TableCell className="hidden text-center sm:table-cell">
                          {a.finalMention ? (
                            <span className="text-xs font-semibold text-ink">{a.finalMention}</span>
                          ) : (
                            <span className="text-xs text-slate-300">—</span>
                          )}
                        </TableCell>
                        <TableCell className="hidden lg:table-cell">
                          {a.defenseDateISO ? (
                            <span className="text-xs text-body">{formatDateFr(a.defenseDateISO)}</span>
                          ) : (
                            <span className="text-xs text-slate-300">—</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <Badge variant="outline" className={cn("text-[12px] font-bold", visa.cls)}>
                            {visa.label}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* ------------------- Bibliothèque des mémoires ------------------- */}
      <Card className="border-slate-200/80 shadow-sm print:break-before-page">
        <CardContent className="space-y-3 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[13px] font-bold text-ink">Bibliothèque des mémoires</h2>
              <p className="text-xs text-body">
                Rapports finaux déposés par les promotions de votre filière — les projets à huis clos ne sont pas
                diffusés.
              </p>
            </div>
            <Badge variant="outline" className="border-gold/40 bg-gold-50 text-[12px] font-bold text-gold-dark">
              {library.length} mémoire(s) référencé(s)
            </Badge>
          </div>

          {library.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 px-3 py-6 text-center text-[13.5px] italic text-body">
              Aucun rapport final déposé pour cette sélection.
            </p>
          ) : (
            <div className="grid max-h-72 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
              {library.map((a) =>
                a.isConfidentialThesis ? (
                  <div
                    key={a.internId}
                    className="flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 p-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-red-700">{a.studentName} · {a.academicYear}</p>
                      <p className="truncate text-[13.5px] text-red-500">{a.thesisTitle ?? "Mémoire"}</p>
                    </div>
                    <span className="flex shrink-0 items-center gap-1 text-[12px] font-bold text-red-600">
                      <IconLock size={12} /> Confidentiel — rapport non diffusé (huis clos)
                    </span>
                  </div>
                ) : (
                  <div
                    key={a.internId}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50 p-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-ink">{a.studentName} · {a.academicYear}</p>
                      <p className="truncate text-[13.5px] text-body">{a.thesisTitle ?? "Mémoire"}</p>
                    </div>
                    {a.finalReportUrl ? (
                      <a
                        href={a.finalReportUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-brand/25 bg-white px-2 py-1 text-[12px] font-bold text-brand hover:bg-brand-50"
                      >
                        <IconExternalLink size={11} /> PDF
                      </a>
                    ) : null}
                  </div>
                ),
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <p className="text-[13.5px] text-slate-400 print:text-[12px]">
        Note entreprise /20 = somme des 4 critères /5 (arrondie au quart de point) · Rapporteur /15 = Rédaction +
        Méthodologie + Résultats · Le PV devient définitif après le visa institutionnel de la Direction des Stages.
      </p>
    </div>
  );
}
