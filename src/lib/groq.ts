/**
 * Client IA Groq pour le Dashboard Entreprise StageTrack.
 * -------------------------------------------------------
 * - Modèles de production Groq uniquement (openai/gpt-oss-120b, openai/gpt-oss-20b)
 *   avec fallback officiel Groq (llama-3.3-70b-versatile / llama-3.1-8b-instant).
 * - Fallback « secure mode » : si GROQ_API_KEY est absente ou en erreur,
 *   chaque tâche retourne un contenu de repli déterministe en français
 *   (l'application ne casse jamais, l'UI l'indique clairement).
 */
import Groq from "groq-sdk";
import { db } from "@/lib/db";

export const GROQ_MODELS = {
  complex: { primary: "openai/gpt-oss-120b", fallback: "llama-3.3-70b-versatile" },
  fast: { primary: "openai/gpt-oss-20b", fallback: "llama-3.1-8b-instant" },
} as const;

export type GroqTask = "complex" | "fast";

/** Contexte de traçabilité budgétaire d'un appel IA (journal AiUsageLog partagé avec la console admin). */
export interface GroqUsageMeta {
  /** Espace émetteur : STUDENT | COMPANY | UNIVERSITY | ADMIN */
  space: string;
  /** Fonction métier : ex. "Coach Carrière", "Génération d'offre", "Analyse de candidature" */
  feature: string;
}

export const hasGroqKey = (): boolean => Boolean(process.env.GROQ_API_KEY);

const SYSTEM_BASE = [
  "Tu es l'Assistant IA RH & Tuteur de StageTrack, la plateforme 100 % gratuite de gestion des stages au Bénin.",
  "Tu travailles pour l'entreprise KKiaPay (fintech, Cotonou). Tu connais le contexte des stages académiques",
  "(conventions tripartites étudiant–entreprise–université, gratification, tuteurs, UAC / IFRI / ENEAM / EPAC).",
  "Réponds toujours en français, de façon professionnelle, structurée et actionnable. Utilise du Markdown léger",
  "(titres courts, listes, gras). Ne réponds jamais hors du sujet RH / stages.",
].join(" ");

/** Plafond anti-abus : aucun message individuel ne dépasse 4 000 caractères. */
export const MAX_PROMPT_CHARS = 4000;
/** Plafond global de la conversation envoyée à Groq (24 000 caractères). */
const MAX_TOTAL_PROMPT_CHARS = 24_000;

/**
 * Tronque les messages envoyés à Groq (max 4 000 caractères par message,
 * 24 000 au total) pour éviter tout abus de quota API. Le système est
 * préservé en priorité, puis les messages les plus récents.
 */
export function truncateMessages(
  messages: Groq.Chat.ChatCompletionMessageParam[],
): Groq.Chat.ChatCompletionMessageParam[] {
  const truncated = messages.map((message) => {
    const content = typeof message.content === "string" ? message.content : "";
    if (content.length <= MAX_PROMPT_CHARS) return message;
    return { ...message, content: content.slice(0, MAX_PROMPT_CHARS) } as typeof message;
  });
  let total = truncated.reduce(
    (sum, m) => sum + (typeof m.content === "string" ? m.content.length : 0),
    0,
  );
  if (total <= MAX_TOTAL_PROMPT_CHARS) return truncated;
  // Retire les plus anciens messages non-système jusqu'à repasser sous le plafond.
  const kept: Groq.Chat.ChatCompletionMessageParam[] = [];
  for (let i = truncated.length - 1; i >= 0; i -= 1) {
    const message = truncated[i]!;
    const isSystem = message.role === "system";
    const size = typeof message.content === "string" ? message.content.length : 0;
    if (!isSystem && total - size >= MAX_TOTAL_PROMPT_CHARS - MAX_PROMPT_CHARS) {
      total -= size;
      continue;
    }
    kept.unshift(message);
  }
  return kept;
}

async function chatWithModel(
  model: string,
  messages: Groq.Chat.ChatCompletionMessageParam[],
): Promise<string> {
  const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
  const completion = await groq.chat.completions.create({
    model,
    messages: truncateMessages(messages),
    temperature: 0.6,
    max_tokens: 1600,
  });
  const content = completion.choices[0]?.message?.content?.trim();
  if (!content) throw new Error("Réponse Groq vide");
  return content;
}

/**
 * Journalise chaque appel Groq (succès OU échec) dans AiUsageLog — table
 * partagée avec la console d'administration stagetrack-admin pour le suivi
 * budgétaire. Enregistrement non bloquant : toute erreur est silencieusement
 * ignorée afin de ne jamais faire échouer la requête utilisateur pour un
 * problème de journalisation.
 */
async function logAiUsage(
  meta: GroqUsageMeta | undefined,
  model: string,
  messages: Groq.Chat.ChatCompletionMessageParam[],
  success: boolean,
  tokensEstimate: number,
): Promise<void> {
  if (!meta) return;
  try {
    await db.aiUsageLog.create({
      data: {
        space: meta.space,
        feature: meta.feature,
        model,
        tokensEstimate: Math.max(0, Math.round(tokensEstimate)),
        success,
      },
    });
  } catch {
    // Journalisation silencieuse : jamais bloquante.
  }
}

