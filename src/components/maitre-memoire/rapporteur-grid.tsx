"use client";

/**
 * <RapporteurGrid /> — Grille d'évaluation du Rapporteur (Maître de Mémoire)
 * par mémorant : rédaction /5, méthodologie /5, résultats & discussion /5
 * (total /15) + rapport de lecture. La grille est pré-remplie avec les valeurs
 * déjà enregistrées et remonte automatiquement dans le PV de Jury du Chef de
 * Département.
 */
import { useState } from "react";
import {
  IconCheck,
  IconCheckupList,
  IconLoader2,
  IconLock,
  IconReportAnalytics,
} from "@tabler/icons-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { saveRapporteurEvaluation } from "@/app/maitre-memoire/actions";
import type { RapporteurRow } from "@/lib/maitre-coordination";
import { cn } from "@/lib/utils";

/** Convertit une saisie en entier 0..5, ou null si invalide/vide. */
function parseScore(raw: string): number | null {
  if (raw.trim() === "") return null;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 0 || value > 5) return null;
  return value;
}

/** Champ note /5 avec compteur visuel. */
function ScoreField({
  label,
  value,
  onChange,
  invalid,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  invalid: boolean;
}) {
  return (
    <label className="block">
      <span className="text-[12px] font-bold uppercase tracking-wide text-slate-700">{label} /5</span>
      <Input
        type="number"
        min={0}
        max={5}
        step={1}
        inputMode="numeric"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={`${label} sur 5`}
        className={cn(
          "h-9 rounded-lg text-center text-[13px] font-bold",
          invalid ? "border-red-400 bg-red-50 text-red-700" : "border-slate-200 bg-white",
        )}
      />
    </label>
  );
}

