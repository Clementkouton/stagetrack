"use client";

/**
 * <TripartiteChat /> — Messagerie StageTrack à deux canaux.
 * ---------------------------------------------------------
 *  - channel "TRIPARTITE" (défaut) : Étudiant + Tuteur / Maître de Stage +
 *    Maître de Mémoire — fil partagé autour du stage ;
 *  - channel "ACADEMIC_PRIVATE" : Étudiant ↔ Maître de Mémoire UNIQUEMENT,
 *    strictement confidentiel (le serveur rejette tout rôle COMPANY) —
 *    avec pièce jointe PDF (plan, chapitre annoté…).
 *  - mode "auto" : le stage est résolu depuis la session (étudiant) ;
 *  - mode "selector" : liste de stages (tuteur / maître de mémoire).
 * Rafraîchissement automatique toutes les 15 secondes + à l'envoi.
 */
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import {
  IconFileText,
  IconLoader2,
  IconLock,
  IconMessageCircle,
  IconRefresh,
  IconSend,
  IconUpload,
} from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  loadStageThread,
  loadStageThreadFor,
  sendStageMessage,
  type StageMessageRow,
} from "@/app/actions/stage-messages";
import {
  loadPrivateThread,
  loadPrivateThreadFor,
  sendPrivateMessage,
} from "@/app/actions/academic-messages";

type MessageChannelUi = "TRIPARTITE" | "ACADEMIC_PRIVATE";

interface TripartiteChatProps {
  mode: "auto" | "selector";
  /** Mode selector : stages proposés (id + libellé). */
  stages?: { id: string; label: string }[];
  heightClass?: string;
  /** Canal de discussion — private = confidentiel Étudiant ↔ Maître de Mémoire. */
  channel?: MessageChannelUi;
}

const ROLE_COLORS: Record<string, string> = {
  "Étudiant": "bg-brand text-white",
  "Tuteur / Maître de Stage": "bg-gold text-white",
  "Maître de Mémoire": "bg-emerald-600 text-white",
};

function timeFr(iso: string): string {
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit",
  }).format(new Date(iso));
}

