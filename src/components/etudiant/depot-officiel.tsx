"use client";

/**
 * <DepotOfficiel /> — Circuit Officiel de Dépôt Final, Requêtes & Soutenances
 * (Étudiant ↔ Chef de Département).
 * ---------------------------------------------------------------------------
 *  1. Carte du Chef de Département destinataire (nom, titre, département, email) ;
 *  2. Dépôt du rapport / mémoire final (PDF via /api/upload) + dépôt officiel
 *     notifié par Gmail au Chef ;
 *  3. Suivi temps réel du DefenseStatus : remarque de pièce manquante +
 *     re-dépôt, convocation officielle de soutenance, note finale / mention ;
 *  4. Formulaire « Contacter mon Chef de Département (Requête officielle) »
 *     avec lecture des réponses administratives.
 */
import { useState } from "react";
import {
  IconAlertTriangle,
  IconCalendarEvent,
  IconCheck,
  IconCircleCheck,
  IconExternalLink,
  IconFileText,
  IconGavel,
  IconLoader2,
  IconMail,
  IconSend,
  IconUpload,
  IconUserCircle,
} from "@tabler/icons-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { createDepartmentRequest, depositFinalReport } from "@/app/etudiant/actions";
import { formatDateFr, formatDateTimeFr } from "@/lib/entreprise-format";
import { cn } from "@/lib/utils";

export type DefenseStatusUi = "NOT_DEPOSITED" | "DEPOSITED" | "MISSING_DOCS" | "VALIDATED_FOR_JURY" | "SCHEDULED" | "DEFENDED";

export interface DepotOfficielData {
  internId: string | null;
  chef: {
    fullName: string;
    title: string | null;
    email: string | null;
    departmentName: string | null;
    departmentCode: string | null;
  } | null;
  defense: {
    status: DefenseStatusUi;
    finalReportUrl: string | null;
    depositedAtISO: string | null;
    departmentRemark: string | null;
    defenseDateISO: string | null;
    defenseRoom: string | null;
    juryPresident: string | null;
    juryExaminer: string | null;
    supervisorName: string | null;
    finalDefenseGrade: number | null;
    finalMention: string | null;
    thesisTitle: string | null;
  } | null;
  requests: {
    id: string;
    subject: string;
    message: string;
    status: "PENDING" | "APPROVED" | "REJECTED";
    adminReply: string | null;
    createdAtISO: string;
    repliedAtISO: string | null;
  }[];
}

const DEFENSE_STEPS: { key: DefenseStatusUi; label: string }[] = [
  { key: "DEPOSITED", label: "Déposé" },
  { key: "VALIDATED_FOR_JURY", label: "Dossier validé" },
  { key: "SCHEDULED", label: "Soutenance programmée" },
  { key: "DEFENDED", label: "Note publiée" },
];

function statusBadge(status: DefenseStatusUi): { label: string; cls: string } {
  switch (status) {
    case "NOT_DEPOSITED":
      return { label: "Pas encore déposé", cls: "border-slate-300 bg-slate-100 text-slate-800" };
    case "DEPOSITED":
      return { label: "En attente de vérification du Chef", cls: "border-gold/40 bg-gold-50 text-gold-dark" };
    case "MISSING_DOCS":
      return { label: "Pièce manquante / correction demandée", cls: "border-orange-300 bg-orange-50 text-orange-700" };
    case "VALIDATED_FOR_JURY":
      return { label: "Dossier validé pour le jury", cls: "border-brand/30 bg-brand-50 text-brand" };
    case "SCHEDULED":
      return { label: "Soutenance programmée", cls: "border-emerald-300 bg-emerald-100 text-emerald-800" };
    case "DEFENDED":
      return { label: "Soutenance effectuée", cls: "border-emerald-700/40 bg-emerald-700/10 text-emerald-800" };
  }
}

const REQUEST_SUBJECTS = [
  "Demande de prolongation de stage",
  "Changement de thème de mémoire",
  "Demande d'attestation",
  "Report de soutenance",
  "Autre requête administrative",
];

