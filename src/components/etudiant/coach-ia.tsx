"use client";

/**
 * Coach Carrière IA — tiroir latéral (Sheet) accessible depuis tout
 * l'espace étudiant. Chat propulsé par Groq avec sélecteur de modèle,
 * actions rapides et mode dégradé local sans clé API.
 */
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  IconLoader2,
  IconRefresh,
  IconRobotFace,
  IconSend,
  IconSparkles,
  IconUserCircle,
} from "@tabler/icons-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { AI_MODEL_OPTIONS } from "@/lib/ai-config";
import ReactMarkdown from "react-markdown";

/**
 * Nettoie le rendu brut du LLM avant affichage :
 * 1. Les balises <br>, <br/>, <br /> (et </br> orphelines) que certains modèles
 *    Groq renvoient malgré les consignes deviennent de VRAIS retours à la ligne
 *    Markdown (\n) — react-markdown les restitue sans jamais injecter de HTML.
 * 2. Les div/span/strong HTML résiduels sont neutralisés (le contenu texte est
 *    conservé, seule la balise disparaît) : zéro XSS possible via le chat.
 */
function normalizeLlmMarkdown(content: string): string {
  return content
    .replace(/<\s*br\b[^>]*>/gi, "\n")
    .replace(/<\/(div|span|p|strong|em|b|i|h[1-6])>/gi, "")
    .replace(/<(div|span|p|h[1-6])\b[^>]*>/gi, "\n")
    .replace(/<(strong|em|b|i)\b[^>]*>/gi, "")
    .replace(/\n{3,}/g, "\n\n");
}

/* ------------------ Support des tableaux Markdown (GFM) ------------------ */
/* Parseur interne SANS dépendance : react-markdown ne rend pas les tableaux
 * pipe (« | Jour | Objectif | ») sans remark-gfm. On découpe donc la réponse
 * du Coach en segments (texte Markdown / tableau structuré) et on rend chaque
 * tableau dans un conteneur overflow-x-auto — aucune colonne ne casse le
 * tiroir sur mobile. Alignements GFM reconnus : :---, :---:, ---:.           */

type TableAlign = "left" | "center" | "right" | null;

interface MdSegment {
  kind: "md";
  text: string;
}
interface TableSegment {
  kind: "table";
  header: string[];
  rows: string[][];
  aligns: TableAlign[];
}
type Segment = MdSegment | TableSegment;

