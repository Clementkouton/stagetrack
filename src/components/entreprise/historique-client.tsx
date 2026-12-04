"use client";

/**
 * Historique & Archives — Admin RH (espace Entreprise).
 * Bilan annuel : offres clôturées, promotions d'anciens stagiaires (avec
 * évaluation finale), filtre « vivier à recruter (CDI/CDD) » et export CSV.
 */
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  IconBriefcase,
  IconBuilding,
  IconFileSpreadsheet,
  IconHistory,
  IconSparkles,
  IconUsersGroup,
} from "@tabler/icons-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { downloadCsv } from "@/lib/csv";
import { formatDateFr } from "@/lib/entreprise-format";
import { RECOMMANDATIONS } from "@/components/entreprise/evaluations-client";
import { cn } from "@/lib/utils";

export interface ArchivedOfferRow {
  id: string;
  title: string;
  sector: string;
  city: string;
  duration: string;
  /** PUBLIEE | BROUILLON | POURVUE */
  status: string;
  academicYear: string;
  candidateCount: number;
  exclusiveAcronym: string | null;
  createdAt: string;
}

export interface ArchivedInternRow {
  id: string;
  name: string;
  matricule: string;
  university: string;
  position: string;
  academicYear: string;
  startDate: string;
  endDate: string;
  vivierTag: boolean;
  evaluation: {
    technique: number;
    ponctualite: number;
    autonomie: number;
    espritEquipe: number;
    appreciation: string;
    recommandation: string;
    finalized: boolean;
  } | null;
}

const OFFER_STATUS_LABELS: Record<string, string> = {
  PUBLIEE: "Publiée",
  BROUILLON: "Brouillon",
  POURVUE: "Clôturée (pourvue)",
};

const OFFER_STATUS_CLASS: Record<string, string> = {
  PUBLIEE: "border-emerald-700/30 bg-emerald-700/10 text-emerald-800",
  BROUILLON: "border-slate-300 bg-slate-100 text-slate-800",
  POURVUE: "border-gold/40 bg-gold-50 text-gold-dark",
};

function averageOf(evaluation: ArchivedInternRow["evaluation"]): number | null {
  if (!evaluation) return null;
  const sum = evaluation.technique + evaluation.ponctualite + evaluation.autonomie + evaluation.espritEquipe;
  return Math.round((sum / 4) * 10) / 10;
}

