"use client";

/**
 * Historique & Archives — Tuteur / Maître de Stage.
 * Stagiaires encadrés par promotion : grille d'évaluation finale (4 notes /5 +
 * appréciation), attestation officielle PDF, export CSV et impression.
 */
import { useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  IconBooks,
  IconFileCertificate,
  IconFileSpreadsheet,
  IconHistory,
  IconLock,
  IconPrinter,
  IconStar,
  IconStarFilled,
  IconUsersGroup,
} from "@tabler/icons-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { downloadCsv } from "@/lib/csv";
import { formatDateFr, formatDateTimeFr } from "@/lib/entreprise-format";
import { cn } from "@/lib/utils";

export interface ArchivedTutorInternRow {
  id: string;
  name: string;
  matricule: string;
  university: string;
  department: string | null;
  position: string;
  /** ACTIF | TERMINE */
  status: string;
  academicYear: string;
  startDate: string;
  endDate: string;
  isConfidentialThesis: boolean;
  tutorInvitedToJury: boolean;
  thesisTitle: string | null;
  midtermReviewNote: string | null;
  defenseDate: string | null;
  defenseRoom: string | null;
  evaluation: {
    technique: number;
    ponctualite: number;
    autonomie: number;
    espritEquipe: number;
    appreciation: string;
    finalized: boolean;
  } | null;
  attestation: { id: string; reference: string } | null;
}

function ScoreLine({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-xs text-body">{label}</span>
      <span className="flex items-center gap-0.5" role="img" aria-label={`${value} sur 5`}>
        {[1, 2, 3, 4, 5].map((n) =>
          n <= value ? (
            <IconStarFilled key={n} size={12} className="text-gold" />
          ) : (
            <IconStar key={n} size={12} className="text-slate-300" />
          ),
        )}
        <span className="ml-1 text-[13.5px] font-bold text-ink">{value}/5</span>
      </span>
    </div>
  );
}