export function TripartiteChat({
  mode,
  stages = [],
  heightClass = "h-[520px]",
  channel = "TRIPARTITE",
}: TripartiteChatProps) {
  const [selectedStage, setSelectedStage] = useState<string>(stages[0]?.id ?? "");
  const [stageLabel, setStageLabel] = useState<string>("");
  const [messages, setMessages] = useState<StageMessageRow[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState("");
  const [sending, startSend] = useTransition();
  const [attachment, setAttachment] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const [activeId, setActiveId] = useState<string>("");

  const isPrivate = channel === "ACADEMIC_PRIVATE";
  const internshipId = mode === "auto" ? "auto" : selectedStage;

  const refresh = useCallback(async () => {
    if (mode === "selector" && !selectedStage) {
      setLoading(false);
      return;
    }
    const payload =
      mode === "auto"
        ? isPrivate
          ? await loadPrivateThread()
          : await loadStageThread()
        : isPrivate
          ? await loadPrivateThreadFor(selectedStage)
          : await loadStageThreadFor(selectedStage);
    if (payload.ok) {
      setMessages(payload.messages ?? []);
      setCurrentUserId(payload.currentUserId ?? "");
      setStageLabel(payload.stageLabel ?? "");
      setActiveId(payload.internshipId ?? "");
      setError(null);
    } else {
      setError(payload.error ?? "Impossible de charger la messagerie.");
      setMessages([]);
    }
    setLoading(false);
  }, [mode, selectedStage, isPrivate]);

  // Chargement initial + polling léger (messagerie vivante).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    void refresh();
    const timer = setInterval(() => void refresh(), 15000);
    return () => clearInterval(timer);
  }, [refresh]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  /** Téléverse une pièce jointe PDF (kind memoire-pdf) puis l'attache au brouillon. */
  const pickAttachment = async (file: File | undefined) => {
    if (!file) return;
    if (file.type !== "application/pdf") {
      setError("Pièce jointe : seuls les fichiers PDF sont acceptés.");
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
        setAttachment(json.url);
        setError(null);
      } else {
        setError(json.error ?? "Téléversement impossible.");
      }
    } catch {
      setError("Téléversement impossible — vérifiez votre connexion.");
    } finally {
      setUploading(false);
    }
  };

  const submit = () => {
    const content = draft.trim();
    if ((!content && !attachment) || !activeId) return;
    startSend(async () => {
      const result = isPrivate
        ? await sendPrivateMessage(activeId, content, attachment ?? undefined)
        : await sendStageMessage(activeId, content);
      if (result.ok) {
        setDraft("");
        setAttachment(null);
        await refresh();
      } else {
        setError(result.error ?? "Envoi impossible.");
      }
    });
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
      {/* En-tête */}
      <div className={cn("flex items-center gap-3 border-b border-slate-100 px-4 py-3", isPrivate ? "bg-gold" : "bg-brand")}>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15">
          {isPrivate ? <IconLock size={18} className="text-white" /> : <IconMessageCircle size={18} className="text-gold" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-bold text-white">
            {isPrivate ? "🔒 Discussion Privée Mémoire — Confidentiel" : "Messagerie Tripartite"}
          </p>
          <p className="truncate text-[13.5px] text-white/70">
            {stageLabel ||
              (isPrivate
                ? "Étudiant · Maître de Mémoire — invisible pour l'entreprise"
                : "Étudiant · Tuteur / Maître de Stage · Maître de Mémoire")}
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => void refresh()}
          className="h-8 shrink-0 gap-1.5 rounded-lg border-white/25 bg-white/10 px-2.5 text-[13.5px] font-semibold text-white hover:bg-white/20"
        >
          <IconRefresh size={13} />
          Actualiser
        </Button>
      </div>

      {/* Sélecteur de stage (mode selector) */}
      {mode === "selector" && stages.length > 0 ? (
        <div className="border-b border-slate-100 bg-slate-50 px-2 py-1">
          <Select
            value={selectedStage}
            onValueChange={(v) => {
              setSelectedStage(v);
              setLoading(true);
            }}
          >
            <SelectTrigger className="h-9 w-full rounded-xl border-slate-200 bg-white text-xs">
              <SelectValue placeholder="Choisissez le stage / mémorant…" />
            </SelectTrigger>
            <SelectContent>
              {stages.map((s) => (
                <SelectItem key={s.id} value={s.id} className="text-xs">
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : null}

      {/* Fil de messages */}
      <div className={cn("overflow-y-auto bg-[#F8FAFC] px-4 py-4", heightClass)}>
        {loading ? (
          <div className="flex h-full items-center justify-center text-slate-400">
            <IconLoader2 size={26} className="animate-spin" />
          </div>
        ) : error ? (
          <p className="mt-6 text-center text-xs leading-relaxed text-slate-400">{error}</p>
        ) : messages.length === 0 ? (
          <div className="mt-8 text-center">
            <span className={cn("mx-auto flex h-12 w-12 items-center justify-center rounded-2xl", isPrivate ? "bg-gold/10" : "bg-brand-50")}>
              {isPrivate ? <IconLock size={22} className="text-gold-dark" /> : <IconMessageCircle size={22} className="text-brand" />}
            </span>
                <p className="mt-3 text-[13px] font-bold text-ink">Aucun message pour l&apos;instant</p>
            <p className="mx-auto mt-1 max-w-xs text-xs leading-relaxed text-body">
              {isPrivate
                ? "Espace strictement confidentiel : problématique, corrections de chapitres, préparation de la soutenance — l'entreprise n'y a jamais accès."
                : "Lancez la discussion : suivi du stage, questions sur le mémoire, planning des corrections — l'étudiant, le tuteur et le maître de mémoire partagent ce fil."}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {messages.map((m) => {
              const mine = m.senderUserId === currentUserId;
              return (
                <div key={m.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
                  <div className={cn("max-w-[85%] space-y-1", mine && "items-end")}>
                    <div className={cn("flex items-center gap-2 text-[12px]", mine && "justify-end")}>
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 font-bold",
                          ROLE_COLORS[m.senderRoleLabel] ?? "bg-slate-500 text-white",
                        )}
                      >
                        {m.senderRoleLabel}
                      </span>
                      <span className="font-semibold text-slate-700">{m.senderName}</span>
                      <span className="text-slate-400">{timeFr(m.createdAtISO)}</span>
                    </div>
                    <div
                      className={cn(
                        "whitespace-pre-line rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed shadow-sm",
                        mine ? "rounded-br-sm bg-brand text-white" : "rounded-bl-sm border border-slate-200/80 bg-white text-ink",
                      )}
                    >
                      {m.content}
                      {m.attachmentUrl ? (
                        <a
                          href={m.attachmentUrl}
                          target="_blank"
                          rel="noreferrer"
                          className={cn(
                            "mt-2 flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13.5px] font-semibold",
                            mine ? "bg-white/15 text-gold" : "bg-brand-50 text-brand",
                          )}
                        >
                          <IconFileText size={13} />
                          Ouvrir la pièce jointe PDF
                        </a>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            })}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      {/* Saisie */}
      <div className="border-t border-slate-100 bg-white p-3">
        {error && messages.length === 0 ? null : (
          <div className="space-y-2">
            {attachment ? (
              <div className="flex items-center justify-between rounded-lg border border-brand/25 bg-brand-50 px-3 py-1.5 text-[13.5px] font-semibold text-brand">
                <span className="flex items-center gap-1.5"><IconFileText size={13} /> Pièce jointe PDF prête</span>
                <button type="button" onClick={() => setAttachment(null)} className="text-red-500 hover:underline">
                  Retirer
                </button>
              </div>
            ) : null}
            <div className="flex items-end gap-2">
              {isPrivate ? (
                <label htmlFor={`chat-attach-${channel}`} className="cursor-pointer" title="Joindre un PDF">
                  <span className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition-colors hover:border-brand/40 hover:text-brand">
                    {uploading ? <IconLoader2 size={16} className="animate-spin" /> : <IconUpload size={16} />}
                  </span>
                  <input
                    id={`chat-attach-${channel}`}
                    type="file"
                    accept="application/pdf"
                    className="sr-only"
                    onChange={(e) => {
                      void pickAttachment(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                </label>
              ) : null}
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    submit();
                  }
                }}
                rows={2}
                maxLength={4000}
                placeholder={
                  isPrivate
                    ? "Message confidentiel à votre encadreur… (Entrée pour envoyer)"
                    : "Écrivez votre message… (Entrée pour envoyer)"
                }
                className="min-h-[46px] flex-1 resize-none rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-[13px] text-ink outline-none transition-colors placeholder:text-slate-400 focus:border-brand/50"
              />
              <Button
                type="button"
                onClick={submit}
                disabled={sending || (!draft.trim() && !attachment) || !activeId}
                className="h-[46px] shrink-0 gap-1.5 rounded-xl bg-brand px-4 text-[13px] font-semibold text-white hover:bg-brand-dark"
              >
                {sending ? <IconLoader2 size={16} className="animate-spin" /> : <IconSend size={16} className="text-gold" />}
                <span className="hidden sm:inline">Envoyer</span>
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
