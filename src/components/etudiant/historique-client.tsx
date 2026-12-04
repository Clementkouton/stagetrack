"use client";

/**
 * Onglet « Historique & Archives » (client) — parcours académique complet :
 * sélecteur d'année académique, tableau des stages, attestations & conventions
 * archivées, candidatures clôturées, export CSV du parcours et impression du
 * bilan (fenêtre print limitée à la section bilan).
 */
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  IconArchive,
  IconArrowLeft,
  IconAward,
  IconBuildingCommunity,
  IconCalendarEvent,
  IconCertificate,
  IconCheck,
  IconCsv,
  IconDownload,
  IconFileText,
  IconHistory,
  IconIdBadge,
  IconLoader2,
  IconPrinter,
  IconX,
} from "@tabler/icons-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { downloadCsv } from "@/lib/csv";
import type { StudentArchivesData } from "@/lib/etudiant-data";
import { cn } from "@/lib/utils";

export interface HistoriqueClientProps {
  data: StudentArchivesData;
  /** Année sélectionnée ("ALL" = toutes). */
  selectedYear: string;
  /** Options du sélecteur (année courante + 3 promotions précédentes). */
  years: string[];
}

/** Impression limitée au bloc bilan (masque sidebar/header/CoPilote). */
const PRINT_CSS = `
@media print {
  body * { visibility: hidden; }
  #bilan-historique, #bilan-historique * { visibility: visible; }
  #bilan-historique { position: absolute; left: 0; top: 0; width: 100%; }
}
`;

const TRANSFER_STATUS_LABELS: Record<string, string> = {
  PENDING: "En cours d'examen par la Direction des Stages",
  APPROVED: "Transfert approuvé",
  REJECTED: "Transfert refusé",
};

