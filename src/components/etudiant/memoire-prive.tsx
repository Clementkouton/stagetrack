"use client";

/**
 * <MemoirePrive /> — 🔒 Espace Privé d'Encadrement du Mémoire (Étudiant ↔
 * Maître de Mémoire). Strictement confidentiel : totalement inaccessible au
 * Maître de Stage / Tuteur en entreprise (le serveur rejette tout rôle COMPANY).
 *
 * Contenu :
 *  1. Carte de l'Encadreur Académique (nom, grade, email, avatar) ;
 *  2. Barre des 5 Jalons Académiques (avancement validé par l'encadreur) ;
 *  3. Analyse IA de la problématique & du plan (Groq openai/gpt-oss-120b) ;
 *  4. Historique des versions (ThesisRevision) & séances d'encadrement ;
 *  5. Fil de discussion privé (canal ACADEMIC_PRIVATE, PDF joint) ;
 *  6. Générateur de trame de soutenance (dès READY_TO_DEFEND).
 */
import { useRef, useState } from "react";
import {
  IconBook2,
  IconCalendarEvent,
  IconCheck,
  IconExternalLink,
  IconFileText,
  IconLoader2,
  IconLock,
  IconMail,
  IconMessageCircle,
  IconPencil,
  IconSparkles,
  IconUpload,
  IconUserCircle,
} from "@tabler/icons-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { addThesisRevision } from "@/app/etudiant/actions";
import { TripartiteChat } from "@/components/espace-membre/tripartite-chat";
import { formatDateFr, formatDateTimeFr } from "@/lib/entreprise-format";
import { cn } from "@/lib/utils";

export interface MemoirePriveData {
  internshipId: string;
  supervisor: { name: string; grade: string | null; email: string | null; avatarUrl: string | null } | null;
  /** Chef de Département — affiché tant que l'encadreur n'est pas attribué. */
  chefWaiting: { fullName: string; title: string | null; email: string | null } | null;
  thesisTitle: string;
  thesisTopic: string;
  thesisPlan: string;
  level: string | null;
  specialty: string | null;
  position: string;
  companyName: string;
  thesisStatus: "A_VALIDER" | "TOPIC_APPROVED" | "REVISION_REQUESTED" | "READY_TO_DEFEND";
  milestones: boolean[];
  revisions: {
    id: string;
    versionLabel: string;
    fileUrl: string | null;
    studentNote: string | null;
    supervisorNote: string | null;
    aiAnalysis: string | null;
    createdAtISO: string;
  }[];
  sessions: {
    id: string;
    scheduledAtISO: string;
    mode: string;
    locationOrUrl: string;
    agenda: string;
    minutes: string | null;
    completed: boolean;
  }[];
}

const MILESTONE_LABELS = [
  "1. Thème validé",
  "2. Plan & Revue de littérature",
  "3. Travaux & Implémentation",
  "4. Rédaction complète",
  "5. Bon à Soutenir",
];

interface PreanalyseResult {
  evaluation: string;
  questions: string[];
  plan: string;
  model?: string;
  fallback?: boolean;
}

