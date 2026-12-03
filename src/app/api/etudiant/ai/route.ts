/**
 * API IA du Dashboard Étudiant — POST /api/etudiant/ai
 * Modes : chat (Coach Carrière) | cv | lettre | entretien | relance | journal
 * Utilise Groq (openai/gpt-oss-120b / 20b) avec bascule automatique vers les
 * modèles de repli officiels Groq, puis vers un mode dégradé local sans clé.
 */
import { NextResponse } from "next/server";
import Groq from "groq-sdk";
import { z } from "zod";
import { groqChat, type GroqTask } from "@/lib/groq";
import {
  STUDENT_SYSTEM_BASE,
  cvPrompt,
  lettrePrompt,
  entretienSystemPrompt,
  relancePrompt,
  journalPrompt,
  cvFallback,
  lettreFallback,
  relanceFallback,
  journalFallback,
  COACH_FALLBACK_NOTICE,
  ENTRETIEN_STARTER_FALLBACK,
  entretienFeedbackFallback,
  entretienFinalFallback,
  type CvPayload,
  type LettrePayload,
  type RelancePayload,
  type JournalPayload,
} from "@/lib/groq-etudiant";
import { getSessionUser } from "@/lib/session";
import { getSystemConfig } from "@/lib/system-config";
import {
  RATE_LIMITS,
  aiKey,
  hitRateLimit,
} from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const chatSchema = z.object({
  mode: z.literal("chat"),
  model: z.string().min(2).max(80).optional(),
  message: z.string().min(1).max(4000),
  history: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(6000) }))
    .max(24)
    .optional(),
});

const entretienSchema = z.object({
  mode: z.literal("entretien"),
  payload: z.object({
    company: z.string().min(1).max(80),
    position: z.string().min(2).max(120),
    studentSkills: z.array(z.string().max(40)).max(15),
  }),
  message: z.string().max(4000).optional(),
  history: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(6000) }))
    .max(24)
    .optional(),
});

const cvSchema = z.object({
  mode: z.literal("cv"),
  payload: z.object({
    offerTitle: z.string().min(2).max(120),
    company: z.string().min(1).max(80),
    offerSkills: z.string().max(1200),
    studentSkills: z.array(z.string().max(40)).max(15),
    fieldOfStudy: z.string().max(80),
    level: z.string().max(40),
    schoolName: z.string().max(120),
  }),
});

const lettreSchema = z.object({
  mode: z.literal("lettre"),
  payload: z.object({
    company: z.string().min(1).max(80),
    position: z.string().min(2).max(120),
    city: z.string().max(60),
    studentName: z.string().min(2).max(80),
    schoolName: z.string().max(120),
    fieldOfStudy: z.string().max(80),
    level: z.string().max(40),
    skills: z.array(z.string().max(40)).max(15),
    offerMissions: z.string().max(1500),
  }),
});

const relanceSchema = z.object({
  mode: z.literal("relance"),
  payload: z.object({
    company: z.string().min(1).max(80),
    position: z.string().min(2).max(120),
    statusLabel: z.string().min(2).max(40),
    daysSince: z.number().int().min(0).max(365),
    studentName: z.string().min(2).max(80),
  }),
});

const journalSchema = z.object({
  mode: z.literal("journal"),
  payload: z.object({
    week: z.number().int().min(1).max(52),
    totalWeeks: z.number().int().min(1).max(52),
    position: z.string().min(2).max(120),
    rawNotes: z.string().min(5).max(3000),
  }),
});

const preanalyseSchema = z.object({
  mode: z.literal("preanalyse-theme"),
  payload: z.object({
    thesisTitle: z.string().min(3).max(300),
    thesisTopic: z.string().min(10).max(4000),
    thesisPlan: z.string().max(4000).optional(),
    level: z.string().min(2).max(40),
    specialty: z.string().min(2).max(80),
    position: z.string().max(140).optional(),
    companyName: z.string().max(90).optional(),
  }),
});

const trameSchema = z.object({
  mode: z.literal("trame-soutenance"),
  payload: z.object({
    thesisTitle: z.string().min(3).max(300),
    thesisTopic: z.string().min(10).max(4000),
    level: z.string().min(2).max(40),
    specialty: z.string().min(2).max(80),
    position: z.string().max(140).optional(),
    companyName: z.string().max(90).optional(),
    grade: z.number().min(0).max(5).nullable().optional(),
  }),
});

const bodySchema = z.discriminatedUnion("mode", [
  chatSchema,
  entretienSchema,
  cvSchema,
  lettreSchema,
  relanceSchema,
  journalSchema,
  preanalyseSchema,
  trameSchema,
]);