/** Grille d'une seule ligne (un mémorant). */
function RapporteurCard({ row }: { row: RapporteurRow }) {
  const { toast } = useToast();
  const [writing, setWriting] = useState(row.writing !== null ? String(row.writing) : "");
  const [method, setMethod] = useState(row.method !== null ? String(row.method) : "");
  const [results, setResults] = useState(row.results !== null ? String(row.results) : "");
  const [report, setReport] = useState(row.report ?? "");
  const [busy, setBusy] = useState(false);

  const writingNum = parseScore(writing);
  const methodNum = parseScore(method);
  const resultsNum = parseScore(results);
  const complete = writingNum !== null && methodNum !== null && resultsNum !== null;
  const total = complete ? writingNum + methodNum + resultsNum : null;

  const save = async () => {
    if (!complete) {
      toast({
        title: "Grille incomplète",
        description: "Renseignez les trois notes : entiers entre 0 et 5.",
        variant: "destructive",
      });
      return;
    }
    if (report.trim().length < 30) {
      toast({
        title: "Rapport de lecture requis",
        description: "Rédigez le rapport de lecture (30 caractères minimum) — il alimente le PV de Jury.",
        variant: "destructive",
      });
      return;
    }
    setBusy(true);
    try {
      const result = await saveRapporteurEvaluation({
        internshipId: row.internId,
        writing: writingNum,
        method: methodNum,
        results: resultsNum,
        report,
      });
      if (result.ok) {
        toast({
          title: "Grille du Rapporteur enregistrée",
          description: `Total ${total}/15 — remontée automatiquement dans le PV de Jury du Chef de Département.`,
        });
      } else {
        toast({ title: "Enregistrement impossible", description: result.error, variant: "destructive" });
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="border-slate-200/80 shadow-sm">
      <CardContent className="space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-[13px] font-bold text-ink">{row.studentName}</p>
            <p className="truncate text-xs text-body">
              {row.matricule} · {row.level ?? "Niveau —"}
              {row.specialty ? ` · ${row.specialty}` : ""} · {row.position} — {row.companyName}
            </p>
            <p className="mt-0.5 truncate text-[13.5px] font-semibold text-gold-dark">
              {row.thesisTitle ?? "Sujet du mémoire à confirmer"}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
            <Badge variant="outline" className="rounded-md border-brand/25 bg-brand-50 text-[11px] font-bold text-brand">
              {row.thesisStatusLabel}
            </Badge>
            <Badge
              variant="outline"
              className={cn(
                "rounded-md text-[11px] font-bold",
                row.internStatusLabel === "En cours"
                  ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                  : "border-slate-300 bg-slate-50 text-slate-700",
              )}
            >
              {row.internStatusLabel}
            </Badge>
            {row.isConfidentialThesis ? (
              <Badge
                variant="outline"
                className="rounded-md border-red-300 bg-red-50 text-[11px] font-bold text-red-700"
              >
                <IconLock size={10} className="mr-1" /> Huis clos
              </Badge>
            ) : null}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 sm:gap-3">
          <ScoreField label="Rédaction" value={writing} onChange={setWriting} invalid={writing.trim() !== "" && writingNum === null} />
          <ScoreField label="Méthodologie" value={method} onChange={setMethod} invalid={method.trim() !== "" && methodNum === null} />
          <ScoreField label="Résultats & discussion" value={results} onChange={setResults} invalid={results.trim() !== "" && resultsNum === null} />
        </div>

        <div className="flex items-center justify-between gap-2 rounded-lg border border-gold/30 bg-gold-50/70 px-3 py-2">
          <p className="flex items-center gap-1.5 text-[13.5px] font-semibold text-gold-dark">
            <IconReportAnalytics size={13} />
            Total de la grille Rapporteur
          </p>
          <p className={cn("text-lg font-bold", complete ? "text-ink" : "text-slate-300")}>
            {total !== null ? `${total} / 15` : "— / 15"}
          </p>
        </div>

        <div>
          <span className="text-[12px] font-bold uppercase tracking-wide text-slate-700">Rapport de lecture</span>
          <Textarea
            value={report}
            onChange={(e) => setReport(e.target.value)}
            rows={3}
            placeholder="Appréciation générale du mémoire : qualité rédactionnelle, rigueur méthodologique, apport des résultats, recommandations…"
            className="mt-0.5 resize-none rounded-lg border-slate-200 text-[13.5px]"
            maxLength={2500}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-[12px] leading-relaxed text-slate-400">
            <IconCheckupList size={12} className="shrink-0 text-gold-dark" />
            Cette grille remonte automatiquement dans le PV de Jury du Chef de Département.
          </p>
          <Button
            size="sm"
            onClick={() => void save()}
            disabled={busy}
            className="h-8 gap-1 rounded-lg bg-brand px-3 text-[13.5px] font-semibold text-white hover:bg-brand-dark"
          >
            {busy ? <IconLoader2 size={12} className="animate-spin" /> : <IconCheck size={12} />}
            {row.writing !== null || row.method !== null || row.results !== null || row.report
              ? "Mettre à jour la grille"
              : "Enregistrer la grille"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export function RapporteurGrid({ rows }: { rows: RapporteurRow[] }) {
  const evaluated = rows.filter((r) => r.writing !== null || r.method !== null || r.results !== null);

  return (
    <section aria-label="Grille d'évaluation du Rapporteur" className="mx-auto max-w-6xl space-y-3 pb-2">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-ink sm:text-lg">
            <IconCheckupList size={18} className="text-gold-dark" />
            Grille d&apos;évaluation du Rapporteur
          </h2>
          <p className="text-[13px] text-body">
            Votre avis de Rapporteur par mémorant : rédaction /5, méthodologie /5, résultats &amp; discussion /5
            (total /15) — {evaluated.length} grille(s) déjà enregistrée(s) sur {rows.length} mémorant(s).
          </p>
        </div>
        <Badge variant="outline" className="border-gold/40 bg-gold-50 text-[13.5px] font-semibold text-gold-dark">
          Transmise au PV de Jury (Chef de Département)
        </Badge>
      </div>

      {rows.length === 0 ? (
        <Card className="border-slate-200/80 shadow-sm">
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gold/15">
              <IconCheckupList size={22} className="text-gold-dark" />
            </span>
            <p className="mt-3 text-[13px] font-semibold text-ink">Aucun mémorant à évaluer</p>
            <p className="mt-1 max-w-sm text-xs text-body">
              La grille du Rapporteur apparaîtra ici pour chaque mémoire placé sous votre encadrement.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {rows.map((row) => (
            <RapporteurCard key={row.internId} row={row} />
          ))}
        </div>
      )}
    </section>
  );
}