function InternArchiveCard({ intern }: { intern: ArchivedTutorInternRow }) {
  return (
    <Card className="rounded-xl border-slate-200/80 bg-white">
      <CardContent className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-bold text-ink">{intern.name}</p>
            <p className="text-xs text-body">
              {intern.matricule} · {intern.position}
            </p>
            <p className="mt-0.5 text-[13.5px] text-body">
              {intern.university}
              {intern.department ? ` — ${intern.department}` : ""}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge
              variant="outline"
              className={cn(
                "text-[12px] font-bold",
                intern.status === "ACTIF"
                  ? "border-emerald-700/30 bg-emerald-700/10 text-emerald-800"
                  : "border-slate-300 bg-slate-100 text-slate-800",
              )}
            >
              {intern.status === "ACTIF" ? "En poste" : "Terminé"}
            </Badge>
            {intern.isConfidentialThesis ? (
              <Badge variant="outline" className="gap-1 border-slate-400 bg-slate-800 text-[12px] font-bold text-white">
                <IconLock size={10} />
                Huis clos
              </Badge>
            ) : null}
            {intern.tutorInvitedToJury ? (
              <Badge variant="outline" className="border-gold bg-gold text-[12px] font-bold text-white">
                Invité au jury
              </Badge>
            ) : null}
          </div>
        </div>

        <div className="mt-2 grid grid-cols-1 gap-2 text-[13.5px] text-body sm:grid-cols-2">
          <p>
            Stage : {formatDateFr(intern.startDate)} → {formatDateFr(intern.endDate)}
          </p>
          {intern.thesisTitle ? (
            <p className="flex items-start gap-1">
              <IconBooks size={12} className="mt-0.5 shrink-0 text-brand" />
              <span className="line-clamp-1">{intern.thesisTitle}</span>
            </p>
          ) : null}
          {intern.defenseDate ? (
            <p>
              Soutenance : {formatDateTimeFr(intern.defenseDate)}
              {intern.defenseRoom ? ` — ${intern.defenseRoom}` : ""}
            </p>
          ) : null}
        </div>

        {/* Grille d'évaluation finale */}
        {intern.evaluation ? (
          <div className="mt-3 rounded-xl border border-slate-200/80 p-3.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-400">Évaluation finale</p>
              {intern.evaluation.finalized ? (
                <Badge variant="outline" className="border-emerald-700/30 bg-emerald-700/10 text-[12px] font-bold text-emerald-800">
                  Finalisée
                </Badge>
              ) : (
                <Badge variant="outline" className="border-gold/40 bg-gold-50 text-[12px] font-bold text-gold-dark">
                  Brouillon
                </Badge>
              )}
            </div>
            <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              <ScoreLine label="Compétences techniques" value={intern.evaluation.technique} />
              <ScoreLine label="Ponctualité" value={intern.evaluation.ponctualite} />
              <ScoreLine label="Autonomie" value={intern.evaluation.autonomie} />
              <ScoreLine label="Esprit d'équipe" value={intern.evaluation.espritEquipe} />
            </div>
            {intern.evaluation.appreciation ? (
              <p className="mt-2 rounded-lg bg-slate-50 p-2 text-[13.5px] leading-snug text-body">
                {intern.evaluation.appreciation}
              </p>
            ) : null}
          </div>
        ) : (
          <p className="mt-3 rounded-xl border border-dashed border-slate-300 p-3 text-center text-[13.5px] text-body">
            Aucune évaluation enregistrée pour ce stagiaire.
          </p>
        )}

        {intern.midtermReviewNote ? (
          <p className="mt-2 rounded-lg border border-brand/20 bg-brand-50 p-2 text-[13.5px] leading-snug text-ink">
            <span className="font-bold text-brand">Bilan mi-parcours : </span>
            {intern.midtermReviewNote}
          </p>
        ) : null}

        <div className="mt-3">
          {intern.attestation ? (
            <a
              href={`/api/pdf/attestation/${intern.attestation.id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-brand/25 bg-white px-3 text-xs font-semibold text-brand transition-colors hover:bg-brand-50"
            >
              <IconFileCertificate size={14} />
              Attestation PDF — {intern.attestation.reference}
            </a>
          ) : (
            <span className="text-[13.5px] text-slate-400">Attestation non encore générée.</span>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

export function TuteurHistoriqueClient({
  selectedYear,
  yearOptions,
  interns,
}: {
  selectedYear: string;
  yearOptions: string[];
  interns: ArchivedTutorInternRow[];
}) {
  const router = useRouter();

  const byYear = useMemo(() => {
    const groups = new Map<string, ArchivedTutorInternRow[]>();
    for (const intern of interns) {
      const list = groups.get(intern.academicYear) ?? [];
      list.push(intern);
      groups.set(intern.academicYear, list);
    }
    return [...groups.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1));
  }, [interns]);

  const changeYear = (year: string) => {
    window.location.assign(year === "ALL" ? "/tuteur/historique?year=ALL" : `/tuteur/historique?year=${year}`);
  };

  const exportCsv = () => {
    const period = selectedYear === "ALL" ? "toutes-promotions" : selectedYear;
    downloadCsv(
      `bilan-tuteur-${period}`,
      ["Stagiaire", "Poste", "Période", "Université", "Note /5", "Appréciation", "Attestation"],
      interns.map((intern) => {
        const ev = intern.evaluation;
        const average = ev
          ? Math.round(((ev.technique + ev.ponctualite + ev.autonomie + ev.espritEquipe) / 4) * 10) / 10
          : null;
        return [
          intern.name,
          intern.position,
          `${formatDateFr(intern.startDate)} → ${formatDateFr(intern.endDate)}`,
          intern.university,
          average !== null ? `${average.toFixed(1)}/5` : "—",
          ev?.appreciation ?? "",
          intern.attestation ? intern.attestation.reference : "—",
        ];
      }),
    );
  };

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between print:mb-2">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-extrabold tracking-tight text-ink sm:text-2xl">
            <IconHistory size={24} className="text-brand" />
            Historique &amp; Archives
          </h1>
          <p className="mt-1 text-[13px] text-body">
            Stagiaires encadrés, promotions passées, évaluations finales et attestations officielles.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="space-y-1">
            <Label htmlFor="tuteur-historique-year" className="sr-only">Année académique</Label>
            <Select value={selectedYear} onValueChange={changeYear}>
              <SelectTrigger id="tuteur-historique-year" className="h-9 w-52 rounded-xl bg-white text-xs font-semibold">
                <SelectValue placeholder="Année académique" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL" className="text-xs">Toutes les promotions</SelectItem>
                {yearOptions.map((y) => (
                  <SelectItem key={y} value={y} className="text-xs">{y}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button
            type="button"
            onClick={exportCsv}
            disabled={interns.length === 0}
            className="h-9 gap-1.5 rounded-xl bg-brand px-3.5 text-xs font-semibold hover:bg-brand-dark print:hidden"
          >
            <IconFileSpreadsheet size={15} />
            Export CSV
          </Button>
          <Button
            type="button"
            onClick={() => window.print()}
            className="h-9 gap-1.5 rounded-xl border border-brand/25 bg-white px-3.5 text-xs font-semibold text-brand hover:bg-brand-50 print:hidden"
          >
            <IconPrinter size={15} />
            Imprimer
          </Button>
        </div>
      </div>

      {interns.length === 0 ? (
        <Card className="border-dashed border-slate-300 bg-white">
          <CardContent className="flex flex-col items-center gap-2 py-12 text-center text-[13px] text-body">
            <IconUsersGroup size={28} className="text-slate-300" />
            Aucun stagiaire encadré sur cette promotion.
          </CardContent>
        </Card>
      ) : (
        byYear.map(([year, group]) => (
          <section key={year} className="space-y-3">
            <div className="flex items-center gap-3">
              <h2 className="text-[13px] font-extrabold uppercase tracking-wide text-brand">{year}</h2>
              <Badge variant="outline" className="border-brand/25 bg-brand-50 text-[12px] font-bold text-brand">
                {group.length} stagiaire(s)
              </Badge>
              <span className="h-px flex-1 bg-slate-200" aria-hidden />
            </div>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {group.map((intern) => (
                <InternArchiveCard key={intern.id} intern={intern} />
              ))}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