export function HistoriqueClient({
  selectedYear,
  yearOptions,
  offers,
  interns,
}: {
  selectedYear: string;
  yearOptions: string[];
  offers: ArchivedOfferRow[];
  interns: ArchivedInternRow[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [vivierOnly, setVivierOnly] = useState(false);

  const filteredInterns = useMemo(
    () => (vivierOnly ? interns.filter((i) => i.vivierTag) : interns),
    [interns, vivierOnly],
  );

  const stats = useMemo(() => {
    const pourvues = offers.filter((o) => o.status === "POURVUE").length;
    const vivier = interns.filter((i) => i.vivierTag).length;
    const evaluated = filteredInterns.filter((i) => i.evaluation?.finalized).length;
    return { total: offers.length, pourvues, vivier, evaluated };
  }, [offers, interns, filteredInterns]);

  const changeYear = (year: string) => {
    startTransition(() => {
      // Rechargement serveur : la page est filtrée par academicYearWhere(year).
      window.location.assign(year === "ALL" ? "/entreprise/historique?year=ALL" : `/entreprise/historique?year=${year}`);
    });
  };

  const exportCsv = () => {
    const period = selectedYear === "ALL" ? "toutes-promotions" : selectedYear;
    downloadCsv(
      `bilan-rh-${period}`,
      ["Stagiaire", "Poste", "Période", "Université", "Note évaluation (/5)", "Recommandation", "Vivier"],
      filteredInterns.map((intern) => {
        const recommandation = RECOMMANDATIONS.find((r) => r.value === intern.evaluation?.recommandation)?.label ?? "";
        return [
          intern.name,
          intern.position,
          `${formatDateFr(intern.startDate)} → ${formatDateFr(intern.endDate)}`,
          intern.university,
          averageOf(intern.evaluation) !== null ? averageOf(intern.evaluation) : "—",
          intern.evaluation ? recommandation : "—",
          intern.vivierTag ? "Oui (à recruter)" : "Non",
        ];
      }),
    );
  };

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-extrabold tracking-tight text-ink sm:text-2xl">
            <IconHistory size={24} className="text-brand" />
            Historique &amp; Archives
          </h1>
          <p className="mt-1 text-[13px] text-body">
            Bilan annuel RH : offres clôturées, promotions d&apos;anciens stagiaires et vivier de recrutement.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="space-y-1">
            <Label htmlFor="historique-year" className="sr-only">Année académique</Label>
            <Select value={selectedYear} onValueChange={changeYear}>
              <SelectTrigger id="historique-year" className="h-9 w-52 rounded-xl bg-white text-xs font-semibold">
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
            disabled={filteredInterns.length === 0}
            className="h-9 gap-1.5 rounded-xl bg-brand px-3.5 text-xs font-semibold hover:bg-brand-dark"
          >
            <IconFileSpreadsheet size={15} />
            Export CSV du bilan
          </Button>
        </div>
      </div>

      {/* Indicateurs du bilan */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="rounded-xl border-slate-200/80 bg-white">
          <CardContent className="p-4">
            <p className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wide text-slate-400">
              <IconBriefcase size={12} className="text-brand" />
              Offres archivées
            </p>
            <p className="mt-1.5 text-2xl font-extrabold text-ink">{stats.total}</p>
            <p className="text-[13.5px] text-body">{stats.pourvues} clôturée(s) — pourvue(s)</p>
          </CardContent>
        </Card>
        <Card className="rounded-xl border-slate-200/80 bg-white">
          <CardContent className="p-4">
            <p className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wide text-slate-400">
              <IconUsersGroup size={12} className="text-brand" />
              Anciens stagiaires
            </p>
            <p className="mt-1.5 text-2xl font-extrabold text-ink">{interns.length}</p>
            <p className="text-[13.5px] text-body">{stats.evaluated} évaluation(s) finalisée(s)</p>
          </CardContent>
        </Card>
        <Card className="rounded-xl border-gold/40 bg-gold-50">
          <CardContent className="p-4">
            <p className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wide text-gold-dark">
              <IconSparkles size={12} />
              Vivier à recruter
            </p>
            <p className="mt-1.5 text-2xl font-extrabold text-gold-dark">{stats.vivier}</p>
            <p className="text-[13.5px] text-body">profils marqués CDI / CDD</p>
          </CardContent>
        </Card>
        <Card className="rounded-xl border-slate-200/80 bg-white">
          <CardContent className="flex items-center justify-between gap-3 p-4">
            <div className="space-y-0.5">
              <Label htmlFor="vivier-filter" className="text-xs font-semibold leading-snug">
                Vivier à recruter (CDI/CDD)
              </Label>
              <p className="text-[13.5px] text-body">N&apos;afficher que les profils vivier</p>
            </div>
            <Switch
              id="vivier-filter"
              checked={vivierOnly}
              onCheckedChange={setVivierOnly}
              aria-label="Filtrer le vivier à recruter"
            />
          </CardContent>
        </Card>
      </div>

      {/* Offres clôturées / archivées */}
      <Card className="rounded-xl border-slate-200/80 bg-white">
        <CardContent className="p-6">
          <p className="flex items-center gap-1.5 text-[13px] font-bold text-ink">
            <IconBriefcase size={16} className="text-brand" />
            Offres de stage ({selectedYear === "ALL" ? "toutes promotions" : selectedYear})
          </p>
          <div className="mt-3 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-slate-50/80 hover:bg-slate-50/80">
                  <TableHead className="min-w-[200px] text-xs font-bold uppercase tracking-wide text-slate-700">Offre</TableHead>
                  <TableHead className="text-xs font-bold uppercase tracking-wide text-slate-700">Période</TableHead>
                  <TableHead className="text-xs font-bold uppercase tracking-wide text-slate-700">Localisation</TableHead>
                  <TableHead className="text-center text-xs font-bold uppercase tracking-wide text-slate-700">Candidatures</TableHead>
                  <TableHead className="text-xs font-bold uppercase tracking-wide text-slate-700">Statut d&apos;archivage</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {offers.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="py-8 text-center text-[13px] text-body">
                      Aucune offre archivée sur cette période.
                    </TableCell>
                  </TableRow>
                ) : (
                  offers.map((offer) => (
                    <TableRow key={offer.id} className="hover:bg-slate-50/60">
                      <TableCell>
                        <p className="font-semibold text-ink">{offer.title}</p>
                        <p className="text-[13.5px] text-body">{offer.sector} · {offer.duration}</p>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col items-start gap-1">
                          <Badge variant="outline" className="border-slate-200 bg-slate-50 text-[12px] font-semibold text-slate-700">
                            {offer.academicYear}
                          </Badge>
                          {offer.exclusiveAcronym ? (
                            <Badge variant="outline" className="gap-1 border-gold/50 bg-gold-50 text-[12px] font-bold text-gold-dark">
                              <IconBuilding size={10} />
                              Priorité {offer.exclusiveAcronym}
                            </Badge>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell className="text-[13px] text-body">{offer.city}</TableCell>
                      <TableCell className="text-center text-[13px] font-semibold text-ink">{offer.candidateCount}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className={cn("text-[13.5px] font-bold", OFFER_STATUS_CLASS[offer.status])}>
                          {OFFER_STATUS_LABELS[offer.status] ?? offer.status}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Anciens stagiaires */}
      <Card className="rounded-xl border-slate-200/80 bg-white">
        <CardContent className="p-6">
          <p className="flex items-center gap-1.5 text-[13px] font-bold text-ink">
            <IconUsersGroup size={16} className="text-brand" />
            Promotions d&apos;anciens stagiaires ({filteredInterns.length})
            {vivierOnly ? " — vivier uniquement" : ""}
          </p>
          <div className="mt-3 max-h-96 overflow-auto">
            <Table className="min-w-[640px]">
              <TableHeader>
                <TableRow className="bg-slate-50/80 hover:bg-slate-50/80">
                  <TableHead className="min-w-[180px] text-xs font-bold uppercase tracking-wide text-slate-700">Stagiaire</TableHead>
                  <TableHead className="min-w-[160px] text-xs font-bold uppercase tracking-wide text-slate-700">Période</TableHead>
                  <TableHead className="text-xs font-bold uppercase tracking-wide text-slate-700">Université</TableHead>
                  <TableHead className="text-center text-xs font-bold uppercase tracking-wide text-slate-700">Note /5</TableHead>
                  <TableHead className="text-xs font-bold uppercase tracking-wide text-slate-700">Recommandation</TableHead>
                  <TableHead className="text-xs font-bold uppercase tracking-wide text-slate-700">Vivier</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredInterns.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="py-8 text-center text-[13px] text-body">
                      {interns.length === 0
                        ? "Aucun ancien stagiaire archivé sur cette période."
                        : "Aucun profil vivier sur cette période — désactivez le filtre."}
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredInterns.map((intern) => {
                    const average = averageOf(intern.evaluation);
                    const recommandation = RECOMMANDATIONS.find(
                      (r) => r.value === intern.evaluation?.recommandation,
                    );
                    return (
                      <TableRow key={intern.id} className="hover:bg-slate-50/60">
                        <TableCell>
                          <p className="font-semibold text-ink">{intern.name}</p>
                          <p className="text-[13.5px] text-body">{intern.matricule} · {intern.position}</p>
                        </TableCell>
                        <TableCell className="text-xs text-body">
                          {formatDateFr(intern.startDate)}
                          <span className="block">{formatDateFr(intern.endDate)}</span>
                        </TableCell>
                        <TableCell className="text-[13px] text-body">{intern.university}</TableCell>
                        <TableCell className="text-center">
                          {average !== null ? (
                            <span className="text-[13px] font-bold text-ink">{average.toFixed(1)}/5</span>
                          ) : (
                            <span className="text-xs text-slate-400">Non évalué</span>
                          )}
                        </TableCell>
                        <TableCell>
                          {intern.evaluation ? (
                            <Badge variant="outline" className={cn("text-[12px] font-bold", recommandation?.cls)}>
                              {recommandation?.label ?? intern.evaluation.recommandation}
                            </Badge>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </TableCell>
                        <TableCell>
                          {intern.vivierTag ? (
                            <Badge variant="outline" className="gap-1 border-gold/40 bg-gold-50 text-[12px] font-bold text-gold-dark">
                              <IconSparkles size={10} />
                              À recruter
                            </Badge>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {isPending ? (
        <p className="text-center text-xs text-slate-400" role="status">
          Changement de promotion…
        </p>
      ) : null}
    </div>
  );
}