export function MemoirePrive({ data }: { data: MemoirePriveData }) {
  const { toast } = useToast();

  /* --- Dépôt d'une nouvelle version --- */
  const [versionLabel, setVersionLabel] = useState("");
  const [versionNote, setVersionNote] = useState("");
  const [versionFileUrl, setVersionFileUrl] = useState("");
  const [versionUploading, setVersionUploading] = useState(false);
  const [versionBusy, setVersionBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  /* --- Pré-analyse IA --- */
  const [analysis, setAnalysis] = useState<PreanalyseResult | null>(null);
  const [analysisBusy, setAnalysisBusy] = useState(false);

  /* --- Trame de soutenance --- */
  const [outline, setOutline] = useState<string | null>(null);
  const [outlineBusy, setOutlineBusy] = useState(false);

  /** Téléverse le PDF d'une version (kind memoire-pdf). */
  const uploadVersionFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.type !== "application/pdf") {
      toast({ title: "Format invalide", description: "Seuls les fichiers PDF sont acceptés.", variant: "destructive" });
      return;
    }
    setVersionUploading(true);
    try {
      const body = new FormData();
      body.append("file", file);
      body.append("kind", "memoire-pdf");
      const res = await fetch("/api/upload", { method: "POST", body });
      const json: { ok: boolean; url?: string; error?: string } = await res.json();
      if (json.ok && json.url) {
        setVersionFileUrl(json.url);
        toast({ title: "PDF téléversé", description: "Déposez ensuite la version dans l'historique." });
      } else {
        toast({ title: "Téléversement impossible", description: json.error ?? "Réessayez.", variant: "destructive" });
      }
    } catch {
      toast({ title: "Erreur réseau", description: "Téléversement impossible.", variant: "destructive" });
    } finally {
      setVersionUploading(false);
    }
  };

  /** Dépose une version dans l'historique privé (ThesisRevision). */
  const submitVersion = async () => {
    setVersionBusy(true);
    try {
      const result = await addThesisRevision({
        internshipId: data.internshipId,
        versionLabel: versionLabel.trim() || `Version — ${new Date().toLocaleDateString("fr-FR")}`,
        fileUrl: versionFileUrl || undefined,
        studentNote: versionNote.trim() || undefined,
      });
      if (result.ok) {
        setVersionLabel("");
        setVersionNote("");
        setVersionFileUrl("");
        toast({ title: "Version déposée", description: "Votre Maître de Mémoire a été notifié par e-mail." });
        window.location.reload();
      } else {
        toast({ title: "Dépôt impossible", description: result.error, variant: "destructive" });
      }
    } finally {
      setVersionBusy(false);
    }
  };

  /** Pré-analyse IA du thème & de la problématique (adaptée au cycle). */
  const runPreanalysis = async () => {
    if (data.thesisTitle.trim().length < 3 || data.thesisTopic.trim().length < 10) {
      toast({
        title: "Thème incomplet",
        description: "Renseignez d'abord l'intitulé et la problématique dans l'onglet « Mon mémoire ».",
        variant: "destructive",
      });
      return;
    }
    setAnalysisBusy(true);
    setAnalysis(null);
    try {
      const res = await fetch("/api/etudiant/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "preanalyse-theme",
          payload: {
            thesisTitle: data.thesisTitle,
            thesisTopic: data.thesisTopic,
            thesisPlan: data.thesisPlan || undefined,
            level: data.level ?? "Licence 3",
            specialty: data.specialty ?? "Spécialité",
            position: data.position,
            companyName: data.companyName,
          },
        }),
      });
      const result = (await res.json()) as PreanalyseResult & { ok?: boolean; error?: string };
      if (!res.ok || !result.ok || !result.evaluation) {
        toast({ title: "Analyse impossible", description: result.error ?? "Réessayez.", variant: "destructive" });
        return;
      }
      setAnalysis(result);
      toast({
        title: result.fallback ? "Analyse générée (mode dégradé local)" : `Analyse générée avec ${result.model}`,
        description: "Partagez-la avec votre encadreur dans la discussion privée.",
      });
    } catch {
      toast({ title: "Erreur réseau", description: "Impossible de joindre le service IA.", variant: "destructive" });
    } finally {
      setAnalysisBusy(false);
    }
  };

  /** Génère la trame de soutenance (débloqué dès READY_TO_DEFEND). */
  const generateOutline = async () => {
    setOutlineBusy(true);
    setOutline(null);
    try {
      const res = await fetch("/api/etudiant/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "trame-soutenance",
          payload: {
            thesisTitle: data.thesisTitle || "Mémoire de fin de cycle",
            thesisTopic: data.thesisTopic || "Sujet de stage en entreprise",
            level: data.level ?? "Master 2",
            specialty: data.specialty ?? "Spécialité",
            position: data.position,
            companyName: data.companyName,
          },
        }),
      });
      const result = (await res.json()) as { ok?: boolean; outline?: string; model?: string; error?: string };
      if (!res.ok || !result.ok || !result.outline) {
        toast({ title: "Génération impossible", description: result.error ?? "Réessayez.", variant: "destructive" });
        return;
      }
      setOutline(result.outline);
      toast({ title: `Trame générée avec ${result.model ?? "Groq"}`, description: "Relisez et adaptez à votre style." });
    } catch {
      toast({ title: "Erreur réseau", description: "Impossible de joindre le service IA.", variant: "destructive" });
    } finally {
      setOutlineBusy(false);
    }
  };

  const validatedCount = data.milestones.filter(Boolean).length;

  return (
    <div className="mt-6 overflow-hidden rounded-2xl border-2 border-gold/50 shadow-sm">
      {/* Bandeau confidentiel */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-gold px-4 py-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/20">
            <IconLock size={20} className="text-white" />
          </span>
          <div className="min-w-0">
            <p className="text-[13px] font-bold text-white">Espace Privé Encadrement Académique</p>
            <p className="text-[13.5px] font-medium text-white/85">
              Confidentiel — invisible pour l&apos;entreprise · Étudiant ↔ Maître de Mémoire uniquement
            </p>
          </div>
        </div>
        <Badge className="shrink-0 gap-1 rounded-lg bg-white px-2.5 py-1 text-[12px] font-bold text-gold-dark hover:bg-white">
          <IconLock size={11} /> Canal privé
        </Badge>
      </div>

      <div className="space-y-5 bg-[#FDFCF5] p-4 sm:p-5">
        {/* 1. Carte de l'Encadreur Académique */}
        {data.supervisor ? (
          <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-slate-200/80 bg-white p-4">
            {data.supervisor.avatarUrl ? (
              <img
                src={data.supervisor.avatarUrl}
                alt={`Photo de ${data.supervisor.name}`}
                className="h-14 w-14 shrink-0 rounded-full border-2 border-gold/40 object-cover"
              />
            ) : (
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand">
                <IconUserCircle size={30} />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-[12px] font-bold uppercase tracking-widest text-gold-dark">Encadreur académique</p>
              <p className="truncate text-[13px] font-bold text-ink">
                {data.supervisor.grade ? `${data.supervisor.grade} — ` : ""}
                {data.supervisor.name}
              </p>
              {data.supervisor.email ? (
                <p className="mt-0.5 flex items-center gap-1 text-xs text-body">
                  <IconMail size={12} className="text-slate-400" /> {data.supervisor.email}
                </p>
              ) : null}
            </div>
            <Badge variant="outline" className="shrink-0 border-brand/25 bg-brand-50 text-[12px] font-bold text-brand">
              <IconCheck size={11} /> Assigné
            </Badge>
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-gold/50 bg-white p-4">
            <p className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-widest text-gold-dark">
              <IconUserCircle size={13} /> Encadreur académique — en attente d&apos;attribution
            </p>
            {data.chefWaiting ? (
              <p className="mt-1.5 text-xs leading-relaxed text-body">
                {data.chefWaiting.title ?? "Chef de Département"} <strong className="text-ink">{data.chefWaiting.fullName}</strong>{" "}
                ({data.chefWaiting.email ?? "email institutionnel"}) attribuera votre Maître de Mémoire — il sera notifié ici.
              </p>
            ) : (
              <p className="mt-1.5 text-xs italic text-body">
                Votre Maître de Mémoire sera désigné par votre Chef de Département.
              </p>
            )}
          </div>
        )}

        {/* 2. Barre des 5 jalons académiques */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4">
          <div className="flex items-center justify-between">
            <p className="flex items-center gap-1.5 text-[13px] font-bold text-ink">
              <IconBook2 size={16} className="text-gold-dark" /> Jalons académiques
            </p>
            <span className="text-xs font-bold text-gold-dark">{validatedCount}/5 validés</span>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-5">
            {MILESTONE_LABELS.map((label, i) => (
              <div
                key={label}
                className={cn(
                  "flex items-center gap-2 rounded-xl border p-2.5",
                  data.milestones[i] ? "border-emerald-300 bg-emerald-50" : "border-slate-200 bg-slate-50",
                )}
              >
                <span
                  className={cn(
                    "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[13.5px] font-bold",
                    data.milestones[i] ? "bg-emerald-600 text-white" : "bg-slate-200 text-slate-400",
                  )}
                >
                  {data.milestones[i] ? <IconCheck size={12} /> : i + 1}
                </span>
                <span className={cn("text-[13.5px] font-semibold leading-tight", data.milestones[i] ? "text-emerald-800" : "text-slate-700")}>
                  {label}
                </span>
              </div>
            ))}
          </div>
          <p className="mt-2.5 text-[13.5px] text-body">
            Avancement validé par votre Maître de Mémoire — les jalons « Thème validé » et « Bon à Soutenir » suivent
            automatiquement le circuit officiel.
          </p>
        </div>

        {/* 3. Analyse IA de la problématique & du plan */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="flex items-center gap-1.5 text-[13px] font-bold text-ink">
                <IconSparkles size={16} className="text-gold-dark" /> Pré-analyse IA — thème &amp; problématique
              </p>
              <p className="mt-0.5 text-xs text-body">
                Évaluation de la clarté, 3 questions de recherche et plan structuré, adaptés à votre cycle.
              </p>
            </div>
            <Button
              type="button"
              onClick={() => void runPreanalysis()}
              disabled={analysisBusy}
              className="h-9 shrink-0 gap-1.5 rounded-xl bg-gold text-xs font-bold text-white hover:bg-gold-dark"
            >
              {analysisBusy ? <IconLoader2 size={14} className="animate-spin" /> : <IconSparkles size={14} />}
              Pré-analyser mon thème &amp; ma problématique (IA)
            </Button>
          </div>
          {analysis ? (
            <div className="mt-4 space-y-3 rounded-xl border border-gold/30 bg-gold-50/60 p-3.5">
              <div>
                <p className="text-[12px] font-bold uppercase tracking-widest text-gold-dark">Évaluation de la clarté</p>
                <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-body">{analysis.evaluation}</p>
              </div>
              <div>
                <p className="text-[12px] font-bold uppercase tracking-widest text-gold-dark">Questions de recherche suggérées</p>
                <ul className="mt-1 space-y-1">
                  {analysis.questions.map((q) => (
                    <li key={q} className="flex items-start gap-1.5 text-xs leading-relaxed text-body">
                      <IconPencil size={11} className="mt-0.5 shrink-0 text-brand" /> {q}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="text-[12px] font-bold uppercase tracking-widest text-gold-dark">Plan structuré proposé</p>
                <pre className="mt-1 whitespace-pre-wrap font-sans text-xs leading-relaxed text-body">{analysis.plan}</pre>
              </div>
              {analysis.fallback ? (
                <p className="text-[12px] italic text-slate-400">Généré en mode dégradé local (clé Groq absente).</p>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* 4. Historique des versions + dépôt + séances */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-4">
            <p className="flex items-center gap-1.5 text-[13px] font-bold text-ink">
              <IconFileText size={16} className="text-brand" /> Historique des versions
            </p>
            <p className="mt-0.5 text-xs text-body">Déposez vos versions successives (v1, v2… Version Finale) en privé.</p>

            <div className="mt-3 space-y-2 rounded-xl border border-brand/20 bg-brand-50/60 p-3">
              <Input
                value={versionLabel}
                onChange={(e) => setVersionLabel(e.target.value)}
                placeholder='Ex. : "v1 - Problématique & Plan"'
                className="h-9 rounded-lg bg-white text-xs"
                maxLength={120}
              />
              <Textarea
                value={versionNote}
                onChange={(e) => setVersionNote(e.target.value)}
                rows={2}
                placeholder="Note explicative pour votre encadreur (optionnel)…"
                className="resize-none rounded-lg bg-white text-xs"
                maxLength={1500}
              />
              <div className="flex items-center gap-2">
                <label className="cursor-pointer">
                  <span className="flex h-9 items-center gap-1.5 rounded-lg border border-brand/30 bg-white px-3 text-[13.5px] font-semibold text-brand">
                    {versionUploading ? <IconLoader2 size={13} className="animate-spin" /> : <IconUpload size={13} />}
                    {versionFileUrl ? "PDF joint ✓" : "Joindre un PDF (10 Mo max)"}
                  </span>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/pdf"
                    className="sr-only"
                    onChange={(e) => {
                      void uploadVersionFile(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                </label>
                <Button
                  type="button"
                  onClick={() => void submitVersion()}
                  disabled={versionBusy}
                  className="ml-auto h-9 gap-1.5 rounded-lg bg-brand px-3.5 text-[13.5px] font-semibold text-white hover:bg-brand-dark"
                >
                  {versionBusy ? <IconLoader2 size={13} className="animate-spin" /> : <IconUpload size={13} />}
                  Déposer la version
                </Button>
              </div>
            </div>

            <div className="mt-3 max-h-[300px] space-y-2 overflow-y-auto pr-1">
              {data.revisions.length === 0 ? (
                <p className="rounded-xl bg-slate-50 p-3 text-center text-xs text-body">Aucune version déposée pour le moment.</p>
              ) : (
                data.revisions.map((r) => (
                  <div key={r.id} className="rounded-xl border border-slate-200/80 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-xs font-bold text-ink">{r.versionLabel}</p>
                      <span className="shrink-0 text-[12px] text-slate-400">{formatDateFr(r.createdAtISO)}</span>
                    </div>
                    {r.studentNote ? <p className="mt-1 text-[13.5px] leading-relaxed text-body">📝 {r.studentNote}</p> : null}
                    {r.fileUrl ? (
                      <a
                        href={r.fileUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1.5 inline-flex items-center gap-1 text-[13.5px] font-semibold text-brand hover:underline"
                      >
                        <IconExternalLink size={11} /> Ouvrir le PDF
                      </a>
                    ) : null}
                    {r.supervisorNote ? (
                      <div className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 p-2">
                        <p className="text-[12px] font-bold uppercase tracking-wide text-emerald-700">Corrections de l&apos;encadreur</p>
                        <p className="mt-0.5 whitespace-pre-line text-[13.5px] leading-relaxed text-body">{r.supervisorNote}</p>
                      </div>
                    ) : null}
                    {r.aiAnalysis ? (
                      <details className="mt-1.5">
                        <summary className="cursor-pointer text-[13.5px] font-semibold text-gold-dark">Analyse IA de cette version</summary>
                        <p className="mt-1 whitespace-pre-line text-[13.5px] leading-relaxed text-body">{r.aiAnalysis}</p>
                      </details>
                    ) : null}
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-4">
            <p className="flex items-center gap-1.5 text-[13px] font-bold text-ink">
              <IconCalendarEvent size={16} className="text-brand" /> Séances d&apos;encadrement
            </p>
            <p className="mt-0.5 text-xs text-body">Rendez-vous planifiés par votre Maître de Mémoire (présentiel ou visio).</p>
            <div className="mt-3 max-h-[380px] space-y-2 overflow-y-auto pr-1">
              {data.sessions.length === 0 ? (
                <p className="rounded-xl bg-slate-50 p-3 text-center text-xs text-body">
                  Aucune séance planifiée — votre encadreur vous convoquera ici (et par e-mail).
                </p>
              ) : (
                data.sessions.map((s) => (
                  <div key={s.id} className={cn("rounded-xl border p-3", s.completed ? "border-slate-200 bg-slate-50" : "border-gold/40 bg-gold-50/70")}>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-ink">{formatDateTimeFr(s.scheduledAtISO)}</p>
                      <Badge
                        variant="outline"
                        className={cn(
                          "shrink-0 text-[11px] font-bold",
                          s.mode === "VISIO" ? "border-brand/30 bg-brand-50 text-brand" : "border-gold/40 bg-white text-gold-dark",
                        )}
                      >
                        {s.mode === "VISIO" ? "Visioconférence" : "Présentiel"}
                      </Badge>
                    </div>
                    <p className="mt-1 text-[13.5px] text-body">
                      {s.mode === "VISIO" ? "Lien" : "Salle"} : <strong className="break-all text-ink">{s.locationOrUrl}</strong>
                    </p>
                    <p className="mt-1 text-[13.5px] leading-relaxed text-body">Ordre du jour : {s.agenda}</p>
                    {s.minutes ? (
                      <div className="mt-2 rounded-lg bg-white p-2">
                        <p className="text-[12px] font-bold uppercase tracking-wide text-slate-400">Compte-rendu</p>
                        <p className="mt-0.5 whitespace-pre-line text-[13.5px] leading-relaxed text-body">{s.minutes}</p>
                      </div>
                    ) : null}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* 6. Générateur de trame de soutenance (débloqué dès READY_TO_DEFEND) */}
        <div
          className={cn(
            "rounded-2xl border p-4",
            data.thesisStatus === "READY_TO_DEFEND" ? "border-emerald-300 bg-emerald-50/60" : "border-slate-200 bg-white",
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="flex items-center gap-1.5 text-[13px] font-bold text-ink">
                <IconSparkles size={16} className="text-gold-dark" /> Trame de soutenance (15 min)
              </p>
              <p className="mt-0.5 text-xs text-body">
                {data.thesisStatus === "READY_TO_DEFEND"
                  ? "« Bon à Soutenir » délivré — générez votre plan détaillé diapositive par diapositive."
                  : "Débloqué dès la délivrance de votre « Bon à Soutenir »."}
              </p>
            </div>
            <Button
              type="button"
              onClick={() => void generateOutline()}
              disabled={outlineBusy || data.thesisStatus !== "READY_TO_DEFEND"}
              className="h-9 shrink-0 gap-1.5 rounded-xl bg-brand text-xs font-semibold text-white hover:bg-brand-dark"
            >
              {outlineBusy ? <IconLoader2 size={14} className="animate-spin" /> : <IconSparkles size={14} />}
              Générer ma trame de soutenance (15 min — Groq IA)
            </Button>
          </div>
          {outline ? (
            <pre className="mt-3 max-h-[420px] overflow-y-auto whitespace-pre-wrap rounded-xl border border-slate-200 bg-white p-3.5 font-sans text-xs leading-relaxed text-body">
              {outline}
            </pre>
          ) : null}
        </div>

        {/* 5. Fil de discussion privé */}
        <TripartiteChat mode="auto" channel="ACADEMIC_PRIVATE" heightClass="h-[420px]" />
      </div>
    </div>
  );
}

/** Export d'un alias descriptif (compat import). */
export const MemoirePriveIcon = IconMessageCircle;
