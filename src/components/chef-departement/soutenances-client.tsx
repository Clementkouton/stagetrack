"use client";

/**
 * <SoutenancesClient /> — Circuit Officiel de Dépôt Final, Requêtes &
 * Soutenances (Chef de Département).
 *
 * Onglet 1 — Dépôts Finaux & Programmation des Soutenances :
 *  - liste des étudiants de la filière ayant déposé leur rapport final
 *    (lien PDF), vérification note entreprise + badge « Bon à Soutenir » ;
 *  - « Valider le dossier » (VALIDATED_FOR_JURY) / « Signaler une pièce
 *    manquante » (MISSING_DOCS + motif) ;
 *  - modale « Programmer la Soutenance » (date, salle, Président,
 *    Examinateur — le Maître de Mémoire est Rapporteur automatique) avec
 *    convocation Gmail à l'étudiant et au Maître de Mémoire ;
 *  - modale « Publier la Note Finale » (/20, mention automatique, PV CSV).
 *
 * Onglet 2 — Requêtes Étudiantes (DepartmentRequest) :
 *  - approuver / rejeter avec réponse écrite notifiée par Gmail.
 *
 * Onglet 3 — Avenants de stage (InternshipAmendment, coordination) :
 *  - visa / rejet des avenants proposés par les entreprises (visé → Gmail
 *    Direction des Stages pour signature finale) ;
 *  - badge huis clos et grille Rapporteur affichés sur les dossiers.
 */
import { useMemo, useState, useTransition } from "react";
import {
  IconAlertTriangle,
  IconCalendarEvent,
  IconCheck,
  IconCircleCheck,
  IconClipboardCheck,
  IconExternalLink,
  IconFileCheck,
  IconFileText,
  IconGavel,
  IconLoader2,
  IconLock,
  IconMail,
  IconMessage,
  IconX,
} from "@tabler/icons-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import {
  markDefenseMissingDocs,
  publishDefenseGrade,
  replyDepartmentRequest,
  scheduleDefense,
  validateDefenseDossier,
} from "@/app/chef-departement/actions";
import { decideAmendment } from "@/app/chef-departement/coordination-actions";
import type { DefenseRow, DepartmentRequestRow } from "@/lib/etablissement-data";
import { formatDateFr, formatDateTimeFr } from "@/lib/entreprise-format";
import { cn } from "@/lib/utils";

/** Avenant de stage en attente de visa du département (données sérialisées). */
export interface AmendmentRow {
  id: string;
  internshipId: string;
  studentName: string;
  matricule: string;
  position: string;
  companyName: string;
  typeLabel: string;
  details: string;
  newEndDateISO: string | null;
  newTutorName: string | null;
  createdAtISO: string;
}

/** Grille de lecture du Rapporteur (Maître de Mémoire) — données sérialisées. */
export interface RapporteurNote {
  writing: number | null;
  method: number | null;
  results: number | null;
  report: string | null;
}

export interface SoutenancesPayload {
  universityAcronym: string;
  departmentCode: string | null;
  departmentName: string | null;
  defenses: DefenseRow[];
  requests: DepartmentRequestRow[];
  /** Avenants de stage en attente de visa (coordination — optionnel). */
  amendments?: AmendmentRow[];
  /** Mémorants à huis clos (isConfidentialThesis) indexés par identifiant de stage. */
  confidentialInterns?: Record<string, boolean>;
  /** Grilles Rapporteur indexées par identifiant de stage (coordination). */
  rapporteurByIntern?: Record<string, RapporteurNote>;
}

/** Mention automatique identique au serveur (computeMention). */
function mentionOf(grade: number): string {
  if (grade >= 16) return "Très Bien";
  if (grade >= 14) return "Bien";
  if (grade >= 12) return "Assez Bien";
  if (grade >= 10) return "Passable";
  return "Insuffisant";
}

const DEFENSE_STATUS_META: Record<DefenseRow["defenseStatus"], { label: string; cls: string }> = {
  NOT_DEPOSITED: { label: "Bon à Soutenir obtenu — dépôt attendu", cls: "border-slate-300 bg-slate-100 text-slate-800" },
  DEPOSITED: { label: "Rapport déposé — à vérifier", cls: "border-gold/40 bg-gold-50 text-gold-dark" },
  MISSING_DOCS: { label: "Pièce manquante signalée", cls: "border-orange-300 bg-orange-50 text-orange-700" },
  VALIDATED_FOR_JURY: { label: "Dossier validé pour le jury", cls: "border-brand/30 bg-brand-50 text-brand" },
  SCHEDULED: { label: "Soutenance programmée", cls: "border-emerald-300 bg-emerald-100 text-emerald-800" },
  DEFENDED: { label: "Soutenance effectuée — note publiée", cls: "border-emerald-700/40 bg-emerald-700/10 text-emerald-800" },
};