export function DepotOfficiel({ data }: { data: DepotOfficielData }) {
  const { toast } = useToast();

  /* --- Dépôt du rapport final --- */
  const [reportUrl, setReportUrl] = useState(data.defense?.finalReportUrl ?? "");
  const [uploading, setUploading] = useState(false);
  const [depositBusy, setDepositBusy] = useState(false);

  /* --- Requête officielle --- */
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [requestBusy, setRequestBusy] = useState(false);

  const canDeposit =
    data.internId !== null &&
    data.defense !== null &&
    data.defense.status !== "SCHEDULED" &&
    data.defense.status !== "DEFENDED";

  const uploadReport = async (file: File | undefined) => {
    if (!file) return;
    if (file.type !== "application/pdf") {
      toast({ title: "Format invalide", description: "Le rapport final doit être un PDF.", variant: "destructive" });
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast({ title: "Fichier trop lourd", description: "10 Mo maximum — compresser votre PDF.", variant: "destructive" });
      return;
    }
    setUploading(true);
    try {
      const body = new FormData();
      body.append("file", file);
      body.append("kind", "memoire-pdf");
      const res = await fetch("/api/upload", { method: "POST", body });
      const json: { ok: boolean; url?: string; error?: string } = await res.json();
      if (json.ok && json.url) {
        setReportUrl(json.url);
        toast({ title: "PDF téléversé", description: "Déposez-le ensuite officiellement auprès de votre Chef." });
      } else {
        toast({ title: "Téléversement impossible", description: json.error ?? "Réessayez.", variant: "destructive" });
      }
    } catch {
      toast({ title: "Erreur réseau", description: "Téléversement impossible.", variant: "destructive" });
    } finally {
      setUploading(false);
    }
  };

  const deposit = async () => {
    if (!data.internId) return;
    setDepositBusy(true);
    try {
      const result = await depositFinalReport({ internshipId: data.internId, finalReportUrl: reportUrl });
      if (result.ok) {
        toast({ title: "Dépôt officiel enregistré", description: "Votre Chef de Département a été notifié par e-mail." });
        window.location.reload();
      } else {
        toast({ title: "Dépôt impossible", description: result.error, variant: "destructive" });
      }
    } finally {
      setDepositBusy(false);
    }
  };

  const sendRequest = async () => {
    setRequestBusy(true);
    try {
      const result = await createDepartmentRequest({ subject: subject.trim(), message: message.trim() });
      if (result.ok) {
        setSubject("");
        setMessage("");
        toast({ title: "Requête envoyée", description: "Votre Chef de Département la traitera depuis son espace." });
        window.location.reload();
      } else {
        toast({ title: "Envoi impossible", description: result.error, variant: "destructive" });
      }
    } finally {
      setRequestBusy(false);
    }
  };

  const meta = data.defense ? statusBadge(data.defense.status) : null;
  const activeStepIndex = data.defense
    ? DEFENSE_STEPS.findIndex((s) => s.key === data.defense?.status)
    : -1;

  return (
    <div className="mt-6 space-y-4">
      <div className="flex items-center gap-2">
        <IconGavel size={20} className="text-brand" />
        <div>
          <h2 className="text-lg font-bold text-ink">Dépôt Officiel au Chef de Département &amp; Soutenance</h2>
          <p className="text-[13px] text-body">
            Circuit officiel : dépôt du rapport final, contrôle de recevabilité, convocation et note du jury.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        {/* Carte du Chef + dépôt */}
        <div className="space-y-4 lg:col-span-3">
          {data.chef ? (
            <Card className="border-slate-200/80 shadow-sm">
              <CardContent className="flex flex-wrap items-center gap-4 p-4 sm:p-5">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand">
                  <IconUserCircle size={26} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[12px] font-bold uppercase tracking-widest text-slate-400">Destinataire officiel</p>
                  <p className="truncate text-[13px] font-bold text-ink">{data.chef.fullName}</p>
                  <p className="truncate text-xs text-body">
                    {data.chef.title ?? "Chef de Département"}
                    {data.chef.departmentCode ? ` — Département ${data.chef.departmentName ?? data.chef.departmentCode}` : ""}
                  </p>
                  {data.chef.email ? (
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-body">
                      <IconMail size={12} className="text-slate-400" /> {data.chef.email}
                    </p>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card className="border-dashed border-gold/40 bg-gold-50/40 shadow-sm">
              <CardContent className="p-4 text-xs leading-relaxed text-body">
                Votre Chef de Département sera affiché ici dès que votre rattachement académique (département) sera
                complété depuis votre profil.
              </CardContent>
            </Card>
          )}

          {/* Dépôt du rapport final */}
          <Card className="border-slate-200/80 shadow-sm">
            <CardContent className="space-y-3 p-4 sm:p-5">
              <div>
                <p className="flex items-center gap-1.5 text-[13px] font-bold text-ink">
                  <IconFileText size={16} className="text-brand" /> Rapport / Mémoire final (PDF)
                </p>
                <p className="mt-0.5 text-xs text-body">
                  Version définitive validée par votre Maître de Mémoire (« Bon à Soutenir » requis avant dépôt).
                </p>
              </div>
              <div className="flex items-center gap-3 rounded-xl border border-brand/20 bg-brand-50/60 p-3">
                <label className="cursor-pointer">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-brand/25 bg-white text-brand">
                    {uploading ? <IconLoader2 size={18} className="animate-spin" /> : <IconUpload size={18} />}
                  </span>
                  <input
                    type="file"
                    accept="application/pdf"
                    className="sr-only"
                    onChange={(e) => {
                      void uploadReport(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                </label>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-ink">
                    {reportUrl ? "PDF final téléversé" : "Aucun fichier — PDF uniquement, 10 Mo maximum."}
                  </p>
                  <p className="text-[13.5px] text-body">
                    {data.defense?.depositedAtISO
                      ? `Dernier dépôt officiel : ${formatDateFr(data.defense.depositedAtISO)}`
                      : "Pas encore déposé au secrétariat du département."}
                  </p>
                </div>
                {reportUrl ? (
                  <a
                    href={reportUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-brand/25 bg-white text-brand"
                    title="Ouvrir le PDF déposé"
                  >
                    <IconExternalLink size={15} />
                  </a>
                ) : null}
              </div>
              {data.defense?.status === "MISSING_DOCS" && data.defense.departmentRemark ? (
                <div className="flex items-start gap-2 rounded-xl border border-orange-300 bg-orange-50 p-3">
                  <IconAlertTriangle size={15} className="mt-0.5 shrink-0 text-orange-600" />
                  <div>
                    <p className="text-[13.5px] font-bold uppercase tracking-wide text-orange-700">Remarque du Chef de Département</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-body">{data.defense.departmentRemark}</p>
                    <p className="mt-1 text-[13.5px] font-semibold text-orange-700">Corrigez puis re-déposez votre dossier ci-dessus.</p>
                  </div>
                </div>
              ) : null}
              <Button
                onClick={() => void deposit()}
                disabled={!canDeposit || depositBusy || reportUrl.trim().length === 0}
                className="h-10 w-full gap-1.5 rounded-xl bg-brand text-xs font-semibold text-white hover:bg-brand-dark"
              >
                {depositBusy ? <IconLoader2 size={15} className="animate-spin" /> : <IconSend size={15} />}
                Déposer officiellement auprès de mon Chef de Département
              </Button>
            </CardContent>
          </Card>
        </div>

        {/* Suivi du circuit + convocation */}
        <div className="space-y-4 lg:col-span-2">
          <Card className="border-slate-200/80 shadow-sm">
            <CardContent className="space-y-3 p-4 sm:p-5">
              <div className="flex items-center justify-between">
                <p className="text-[13px] font-bold text-ink">Suivi du dossier</p>
                {meta ? <Badge variant="outline" className={cn("text-[12px] font-bold", meta.cls)}>{meta.label}</Badge> : null}
              </div>
              <div className="space-y-2">
                {DEFENSE_STEPS.map((step, i) => {
                  const done = activeStepIndex >= i && data.defense?.status !== "NOT_DEPOSITED" && data.defense?.status !== "MISSING_DOCS";
                  const reached = activeStepIndex === i;
                  return (
                    <div key={step.key} className={cn("flex items-center gap-2.5 rounded-xl border p-2.5", reached ? "border-brand/30 bg-brand-50" : done ? "border-emerald-200 bg-emerald-50" : "border-slate-200 bg-slate-50")}>
                      <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[13.5px] font-bold", reached ? "bg-brand text-white" : done ? "bg-emerald-600 text-white" : "bg-slate-200 text-slate-400")}>
                        {reached || done ? <IconCheck size={12} /> : i + 1}
                      </span>
                      <span className={cn("text-[13.5px] font-semibold", reached ? "text-brand" : done ? "text-emerald-800" : "text-slate-700")}>
                        {step.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* Carte Convocation Officielle (SCHEDULED) */}
          {data.defense?.status === "SCHEDULED" && data.defense.defenseDateISO ? (
            <Card className="overflow-hidden border-brand/40 shadow-md">
              <div className="bg-brand px-4 py-3">
                <p className="flex items-center gap-1.5 text-[13px] font-bold text-white">
                  <IconCalendarEvent size={16} className="text-gold" /> Convocation Officielle de Soutenance
                </p>
              </div>
              <CardContent className="space-y-2 p-4 text-xs leading-relaxed text-body">
                <p>
                  <span className="font-semibold text-ink">Date &amp; heure :</span>{" "}
                  {formatDateTimeFr(data.defense.defenseDateISO)}
                </p>
                <p>
                  <span className="font-semibold text-ink">Salle :</span> {data.defense.defenseRoom ?? "—"}
                </p>
                <p>
                  <span className="font-semibold text-ink">Président du jury :</span> {data.defense.juryPresident ?? "—"}
                </p>
                <p>
                  <span className="font-semibold text-ink">Rapporteur (Maître de Mémoire) :</span>{" "}
                  {data.defense.supervisorName ?? "—"}
                </p>
                <p>
                  <span className="font-semibold text-ink">Examinateur :</span> {data.defense.juryExaminer ?? "—"}
                </p>
              </CardContent>
            </Card>
          ) : null}

          {/* Note finale (DEFENDED) */}
          {data.defense?.status === "DEFENDED" && data.defense.finalDefenseGrade !== null ? (
            <Card className="overflow-hidden border-emerald-300 shadow-md">
              <div className="bg-emerald-600 px-4 py-3">
                <p className="flex items-center gap-1.5 text-[13px] font-bold text-white">
                  <IconCircleCheck size={16} /> Résultat officiel du jury
                </p>
              </div>
              <CardContent className="flex items-center justify-between p-4">
                <div>
                  <p className="text-[12px] font-bold uppercase tracking-widest text-slate-400">Note finale</p>
                  <p className="text-2xl font-extrabold text-brand">{data.defense.finalDefenseGrade.toFixed(2)} / 20</p>
                </div>
                <Badge className="rounded-xl bg-gold px-3 py-1.5 text-xs font-bold text-white hover:bg-gold-dark">
                  {data.defense.finalMention ?? "—"}
                </Badge>
              </CardContent>
            </Card>
          ) : null}
        </div>
      </div>

      {/* Requêtes officielles */}
      <Card className="border-slate-200/80 shadow-sm">
        <CardContent className="space-y-3 p-4 sm:p-5">
          <div>
            <p className="flex items-center gap-1.5 text-[13px] font-bold text-ink">
              <IconMail size={16} className="text-brand" /> Contacter mon Chef de Département (Requête officielle)
            </p>
            <p className="mt-0.5 text-xs text-body">
              Prolongation de stage, changement de thème, attestation… — réponse écrite notifiée par e-mail.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            <div className="space-y-3">
              <Select value={subject} onValueChange={setSubject}>
                <SelectTrigger className="h-10 w-full rounded-xl text-[13px]">
                  <SelectValue placeholder="Objet de la requête…" />
                </SelectTrigger>
                <SelectContent>
                  {REQUEST_SUBJECTS.map((s) => (
                    <SelectItem key={s} value={s} className="text-xs">
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                rows={4}
                maxLength={2000}
                placeholder="Exposez votre demande : contexte, motif et demande précise…"
                className="resize-none text-[13px]"
              />
              <Button
                onClick={() => void sendRequest()}
                disabled={requestBusy || subject.length < 6 || message.trim().length < 20}
                className="h-10 w-full gap-1.5 rounded-xl bg-gold text-xs font-bold text-white hover:bg-gold-dark"
              >
                {requestBusy ? <IconLoader2 size={15} className="animate-spin" /> : <IconSend size={15} />}
                Envoyer la requête officielle
              </Button>
            </div>
            <div className="max-h-[360px] space-y-2 overflow-y-auto pr-1">
              {data.requests.length === 0 ? (
                <p className="rounded-xl bg-slate-50 p-4 text-center text-xs text-body">Aucune requête envoyée pour le moment.</p>
              ) : (
                data.requests.map((r) => (
                  <div key={r.id} className="rounded-xl border border-slate-200/80 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-xs font-bold text-ink">{r.subject}</p>
                      <Badge
                        variant="outline"
                        className={cn(
                          "shrink-0 text-[11px] font-bold",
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
                    <p className="mt-1 line-clamp-2 text-[13.5px] leading-relaxed text-body">{r.message}</p>
                    <p className="mt-1 text-[12px] text-slate-400">Envoyée le {formatDateFr(r.createdAtISO)}</p>
                    {r.adminReply ? (
                      <div className="mt-2 rounded-lg border border-brand/25 bg-brand-50 p-2">
                        <p className="text-[12px] font-bold uppercase tracking-wide text-brand">Réponse officielle du Chef</p>
                        <p className="mt-0.5 whitespace-pre-line text-[13.5px] leading-relaxed text-body">{r.adminReply}</p>
                        {r.repliedAtISO ? <p className="mt-1 text-[12px] text-slate-400">Répondu le {formatDateFr(r.repliedAtISO)}</p> : null}
                      </div>
                    ) : null}
                  </div>
                ))
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