/* --------------------------- Aides de parsing --------------------------- */

const grabBlock = (raw: string, header: string, next?: string): string | null => {
  const lines = raw.split("\n");
  const from = lines.findIndex((l) => l.trim().toUpperCase().startsWith(header));
  if (from === -1) return null;
  const to = next
    ? lines.findIndex((l, i) => i > from && l.trim().toUpperCase().startsWith(next))
    : lines.length;
  return lines
    .slice(from + 1, to === -1 ? lines.length : to)
    .join("\n")
    .trim();
};

const toLines = (text: string): string[] =>
  text
    .split("\n")
    .map((l) => l.replace(/^[-•*\d.)\s]+/, "").trim())
    .filter(Boolean);

const splitEmail = (raw: string): { subject: string; body: string } => {
  const normalized = raw.replace(/\*\*/g, "").trim();
  const objetIdx = normalized.toUpperCase().indexOf("OBJET");
  if (objetIdx === -1) return { subject: "Relance — candidature de stage", body: normalized };
  const afterObjet = normalized.slice(objetIdx);
  const newline = afterObjet.indexOf("\n");
  const subjectRaw = newline === -1 ? afterObjet : afterObjet.slice(0, newline);
  const subject = subjectRaw.replace(/^OBJET\s*[:\-]?\s*/i, "").trim() || "Relance — candidature de stage";
  const body = (newline === -1 ? "" : normalized.slice(objetIdx + newline + 1)).trim();
  return { subject, body: body || normalized };
};

/* -------------------------------- Route -------------------------------- */

