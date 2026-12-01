"use client";

/**
 * <HistoriqueClient /> — Historique & Archives du Maître de Mémoire : toutes
 * les promotions de mémorants encadrés, filtrables par année académique.
 * Sujet soutenu, statut, note finale /20 + mention, date de soutenance et
 * lien vers la « Version Finale » du mémoire (masqué et remplacé par un
 * badge huis clos si le projet est confidentiel). Export CSV + impression.
 */
import { useMemo, useState } from "react";
import {
  IconBooks,
  IconCalendarEvent,
  IconDownload,
  IconExternalLink,
  IconFileText,
  IconFilter,
  IconHistory,
  IconLock,
  IconPrinter,
  IconStar,
} from "@tabler/icons-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import type { HistoriqueRow } from "@/lib/maitre-coordination";
import { downloadCsv } from "@/lib/csv";
import { formatDateFr, formatDateTimeFr } from "@/lib/entreprise-format";
import { cn } from "@/lib/utils";

export interface HistoriquePayload {
  universityAcronym: string;
  memberName: string;
  memberTitle: string | null;
  /** Promotions disponibles : academicYearOptions() fusionnées avec les données. */
  yearOptions: string[];
  defaultYear: string;
  rows: HistoriqueRow[];
}

/** Libellé de couleur du badge statut du mémoire. */
function statusCls(label: string): string {
  if (label === "Bon à Soutenir délivré") return "border-emerald-300 bg-emerald-50 text-emerald-800";
  if (label === "Corrections demandées") return "border-orange-300 bg-orange-50 text-orange-700";
  if (label === "Thème validé") return "border-brand/25 bg-brand-50 text-brand";
  return "border-gold/40 bg-gold-50 text-gold-dark";
}