/** Estimation simple du nombre de tokens (≈ 4 caractères / token). */
function estimateTokens(messages: Groq.Chat.ChatCompletionMessageParam[]): number {
  const chars = messages.reduce(
    (sum, m) => sum + (typeof m.content === "string" ? m.content.length : 0),
    0,
  );
  return Math.ceil(chars / 4);
}

/** Appel Groq avec bascule automatique vers le modèle de repli en cas d'erreur.
 *  Chaque tentative (primaire puis repli) est journalisée dans AiUsageLog
 *  lorsque le paramètre `meta` est fourni par la route appelante. */
export async function groqChat(
  task: GroqTask,
  messages: Groq.Chat.ChatCompletionMessageParam[],
  meta?: GroqUsageMeta,
): Promise<{ content: string; model: string }> {
  const models = GROQ_MODELS[task];
  const order = [models.primary, models.fallback];
  let lastError: unknown = null;
  for (const model of order) {
    try {
      const content = await chatWithModel(model, messages);
      await logAiUsage(meta, model, messages, true, estimateTokens(messages));
      return { content, model };
    } catch (error) {
      lastError = error;
      await logAiUsage(meta, model, messages, false, estimateTokens(messages));
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Erreur Groq inconnue");
}

export const buildSystemMessage = (extra?: string): string =>
  extra ? `${SYSTEM_BASE} Contexte additionnel : ${extra}` : SYSTEM_BASE;

/* ------------------------------------------------------------------ */
/* Prompts métier (une fonction par mode de génération)                 */
/* ------------------------------------------------------------------ */

export function offerPrompt(payload: { title: string; sector?: string; city?: string; duration?: string }) {
  return [
    `Rédige une fiche d'offre de stage complète pour le poste : « ${payload.title} ».`,
    payload.sector ? `Secteur : ${payload.sector}.` : "",
    payload.city ? `Ville : ${payload.city} (Bénin).` : "",
    payload.duration ? `Durée : ${payload.duration}.` : "",
    "",
    "Réponds EXCLUSIVEMENT au format suivant, sans commentaire d'introduction :",
    "DESCRIPTION:",
    "<2 à 3 phrases d'accroche motivante et réaliste>",
    "MISSIONS:",
    "<4 à 5 missions concrètes, une par ligne, chacune précédée de « - »>",
    "COMPETENCES:",
    "<5 à 7 compétences / outils requis, une par ligne, chacune précédée de « - »>",
  ]
    .filter(Boolean)
    .join("\n");
}

export function missionsPrompt(payload: {
  internName: string;
  position: string;
  currentWeek: number;
  totalWeeks: number;
}) {
  return [
    `Tu es tuteur de stage. Génère 4 tâches hebdomadaires concrètes pour ${payload.internName}`,
    `(poste : ${payload.position}), actuellement en semaine ${payload.currentWeek} sur ${payload.totalWeeks} du stage.`,
    "Les tâches doivent être adaptées au poste, progressives et vérifiables.",
    "",
    "Réponds EXCLUSIVEMENT au format suivant :",
    "TITRE:",
    "<titre court de la tâche>",
    "TACHE:",
    "<1 phrase de description>",
    "(répète le bloc 4 fois, sans autre commentaire)",
  ].join("\n");
}

export function candidatePrompt(payload: {
  studentName: string;
  position: string;
  university: string;
  matricule: string;
  cvSummary: string;
  coverLetter?: string | null;
}) {
  return [
    `Analyse la candidature de ${payload.studentName} (${payload.university}, matricule ${payload.matricule})`,
    `pour le poste de stage : « ${payload.position} ».`,
    `Résumé du CV : ${payload.cvSummary}`,
    payload.coverLetter ? `Lettre de motivation : ${payload.coverLetter}` : "",
    "",
    "Réponds EXCLUSIVEMENT au format suivant :",
    "SCORE:",
    "<score de compatibilité de 0 à 100, entier seul>",
    "POINTS_FORTS:",
    "<3 à 4 points forts, une par ligne, précédés de « - »>",
    "QUESTIONS:",
    "<3 questions d'entretien ciblées, une par ligne, précédées de « - »>",
  ]
    .filter(Boolean)
    .join("\n");
}

export function appreciationPrompt(payload: {
  internName: string;
  position: string;
  university: string;
  technique: number;
  ponctualite: number;
  autonomie: number;
  espritEquipe: number;
}) {
  return [
    `Rédige l'appréciation officielle de fin de stage du tuteur pour ${payload.internName}`,
    `(${payload.university}, poste : ${payload.position}). Notes sur 5 :`,
    `Compétences techniques : ${payload.technique}/5, Ponctualité : ${payload.ponctualite}/5,`,
    `Autonomie : ${payload.autonomie}/5, Esprit d'équipe : ${payload.espritEquipe}/5.`,
    "",
    "Rédige 4 à 6 phrases en français professionnel (ton positif mais sincère, adapté au niveau des notes),",
    "sans titre ni formatage Markdown : uniquement le paragraphe d'appréciation.",
  ].join("\n");
}
