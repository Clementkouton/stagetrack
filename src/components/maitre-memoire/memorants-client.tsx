"use client";

/**
 * <MemorantsClient /> — Espace Maître de Mémoire : suivi privé et confidentiel
 * de chaque mémorant (Étudiant ↔ Maître de Mémoire, strictement inaccessible
 * au Tuteur entreprise).
 *
 * Bandeau épinglé des notes de service du Chef de Département + tiroir à
 * 4 onglets :
 *  1. Thème, jalons & versions — alerte doublon de thème, 5 jalons
 *     académiques, corrections ciblées (supervisorNote), analyse académique
 *     IA Groq archivée sur la version, validation du thème et « Bon à
 *     Soutenir » (notification Gmail étudiant + Chef de Département) ;
 *  2. Séances d'encadrement — planification (convocation Gmail) et
 *     compte-rendus ;
 *  3. Coordination — huis clos, concertation pédagogique privée Chef ↔
 *     Maître de Mémoire (InternalPedagogicalNote), co-validation du cahier
 *     des charges avec le Maître de Stage, bilan mi-parcours partagé et
 *     invitation au jury ;
 *  4. Discussion privée — canal ACADEMIC_PRIVATE avec pièce jointe PDF.
 */
import { useState, useTransition } from "react";
import {
  IconActivity,
  IconAlertTriangle,
  IconBook2,
  IconBooks,
  IconCalendarEvent,
  IconCheck,
  IconCheckupList,
  IconClipboardCheck,
  IconExternalLink,
  IconFileText,
  IconGavel,
  IconLoader2,
  IconLock,
  IconNotes,
  IconPlus,
  IconProgress,
  IconSparkles,
  IconStar,
} from "@tabler/icons-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import {
  approveThesisTopic,
  deliverReadyToDefend,
  requestThesisCorrections,
} from "@/app/etablissement/actions";
import {
  addSupervisorPedagogicalNote,
  annotateThesisRevision,
  approveScopingSupervisor,
  saveMidtermReview,
  saveRevisionAiAnalysis,
  scheduleSupervisionSession,
  toggleThesisMilestone,
  updateSupervisionSession,
} from "@/app/maitre-memoire/actions";
import type { EncadrementRow, ThesisStatus, MemorantsPayload } from "@/lib/etablissement-data";
import type { AnnouncementItem, CoordinationDetail } from "@/lib/maitre-coordination";
import { TripartiteChat } from "@/components/espace-membre/tripartite-chat";
import { AnnouncementsBanner } from "@/components/maitre-memoire/announcements-banner";
import { formatDateFr, formatDateTimeFr } from "@/lib/entreprise-format";
import { cn } from "@/lib/utils";

const THESIS_STATUS_META: Record<ThesisStatus, { label: string; cls: string }> = {
  A_VALIDER: { label: "Thème à valider", cls: "border-gold/40 bg-gold-50 text-gold-dark" },
  TOPIC_APPROVED: { label: "Thème validé", cls: "border-brand/25 bg-brand-50 text-brand" },
  REVISION_REQUESTED: { label: "Corrections demandées", cls: "border-orange-300 bg-orange-50 text-orange-700" },
  READY_TO_DEFEND: { label: "Bon à Soutenir délivré", cls: "border-emerald-700/30 bg-emerald-700/10 text-emerald-800" },
};

const MILESTONE_LABELS = [
  "1. Thème validé",
  "2. Plan & Revue de littérature",
  "3. Travaux & Implémentation",
  "4. Rédaction complète",
  "5. Bon à Soutenir",
];

function KpiCard({ label, value, icon: Icon, tone }: { label: string; value: string; icon: typeof IconBooks; tone: string }) {
  return (
    <Card className="border-slate-200/80 shadow-sm">
      <CardContent className="p-4">
        <span className={cn("flex h-9 w-9 items-center justify-center rounded-xl", tone)}>
          <Icon size={18} />
        </span>
        <p className="mt-3 text-2xl font-bold tracking-tight text-ink">{value}</p>
        <p className="text-xs font-semibold text-ink">{label}</p>
      </CardContent>
    </Card>
  );
}