export function HistoriqueClient({ payload }: { payload: HistoriquePayload }) {
  const { toast } = useToast();
  const [year, setYear] = useState(payload.defaultYear);

  const filtered = useMemo(
    () =>
      (year === "ALL" ? payload.rows : payload.rows.filter((r) => r.academicYear === year))
        .slice()
        .sort((a, b) => (b.defenseDateISO ?? "").localeCompare(a.defenseDateISO ?? "")),
    [year, payload.rows],
  );

  const defends = filtered.filter((r) => r.finalDefenseGrade !== null);
  const avgGrade = defends.length
    ? Math.round((defends.reduce((acc, r) => acc + (r.finalDefenseGrade ?? 0), 0) / defends.length) * 10) / 10
    : null;

  const exportCsv = () => {
    if (filtered.length === 0) {
      toast({ title: "Export impossible", description: "Aucun mémorant à exporter pour cette sélection.", variant: "destructive" });
      return;
    }
    downloadCsv(
      `Archives-Memoires-${payload.universityAcronym}-${year === "ALL" ? "toutes-promotions" : year}-${new Date().toISOString().slice(0, 10)}`,
      [
        "Année académique", "Étudiant", "Matricule", "Département", "Niveau", "Spécialité",
        "Poste", "Entreprise", "Sujet du mémoire", "Statut du mémoire", "Date de soutenance",
        "Note finale /20", "Mention", "Version finale", "Huis clos",
      ],
      filtered.map((r) => [
        r.academicYear,
        r.studentName,
        r.matricule,
        r.departmentCode ?? "",
        r.level ?? "",
        r.specialty ?? "",
        r.position,
        r.companyName,
        r.thesisTitle ?? "",
        r.thesisStatusLabel,
        r.defenseDateISO ? formatDateFr(r.defenseDateISO) : "",
        r.finalDefenseGrade !== null ? r.finalDefenseGrade : "",
        r.finalMention ?? "",
        r.finalReportUrl ? r.finalReportUrl : "",
        r.isConfidentialThesis ? "OUI" : "NON",
      ]),
    );
    toast({
      title: "Export CSV généré",
      description: `${filtered.length} archive(s) exportée(s) — ouverture directe dans Excel FR.`,
    });
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div>
        <h1 className="text-xl font-bold text-ink sm:text-2xl">Historique &amp; Archives</h1>
        <p className="text-[13px] text-body">
          {payload.memberTitle ?? "Maître de Mémoire"} — {payload.rows.length} mémorant(s) encadré(s), toutes
          promotions confondues, à {payload.universityAcronym}.
        </p>
      </div>

      {/* Sélecteur d'année académique + actions */}
      <Card className="border-slate-200/80 shadow-sm">
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex items-center gap-1.5 text-[13.5px] font-bold uppercase tracking-wide text-slate-700">
              <IconFilter size={13} /> Promotion
            </span>
            <Select value={year} onValueChange={setYear}>
              <SelectTrigger className="h-9 w-52 rounded-xl text-xs" aria-label="Sélection de l'année académique">
                <SelectValue placeholder="Année académique" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Toutes les années</SelectItem>
                {payload.yearOptions.map((y) => (
                  <SelectItem key={y} value={y}>
                    {y}
                    {y === payload.defaultYear ? " (en cours)" : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Badge variant="outline" className="border-gold/30 bg-gold-50 text-[13.5px] font-semibold text-gold-dark">
              <IconHistory size={12} className="mr-1" />
              {filtered.length} archive(s)
            </Badge>
            {avgGrade !== null ? (
              <Badge variant="outline" className="border-brand/25 bg-brand-50 text-[13.5px] font-semibold text-brand">
                <IconStar size={12} className="mr-1" />
                Moyenne soutenance : {avgGrade}/20
              </Badge>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={exportCsv}
              className="h-9 gap-1.5 rounded-xl border-gold/40 bg-gold/10 text-xs font-semibold text-gold-dark hover:bg-gold/20"
            >
              <IconDownload size={14} />
              Export CSV
            </Button>
            <Button
              variant="outline"
              onClick={() => window.print()}
              className="h-9 gap-1.5 rounded-xl border-slate-200/80 text-xs font-semibold text-ink hover:bg-slate-50"
            >
              <IconPrinter size={14} />
              Imprimer
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Liste des archives */}
      {filtered.length === 0 ? (
        <Card className="border-slate-200/80 shadow-sm">
          <CardContent className="flex flex-col items-center justify-center py-14 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gold/15">
              <IconHistory size={26} className="text-gold-dark" />
            </span>
            <p className="mt-3 text-[13px] font-semibold text-ink">Aucune archive pour cette promotion</p>
            <p className="mt-1 max-w-sm text-xs text-body">
              Sélectionnez « Toutes les années » ou une autre promotion — vos anciens mémorants apparaîtront ici
              avec leur sujet soutenu, leur note finale et la version finale du mémoire.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="max-h-[38rem] space-y-3 overflow-y-auto pr-1 [scrollbar-color:var(--color-gold)_transparent] [scrollbar-width:thin] print:max-h-none print:overflow-visible">
          {filtered.map((r) => (
            <Card key={r.internId} className="border-slate-200/80 shadow-sm">
              <CardContent className="space-y-2.5 p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-bold text-ink">{r.studentName}</p>
                    <p className="truncate text-xs text-body">
                      {r.matricule} · {r.level ?? "Niveau —"}
                      {r.specialty ? ` · ${r.specialty}` : ""}
                      {r.departmentCode ? ` · Dépt. ${r.departmentCode}` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    <Badge
                      variant="outline"
                      className={cn(
                        "rounded-md text-[11px] font-bold",
                        r.internStatusLabel === "En cours"
                          ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                          : "border-slate-300 bg-slate-50 text-slate-700",
                      )}
                    >
                      {r.internStatusLabel}
                    </Badge>
                    <Badge variant="outline" className={cn("rounded-md text-[11px] font-bold", statusCls(r.thesisStatusLabel))}>
                      {r.thesisStatusLabel}
                    </Badge>
                    <Badge
                      variant="outline"
                      className="rounded-md border-gold/40 bg-gold/10 text-[11px] font-bold text-gold-dark"
                    >
                      {r.academicYear}
                    </Badge>
                  </div>
                </div>

                {/* Sujet soutenu */}
                <div className="rounded-xl border border-gold/25 bg-gold/5 p-3">
                  <p className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wide text-gold-dark">
                    <IconBooks size={12} />
                    Sujet soutenu
                  </p>
                  <p className="mt-1 text-[13px] font-semibold leading-snug text-ink">
                    {r.thesisTitle ?? "Intitulé non renseigné"}
                  </p>
                  <p className="mt-0.5 text-[13.5px] text-body">
                    {r.position} — {r.companyName}
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {/* Note finale + mention */}
                  <div className="rounded-xl bg-slate-50 p-3">
                    <p className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wide text-slate-700">
                      <IconStar size={12} /> Note finale du jury
                    </p>
                    {r.finalDefenseGrade !== null ? (
                      <p className="mt-1 text-[15px] font-bold text-ink">
                        {r.finalDefenseGrade}/20
                        {r.finalMention ? (
                          <span className="ml-2 rounded-md bg-brand px-2 py-0.5 text-[12px] font-bold text-white">
                            {r.finalMention}
                          </span>
                        ) : null}
                      </p>
                    ) : (
                      <p className="mt-1 text-[13.5px] text-body">Soutenance non encore notée.</p>
                    )}
                  </div>

                  {/* Date de soutenance */}
                  <div className="rounded-xl bg-slate-50 p-3">
                    <p className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wide text-slate-700">
                      <IconCalendarEvent size={12} /> Date de soutenance
                    </p>
                    <p className="mt-1 text-[13px] font-semibold text-ink">
                      {r.defenseDateISO ? formatDateTimeFr(r.defenseDateISO) : "Non programmée"}
                    </p>
                    <p className="mt-0.5 text-[13.5px] text-body">
                      Stage du {formatDateFr(r.startDateISO)} au {formatDateFr(r.endDateISO)}
                    </p>
                  </div>
                </div>

                {/* Version finale du mémoire */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white p-3">
                  <p className="flex items-center gap-1.5 text-[13.5px] font-semibold text-ink">
                    <IconFileText size={13} className="text-gold-dark" />
                    Mémoire déposé
                    {r.finalVersionLabel ? (
                      <span className="font-normal text-body">— {r.finalVersionLabel}</span>
                    ) : null}
                  </p>
                  {r.isConfidentialThesis ? (
                    <Badge
                      variant="outline"
                      className="rounded-md border-red-300 bg-red-50 text-[12px] font-bold text-red-700"
                    >
                      <IconLock size={11} className="mr-1" />
                      Soutenance à Huis Clos — version confidentielle masquée
                    </Badge>
                  ) : r.finalReportUrl ? (
                    <a
                      href={r.finalReportUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[13.5px] font-semibold text-brand hover:underline"
                    >
                      <IconExternalLink size={12} />
                      Ouvrir la version finale
                    </a>
                  ) : (
                    <span className="text-[12px] text-slate-400">Aucun fichier final déposé</span>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <p className="flex items-center gap-1.5 text-[13.5px] text-slate-400">
        <IconLock size={12} />
        Les mémoires en huis clos restent consultables uniquement par le jury — le lien de la version finale est
        masqué dans vos archives.
      </p>
    </div>
  );
}