export async function POST(req: Request) {
  /* ---- Gouvernance : IA désactivée ou maintenance depuis la console admin ---- */
  const { maintenanceMode, aiEnabled, maintenanceMessage } = await getSystemConfig();
  if (maintenanceMode) {
    return NextResponse.json({ ok: false, error: maintenanceMessage }, { status: 503 });
  }
  if (!aiEnabled) {
    return NextResponse.json(
      { ok: false, error: "Les assistants IA de StageTrack sont temporairement désactivés par l\'administration. Merci de réessayer plus tard." },
      { status: 503 },
    );
  }

  /* ---- Sécurité : session authentifiée obligatoire (401 si anonyme) ---- */
  const sessionUser = await getSessionUser();
  if (!sessionUser) {
    return NextResponse.json(
      { ok: false, error: "Session expirée — reconnectez-vous pour utiliser l'assistant IA." },
      { status: 401 },
    );
  }
  /* ---- Rate limit : 20 requêtes IA / minute / utilisateur ---- */
  const rate = hitRateLimit(aiKey(sessionUser.id), RATE_LIMITS.AI.limit, RATE_LIMITS.AI.windowMs);
  if (!rate.allowed) {
    return NextResponse.json(
      { ok: false, error: `Trop de requêtes IA — réessayez dans ${rate.retryAfterSec} secondes.` },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } },
    );
  }

  let parsed: z.infer<typeof bodySchema>;
  try {
    parsed = bodySchema.parse(await req.json());
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: error instanceof z.ZodError ? error.issues[0]?.message ?? "Requête invalide" : "Requête invalide",
      },
      { status: 400 },
    );
  }

  const { mode } = parsed;

  /* ------- Mode dégradé local (sans clé Groq ou en cas d'erreur) ------- */
  const buildFallback = (): Record<string, unknown> => {
    switch (mode) {
      case "cv": {
        const fb = cvFallback(parsed.payload);
        return { missing: fb.missing, resume: fb.resume, reco: fb.reco };
      }
      case "lettre":
        return { letter: lettreFallback(parsed.payload) };
      case "relance": {
        const email = relanceFallback(parsed.payload);
        return { ...splitEmail(email), email };
      }
      case "journal":
        return { report: journalFallback(parsed.payload) };
      case "entretien": {
        const history = parsed.history ?? [];
        const message = parsed.message ?? "";
        if (history.length === 0 && !message) return { content: ENTRETIEN_STARTER_FALLBACK };
        if (/termin/i.test(message)) return { content: entretienFinalFallback() };
        const userTurns = history.filter((h) => h.role === "user").length + (message ? 1 : 0);
        return { content: entretienFeedbackFallback(message, userTurns) };
      }
      case "preanalyse-theme":
        return { ...preanalyseFallback(parsed.payload) };
      case "trame-soutenance":
        return { outline: trameFallback(parsed.payload) };
      case "chat":
      default:
        return { content: COACH_FALLBACK_NOTICE };
    }
  };
  if (!process.env.GROQ_API_KEY) {
    return NextResponse.json({ ok: true, fallback: true, model: "Mode dégradé local", ...buildFallback() });
  }

  try {
    if (parsed.mode === "chat") {
      const messages: Groq.Chat.ChatCompletionMessageParam[] = [
        {
          role: "system",
          content: `${STUDENT_SYSTEM_BASE} Vous dialoguez en direct avec un étudiant béninois qui prépare son stage. Réponses conversationnelles de moins de 250 mots.`,
        },
        ...(parsed.history ?? []).map((h) => ({ role: h.role, content: h.content })),
        { role: "user", content: parsed.message },
      ];
      const task: GroqTask = parsed.model === "openai/gpt-oss-20b" ? "fast" : "complex";
      const { content, model } = await groqChat(task, messages, { space: "STUDENT", feature: "Coach Carrière" });
      return NextResponse.json({ ok: true, content, model });
    }

    if (parsed.mode === "entretien") {
      const messages: Groq.Chat.ChatCompletionMessageParam[] = [
        { role: "system", content: entretienSystemPrompt(parsed.payload) },
        ...(parsed.history ?? []).map((h) => ({ role: h.role, content: h.content })),
        ...(parsed.message ? [{ role: "user" as const, content: parsed.message }] : []),
      ];
      const { content, model } = await groqChat("complex", messages, { space: "STUDENT", feature: "Simulation d'entretien" });
      return NextResponse.json({ ok: true, content, model });
    }

    if (parsed.mode === "cv") {
      const fb = cvFallback(parsed.payload);
      const { content, model } = await groqChat("complex", [
        { role: "system", content: `${STUDENT_SYSTEM_BASE} Vous optimisez des CV étudiants pour des offres de stage précises.` },
        { role: "user", content: cvPrompt(parsed.payload) },
      ], { space: "STUDENT", feature: "Optimisation de CV" });
      const missing = toLines(grabBlock(content, "MANQUANT:", "RESUME:") ?? "");
      const resume = grabBlock(content, "RESUME:", "RECO:") ?? content.slice(0, 600);
      const reco = toLines(grabBlock(content, "RECO:") ?? "");
      if (missing.length === 0 || reco.length === 0) throw new Error("Format IA inattendu");
      return NextResponse.json({
        ok: true, model,
        missing: missing.length > 0 ? missing : fb.missing,
        resume,
        reco: reco.length > 0 ? reco : fb.reco,
        raw: content,
      });
    }

    if (parsed.mode === "lettre") {
      const { content, model } = await groqChat("complex", [
        { role: "system", content: `${STUDENT_SYSTEM_BASE} Vous rédigez des lettres de motivation personnalisées pour des stages.` },
        { role: "user", content: lettrePrompt(parsed.payload) },
      ], { space: "STUDENT", feature: "Lettre de motivation" });
      return NextResponse.json({ ok: true, model, letter: content.trim() });
    }

    if (parsed.mode === "relance") {
      const { content, model } = await groqChat("fast", [
        { role: "system", content: `${STUDENT_SYSTEM_BASE} Vous rédigez des emails de relance de candidature courts et professionnels.` },
        { role: "user", content: relancePrompt(parsed.payload) },
      ], { space: "STUDENT", feature: "Relance de candidature" });
      const emailParts = splitEmail(content);
      return NextResponse.json({
        ok: true, model,
        subject: emailParts.subject,
        body: emailParts.body,
        email: content.trim(),
      });
    }

  if (parsed.mode === "preanalyse-theme") {
    const payload = {
      ...parsed.payload,
      thesisPlan: parsed.payload.thesisPlan ?? "",
      position: parsed.payload.position ?? "Stagiaire",
      companyName: parsed.payload.companyName ?? "Entreprise d'accueil",
    };
    const fb = preanalyseFallback(payload);
    const { content, model } = await groqChat("complex", [
      { role: "system", content: `${STUDENT_SYSTEM_BASE} Vous êtes un enseignant-chercheur : vous évaluez la clarté des sujets de mémoire et proposez des plans structurés adaptés au cycle (Licence = rapport de stage, Master = mémoire de fin de cycle).` },
      { role: "user", content: preanalysePrompt(payload) },
    ], { space: "STUDENT", feature: "Pré-analyse de thème" });
    const evaluation = grabBlock(content, "EVALUATION:", "QUESTIONS:") ?? fb.evaluation;
    const questions = toLines(grabBlock(content, "QUESTIONS:", "PLAN:") ?? "");
    const plan = grabBlock(content, "PLAN:") ?? "";
    if (!evaluation || questions.length === 0 || plan.length < 40) throw new Error("Format IA inattendu");
    return NextResponse.json({
      ok: true,
      model,
      evaluation,
      questions: questions.length > 0 ? questions : fb.questions,
      plan,
    });
  }

  if (parsed.mode === "trame-soutenance") {
    const tramePayload = {
      ...parsed.payload,
      position: parsed.payload.position ?? "Stagiaire",
      companyName: parsed.payload.companyName ?? "Entreprise d'accueil",
      grade: parsed.payload.grade ?? null,
    };
    const trame = await groqChat("complex", [
      { role: "system", content: `${STUDENT_SYSTEM_BASE} Vous préparez des étudiants béninois à leur soutenance de mémoire devant un jury universitaire : plan détaillé diapositive par diapositive pour une présentation de 15 minutes.` },
      { role: "user", content: tramePrompt(tramePayload) },
    ], { space: "STUDENT", feature: "Trame de soutenance" });
    if (trame.content.length < 200) throw new Error("Trame IA trop courte");
    return NextResponse.json({ ok: true, model: trame.model, outline: trame.content.trim() });
  }

  // parsed.mode === "journal"
  const { content, model } = await groqChat("fast", [
    { role: "system", content: `${STUDENT_SYSTEM_BASE} Vous structurez des bilans hebdomadaires de stage.` },
    { role: "user", content: journalPrompt(parsed.payload) },
  ], { space: "STUDENT", feature: "Bilan hebdomadaire" });
  return NextResponse.json({ ok: true, model, report: content.trim() });
  } catch (error) {
    console.error("Groq API error (etudiant):", error instanceof Error ? error.message : error);
    return NextResponse.json({
      ok: true,
      fallback: true,
      model: "Mode dégradé local (Groq indisponible)",
      ...buildFallback(),
    });
  }
}