export function SoutenancesClient({ payload }: { payload: SoutenancesPayload }) {
  const { toast } = useToast();
  const [pending, startTransition] = useTransition();

  /* Modales de programmation / note */
  const [scheduleTarget, setScheduleTarget] = useState<DefenseRow | null>(null);
  const [gradeTarget, setGradeTarget] = useState<DefenseRow | null>(null);
  const [remarkTarget, setRemarkTarget] = useState<DefenseRow | null>(null);

  /* Formulaire programmation */
  const [defenseDate, setDefenseDate] = useState("");
  const [defenseRoom, setDefenseRoom] = useState("");
  const [juryPresident, setJuryPresident] = useState("");
  const [juryExaminer, setJuryExaminer] = useState("");

  /* Formulaire note + motif */
  const [grade, setGrade] = useState("");
  const [remark, setRemark] = useState("");

  /* Requêtes : réponses */
  const [replies, setReplies] = useState<Record<string, string>>({});

  const act = (fn: () => Promise<{ ok: boolean; error?: string }>, title: string, desc: string) => {
    startTransition(async () => {
      const result = await fn();
      if (result.ok) {
        toast({ title, description: desc });
        setScheduleTarget(null);
        setGradeTarget(null);
        setRemarkTarget(null);
        window.location.reload();
      } else {
        toast({ title: "Action impossible", description: result.error, variant: "destructive" });
      }
    });
  };

  /* Onglet 1 : dépôts (déposés + stades suivants) vs prêts à déposer. */
  const deposited = useMemo(
    () => payload.defenses.filter((d) => d.defenseStatus !== "NOT_DEPOSITED"),
    [payload.defenses],
  );
  const awaitingDeposit = useMemo(
    () => payload.defenses.filter((d) => d.defenseStatus === "NOT_DEPOSITED"),
    [payload.defenses],
  );
  const pendingRequests = payload.requests.filter((r) => r.status === "PENDING");
  const amendments = payload.amendments ?? [];

  const submitSchedule = () => {
    if (!scheduleTarget) return;
    if (!defenseDate) {
      toast({ title: "Date requise", description: "Choisissez la date et l'heure de la soutenance.", variant: "destructive" });
      return;
    }
    act(
      () =>
        scheduleDefense({
          internshipId: scheduleTarget.internId,
          defenseDateISO: new Date(defenseDate).toISOString(),
          defenseRoom: defenseRoom.trim(),
          juryPresident: juryPresident.trim(),
          juryExaminer: juryExaminer.trim(),
        }),
      "Soutenance programmée",
      "Convocation Gmail envoyée à l'étudiant et au Maître de Mémoire (Rapporteur).",
    );
  };

  const submitGrade = () => {
    if (!gradeTarget) return;
    const value = Number(grade.replace(",", "."));
    if (!Number.isFinite(value) || value < 0 || value > 20) {
      toast({ title: "Note invalide", description: "Saisissez une note entre 0 et 20.", variant: "destructive" });
      return;
    }
    act(
      () => publishDefenseGrade({ internshipId: gradeTarget.internId, grade: value }),
      "Note finale publiée",
      `Mention : ${mentionOf(value)} — étudiant notifié par Gmail, PV CSV mis à jour.`,
    );
  };

  const submitRemark = () => {
    if (!remarkTarget) return;
    act(
      () => markDefenseMissingDocs(remarkTarget.internId, remark.trim()),
      "Pièce manquante signalée",
      "L'étudiant voit votre remarque et pourra re-déposer son dossier corrigé.",
    );
  };

  const exportPvCsv = () => {
    const defended = payload.defenses.filter((d) => d.defenseStatus === "DEFENDED");
    if (defended.length === 0) {
      toast({ title: "PV vide", description: "Aucune note finale publiée pour le moment.", variant: "destructive" });
      return;
    }
    const header = ["Étudiant", "Matricule", "Niveau", "Spécialité", "Mémoire", "Entreprise", "Note entreprise /5", "Bon à Soutenir", "Note jury /20", "Mention", "Président", "Rapporteur", "Examinateur", "Date soutenance"];
    const lines = defended.map((d) => [
      d.studentName, d.matricule, d.level ?? "—", d.specialty ?? "—", d.thesisTitle ?? "—", d.companyName,
      d.companyGrade !== null ? d.companyGrade.toFixed(1) : "—",
      d.approvedToDefendAt ? "OUI" : "NON",
      d.finalDefenseGrade !== null ? d.finalDefenseGrade.toFixed(2) : "—",
      d.finalMention ?? "—", d.juryPresident ?? "—", d.supervisorName ?? "—", d.juryExaminer ?? "—",
      d.defenseDateISO ? formatDateTimeFr(d.defenseDateISO) : "—",
    ].map((c) => `"${String(c).replace(/"/g, '""')}"`).join(";"));
    const csv = ["\uFEFF" + header.join(";"), ...lines].join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `PV-Jury-Soutenances-${payload.departmentCode ?? payload.universityAcronym}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast({ title: "PV de Jury exporté", description: `${defended.length} note(s) finale(s) exportée(s) en CSV.` });
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-ink sm:text-2xl">Soutenances &amp; Requêtes</h1>
          <p className="text-[13px] text-body">
            Circuit officiel de votre filière {payload.departmentCode ? `(${payload.departmentCode})` : ""} : dépôts
            finaux, programmation des soutenances avec jury, notes finales, requêtes étudiantes et avenants de stage.
          </p>
        </div>
        <Badge className="shrink-0 gap-1.5 rounded-xl bg-brand px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-dark">
          <IconGavel size={14} className="text-gold" />
          {deposited.length} dossier(s) en circuit · {pendingRequests.length} requête(s) · {amendments.length} avenant(s)
        </Badge>
      </div>

      <Tabs defaultValue="depots" className="w-full">
        <TabsList className="grid h-auto w-full grid-cols-3 gap-1 rounded-xl border border-slate-200/80 bg-white p-1.5 shadow-sm">
          <TabsTrigger value="depots" className="gap-1.5 rounded-lg py-2 text-xs font-semibold data-[state=active]:bg-brand data-[state=active]:text-white sm:text-[13px]">
            <IconFileText size={14} /> Dépôts Finaux &amp; Soutenances
          </TabsTrigger>
          <TabsTrigger value="requetes" className="gap-1.5 rounded-lg py-2 text-xs font-semibold data-[state=active]:bg-brand data-[state=active]:text-white sm:text-[13px]">
            <IconMessage size={14} /> Requêtes Étudiantes ({pendingRequests.length} en attente)
          </TabsTrigger>
          <TabsTrigger value="avenants" className="gap-1.5 rounded-lg py-2 text-xs font-semibold data-[state=active]:bg-brand data-[state=active]:text-white sm:text-[13px]">
            <IconFileCheck size={14} /> Avenants de Stage ({amendments.length} à viser)
          </TabsTrigger>
        </TabsList>

        {/* ---------------- Onglet 1 : Dépôts & programmation ---------------- */}
        <TabsContent value="depots" className="mt-4 space-y-4">
          <div className="flex justify-end">
            <Button
              onClick={exportPvCsv}
              variant="outline"
              className="h-9 gap-1.5 rounded-xl border-brand/30 px-3.5 text-xs font-semibold text-brand hover:bg-brand-50"
            >
              <IconClipboardCheck size={14} /> Exporter le PV de Jury (CSV)
            </Button>
          </div>

          {deposited.length === 0 ? (
            <Card className="border-slate-200/80 shadow-sm">
              <CardContent className="flex flex-col items-center py-12 text-center">
                <IconFileText size={28} className="text-slate-300" />
                <p className="mt-3 text-[13px] font-semibold text-ink">Aucun dépôt final pour le moment</p>
                <p className="mt-1 max-w-md text-xs leading-relaxed text-body">
                  Les dossiers apparaîtront ici dès qu&apos;un étudiant de votre filière dépose officiellement son
                  rapport final (après délivrance du « Bon à Soutenir » par son Maître de Mémoire).
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-4">
              {deposited.map((d) => {
                const meta = DEFENSE_STATUS_META[d.defenseStatus];
                const hasBas = d.thesisStatus === "READY_TO_DEFEND";
                const isConfidential = payload.confidentialInterns?.[d.internId] ?? false;
                const rapporteur = payload.rapporteurByIntern?.[d.internId] ?? null;
                const rapporteurTotal =
                  rapporteur && rapporteur.writing !== null && rapporteur.method !== null && rapporteur.results !== null
                    ? rapporteur.writing + rapporteur.method + rapporteur.results
                    : null;
                return (
                  <Card key={d.internId} className="border-slate-200/80 shadow-sm">
                    <CardContent className="space-y-3 p-4 sm:p-5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-bold text-ink">
                            {d.studentName}
                            {isConfidential ? <IconLock size={13} className="ml-1.5 inline text-red-500" aria-label="Huis clos" /> : null}
                          </p>
                          <p className="truncate text-xs text-body">
                            {d.matricule} · {d.level ?? "Niveau —"} {d.specialty ? `· ${d.specialty}` : ""}
                          </p>
                          <p className="mt-1 text-[13.5px] text-body">
                            {d.position} · <strong className="text-ink">{d.companyName}</strong> · Rapporteur :{" "}
                            {d.supervisorName ?? "à assigner"}
                          </p>
                        </div>
                        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                          {isConfidential ? (
                            <Badge variant="outline" className="gap-1 border-red-300 bg-red-50 text-[12px] font-bold text-red-600">
                              <IconLock size={11} /> Huis clos
                            </Badge>
                          ) : null}
                          <Badge variant="outline" className={cn("text-[12px] font-bold", meta.cls)}>
                            {meta.label}
                          </Badge>
                        </div>
                      </div>

                      <div className="rounded-xl border border-gold/25 bg-gold/5 p-3">
                        <p className="text-[12px] font-semibold leading-snug text-ink">{d.thesisTitle ?? "Mémoire"}</p>
                        <div className="mt-2 flex flex-wrap items-center gap-2 text-[13.5px]">
                          {d.finalReportUrl ? (
                            <a
                              href={d.finalReportUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg border border-brand/25 bg-white px-2 py-1 font-semibold text-brand hover:bg-brand-50"
                            >
                              <IconExternalLink size={11} /> Ouvrir le rapport final (PDF)
                            </a>
                          ) : null}
                          {d.depositedAtISO ? (
                            <span className="text-slate-400">Déposé le {formatDateFr(d.depositedAtISO)}</span>
                          ) : null}
                        </div>
                        <div className="mt-2 flex flex-wrap gap-2 text-[12px]">
                          {/* Vérification de la note entreprise */}
                          <span className={cn("rounded-lg border px-2 py-1 font-bold", d.companyGrade !== null ? "border-emerald-300 bg-emerald-50 text-emerald-800" : "border-slate-200 bg-white text-slate-400")}>
                            Note entreprise : {d.companyGrade !== null ? `${d.companyGrade.toFixed(1)}/5` : "à venir"}
                            {d.companyGradeFinalized ? " ✓" : ""}
                          </span>
                          {/* Badge « Bon à Soutenir » */}
                          <span className={cn("rounded-lg border px-2 py-1 font-bold", hasBas ? "border-emerald-300 bg-emerald-50 text-emerald-800" : "border-orange-300 bg-orange-50 text-orange-700")}>
                            {hasBas ? "« Bon à Soutenir » délivré ✓" : "« Bon à Soutenir » manquant"}
                          </span>
                          {d.defenseStatus === "DEFENDED" && d.finalDefenseGrade !== null ? (
                            <span className="rounded-lg border border-emerald-300 bg-emerald-100 px-2 py-1 font-bold text-emerald-800">
                              Note jury : {d.finalDefenseGrade.toFixed(2)}/20 — {d.finalMention}
                            </span>
                          ) : null}
                          {isConfidential ? (
                            <span className="rounded-lg border border-red-300 bg-red-50 px-2 py-1 font-bold text-red-600">
                              Soutenance à huis clos — projet confidentiel
                            </span>
                          ) : null}
                        </div>
                        {/* Grille Rapporteur (Maître de Mémoire) — coordination */}
                        {rapporteur ? (
                          <div className="mt-2 flex flex-wrap items-center gap-2 text-[12px]">
                            <span className="rounded-lg border border-brand/25 bg-brand-50 px-2 py-1 font-bold text-brand">
                              Grille Rapporteur : Rédaction {rapporteur.writing ?? "—"}/5 · Méthodologie {rapporteur.method ?? "—"}/5 · Résultats {rapporteur.results ?? "—"}/5
                              {rapporteurTotal !== null ? ` — total ${rapporteurTotal}/15` : ""}
                            </span>
                            {rapporteur.report ? (
                              <span className="max-w-full truncate rounded-lg border border-slate-200 bg-white px-2 py-1 text-slate-700" title={rapporteur.report}>
                                Rapport de lecture déposé
                              </span>
                            ) : null}
                          </div>
                        ) : null}
                      </div>

                      {d.departmentRemark ? (
                        <p className="flex items-start gap-1.5 rounded-lg border border-orange-300 bg-orange-50 p-2 text-[13.5px] leading-relaxed text-orange-700">
                          <IconAlertTriangle size={12} className="mt-0.5 shrink-0" />
                          Motif signalé : {d.departmentRemark}
                        </p>
                      ) : null}

                      {d.defenseStatus === "SCHEDULED" && d.defenseDateISO ? (
                        <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-[13.5px] leading-relaxed text-emerald-900">
                          <p className="font-bold">Soutenance programmée</p>
                          <p className="mt-0.5">
                            {formatDateTimeFr(d.defenseDateISO)} — Salle {d.defenseRoom ?? "—"} · Président :{" "}
                            {d.juryPresident ?? "—"} · Rapporteur : {d.supervisorName ?? "—"} · Examinateur :{" "}
                            {d.juryExaminer ?? "—"}
                          </p>
                        </div>
                      ) : null}

                      {/* Actions selon le stade */}
                      <div className="flex flex-wrap gap-2">
                        {d.defenseStatus === "DEPOSITED" || d.defenseStatus === "MISSING_DOCS" ? (
                          <>
                            <Button
                              size="sm"
                              onClick={() => act(() => validateDefenseDossier(d.internId), "Dossier validé", "Statut VALIDATED_FOR_JURY — programmation possible.")}
                              disabled={pending}
                              className="h-8 gap-1 rounded-lg bg-brand px-3 text-[13.5px] font-semibold text-white hover:bg-brand-dark"
                            >
                              <IconCheck size={13} /> Valider le dossier (VALIDATED_FOR_JURY)
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setRemark("");
                                setRemarkTarget(d);
                              }}
                              disabled={pending}
                              className="h-8 gap-1 rounded-lg border-orange-300 bg-white px-3 text-[13.5px] font-semibold text-orange-700 hover:bg-orange-50"
                            >
                              <IconAlertTriangle size={13} /> Signaler une pièce manquante (MISSING_DOCS)
                            </Button>
                          </>
                        ) : null}
                        {d.defenseStatus === "VALIDATED_FOR_JURY" || d.defenseStatus === "SCHEDULED" ? (
                          <>
                            <Button
                              size="sm"
                              onClick={() => {
                                setDefenseDate("");
                                setDefenseRoom(d.defenseRoom ?? "");
                                setJuryPresident(d.juryPresident ?? "");
                                setJuryExaminer(d.juryExaminer ?? "");
                                setScheduleTarget(d);
                              }}
                              disabled={pending}
                              className="h-8 gap-1 rounded-lg bg-brand px-3 text-[13.5px] font-semibold text-white hover:bg-brand-dark"
                            >
                              <IconCalendarEvent size={13} /> {d.defenseStatus === "SCHEDULED" ? "Re-programmer la soutenance" : "Programmer la soutenance"}
                            </Button>
                            {d.defenseStatus === "SCHEDULED" ? (
                              <Button
                                size="sm"
                                onClick={() => {
                                  setGrade("");
                                  setGradeTarget(d);
                                }}
                                disabled={pending}
                                className="h-8 gap-1 rounded-lg bg-emerald-600 px-3 text-[13.5px] font-semibold text-white hover:bg-emerald-700"
                              >
                                <IconCircleCheck size={13} /> Publier la note finale
                              </Button>
                            ) : null}
                          </>
                        ) : null}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}

          {awaitingDeposit.length > 0 ? (
            <Card className="border-slate-200/80 shadow-sm">
              <CardContent className="p-4 sm:p-5">
                <p className="text-[13px] font-bold text-ink">Prêts à déposer ({awaitingDeposit.length})</p>
                <p className="mt-0.5 text-xs text-body">« Bon à Soutenir » délivré — rapport final pas encore déposé.</p>
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {awaitingDeposit.map((d) => (
                    <div key={d.internId} className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50 p-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-ink">{d.studentName}</p>
                        <p className="truncate text-[13.5px] text-body">{d.thesisTitle ?? "Mémoire"}</p>
                      </div>
                      <Badge variant="outline" className={cn("shrink-0 text-[11px] font-bold", d.thesisStatus === "READY_TO_DEFEND" ? "border-emerald-300 bg-emerald-100 text-emerald-800" : "border-slate-200 bg-white text-slate-400")}>
                        {d.thesisStatus === "READY_TO_DEFEND" ? "Bon à Soutenir ✓" : "En cours d'encadrement"}
                      </Badge>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          ) : null}
        </TabsContent>

        {/* ---------------- Onglet 2 : Requêtes étudiantes ---------------- */}
        <TabsContent value="requetes" className="mt-4 space-y-3">
          {payload.requests.length === 0 ? (
            <Card className="border-slate-200/80 shadow-sm">
              <CardContent className="flex flex-col items-center py-12 text-center">
                <IconMessage size={28} className="text-slate-300" />
                <p className="mt-3 text-[13px] font-semibold text-ink">Aucune requête étudiante</p>
                <p className="mt-1 max-w-md text-xs leading-relaxed text-body">
                  Les demandes officielles de vos étudiants (prolongation de stage, changement de thème, attestation…)
                  arriveront ici.
                </p>
              </CardContent>
            </Card>
          ) : (
            payload.requests.map((r) => (
              <Card key={r.id} className="border-slate-200/80 shadow-sm">
                <CardContent className="space-y-2.5 p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[13px] font-bold text-ink">{r.subject}</p>
                      <p className="text-xs text-body">
                        {r.studentName} · {r.matricule} — envoyée le {formatDateFr(r.createdAtISO)}
                      </p>
                    </div>
                    <Badge
                      variant="outline"
                      className={cn(
                        "shrink-0 text-[12px] font-bold",
                        r.status === "APPROVED"
                          ? "border-emerald-300 bg-emerald-100 text-emerald-800"
                          : r.status === "REJECTED"
                            ? "border-red-200 bg-red-50 text-red-600"
                            : "border-gold/40 bg-gold-50 text-gold-dark",
                      )}
                    >
                      {r.status === "APPROVED" ? "Approuvée" : r.status === "REJECTED" ? "Rejetée" : "En attente"}
                    </Badge>
                  </div>
                  <p className="whitespace-pre-line rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-body">{r.message}</p>
                  {r.adminReply ? (
                    <div className="rounded-xl border border-brand/25 bg-brand-50 p-3">
                      <p className="text-[12px] font-bold uppercase tracking-wide text-brand">Votre réponse officielle</p>
                      <p className="mt-0.5 whitespace-pre-line text-xs leading-relaxed text-body">{r.adminReply}</p>
                      {r.repliedAtISO ? <p className="mt-1 text-[12px] text-slate-400">Répondu le {formatDateFr(r.repliedAtISO)}</p> : null}
                    </div>
                  ) : r.status === "PENDING" ? (
                    <div className="space-y-2">
                      <Textarea
                        value={replies[r.id] ?? ""}
                        onChange={(e) => setReplies((prev) => ({ ...prev, [r.id]: e.target.value }))}
                        rows={2}
                        placeholder="Réponse officielle écrite (notifiée à l'étudiant par e-mail)…"
                        className="resize-none text-xs"
                        maxLength={1500}
                      />
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          onClick={() => act(() => replyDepartmentRequest({ requestId: r.id, approved: true, adminReply: (replies[r.id] ?? "").trim() }), "Requête approuvée", "Réponse notifiée à l'étudiant par Gmail.")}
                          disabled={pending || (replies[r.id] ?? "").trim().length < 10}
                          className="h-8 gap-1 rounded-lg bg-emerald-600 px-3 text-[13.5px] font-semibold text-white hover:bg-emerald-700"
                        >
                          <IconCheck size={13} /> Approuver
                        </Button>
                        <Button
                          size="sm"
                          onClick={() => act(() => replyDepartmentRequest({ requestId: r.id, approved: false, adminReply: (replies[r.id] ?? "").trim() }), "Requête rejetée", "Réponse notifiée à l'étudiant par Gmail.")}
                          disabled={pending || (replies[r.id] ?? "").trim().length < 10}
                          className="h-8 gap-1 rounded-lg bg-red-500 px-3 text-[13.5px] font-semibold text-white hover:bg-red-600"
                        >
                          <IconX size={13} /> Rejeter
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        {/* ---------------- Onglet 3 : Avenants de stage en attente de visa ---------------- */}
        <TabsContent value="avenants" className="mt-4 space-y-3">
          <Card className="border-brand/20 bg-brand-50/40 shadow-sm">
            <CardContent className="p-4">
              <p className="text-xs leading-relaxed text-body">
                Avenants proposés par les entreprises (prolongation, changement de tuteur, mise à jour des missions) :
                votre <strong className="text-ink">visa</strong> déclenche la notification Gmail à la Direction des
                Stages pour signature finale ; le <strong className="text-ink">rejet</strong> supprime l&apos;avenant.
              </p>
            </CardContent>
          </Card>

          {amendments.length === 0 ? (
            <Card className="border-slate-200/80 shadow-sm">
              <CardContent className="flex flex-col items-center py-12 text-center">
                <IconFileCheck size={28} className="text-slate-300" />
                <p className="mt-3 text-[13px] font-semibold text-ink">Aucun avenant en attente de visa</p>
                <p className="mt-1 max-w-md text-xs leading-relaxed text-body">
                  Les avenants de stage proposés par les entreprises de votre filière arriveront ici pour validation
                  pédagogique avant la signature administrative.
                </p>
              </CardContent>
            </Card>
          ) : (
            amendments.map((a) => (
              <Card key={a.id} className="border-slate-200/80 shadow-sm">
                <CardContent className="space-y-2.5 p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[13px] font-bold text-ink">{a.typeLabel}</p>
                      <p className="text-xs text-body">
                        {a.studentName} · {a.matricule} — {a.position} chez <strong className="text-ink">{a.companyName}</strong>
                      </p>
                      <p className="mt-0.5 text-[13.5px] text-slate-400">Proposé le {formatDateFr(a.createdAtISO)}</p>
                    </div>
                    <Badge variant="outline" className="shrink-0 border-gold/40 bg-gold-50 text-[12px] font-bold text-gold-dark">
                      Visa département requis
                    </Badge>
                  </div>

                  <p className="whitespace-pre-line rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-body">{a.details}</p>

                  <div className="flex flex-wrap gap-2 text-[12px]">
                    {a.newEndDateISO ? (
                      <span className="rounded-lg border border-brand/25 bg-brand-50 px-2 py-1 font-bold text-brand">
                        Nouvelle date de fin : {formatDateFr(a.newEndDateISO)}
                      </span>
                    ) : null}
                    {a.newTutorName ? (
                      <span className="rounded-lg border border-brand/25 bg-brand-50 px-2 py-1 font-bold text-brand">
                        Nouveau tuteur : {a.newTutorName}
                      </span>
                    ) : null}
                  </div>

                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      onClick={() => act(() => decideAmendment(a.id, true), "Avenant visé", "La Direction des Stages est notifiée par Gmail pour signature finale.")}
                      disabled={pending}
                      className="h-8 gap-1 rounded-lg bg-emerald-600 px-3 text-[13.5px] font-semibold text-white hover:bg-emerald-700"
                    >
                      <IconCheck size={13} /> Viser l&apos;avenant
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => act(() => decideAmendment(a.id, false), "Avenant rejeté", "L'avenant a été supprimé — l'entreprise est informée via la messagerie du stage.")}
                      disabled={pending}
                      className="h-8 gap-1 rounded-lg bg-red-500 px-3 text-[13.5px] font-semibold text-white hover:bg-red-600"
                    >
                      <IconX size={13} /> Rejeter
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>
      </Tabs>

      {/* ---------------- Modale Programmer la Soutenance ---------------- */}
      <Dialog open={scheduleTarget !== null} onOpenChange={(open) => !open && setScheduleTarget(null)}>
        <DialogContent className="max-w-lg rounded-2xl border-slate-200/80">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-ink">
              <IconCalendarEvent size={18} className="text-brand" />
              Programmer la soutenance — {scheduleTarget?.studentName}
            </DialogTitle>
            <DialogDescription>
              Le Maître de Mémoire ({scheduleTarget?.supervisorName ?? "à assigner"}) est automatiquement inscrit comme
              Rapporteur du jury. Convocation Gmail envoyée à l&apos;étudiant et au rapporteur.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-3">
            <div>
              <label className="text-xs font-semibold text-ink">Date &amp; heure</label>
              <Input
                type="datetime-local"
                value={defenseDate}
                onChange={(e) => setDefenseDate(e.target.value)}
                className="mt-1 h-10 rounded-xl text-[13px]"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-ink">Salle (ou lien visio)</label>
              <Input
                value={defenseRoom}
                onChange={(e) => setDefenseRoom(e.target.value)}
                placeholder="Ex. : Amphi B, Institut — ou lien Google Meet"
                className="mt-1 h-10 rounded-xl text-[13px]"
                maxLength={150}
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-ink">Président du jury</label>
              <Input
                value={juryPresident}
                onChange={(e) => setJuryPresident(e.target.value)}
                placeholder="Ex. : Pr. A. S. HOUNKPE"
                className="mt-1 h-10 rounded-xl text-[13px]"
                maxLength={120}
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-ink">Examinateur</label>
              <Input
                value={juryExaminer}
                onChange={(e) => setJuryExaminer(e.target.value)}
                placeholder="Ex. : Dr. M. DOSSOU"
                className="mt-1 h-10 rounded-xl text-[13px]"
                maxLength={120}
              />
            </div>
          </div>
          <DialogFooter>
            <Button onClick={submitSchedule} disabled={pending} className="h-10 w-full gap-1.5 rounded-xl bg-brand text-xs font-semibold text-white hover:bg-brand-dark">
              {pending ? <IconLoader2 size={14} className="animate-spin" /> : <IconMail size={14} />}
              Programmer &amp; envoyer les convocations
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ---------------- Modale Publier la Note Finale ---------------- */}
      <Dialog open={gradeTarget !== null} onOpenChange={(open) => !open && setGradeTarget(null)}>
        <DialogContent className="max-w-md rounded-2xl border-slate-200/80">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-ink">
              <IconCircleCheck size={18} className="text-emerald-600" />
              Publier la note finale — {gradeTarget?.studentName}
            </DialogTitle>
            <DialogDescription>
              Note /20 avec mention automatique (Très Bien ≥ 16, Bien ≥ 14, Assez Bien ≥ 12, Passable ≥ 10). L&apos;étudiant
              est notifié par Gmail et le PV de Jury CSV est mis à jour.
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-3">
            <Input
              type="number"
              min={0}
              max={20}
              step={0.25}
              value={grade}
              onChange={(e) => setGrade(e.target.value)}
              placeholder="Note /20 (ex. 15,5)"
              className="h-11 flex-1 rounded-xl text-center text-lg font-bold"
            />
            <Badge variant="outline" className="shrink-0 border-gold/40 bg-gold-50 px-3 py-2 text-xs font-bold text-gold-dark">
              {Number.isFinite(Number(grade.replace(",", "."))) && grade !== "" ? mentionOf(Number(grade.replace(",", "."))) : "Mention"}
            </Badge>
          </div>
          <DialogFooter>
            <Button onClick={submitGrade} disabled={pending || grade === ""} className="h-10 w-full gap-1.5 rounded-xl bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-700">
              {pending ? <IconLoader2 size={14} className="animate-spin" /> : <IconCheck size={14} />}
              Publier la note officielle
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ---------------- Modale Signaler une pièce manquante ---------------- */}
      <Dialog open={remarkTarget !== null} onOpenChange={(open) => !open && setRemarkTarget(null)}>
        <DialogContent className="max-w-md rounded-2xl border-slate-200/80">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-ink">
              <IconAlertTriangle size={18} className="text-orange-600" />
              Signaler une pièce manquante — {remarkTarget?.studentName}
            </DialogTitle>
            <DialogDescription>
              Le dossier repasse en MISSING_DOCS : votre motif est visible par l&apos;étudiant, qui re-dépose son
              rapport corrigé.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={remark}
            onChange={(e) => setRemark(e.target.value)}
            rows={4}
            placeholder="Ex. : manque la fiche de signature de l'entreprise ; chapitre 3 incomplet ; bibliographie absente…"
            className="resize-none text-[13px]"
            maxLength={1000}
          />
          <DialogFooter>
            <Button onClick={submitRemark} disabled={pending || remark.trim().length < 10} className="h-10 w-full gap-1.5 rounded-xl bg-orange-500 text-xs font-semibold text-white hover:bg-orange-600">
              {pending ? <IconLoader2 size={14} className="animate-spin" /> : <IconAlertTriangle size={14} />}
              Signaler &amp; notifier l&apos;étudiant
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