export function MemorantsClient({
  payload,
  announcements,
  coordination,
}: {
  payload: MemorantsPayload;
  announcements: AnnouncementItem[];
  coordination: Record<string, CoordinationDetail>;
}) {
  const { toast } = useToast();
  const [drawerTarget, setDrawerTarget] = useState<EncadrementRow | null>(null);
  const [journalTarget, setJournalTarget] = useState<EncadrementRow | null>(null);
  const [pending, startTransition] = useTransition();

  const actives = payload.stages.filter((s) => s.status === "ACTIF");
  const aValider = payload.stages.filter((s) => s.thesisStatus === "A_VALIDER" || s.thesisStatus === "REVISION_REQUESTED");
  const bons = payload.stages.filter((s) => s.thesisStatus === "READY_TO_DEFEND");
  const presenceRates = payload.stages.filter((s) => s.presenceRate > 0);
  const avgPresence = presenceRates.length
    ? Math.round(presenceRates.reduce((acc, s) => acc + s.presenceRate, 0) / presenceRates.length)
    : 0;

  const act = (fn: () => Promise<{ ok: boolean; error?: string }>, successTitle: string, successDesc: string) => {
    startTransition(async () => {
      const result = await fn();
      if (result.ok) {
        toast({ title: successTitle, description: successDesc });
      } else {
        toast({ title: "Action impossible", description: result.error, variant: "destructive" });
      }
    });
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div>
        <h1 className="text-xl font-bold text-ink sm:text-2xl">Mes Mémorants</h1>
        <p className="text-[13px] text-body">
          {payload.memberTitle ?? "Maître de Mémoire"} — {actives.length} stage(s) en cours et{" "}
          {payload.stages.length - actives.length} terminé(s) sous votre encadrement à {payload.universityAcronym}.
        </p>
      </div>

      {/* Bandeau épinglé : notes de service du Chef de Département */}
      <AnnouncementsBanner announcements={announcements} />

      {/* KPI */}
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <KpiCard label="Mémorants actifs" value={String(actives.length)} icon={IconBooks} tone="bg-brand-50 text-brand" />
        <KpiCard label="Thèmes à valider" value={String(aValider.length)} icon={IconClipboardCheck} tone="bg-gold/15 text-gold-dark" />
        <KpiCard label="Bons à Soutenir délivrés" value={String(bons.length)} icon={IconCheck} tone="bg-emerald-50 text-emerald-700" />
        <KpiCard label="Assiduité moyenne" value={`${avgPresence} %`} icon={IconActivity} tone="bg-brand-50 text-brand" />
      </div>

      {payload.stages.length === 0 ? (
        <Card className="border-slate-200/80 shadow-sm">
          <CardContent className="flex flex-col items-center justify-center py-14 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50">
              <IconBooks size={26} className="text-brand" />
            </span>
            <p className="mt-3 text-[13px] font-semibold text-ink">Aucun mémoire sous votre encadrement</p>
            <p className="mt-1 max-w-sm text-xs text-body">
              Le Chef de Département vous affectera les étudiants depuis « Étudiants de ma filière ». Ils apparaîtront
              ici avec leur problématique et leur suivi hebdomadaire.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {payload.stages.map((s) => {
            const meta = THESIS_STATUS_META[s.thesisStatus];
            const detail = payload.details[s.internId];
            return (
              <Card key={s.internId} className="border-slate-200/80 shadow-sm">
                <CardContent className="space-y-3 p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-bold text-ink">{s.studentName}</p>
                      <p className="truncate text-xs text-body">
                        {s.matricule} · {s.level ?? "Niveau —"} {s.specialty ? `· ${s.specialty}` : ""}
                      </p>
                    </div>
                    <Badge
                      className={
                        s.status === "ACTIF"
                          ? "shrink-0 rounded-lg bg-emerald-600 text-[12px] font-bold text-white hover:bg-emerald-700"
                          : "shrink-0 rounded-lg bg-slate-500 text-[12px] font-bold text-white hover:bg-slate-600"
                      }
                    >
                      {s.status === "ACTIF" ? "En cours" : "Terminé"}
                    </Badge>
                  </div>

                  {/* Intitulé + statut mémoire + alerte doublon */}
                  <div className="rounded-xl border border-gold/25 bg-gold/5 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wide text-gold-dark">
                        <IconBook2 size={13} />
                        Mémoire
                      </p>
                      <Badge variant="outline" className={cn("text-[11px] font-bold", meta.cls)}>
                        {meta.label}
                      </Badge>
                    </div>
                    <p className="mt-1 text-[13px] font-semibold leading-snug text-ink">
                      {s.thesisTitle ?? "Intitulé à confirmer avec l'étudiant"}
                    </p>
                    {coordination[s.internId]?.isConfidentialThesis ? (
                      <Badge
                        variant="outline"
                        className="mt-1.5 inline-flex rounded-md border-red-300 bg-red-50 text-[11px] font-bold text-red-700"
                      >
                        <IconLock size={10} className="mr-1" />
                        Soutenance à Huis Clos — Projet Confidentiel
                      </Badge>
                    ) : null}
                    {detail && detail.duplicateThemes.length > 0 ? (
                      <p className="mt-1.5 flex items-start gap-1.5 rounded-lg border border-orange-300 bg-orange-50 p-2 text-[13.5px] leading-relaxed text-orange-700">
                        <IconAlertTriangle size={12} className="mt-0.5 shrink-0" />
                        <span>
                          <strong>Thème similaire détecté</strong> dans le même département :{" "}
                          {detail.duplicateThemes.map((d) => `« ${d.thesisTitle} » (${d.studentName})`).join(", ")}
                        </span>
                      </p>
                    ) : null}
                    {s.thesisStatus === "REVISION_REQUESTED" && s.supervisorFeedback ? (
                      <p className="mt-1.5 rounded-lg bg-white/70 p-2 text-[13.5px] leading-relaxed text-body">
                        <IconAlertTriangle size={11} className="mr-1 inline text-orange-600" />
                        {s.supervisorFeedback}
                      </p>
                    ) : null}
                    {s.thesisStatus === "READY_TO_DEFEND" && s.approvedToDefendAt ? (
                      <p className="mt-1.5 text-[13.5px] font-semibold text-emerald-800">
                        Bon à Soutenir délivré le {formatDateFr(s.approvedToDefendAt)}
                      </p>
                    ) : null}
                  </div>

                  <p className="flex items-center gap-1.5 text-[13.5px] text-body">
                    <IconActivity size={13} className="text-slate-400" />
                    {s.position} · <strong className="text-ink">{s.companyName}</strong>
                    {s.departmentCode ? ` · Dépt. ${s.departmentCode}` : ""}
                  </p>

                  {s.status === "ACTIF" ? (
                    <div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-1 font-semibold text-ink">
                          <IconProgress size={13} className="text-brand" />
                          Semaine {s.currentWeek} / {s.totalWeeks}
                        </span>
                        <span className="text-slate-400">
                          {formatDateFr(s.startDate)} → {formatDateFr(s.endDate)}
                        </span>
                      </div>
                      <Progress
                        value={(s.currentWeek / s.totalWeeks) * 100}
                        className="mt-1.5 h-2 bg-slate-100 [&_[data-slot=progress-indicator]]:bg-brand"
                      />
                    </div>
                  ) : (
                    <p className="flex items-center gap-1.5 text-[13.5px] text-body">
                      <IconCalendarEvent size={13} className="text-slate-400" />
                      {formatDateFr(s.startDate)} → {formatDateFr(s.endDate)}
                    </p>
                  )}

                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-xl bg-slate-50 p-2">
                      <p className="text-[13px] font-bold text-ink">{detail?.revisions.length ?? 0}</p>
                      <p className="text-[12px] font-semibold uppercase tracking-wide text-slate-400">Versions</p>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-2">
                      <p className="text-[13px] font-bold text-ink">{detail?.sessions.length ?? 0}</p>
                      <p className="text-[12px] font-semibold uppercase tracking-wide text-slate-400">Séances</p>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-2">
                      <p className={`text-[13px] font-bold ${s.presenceRate >= 80 ? "text-emerald-700" : s.presenceRate >= 60 ? "text-gold-dark" : "text-red-600"}`}>
                        {s.presenceRate} %
                      </p>
                      <p className="text-[12px] font-semibold uppercase tracking-wide text-slate-400">Présence</p>
                    </div>
                  </div>

                  <Separator />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {s.evaluation ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setJournalTarget(s)}
                        className="h-8 gap-1 rounded-lg border-gold/40 bg-gold/10 px-2.5 text-[13.5px] font-semibold text-gold-dark hover:bg-gold/20"
                      >
                        <IconStar size={14} />
                        Évaluation {s.evaluation.average.toFixed(1)}/5
                      </Button>
                    ) : (
                      <p className="text-[13.5px] text-slate-400">Évaluation finale à venir</p>
                    )}
                    <Button
                      size="sm"
                      onClick={() => setDrawerTarget(s)}
                      className="h-8 gap-1 rounded-lg bg-brand px-2.5 text-[13.5px] font-semibold text-white hover:bg-brand-dark"
                    >
                      <IconClipboardCheck size={14} />
                      Encadrer le mémoire
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* ---------------- Tiroir d'encadrement privé (4 onglets) ---------------- */}
      <Sheet open={drawerTarget !== null} onOpenChange={(open) => !open && setDrawerTarget(null)}>
        <SheetContent side="right" className="w-full overflow-y-auto p-0 sm:max-w-2xl">
          {drawerTarget ? (
            <EncadrementDrawer
              target={drawerTarget}
              detail={payload.details[drawerTarget.internId] ?? null}
              coord={coordination[drawerTarget.internId] ?? null}
              act={act}
              pending={pending}
            />
          ) : null}
        </SheetContent>
      </Sheet>

      {/* Modale journaux hebdomadaires */}
      <Dialog open={journalTarget !== null} onOpenChange={(open) => !open && setJournalTarget(null)}>
        <DialogContent className="max-h-[80vh] max-w-2xl overflow-y-auto rounded-2xl border-slate-200/80">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-ink">
              <IconBook2 size={18} className="text-brand" />
              Journaux hebdomadaires — {journalTarget?.studentName}
            </DialogTitle>
            <DialogDescription>
              Suivi hebdomadaire de « {journalTarget?.thesisTitle ?? journalTarget?.position} » chez{" "}
              {journalTarget?.companyName}.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {journalTarget?.journals.length === 0 ? (
              <p className="rounded-xl bg-slate-50 p-4 text-[13px] text-body">
                Aucun journal hebdomadaire saisi pour le moment.
              </p>
            ) : (
              journalTarget?.journals.map((j) => (
                <div key={j.week} className="rounded-xl border border-slate-200/80 bg-white p-3">
                  <p className="text-xs font-bold text-brand">Semaine {j.week}</p>
                  <p className="mt-1 whitespace-pre-line text-[13px] leading-relaxed text-body">{j.content}</p>
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* ============================== TIROIR 4 ONGLETS ============================== */

interface ThesisAnalysis {
  avis: string;
  valable: boolean;
  questions: string[];
  reco: string[];
  model?: string;
  fallback?: boolean;
}

/** Badge d'état d'une co-validation du cahier des charges (Tuteur / Maître de Mémoire). */
function ScopingBadge({ label, approved }: { label: string; approved: boolean }) {
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-2 rounded-lg border p-2.5",
        approved ? "border-emerald-300 bg-emerald-50" : "border-slate-200 bg-slate-50",
      )}
    >
      <div className="min-w-0">
        <p className="text-[12px] font-bold uppercase tracking-wide text-slate-700">{label}</p>
        <p className={cn("text-[13.5px] font-bold", approved ? "text-emerald-800" : "text-slate-700")}>
          {approved ? "Cahier des charges validé" : "En attente de validation"}
        </p>
      </div>
      <span
        className={cn(
          "flex h-6 w-6 shrink-0 items-center justify-center rounded-full",
          approved ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-400",
        )}
      >
        {approved ? <IconCheck size={13} /> : <IconNotes size={12} />}
      </span>
    </div>
  );
}

function EncadrementDrawer({
  target,
  detail,
  coord,
  act,
  pending,
}: {
  target: EncadrementRow;
  detail: MemorantsPayload["details"][string] | null;
  /** État de coordination sérialisé (huis clos, concertation, cahier des charges, jury). */
  coord: CoordinationDetail | null;
  act: (fn: () => Promise<{ ok: boolean; error?: string }>, title: string, desc: string) => void;
  pending: boolean;
}) {
  const { toast } = useToast();
  const [analysis, setAnalysis] = useState<ThesisAnalysis | null>(null);
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [correction, setCorrection] = useState("");
  const [notes, setNotes] = useState<Record<string, string>>({});
  /* Jalons : état local optimiste (le serveur reste la source de vérité). */
  const [localMilestones, setLocalMilestones] = useState<boolean[] | null>(null);

  /* Coordination pédagogique */
  const [pedaNote, setPedaNote] = useState("");
  const [pedaBusy, setPedaBusy] = useState(false);
  const [midterm, setMidterm] = useState(coord?.midtermReviewNote ?? "");

  /* Séances */
  const [sessionDate, setSessionDate] = useState("");
  const [sessionMode, setSessionMode] = useState<"PRESENTIEL" | "VISIO">("PRESENTIEL");
  const [sessionLocation, setSessionLocation] = useState("");
  const [sessionAgenda, setSessionAgenda] = useState("");
  const [sessionBusy, setSessionBusy] = useState(false);
  const [minutes, setMinutes] = useState<Record<string, string>>({});

  const milestones = localMilestones ?? detail?.milestones ?? [false, false, false, false, false];

  const runAnalysis = async () => {
    setAnalysisLoading(true);
    setAnalysis(null);
    try {
      const res = await fetch("/api/etablissement/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "thesis",
          payload: {
            studentName: target.studentName,
            level: target.level ?? "Master",
            specialty: target.specialty ?? "Spécialité non renseignée",
            companyName: target.companyName,
            position: target.position,
            thesisTitle: target.thesisTitle ?? target.position,
            thesisTopic: target.thesisTopic ?? target.thesisTitle ?? target.position,
            thesisPlan: target.thesisPlan ?? "",
          },
        }),
      });
      const data = (await res.json()) as ThesisAnalysis & { ok?: boolean; error?: string };
      if (!res.ok || !data.ok || !data.avis) {
        toast({ title: "Analyse impossible", description: data.error ?? "Réessayez.", variant: "destructive" });
        return;
      }
      setAnalysis(data);
      toast({
        title: data.fallback ? "Analyse générée (mode dégradé local)" : `Analyse académique générée avec ${data.model}`,
        description: "Vous pouvez l'archiver sur la dernière version déposée.",
      });
    } catch {
      toast({ title: "Erreur réseau", description: "Impossible de joindre le service IA.", variant: "destructive" });
    } finally {
      setAnalysisLoading(false);
    }
  };

  /** Archive l'analyse IA sur la version la plus récente. */
  const archiveAnalysis = () => {
    if (!analysis?.avis || !detail?.revisions.length) {
      toast({ title: "Archivage impossible", description: "Aucune version déposée à laquelle rattacher l'analyse.", variant: "destructive" });
      return;
    }
    const latest = detail.revisions[0];
    const text = `${analysis.avis}\n\nQuestions de recherche :\n${analysis.questions.map((q) => `- ${q}`).join("\n")}`;
    act(
      () => saveRevisionAiAnalysis(latest.id, text),
      "Analyse archivée",
      `Rattachée à la version « ${latest.versionLabel} » — visible par l'étudiant.`,
    );
  };

  const saveNote = (revisionId: string) => {
    const text = (notes[revisionId] ?? "").trim();
    if (text.length < 5) {
      toast({ title: "Corrections trop courtes", description: "Décrivez vos corrections ciblées.", variant: "destructive" });
      return;
    }
    act(() => annotateThesisRevision(revisionId, text), "Corrections enregistrées", "L'étudiant les voit immédiatement.");
  };

  const planSession = async () => {
    if (!sessionDate) {
      toast({ title: "Date requise", description: "Choisissez la date et l'heure de la séance.", variant: "destructive" });
      return;
    }
    setSessionBusy(true);
    try {
      const result = await scheduleSupervisionSession({
        internshipId: target.internId,
        scheduledAtISO: new Date(sessionDate).toISOString(),
        mode: sessionMode,
        locationOrUrl: sessionLocation.trim(),
        agenda: sessionAgenda.trim(),
      });
      if (result.ok) {
        setSessionDate("");
        setSessionLocation("");
        setSessionAgenda("");
        toast({ title: "Séance planifiée", description: "L'étudiant a reçu une convocation par e-mail." });
        window.location.reload();
      } else {
        toast({ title: "Planification impossible", description: result.error, variant: "destructive" });
      }
    } finally {
      setSessionBusy(false);
    }
  };

  const saveMinutes = (sessionId: string, completed: boolean) => {
    const text = (minutes[sessionId] ?? "").trim();
    if (completed && text.length < 5) {
      toast({ title: "Compte-rendu requis", description: "Saisissez le compte-rendu avant de clôturer.", variant: "destructive" });
      return;
    }
    act(
      () => updateSupervisionSession({ sessionId, minutes: text || undefined, completed }),
      completed ? "Séance clôturée" : "Compte-rendu enregistré",
      "Suivi d'encadrement à jour.",
    );
  };

  /** Ajoute une note de concertation pédagogique privée (Chef ↔ Maître de Mémoire). */
  const addPedaNote = async () => {
    const text = pedaNote.trim();
    if (text.length < 5) {
      toast({ title: "Note trop courte", description: "Décrivez le point de concertation (5 caractères minimum).", variant: "destructive" });
      return;
    }
    setPedaBusy(true);
    try {
      const result = await addSupervisorPedagogicalNote(target.internId, text);
      if (result.ok) {
        setPedaNote("");
        toast({ title: "Note de concertation ajoutée", description: "Visible par le Chef de Département uniquement — jamais par l'étudiant ni l'entreprise." });
      } else {
        toast({ title: "Envoi impossible", description: result.error, variant: "destructive" });
      }
    } finally {
      setPedaBusy(false);
    }
  };

  /** Enregistre / met à jour le bilan mi-parcours partagé. */
  const saveMidterm = () => {
    const text = midterm.trim();
    if (text.length < 10) {
      toast({ title: "Bilan trop court", description: "Rédigez le bilan mi-parcours (10 caractères minimum).", variant: "destructive" });
      return;
    }
    act(
      () => saveMidtermReview(target.internId, text),
      "Bilan mi-parcours enregistré",
      "Partagé avec le Maître de Stage et le Chef de Département.",
    );
  };

  return (
    <div className="flex h-full flex-col">
      <SheetHeader className="shrink-0 border-b border-slate-100 bg-brand px-5 py-4 text-left">
        <SheetTitle className="flex items-center gap-2 text-white">
          <IconLock size={16} className="text-gold" />
          Espace privé d&apos;encadrement — {target.studentName}
        </SheetTitle>
        <SheetDescription className="text-[13.5px] text-white/70">
          Confidentiel Étudiant ↔ Maître de Mémoire — invisible pour l&apos;entreprise ({target.companyName}).
        </SheetDescription>
        {coord?.isConfidentialThesis ? (
          <Badge className="mt-2 inline-flex w-fit rounded-lg border border-red-300 bg-red-50 text-[12px] font-bold text-red-700">
            <IconLock size={11} className="mr-1" />
            Soutenance à Huis Clos — Projet Confidentiel
          </Badge>
        ) : null}
      </SheetHeader>

      <Tabs defaultValue="theme" className="flex min-h-0 flex-1 flex-col">
        <TabsList className="mx-4 mt-4 grid h-auto w-[calc(100%-2rem)] grid-cols-4 gap-1 rounded-xl border border-slate-200/80 bg-white p-1.5 shadow-sm">
          <TabsTrigger value="theme" className="gap-1 rounded-lg py-2 text-[13.5px] font-semibold data-[state=active]:bg-brand data-[state=active]:text-white">
            <IconBook2 size={13} /> Thème &amp; versions
          </TabsTrigger>
          <TabsTrigger value="seances" className="gap-1 rounded-lg py-2 text-[13.5px] font-semibold data-[state=active]:bg-brand data-[state=active]:text-white">
            <IconCalendarEvent size={13} /> Séances ({detail?.sessions.length ?? 0})
          </TabsTrigger>
          <TabsTrigger value="coordination" className="gap-1 rounded-lg py-2 text-[13.5px] font-semibold data-[state=active]:bg-brand data-[state=active]:text-white">
            <IconNotes size={13} /> Coordination
          </TabsTrigger>
          <TabsTrigger value="chat" className="gap-1 rounded-lg py-2 text-[13.5px] font-semibold data-[state=active]:bg-brand data-[state=active]:text-white">
            <IconLock size={13} /> Discussion
          </TabsTrigger>
        </TabsList>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 pt-3">
          {/* ---------------- Onglet 1 : Thème, jalons & versions ---------------- */}
          <TabsContent value="theme" className="mt-0 space-y-4">
            {/* Alerte doublon de thème */}
            {detail && detail.duplicateThemes.length > 0 ? (
              <div className="flex items-start gap-2 rounded-xl border border-orange-300 bg-orange-50 p-3">
                <IconAlertTriangle size={15} className="mt-0.5 shrink-0 text-orange-600" />
                <div>
                  <p className="text-[13.5px] font-bold uppercase tracking-wide text-orange-700">Alerte doublon de thème</p>
                  <ul className="mt-1 space-y-1">
                    {detail.duplicateThemes.map((d) => (
                      <li key={`${d.studentName}-${d.thesisTitle}`} className="text-[13.5px] leading-relaxed text-orange-700">
                        « {d.thesisTitle} » — déjà traité par <strong>{d.studentName}</strong> dans le même département.
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : null}

            {/* Thème + actions officielles */}
            <div className="rounded-xl border border-gold/25 bg-gold/5 p-3.5">
              <p className="text-xs font-bold text-ink">{target.thesisTitle ?? "Intitulé à confirmer"}</p>
              <p className="mt-1 whitespace-pre-line text-[13.5px] leading-relaxed text-body">
                {target.thesisTopic ?? "Problématique non encore soumise."}
              </p>
              {target.thesisPlan ? (
                <pre className="mt-1.5 whitespace-pre-wrap font-sans text-[13.5px] leading-relaxed text-body">{target.thesisPlan}</pre>
              ) : null}
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  size="sm"
                  onClick={() => act(() => approveThesisTopic(target.internId), "Thème validé", "Le statut TOPIC_APPROVED est notifié à l'étudiant.")}
                  disabled={pending || target.thesisStatus === "TOPIC_APPROVED" || target.thesisStatus === "READY_TO_DEFEND"}
                  className="h-8 gap-1 rounded-lg bg-brand px-3 text-[13.5px] font-semibold text-white hover:bg-brand-dark"
                >
                  <IconCheck size={13} /> Valider le thème
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    if (correction.trim().length < 15) {
                      toast({ title: "Corrections trop courtes", description: "Décrivez les corrections attendues (15 caractères min.).", variant: "destructive" });
                      return;
                    }
                    act(() => requestThesisCorrections(target.internId, correction.trim()), "Corrections demandées", "Statut REVISION_REQUESTED notifié à l'étudiant.");
                  }}
                  disabled={pending || target.thesisStatus === "READY_TO_DEFEND"}
                  className="h-8 gap-1 rounded-lg border-gold/40 bg-white px-3 text-[13.5px] font-semibold text-gold-dark hover:bg-gold/10"
                >
                  <IconAlertTriangle size={13} /> Demander des corrections
                </Button>
                <Button
                  size="sm"
                  onClick={() => act(() => deliverReadyToDefend(target.internId), "« Bon à Soutenir » délivré", "Étudiant et Chef de Département notifiés par Gmail.")}
                  disabled={pending || target.thesisStatus !== "TOPIC_APPROVED"}
                  className="h-8 gap-1 rounded-lg bg-emerald-600 px-3 text-[13.5px] font-semibold text-white hover:bg-emerald-700"
                >
                  <IconClipboardCheck size={13} /> Délivrer le « Bon à Soutenir »
                </Button>
              </div>
              <Textarea
                value={correction}
                onChange={(e) => setCorrection(e.target.value)}
                rows={2}
                placeholder="Commentaires d'encadrement / corrections attendues…"
                className="mt-2 resize-none rounded-lg border-slate-200 text-[13.5px]"
                maxLength={1200}
              />
            </div>

            {/* 5 jalons académiques */}
            <div className="rounded-xl border border-slate-200/80 bg-white p-3.5">
              <p className="text-xs font-bold text-ink">Jalons académiques (validés par vous)</p>
              <div className="mt-2 space-y-1.5">
                {MILESTONE_LABELS.map((label, i) => {
                  const locked = i === 0 || i === 4;
                  return (
                    <label
                      key={label}
                      className={cn(
                        "flex items-center gap-2.5 rounded-lg border p-2 text-[13.5px] font-semibold",
                        milestones[i] ? "border-emerald-300 bg-emerald-50 text-emerald-800" : "border-slate-200 bg-slate-50 text-slate-700",
                        locked && "cursor-not-allowed opacity-70",
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={milestones[i]}
                        disabled={locked || pending}
                        onChange={(e) => {
                          if (locked) return;
                          const checked = e.target.checked;
                          setLocalMilestones((prev) => {
                            const base = prev ?? milestones;
                            const next = [...base];
                            next[i] = checked;
                            return next;
                          });
                          act(
                            () => toggleThesisMilestone(target.internId, i, checked),
                            "Jalon mis à jour",
                            label,
                          );
                        }}
                        className="h-4 w-4 accent-emerald-600"
                      />
                      {label}
                      {locked ? <span className="ml-auto text-[11px] uppercase tracking-wide text-slate-400">circuit officiel</span> : null}
                    </label>
                  );
                })}
              </div>
              <p className="mt-1.5 text-[12px] leading-relaxed text-slate-400">
                Jalons « Thème validé » et « Bon à Soutenir » pilotés automatiquement par les boutons officiels ci-dessus.
              </p>
            </div>

            {/* Analyse IA Groq */}
            <div className="rounded-xl border border-slate-200/80 bg-white p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-xs font-bold text-ink">
                  <IconSparkles size={14} className="text-gold-dark" /> Analyse académique IA (problématique / plan)
                </p>
                <Button
                  size="sm"
                  onClick={() => void runAnalysis()}
                  disabled={analysisLoading}
                  className="h-8 gap-1 rounded-lg bg-gold px-3 text-[13.5px] font-bold text-white hover:bg-gold-dark"
                >
                  {analysisLoading ? <IconLoader2 size={13} className="animate-spin" /> : <IconSparkles size={13} />}
                  Lancer l&apos;analyse Groq
                </Button>
              </div>
              {analysis ? (
                <div className="mt-3 space-y-2 rounded-lg border border-gold/30 bg-gold-50/60 p-3">
                  <p className="whitespace-pre-line text-[13.5px] leading-relaxed text-body">{analysis.avis}</p>
                  <ul className="space-y-1">
                    {analysis.questions.map((q) => (
                      <li key={q} className="text-[13.5px] leading-relaxed text-body">• {q}</li>
                    ))}
                  </ul>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={archiveAnalysis}
                    className="h-7 gap-1 rounded-lg border-brand/30 px-2.5 text-[12px] font-semibold text-brand hover:bg-brand-50"
                  >
                    <IconFileText size={11} /> Archiver sur la dernière version
                  </Button>
                </div>
              ) : null}
            </div>

            {/* Versions déposées */}
            <div className="rounded-xl border border-slate-200/80 bg-white p-3.5">
              <p className="text-xs font-bold text-ink">Versions déposées ({detail?.revisions.length ?? 0})</p>
              <div className="mt-2 space-y-2">
                {(detail?.revisions ?? []).length === 0 ? (
                  <p className="rounded-lg bg-slate-50 p-3 text-center text-[13.5px] text-body">Aucune version déposée.</p>
                ) : (
                  detail?.revisions.map((r) => (
                    <div key={r.id} className="rounded-lg border border-slate-200/80 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-[13.5px] font-bold text-ink">{r.versionLabel}</p>
                        <span className="shrink-0 text-[12px] text-slate-400">{formatDateFr(r.createdAtISO)}</span>
                      </div>
                      {r.studentNote ? <p className="mt-1 text-[13.5px] text-body">📝 {r.studentNote}</p> : null}
                      {r.fileUrl ? (
                        <a href={r.fileUrl} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-[13.5px] font-semibold text-brand hover:underline">
                          <IconExternalLink size={11} /> Ouvrir le PDF
                        </a>
                      ) : null}
                      {r.supervisorNote ? (
                        <div className="mt-1.5 rounded-lg bg-emerald-50 p-2">
                          <p className="text-[12px] font-bold uppercase tracking-wide text-emerald-700">Vos corrections</p>
                          <p className="mt-0.5 text-[13.5px] leading-relaxed text-body">{r.supervisorNote}</p>
                        </div>
                      ) : null}
                      {r.aiAnalysis ? (
                        <details className="mt-1.5">
                          <summary className="cursor-pointer text-[13.5px] font-semibold text-gold-dark">Analyse IA archivée</summary>
                          <p className="mt-1 whitespace-pre-line text-[13.5px] leading-relaxed text-body">{r.aiAnalysis}</p>
                        </details>
                      ) : null}
                      <div className="mt-2 flex items-end gap-2">
                        <Textarea
                          value={notes[r.id] ?? ""}
                          onChange={(e) => setNotes((prev) => ({ ...prev, [r.id]: e.target.value }))}
                          rows={2}
                          placeholder="Corrections ciblées sur cette version…"
                          className="min-h-0 resize-none rounded-lg border-slate-200 text-[13.5px]"
                          maxLength={1200}
                        />
                        <Button
                          size="sm"
                          onClick={() => saveNote(r.id)}
                          disabled={pending}
                          className="h-9 shrink-0 gap-1 rounded-lg bg-brand px-3 text-[13.5px] font-semibold text-white hover:bg-brand-dark"
                        >
                          <IconCheck size={12} /> Enregistrer
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </TabsContent>

          {/* ---------------- Onglet 2 : Séances d'encadrement ---------------- */}
          <TabsContent value="seances" className="mt-0 space-y-4">
            <div className="rounded-xl border border-brand/25 bg-brand-50/60 p-3.5">
              <p className="flex items-center gap-1.5 text-xs font-bold text-ink">
                <IconPlus size={13} className="text-brand" /> Planifier une séance (convocation Gmail à l&apos;étudiant)
              </p>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Input
                  type="datetime-local"
                  value={sessionDate}
                  onChange={(e) => setSessionDate(e.target.value)}
                  className="h-9 rounded-lg border-slate-200 bg-white text-xs"
                />
                <div className="flex gap-2">
                  <Button
                    type="button"
                    onClick={() => setSessionMode("PRESENTIEL")}
                    className={cn(
                      "h-9 flex-1 rounded-lg text-[13.5px] font-semibold",
                      sessionMode === "PRESENTIEL" ? "bg-brand text-white hover:bg-brand-dark" : "border border-slate-200 bg-white text-slate-700",
                    )}
                  >
                    Présentiel
                  </Button>
                  <Button
                    type="button"
                    onClick={() => setSessionMode("VISIO")}
                    className={cn(
                      "h-9 flex-1 rounded-lg text-[13.5px] font-semibold",
                      sessionMode === "VISIO" ? "bg-brand text-white hover:bg-brand-dark" : "border border-slate-200 bg-white text-slate-700",
                    )}
                  >
                    Visio
                  </Button>
                </div>
                <Input
                  value={sessionLocation}
                  onChange={(e) => setSessionLocation(e.target.value)}
                  placeholder={sessionMode === "VISIO" ? "Lien visioconférence…" : "Salle / lieu…"}
                  className="h-9 rounded-lg border-slate-200 bg-white text-xs"
                  maxLength={200}
                />
                <Input
                  value={sessionAgenda}
                  onChange={(e) => setSessionAgenda(e.target.value)}
                  placeholder="Ordre du jour (ex. : relecture chapitre 2)…"
                  className="h-9 rounded-lg border-slate-200 bg-white text-xs"
                  maxLength={300}
                />
              </div>
              <Button
                onClick={() => void planSession()}
                disabled={sessionBusy}
                className="mt-2 h-9 w-full gap-1.5 rounded-lg bg-brand text-[13.5px] font-semibold text-white hover:bg-brand-dark"
              >
                {sessionBusy ? <IconLoader2 size={13} className="animate-spin" /> : <IconCalendarEvent size={13} />}
                Planifier la séance
              </Button>
            </div>

            <div className="space-y-2">
              {(detail?.sessions ?? []).length === 0 ? (
                <p className="rounded-lg bg-slate-50 p-3 text-center text-[13.5px] text-body">Aucune séance planifiée.</p>
              ) : (
                detail?.sessions.map((s) => (
                  <div key={s.id} className={cn("rounded-lg border p-3", s.completed ? "border-slate-200 bg-slate-50" : "border-gold/40 bg-gold-50/60")}>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[13.5px] font-bold text-ink">{formatDateTimeFr(s.scheduledAtISO)}</p>
                      <Badge variant="outline" className={cn("shrink-0 text-[11px] font-bold", s.mode === "VISIO" ? "border-brand/30 bg-white text-brand" : "border-gold/40 bg-white text-gold-dark")}>
                        {s.mode === "VISIO" ? "Visio" : "Présentiel"}
                      </Badge>
                    </div>
                    <p className="mt-0.5 text-[13.5px] text-body">
                      {s.mode === "VISIO" ? "Lien" : "Salle"} : <strong className="break-all text-ink">{s.locationOrUrl}</strong>
                    </p>
                    <p className="mt-0.5 text-[13.5px] leading-relaxed text-body">Ordre du jour : {s.agenda}</p>
                    {s.minutes ? (
                      <p className="mt-1.5 whitespace-pre-line rounded-lg bg-white p-2 text-[13.5px] leading-relaxed text-body">
                        <span className="font-bold uppercase tracking-wide text-slate-400">Compte-rendu : </span>
                        {s.minutes}
                      </p>
                    ) : null}
                    {!s.completed ? (
                      <div className="mt-2 flex items-end gap-2">
                        <Textarea
                          value={minutes[s.id] ?? ""}
                          onChange={(e) => setMinutes((prev) => ({ ...prev, [s.id]: e.target.value }))}
                          rows={2}
                          placeholder="Compte-rendu de la séance…"
                          className="min-h-0 resize-none rounded-lg border-slate-200 bg-white text-[13.5px]"
                          maxLength={1500}
                        />
                        <div className="flex shrink-0 flex-col gap-1">
                          <Button size="sm" onClick={() => saveMinutes(s.id, false)} disabled={pending} variant="outline" className="h-7 rounded-lg border border-slate-200 px-2.5 text-[12px] font-semibold text-slate-800">
                            Enregistrer
                          </Button>
                          <Button size="sm" onClick={() => saveMinutes(s.id, true)} disabled={pending} className="h-7 gap-1 rounded-lg bg-emerald-600 px-2.5 text-[12px] font-semibold text-white hover:bg-emerald-700">
                            <IconCheck size={11} /> Clôturer
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <p className="mt-1.5 flex items-center gap-1 text-[12px] font-bold uppercase tracking-wide text-emerald-700">
                        <IconCheck size={11} /> Séance effectuée
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>
          </TabsContent>

          {/* ---------------- Onglet 3 : Coordination pédagogique ---------------- */}
          <TabsContent value="coordination" className="mt-0 space-y-4">
            {/* (b) Concertation pédagogique privée Chef ↔ Maître de Mémoire */}
            <div className="rounded-xl border border-brand/25 bg-brand-50/50 p-3.5">
              <p className="flex items-center gap-1.5 text-xs font-bold text-ink">
                <IconNotes size={14} className="text-brand" />
                Concertation pédagogique (privé Chef ↔ Maître de Mémoire)
              </p>
              <p className="mt-1.5 flex items-start gap-1.5 rounded-lg border border-gold/30 bg-gold-50/70 p-2 text-[12px] font-semibold leading-relaxed text-gold-dark">
                <IconLock size={11} className="mt-0.5 shrink-0" />
                Strictement invisible pour l&apos;étudiant et l&apos;entreprise — canal réservé à l&apos;encadrement
                académique.
              </p>
              <div className="mt-2 space-y-2">
                {(coord?.notes ?? []).length === 0 ? (
                  <p className="rounded-lg bg-white p-3 text-center text-[13.5px] text-body">
                    Aucune note de concertation — échangez ici avec le Chef de Département sur les cas délicats
                    (retards, difficultés de l&apos;étudiant, orientation à prendre…).
                  </p>
                ) : (
                  coord?.notes.map((n) => (
                    <div
                      key={n.id}
                      className={cn(
                        "rounded-lg border bg-white p-2.5",
                        n.senderRoleLabel === "Maître de Mémoire" ? "border-gold/40" : "border-brand/25",
                      )}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <p className="flex items-center gap-1.5 text-[13.5px] font-bold text-ink">
                          {n.senderName}
                          <Badge
                            variant="outline"
                            className={cn(
                              "rounded-md text-[11px] font-bold",
                              n.senderRoleLabel === "Maître de Mémoire"
                                ? "border-gold/40 bg-gold-50 text-gold-dark"
                                : "border-brand/25 bg-brand-50 text-brand",
                            )}
                          >
                            {n.senderRoleLabel}
                          </Badge>
                        </p>
                        <span className="text-[12px] text-slate-400">{formatDateTimeFr(n.createdAtISO)}</span>
                      </div>
                      <p className="mt-1 whitespace-pre-line text-[13.5px] leading-relaxed text-body">{n.content}</p>
                    </div>
                  ))
                )}
              </div>
              <div className="mt-2 flex items-end gap-2">
                <Textarea
                  value={pedaNote}
                  onChange={(e) => setPedaNote(e.target.value)}
                  rows={2}
                  placeholder="Note privée à l'attention du Chef de Département (cas délicat, orientation à prendre…)…"
                  className="min-h-0 resize-none rounded-lg border-slate-200 bg-white text-[13.5px]"
                  maxLength={1500}
                />
                <Button
                  size="sm"
                  onClick={() => void addPedaNote()}
                  disabled={pedaBusy}
                  className="h-9 shrink-0 gap-1 rounded-lg bg-brand px-3 text-[13.5px] font-semibold text-white hover:bg-brand-dark"
                >
                  {pedaBusy ? <IconLoader2 size={12} className="animate-spin" /> : <IconPlus size={12} />}
                  Ajouter
                </Button>
              </div>
            </div>

            {/* (c) Co-validation du cahier des charges */}
            <div className="rounded-xl border border-slate-200/80 bg-white p-3.5">
              <p className="flex items-center gap-1.5 text-xs font-bold text-ink">
                <IconCheckupList size={14} className="text-gold-dark" />
                Co-validation du cahier des charges
              </p>
              <p className="mt-0.5 text-[12px] leading-relaxed text-slate-400">
                Double visa encadrement : faisabilité validée par le Maître de Stage (entreprise) et par vous
                (académique) avant le lancement effectif des travaux.
              </p>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <ScopingBadge label="Maître de Stage" approved={coord?.scopingApprovedByTutor ?? false} />
                <ScopingBadge label="Maître de Mémoire" approved={coord?.scopingApprovedBySupervisor ?? false} />
              </div>
              {!coord?.scopingApprovedBySupervisor ? (
                <Button
                  size="sm"
                  onClick={() =>
                    act(
                      () => approveScopingSupervisor(target.internId),
                      "Cahier des charges co-validé",
                      "Faisabilité technique & scientifique attestée — le Maître de Stage et le Chef de Département voient votre visa.",
                    )
                  }
                  disabled={pending}
                  className="mt-2 h-8 w-full gap-1 rounded-lg bg-brand text-[13.5px] font-semibold text-white hover:bg-brand-dark"
                >
                  <IconCheck size={13} /> Valider la faisabilité technique &amp; scientifique
                </Button>
              ) : (
                <p className="mt-2 flex items-center gap-1 text-[12px] font-bold uppercase tracking-wide text-emerald-700">
                  <IconCheck size={12} /> Faisabilité technique &amp; scientifique validée par vos soins
                </p>
              )}
            </div>

            {/* (d) Bilan mi-parcours partagé */}
            <div className="rounded-xl border border-slate-200/80 bg-white p-3.5">
              <p className="flex items-center gap-1.5 text-xs font-bold text-ink">
                <IconProgress size={14} className="text-brand" />
                Bilan mi-parcours partagé
              </p>
              {coord?.midtermReviewNote ? (
                <div className="mt-1.5 rounded-lg border border-brand/25 bg-brand-50/60 p-2.5">
                  <p className="text-[12px] font-bold uppercase tracking-wide text-brand">Bilan enregistré</p>
                  <p className="mt-0.5 whitespace-pre-line text-[13.5px] leading-relaxed text-body">
                    {coord.midtermReviewNote}
                  </p>
                </div>
              ) : null}
              <div className="mt-2 flex items-end gap-2">
                <Textarea
                  value={midterm}
                  onChange={(e) => setMidterm(e.target.value)}
                  rows={3}
                  placeholder="Rédigez le bilan mi-parcours (avancement des travaux, points de vigilance, orientation de la suite)…"
                  className="min-h-0 resize-none rounded-lg border-slate-200 text-[13.5px]"
                  maxLength={2500}
                />
                <Button
                  size="sm"
                  onClick={saveMidterm}
                  disabled={pending}
                  className="h-9 shrink-0 gap-1 rounded-lg bg-brand px-3 text-[13.5px] font-semibold text-white hover:bg-brand-dark"
                >
                  <IconCheck size={12} /> Enregistrer
                </Button>
              </div>
              <p className="mt-1 text-[12px] text-slate-400">
                Partagé avec le Maître de Stage et le Chef de Département — invisible pour l&apos;étudiant et
                l&apos;entreprise.
              </p>
            </div>

            {/* (e) Invitation au jury & soutenance (lecture seule) */}
            <div className="rounded-xl border border-slate-200/80 bg-white p-3.5">
              <p className="flex items-center gap-1.5 text-xs font-bold text-ink">
                <IconGavel size={14} className="text-gold-dark" />
                Jury &amp; soutenance
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Badge
                  variant="outline"
                  className={cn(
                    "rounded-md text-[12px] font-bold",
                    coord?.tutorInvitedToJury
                      ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                      : "border-slate-300 bg-slate-50 text-slate-700",
                  )}
                >
                  {coord?.tutorInvitedToJury
                    ? "Maître de Stage invité au jury : oui"
                    : "Maître de Stage invité au jury : non"}
                </Badge>
                {coord?.isConfidentialThesis ? (
                  <Badge
                    variant="outline"
                    className="rounded-md border-red-300 bg-red-50 text-[12px] font-bold text-red-700"
                  >
                    <IconLock size={10} className="mr-1" /> Soutenance à huis clos
                  </Badge>
                ) : null}
              </div>
              <div className="mt-2 rounded-lg bg-slate-50 p-2.5 text-[13.5px] leading-relaxed text-body">
                {coord?.defenseDateISO ? (
                  <>
                    Date de soutenance programmée :{" "}
                    <strong className="text-ink">{formatDateTimeFr(coord.defenseDateISO)}</strong>
                    {coord.defenseRoom ? (
                      <>
                        {" "}
                        — Salle : <strong className="text-ink">{coord.defenseRoom}</strong>
                      </>
                    ) : null}
                  </>
                ) : (
                  "Aucune date de soutenance programmée pour le moment."
                )}
                <p className="mt-1 text-[12px] text-slate-400">
                  Programmation assurée par le Chef de Département (lecture seule).
                </p>
              </div>
            </div>
          </TabsContent>

          {/* ---------------- Onglet 4 : Discussion privée ---------------- */}
          <TabsContent value="chat" className="mt-0">
            <TripartiteChat
              mode="selector"
              stages={[{ id: target.internId, label: `${target.studentName} — ${target.thesisTitle ?? "Mémoire"}` }]}
              channel="ACADEMIC_PRIVATE"
              heightClass="h-[440px]"
            />
          </TabsContent>
        </div>
      </Tabs>
    </div>
  );
}