/* ---------------------- Prompts & fallbacks académiques ---------------------- */

interface PreanalysePayload {
  thesisTitle: string;
  thesisTopic: string;
  thesisPlan?: string;
  level: string;
  specialty: string;
  position?: string;
  companyName?: string;
}

function preanalysePrompt(p: PreanalysePayload): string {
  const plan = p.thesisPlan ?? "";
  const position = p.position ?? "Stagiaire";
  const companyName = p.companyName ?? "Entreprise d'accueil";
  const cycle = /master|m2/i.test(p.level)
    ? "mémoire de fin de cycle Master (ancrage scientifique, méthodologie approfondie)"
    : "rapport de stage de Licence (ancrage professionnel, description de l'entreprise et des réalisations)";
  return [
    `Évalue la clarté du sujet de ${cycle} suivant :`,
    `Intitulé : « ${p.thesisTitle} »`,
    `Problématique & objectifs décrits par l'étudiant : ${p.thesisTopic}`,
    plan ? `Plan provisoire proposé :\n${plan}` : "Aucun plan provisoire proposé.",
    `Spécialité : ${p.specialty}. Niveau : ${p.level}. Stage chez ${companyName} (${position}).`,
    "",
    "Réponds EXCLUSIVEMENT au format suivant :",
    "EVALUATION:",
    "<1 paragraphe : la problématique est-elle claire, pertinente, vérifiable ? Que faut-il préciser ?>",
    "QUESTIONS:",
    "<3 questions de recherche précises, une par ligne, chacune précédée de « - »>",
    "PLAN:",
    "<plan structuré adapté au cycle (chapitres + sections principales), une ligne par entrée, précédées de « - »>",
  ].join("\n");
}

function preanalyseFallback(p: PreanalysePayload): { evaluation: string; questions: string[]; plan: string } {
  const isMaster = /master|m2/i.test(p.level);
  const companyName = p.companyName ?? "l'entreprise d'accueil";
  return {
    evaluation:
      `Votre intitulé « ${p.thesisTitle} » est cohérent avec votre spécialité (${p.specialty}) et votre niveau (${p.level}). ` +
      "Pour renforcer la clarté : (1) formulez la problématique en une question unique ; " +
      "(2) précisez le périmètre (entreprise, période, données disponibles chez " + companyName + ") ; " +
      "(3) annoncez la méthodologie (enquête, entretiens, analyse de données) et les résultats attendus.",
    questions: [
      `- Quelle est l'ampleur réelle du problème étudié chez ${companyName} (chiffres, fréquence, impact) ?`,
      "- Quels facteurs expliquent ce problème et lesquels pouvez-vous vérifier avec les données accessibles ?",
      isMaster
        ? "- Quelles solutions proposez-vous et comment mesurer scientifiquement leur efficacité ?"
        : "- Quelles recommandations opérationnelles pouvez-vous formuler à partir de vos observations ?",
    ],
    plan: isMaster
      ? [
          "- Introduction générale (contexte, problématique, objectifs)",
          "- Chapitre 1 : Cadre conceptuel et revue de littérature",
          "- Chapitre 2 : Méthodologie de recherche et présentation du terrain",
          "- Chapitre 3 : Présentation et analyse des résultats",
          "- Chapitre 4 : Discussion, recommandations et limites",
          "- Conclusion générale et bibliographie",
        ].join("\n")
      : [
          "- Introduction (contexte du stage, problématique, objectifs)",
          "- Chapitre 1 : Présentation de l'entreprise d'accueil et du service",
          "- Chapitre 2 : Missions effectuées et méthodologie de travail",
          "- Chapitre 3 : Résultats obtenus, difficultés et solutions",
          "- Conclusion : acquis du stage et recommandations",
        ].join("\n"),
  };
}