/** Sépare une ligne de tableau pipe en cellules (gestion des pipes échappés \|). */
function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  const cells: string[] = [];
  let current = "";
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (ch === "\\" && trimmed[i + 1] === "|") {
      current += "|";
      i++;
    } else if (ch === "|") {
      cells.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

/** Ligne séparatrice GFM : | --- | :---: | ---: | (3 tirets minimum par colonne). */
function isTableSeparator(line: string): boolean {
  return /^\s*\|?(\s*:?-{3,}:?\s*\|)+\s*$/.test(line) || /^\s*\|?\s*:?-{3,}:?(\s*\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(line);
}

function parseAligns(separatorLine: string, columnCount: number): TableAlign[] {
  const raw = splitTableRow(separatorLine).slice(0, columnCount);
  return Array.from({ length: columnCount }, (_, i) => {
    const cell = raw[i] ?? "---";
    const left = cell.startsWith(":");
    const right = cell.endsWith(":");
    if (left && right) return "center";
    if (right) return "right";
    return "left";
  });
}

/**
 * Découpe une réponse du Coach en segments texte / tableau.
 * Un bloc tableau = une ligne d'en-tête contenant des pipes + une ligne
 * séparatrice + des lignes de corps commençant par « | ».
 */
function parseTableSegments(source: string): Segment[] {
  const lines = source.split("\n");
  const segments: Segment[] = [];
  let buffer: string[] = [];

  const flushBuffer = () => {
    if (buffer.length > 0) {
      const text = buffer.join("\n");
      if (text.trim().length > 0) segments.push({ kind: "md", text });
      buffer = [];
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? "";
    const next = lines[i + 1] ?? "";
    const looksLikeHeader = line.includes("|") && line.trim().length > 0;
    if (looksLikeHeader && isTableSeparator(next)) {
      const header = splitTableRow(line);
      const aligns = parseAligns(next, header.length);
      const rows: string[][] = [];
      let j = i + 2;
      while (j < lines.length) {
        const body = lines[j] ?? "";
        if (!body.includes("|")) break;
        rows.push(splitTableRow(body));
        j++;
      }
      if (header.length > 0) {
        flushBuffer();
        segments.push({ kind: "table", header, rows, aligns });
        i = j - 1;
        continue;
      }
    }
    buffer.push(line);
  }
  flushBuffer();
  return segments;
}

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  model?: string;
  fallback?: boolean;
}

interface ChatResponse {
  ok: boolean;
  error?: string;
  content?: string;
  model?: string;
  fallback?: boolean;
}

const QUICK_PROMPTS: Array<{ label: string; message: string }> = [
  {
    label: "Choisir ma spécialisation",
    message: "Entre le développement backend, le data analysis et le DevOps, quelle spécialisation choisir pour maximiser mes chances de stage et d'embauche au Bénin ? Donne 3 critères de décision.",
  },
  {
    label: "Améliorer mon profil StageTrack",
    message: "Quelles compétences techniques ajouter à mon profil étudiant pour viser les stages en fintech à Cotonou ? Propose 5 compétences prioritaires.",
  },
  {
    label: "Préparer mes entretiens",
    message: "Prépare-moi un plan d'entraînement sur 3 jours pour réussir un entretien de stage en développement : questions probables et méthode de réponse.",
  },
  {
    label: "Organiser ma candidature",
    message: "Je veux postuler à 3 offres cette semaine : aide-moi à organiser mes candidatures (ordre, personnalisation, relances) avec un mini-planning.",
  },
];

const WELCOME: ChatMessage = {
  role: "assistant",
  content:
    "Bonjour ! Je suis votre **Coach Carrière IA** StageTrack. Je peux vous aider à :\n\n- **optimiser votre CV** pour une offre précise ;\n- rédiger une **lettre de motivation** personnalisée ;\n- **simuler un entretien** avec évaluation ;\n- rédiger vos **emails de relance** et vos bilans hebdomadaires ;\n- choisir votre **spécialisation** et organiser vos candidatures.\n\nChoisissez une action rapide ou posez votre question.",
};

export function CoachCarriereSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME]);
  const [input, setInput] = useState("");
  const [model, setModel] = useState<string>(AI_MODEL_OPTIONS[0].value);
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, loading]);

  const send = async (message: string) => {
    const trimmed = message.trim();
    if (!trimmed || loading) return;
    const history: ChatMessage[] = messages.length > 14 ? [...messages.slice(-14)] : [...messages];
    setMessages((prev) => [...prev, { role: "user", content: trimmed }]);
    setInput("");
    setLoading(true);
    try {
      const res = await fetch("/api/etudiant/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "chat",
          model,
          message: trimmed,
          history: history
            .filter((m) => m !== WELCOME)
            .map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      const data = (await res.json()) as ChatResponse;
      if (!res.ok || !data.ok) {
        setMessages((prev) => [
          ...prev,
          { role: "assistant", content: data.error ?? "Erreur du service IA. Veuillez réessayer.", fallback: true },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          { role: "assistant", content: data.content ?? "", model: data.model, fallback: data.fallback },
        ]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: "Connexion impossible au service IA. Vérifiez le réseau puis réessayez.", fallback: true },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void send(input);
  };

  const reset = () => setMessages([WELCOME]);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex h-full w-full flex-col gap-0 p-0 sm:max-w-md [&>button]:rounded-lg [&>button]:p-1 [&>button]:text-white [&>button]:opacity-100 [&>button]:hover:bg-white/10 [&>button]:hover:opacity-100 [&>button]:hover:text-white [&>button]:focus-visible:ring-white/60"
      >
        <SheetHeader className="border-b border-slate-200/80 bg-brand px-4 py-4 text-white">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10">
              <IconRobotFace size={22} className="text-gold" />
            </span>
            <div className="min-w-0">
              <SheetTitle className="text-left text-base font-bold text-white">Coach Carrière IA</SheetTitle>
              <SheetDescription className="text-left text-xs text-white/70">
                Propulsé par Groq — gpt-oss &amp; llama
              </SheetDescription>
            </div>
          </div>
          <div className="mt-3 flex items-center gap-2">
            <Select value={model} onValueChange={setModel}>
              {/* Fond blanc + texte encre : contraste net sur l'en-tête bleu marque
                  (le sélecteur « Llama 3.1 8B Instant » reste lisible à 360 px). */}
              <SelectTrigger
                className="h-9 flex-1 min-w-0 border-white/20 bg-white text-xs text-ink data-[placeholder]:text-ink [&>span]:truncate [&>svg]:text-ink/70"
              >
                <SelectValue placeholder="Modèle Groq" />
              </SelectTrigger>
              <SelectContent className="max-w-[calc(100vw-2rem)]">
                {AI_MODEL_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value} className="text-xs">
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              size="icon"
              variant="ghost"
              onClick={reset}
              aria-label="Réinitialiser la conversation"
              className="h-9 w-9 shrink-0 text-white hover:bg-white/15 hover:text-white"
            >
              <IconRefresh size={16} />
            </Button>
          </div>
        </SheetHeader>

        <div ref={scrollRef} className="flex-1 overflow-y-auto px-4">
          <div className="space-y-4 py-4">
            {messages.map((m, i) => (
              <div key={i} className={m.role === "user" ? "flex justify-end" : "flex justify-start"}>
                <div
                  className={
                    m.role === "user"
                      ? "max-w-[85%] rounded-2xl rounded-br-sm bg-brand px-3.5 py-2.5 text-[13px] leading-relaxed text-white shadow-sm"
                      : "max-w-[90%] rounded-2xl rounded-bl-sm border border-slate-200/80 bg-white px-3.5 py-3 text-[13px] leading-relaxed text-body shadow-sm"
                  }
                >
                  <span className="sr-only">{m.role === "user" ? "Vous :" : "Coach :"}</span>
                  {m.role === "assistant" ? (
                    <div className="prose-sm [&_li]:ml-4 [&_li]:list-disc [&_ol]:list-decimal [&_p]:mb-2 [&_p:last-child]:mb-0 [&_strong]:font-semibold [&_strong]:text-ink [&_h3]:mb-1 [&_h3]:text-[13px] [&_h3]:font-bold [&_h3]:text-ink">
                      {/* Tableaux Markdown (GFM) rendus par le parseur interne dans un
                          conteneur scrollable — aucune colonne ne casse le tiroir sur
                          mobile ; <br> HTML normalisés en retours à la ligne. */}
                      {parseTableSegments(m.content).map((seg, segIndex) =>
                        seg.kind === "md" ? (
                          <ReactMarkdown key={segIndex}>{normalizeLlmMarkdown(seg.text)}</ReactMarkdown>
                        ) : (
                          <div
                            key={segIndex}
                            className="my-2 overflow-x-auto rounded-lg border border-slate-200/80"
                          >
                            <table className="w-full min-w-[420px] max-w-none border-collapse text-left text-[12px]">
                              <thead>
                                <tr>
                                  {seg.header.map((cell, ci) => (
                                    <th
                                      key={ci}
                                      style={{ textAlign: seg.aligns[ci] ?? "left" }}
                                      className="whitespace-nowrap border border-slate-200/80 bg-slate-50 px-2 py-1.5 font-semibold text-ink"
                                    >
                                      {cell}
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                {seg.rows.map((row, ri) => (
                                  <tr key={ri} className="even:bg-slate-50/60">
                                    {seg.header.map((_, ci) => (
                                      <td
                                        key={ci}
                                        style={{ textAlign: seg.aligns[ci] ?? "left" }}
                                        className="border border-slate-200/80 px-2 py-1.5 align-top text-body"
                                      >
                                        {row[ci] ?? ""}
                                      </td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        ),
                      )}
                    </div>
                  ) : (
                    <p className="whitespace-pre-wrap">{m.content}</p>
                  )}
                  {m.role === "assistant" && m.model ? (
                    <div className="mt-2 flex items-center gap-1.5 border-t border-slate-100 pt-2">
                      <Badge
                        variant="outline"
                        className={`h-5 px-1.5 text-[12px] font-medium ${
                          m.fallback ? "border-gold/40 bg-gold-50 text-gold-dark" : "border-brand/20 bg-brand-50 text-brand"
                        }`}
                      >
                        {m.fallback ? "Mode dégradé local" : m.model}
                      </Badge>
                    </div>
                  ) : null}
                </div>
              </div>
            ))}
            {loading ? (
              <div className="flex items-center gap-2 text-[13px] text-body">
                <IconLoader2 size={18} className="animate-spin text-brand" />
                Le coach rédige une réponse…
              </div>
            ) : null}
            {messages.length === 1 ? (
              <div className="space-y-2 pt-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Actions rapides</p>
                <div className="grid gap-2">
                  {QUICK_PROMPTS.map((qp) => (
                    <button
                      key={qp.label}
                      type="button"
                      onClick={() => void send(qp.message)}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 text-left text-[13px] font-medium text-ink shadow-sm transition-colors hover:border-brand/40 hover:bg-brand-50"
                    >
                      <span className="flex items-center gap-2">
                        <IconSparkles size={15} className="shrink-0 text-gold" />
                        {qp.label}
                      </span>
                      <IconSend size={14} className="shrink-0 text-slate-300" />
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </div>

        <form onSubmit={onSubmit} className="border-t border-slate-200/80 bg-white p-3">
          <div className="flex items-end gap-2">
            <Textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void send(input);
                }
              }}
              placeholder="Posez une question carrière, CV, entretien…"
              rows={2}
              className="min-h-[44px] flex-1 resize-none text-[13px]"
              aria-label="Message pour le Coach Carrière IA"
            />
            <Button
              type="submit"
              size="icon"
              disabled={loading || input.trim().length === 0}
              className="h-11 w-11 shrink-0 rounded-xl bg-brand hover:bg-brand-dark"
              aria-label="Envoyer le message"
            >
              {loading ? <IconLoader2 size={18} className="animate-spin" /> : <IconSend size={18} />}
            </Button>
          </div>
          <p className="mt-2 flex items-center gap-1 text-[13.5px] text-slate-400">
            <IconUserCircle size={13} />
            Entrée pour envoyer · Maj+Entrée pour un saut de ligne
          </p>
        </form>
      </SheetContent>
    </Sheet>
  );
}