export function HistoriqueClient({ data, selectedYear, years }: HistoriqueClientProps) {
  const { toast } = useToast();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const changeYear = (value: string) => {
    startTransition(() => {
      window.location.assign(value === "ALL" ? "/etudiant/historique" : `/etudiant/historique?annee=${encodeURIComponent(value)}`);
    });
  };

  const terminatedWithAttestation = data.interns.filter((i) => i.status === "TERMINE" && i.attestationId);

  const exportCsv = () => {
    downloadCsv(
      `stagetrack-parcours-${data.student.matricule}`,
      ["Année académique", "Entreprise", "Poste", "Statut", "Note de soutenance", "Mention"],
      data.interns.map((i) => [
        i.academicYear,
        i.company,
        i.position,
        i.status === "ACTIF" ? "En cours" : "Terminé",
        i.defenseGradeLabel ?? "",
        i.defenseMention ?? "",
      ]),
    );
    toast({
      title: "Export CSV téléchargé",
      description: `${data.interns.length} stage${data.interns.length > 1 ? "s" : ""} exporté${data.interns.length > 1 ? "s" : ""} — ouvert directement dans Excel.`,
    });
  };

  return (
    <div id="bilan-historique" className="mx-auto max-w-[1600px] space-y-6">
      <style dangerouslySetInnerHTML={{ __html: PRINT_CSS }} />

      {/* --------------------------- En-tête & outils --------------------------- */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold text-ink sm:text-2xl">
            <IconHistory size={24} className="text-brand" />
            Historique &amp; Archives
          </h1>
          <p className="text-[13px] text-body">
            Votre parcours académique complet : stages, attestations, conventions et candidatures clôturées.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <Select value={selectedYear} onValueChange={changeYear}>
            <SelectTrigger
              className="h-9 w-[200px] rounded-xl bg-white text-[13px]"
              aria-label="Filtrer par année académique"
              disabled={pending}
            >
              <SelectValue placeholder="Année académique" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Toutes les années</SelectItem>
              {years.map((y) => (
                <SelectItem key={y} value={y}>
                  {y}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            onClick={exportCsv}
            disabled={pending || data.interns.length === 0}
            className="h-9 gap-1.5 rounded-xl border-brand/25 text-xs font-semibold text-brand hover:bg-brand-50"
          >
            <IconCsv size={15} /> Export CSV
          </Button>
          <Button
            variant="outline"
            onClick={() => window.print()}
            disabled={pending}
            className="h-9 gap-1.5 rounded-xl border-gold/40 text-xs font-semibold text-gold-dark hover:bg-gold-50"
          >
            {pending ? <IconLoader2 size={15} className="animate-spin" /> : <IconPrinter size={15} />}
            Imprimer mon bilan
          </Button>
        </div>
      </div>

      {/* En-tête dédié à l'impression (invisible à l'écran) */}
      <div className="hidden leading-relaxed print:block">
        <p className="text-lg font-bold text-black">StageTrack — Bilan de parcours académique</p>
        <p className="text-[13px]">
          {data.student.fullName} · Matricule {data.student.matricule} · {data.student.schoolName}
          {data.student.level ? ` · ${data.student.level}` : ""}
          {data.student.fieldOfStudy ? ` — ${data.student.fieldOfStudy}` : ""}
        </p>
        <p className="text-[13px]" suppressHydrationWarning>
          {selectedYear === "ALL" ? "Toutes années académiques" : `Année académique ${selectedYear}`}
          {" — édité le "}
          {new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric" }).format(new Date())}
        </p>
      </div>

      {/* ------------------------ Demande de transfert ------------------------ */}
      {data.transfer ? (
        <div className="flex items-start gap-2.5 rounded-xl border border-slate-200/80 bg-white p-3 print:hidden">
          <IconArrowLeft size={16} className="mt-0.5 shrink-0 text-brand" />
          <p className="text-xs leading-relaxed text-body">
            <span className="font-bold text-ink">Demande de transfert de département : </span>
            {data.transfer.fromLabel} → {data.transfer.toLabel}.{" "}
            <Badge
              variant="outline"
              className={cn(
                "ml-1 inline-flex border text-[12px] font-bold",
                data.transfer.status === "APPROVED"
                  ? "border-brand/25 bg-brand-50 text-brand"
                  : data.transfer.status === "REJECTED"
                    ? "border-red-200 bg-red-50 text-red-600"
                    : "border-gold/40 bg-gold-50 text-gold-dark",
              )}
            >
              {TRANSFER_STATUS_LABELS[data.transfer.status] ?? data.transfer.status}
            </Badge>
            <span className="ml-1">— mise à jour le {data.transfer.updatedAtLabel}.</span>
          </p>
        </div>
      ) : null}

      {/* ------------------------------ (a) Mes stages ------------------------------ */}
      <Card className="border-slate-200/80 shadow-sm">
        <CardContent className="p-4 sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-[13px] font-bold text-ink sm:text-base">
                <IconIdBadge size={18} className="text-brand" />
                Mes stages
              </h2>
              <p className="text-xs text-body">
                {data.interns.length} stage{data.interns.length > 1 ? "s" : ""} enregistré
                {data.interns.length > 1 ? "s" : ""}
                {selectedYear !== "ALL" ? ` pour l'année ${selectedYear}` : " (toutes années)"}
              </p>
            </div>
          </div>
          {data.interns.length === 0 ? (
            <EmptyState icon={<IconArchive size={26} className="text-slate-300" />} message="Aucun stage pour cette sélection." />
          ) : (
            <div className="w-full overflow-x-auto">
              <Table className="min-w-[640px]">
                <TableHeader>
                <TableRow>
                  <TableHead>Année</TableHead>
                  <TableHead>Niveau</TableHead>
                  <TableHead>Entreprise</TableHead>
                  <TableHead>Poste</TableHead>
                  <TableHead>Période</TableHead>
                  <TableHead>Statut</TableHead>
                  <TableHead>Soutenance</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.interns.map((intern) => (
                  <TableRow key={intern.id}>
                    <TableCell className="text-xs font-semibold text-ink">{intern.academicYear}</TableCell>
                    <TableCell className="text-xs text-body">{intern.level ?? "—"}</TableCell>
                    <TableCell className="max-w-[180px] truncate text-xs font-semibold text-ink" title={intern.company}>
                      {intern.company}
                    </TableCell>
                    <TableCell className="max-w-[220px] truncate text-xs text-body" title={intern.position}>
                      {intern.position}
                    </TableCell>
                    <TableCell className="text-xs text-body">{intern.periodLabel}</TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className={cn(
                          "border text-[13.5px] font-bold",
                          intern.status === "ACTIF"
                            ? "border-brand/25 bg-brand-50 text-brand"
                            : "border-slate-300 bg-slate-100 text-slate-800",
                        )}
                      >
                        {intern.status === "ACTIF" ? "En cours" : "Terminé"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {intern.defenseGradeLabel ? (
                        <div className="flex items-center gap-1.5">
                          <IconAward size={15} className="shrink-0 text-gold-dark" />
                          <span>
                            <span className="block text-xs font-bold text-ink">{intern.defenseGradeLabel}</span>
                            <span className="block text-[13.5px] text-body">
                              {intern.defenseMention ?? "—"}
                              {intern.defenseDateLabel ? ` · ${intern.defenseDateLabel}` : ""}
                            </span>
                          </span>
                        </div>
                      ) : intern.defenseLabel && intern.defenseLabel !== "Rapport non déposé" ? (
                        <span className="text-[13.5px] text-body">
                          {intern.defenseLabel}
                          {intern.defenseDateLabel ? ` — ${intern.defenseDateLabel}` : ""}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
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

      {/* ------------------- (b) Attestations & documents ------------------- */}
      <Card className="border-slate-200/80 shadow-sm">
        <CardContent className="p-4 sm:p-6">
          <h2 className="flex items-center gap-2 text-[13px] font-bold text-ink sm:text-base">
            <IconCertificate size={18} className="text-gold-dark" />
            Attestations &amp; documents
          </h2>
          <p className="text-xs text-body">Pièces officielles archivées liées à vos stages terminés.</p>

          {terminatedWithAttestation.length === 0 ? (
            <p className="mt-4 text-[13px] text-body">Aucune attestation disponible : elle est générée à la clôture de chaque stage.</p>
          ) : (
            <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2">
              {terminatedWithAttestation.map((intern) => (
                <div
                  key={intern.id}
                  className="flex flex-col gap-3 rounded-xl border border-gold/35 bg-gold-50/60 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gold-50 text-gold-dark">
                      <IconCertificate size={20} />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-bold text-ink">Attestation {intern.attestationReference}</p>
                      <p className="truncate text-xs text-body">
                        {intern.position} · {intern.company} · {intern.academicYear}
                      </p>
                    </div>
                  </div>
                  <Button asChild size="sm" className="h-8 shrink-0 gap-1.5 rounded-lg bg-brand text-xs font-semibold text-white hover:bg-brand-dark">
                    <a href={`/api/pdf/attestation/${intern.attestationId}`} target="_blank" rel="noopener noreferrer">
                      <IconDownload size={14} /> Télécharger (PDF)
                    </a>
                  </Button>
                </div>
              ))}
            </div>
          )}

          {/* Conventions archivées */}
          <div className="mt-6">
            <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-400">
              <IconFileText size={14} /> Conventions archivées
            </h3>
            {data.conventions.length === 0 ? (
              <p className="mt-3 text-[13px] text-body">Aucune convention archivée pour cette sélection.</p>
            ) : (
              <div className="mt-3 max-h-96 space-y-2 overflow-y-auto pr-1 [scrollbar-width:thin]">
                {data.conventions.map((c) => (
                  <div
                    key={c.id}
                    className="flex flex-col gap-2 rounded-xl border border-slate-200/80 p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-semibold text-ink">
                        {c.reference}
                        <span className="ml-2 text-xs font-normal text-body">{c.company} · {c.position}</span>
                      </p>
                      {c.periodLabel ? (
                        <p className="mt-0.5 flex items-center gap-1 text-[13.5px] text-body">
                          <IconCalendarEvent size={12} /> {c.periodLabel}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      <SignatureBadge ok={c.signedStudent} label="Étudiant" />
                      <SignatureBadge ok={c.signedCompany} label="Entreprise" />
                      <SignatureBadge ok={c.signedUniversity} label="Université" />
                      <Badge
                        variant="outline"
                        className={cn(
                          "border text-[13.5px] font-bold",
                          c.status === "SIGNEE"
                            ? "border-brand/25 bg-brand-50 text-brand"
                            : "border-gold/40 bg-gold-50 text-gold-dark",
                        )}
                      >
                        {c.status === "SIGNEE" ? "Signée" : "En attente"}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* -------------------- (c) Candidatures clôturées -------------------- */}
      <Card className="border-slate-200/80 shadow-sm">
        <CardContent className="p-4 sm:p-6">
          <div className="mb-1 flex items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-[13px] font-bold text-ink sm:text-base">
                <IconBuildingCommunity size={18} className="text-brand" />
                Candidatures clôturées
              </h2>
              <p className="text-xs text-body">Réponses finales reçues : acceptations et refus.</p>
            </div>
          </div>
          {data.closedCandidatures.length === 0 ? (
            <EmptyState icon={<IconArchive size={26} className="text-slate-300" />} message="Aucune candidature clôturée pour le moment." />
          ) : (
            <div className="mt-4 max-h-96 space-y-2 overflow-y-auto pr-1 [scrollbar-width:thin]">
              {data.closedCandidatures.map((c) => (
                <div
                  key={c.id}
                  className="flex flex-col gap-2 rounded-xl border border-slate-200/80 p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-semibold text-ink">{c.offerTitle ?? "Candidature spontanée"}</p>
                    <p className="truncate text-xs text-body">
                      {c.company} · clôturée le {c.closedAtLabel}
                    </p>
                  </div>
                  <Badge
                    variant="outline"
                    className={cn(
                      "shrink-0 gap-1 border text-[13.5px] font-bold",
                      c.status === "ACCEPTEE"
                        ? "border-brand/25 bg-brand-50 text-brand"
                        : "border-red-200 bg-red-50 text-red-600",
                    )}
                  >
                    {c.status === "ACCEPTEE" ? <IconCheck size={12} /> : <IconX size={12} />}
                    {c.status === "ACCEPTEE" ? "Acceptée" : "Refusée"}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Pied d'impression */}
      <p className="hidden text-right text-[12px] text-slate-400 print:block">
        Document généré par StageTrack — Plateforme de gestion des stages
      </p>
    </div>
  );
}

function SignatureBadge({ ok, label }: { ok: boolean; label: string }) {
  return (
    <Badge
      variant="outline"
      className={cn(
        "gap-1 border text-[12px] font-semibold",
        ok ? "border-brand/25 bg-brand-50 text-brand" : "border-slate-200 bg-slate-50 text-slate-400",
      )}
    >
      {ok ? <IconCheck size={11} /> : null}
      {label}
    </Badge>
  );
}

function EmptyState({ icon, message }: { icon: React.ReactNode; message: string }) {
  return (
    <div className="mt-4 flex flex-col items-center gap-2 rounded-xl border border-dashed border-slate-200 py-10 text-center">
      {icon}
      <p className="text-[13px] text-body">{message}</p>
    </div>
  );
}