interface TramePayload {
  thesisTitle: string;
  thesisTopic: string;
  level: string;
  specialty: string;
  position?: string;
  companyName?: string;
  grade?: number | null;
}

function tramePrompt(p: TramePayload): string {
  const position = p.position ?? "Stagiaire";
  const companyName = p.companyName ?? "Entreprise d'accueil";
  return [
    "Prépare la trame détaillée d'une soutenance de 15 minutes devant un jury universitaire béninois.",
    `Mémoire : « ${p.thesisTitle} »`,
    `Problématique & contenu : ${p.thesisTopic}`,
    `Niveau : ${p.level} — ${p.specialty}. Stage chez ${companyName} (${position}).`,
    p.grade ? `Appréciation de l'entreprise : ${p.grade.toFixed(1)}/5.` : "",
    "",
    "Produis un plan Markdown structuré diapositive par diapositive (12 à 14 diapositives max) :",
    "- pour chaque diapositive : « Diapositive N — Titre (durée) » puis 2-3 puces de contenu ;",
    "- répartition conseillée : contexte & problématique (3 min), méthodologie (3 min), résultats (5 min),",
    "  discussion & recommandations (3 min), conclusion (1 min) ;",
    "- termine par une section « Questions probables du jury » avec 4 questions et des conseils de réponse.",
  ].filter(Boolean).join("\n");
}

function trameFallback(p: TramePayload): string {
  const isMaster = /master|m2/i.test(p.level);
  const companyName = p.companyName ?? "l'entreprise d'accueil";
  return [
    `# Trame de soutenance (15 min) — « ${p.thesisTitle} »`,
    "",
    "## Diapositive 1 — Page de garde (30 s)",
    `- Intitulé du mémoire, votre nom, ${p.level} ${p.specialty}, ${companyName}, jury et date.`,
    "## Diapositive 2 — Plan de l'exposé (30 s)",
    "- Annoncez les 4 parties : contexte, méthodologie, résultats, recommandations.",
    "## Diapositives 3-5 — Contexte & problématique (3 min)",
    `- Présentez ${companyName} et votre service d'accueil.`,
    `- Formulez UNE question de recherche centrale issue de : ${p.thesisTopic.slice(0, 200)}…`,
    "- Justifiez l'intérêt scientifique et opérationnel du sujet.",
    "## Diapositives 6-8 — Méthodologie (3 min)",
    isMaster
      ? "- Cadre théorique, échantillon, instruments de collecte, méthode d'analyse des données."
      : "- Présentation des missions réalisées et des outils utilisés.",
    "## Diapositives 9-11 — Résultats (5 min)",
    "- 3 résultats majeurs maximum, chacun illustré par un chiffre ou un visuel.",
    "- Reliez chaque résultat à la question de recherche.",
    "## Diapositives 12-13 — Discussion & recommandations (3 min)",
    "- Limites du travail (données, temps, périmètre).",
    isMaster
      ? "- 2-3 recommandations scientifiques et managériales."
      : "- 2-3 recommandations opérationnelles pour l'entreprise.",
    "## Diapositive 14 — Conclusion (1 min)",
    "- Répondez en une phrase à la problématique et remerciez le jury.",
    "",
    "## Questions probables du jury",
    "1. « Pourquoi ce terrain et pas un autre ? » — citez l'accès aux données et la pertinence locale.",
    "2. « Quelle est la fiabilité de vos données ? » — évoquez la taille de l'échantillon et la triangulation.",
    "3. « Quelles sont les limites de votre travail ? » — assumez-les et montrez les pistes d'amélioration.",
    "4. « Que recommandez-vous concrètement ? » — une recommandation par résultat majeur.",
  ].join("\n");
}
