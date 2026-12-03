/**
 * Offres externes StageTrack — agrégation Remotive & Arbeitnow.
 * --------------------------------------------------------------
 * Complète les offres publiées par les entreprises partenaires avec des
 * opportunités publiques (« Offre externe ») issues de deux API ouvertes :
 *   - Remotive   : https://remotive.com/api/remote-jobs  (télétravail mondial) ;
 *   - Arbeitnow  : https://www.arbeitnow.com/api/job-board-api (Europe).
 *
 * Chaque offre est normalisée au format `OfferCardItem` de l'espace étudiant
 * et reçoit le même score de compatibilité IA que les offres internes.
 * Robustesse : timeouts courts, dégradation silencieuse (liste vide) si une
 * API est indisponible — la page d'offres ne casse jamais à cause du réseau.
 */
import { compatScore } from "@/lib/etudiant-format";
import { getSystemConfig } from "@/lib/system-config";

/** Shape d'une carte d'offre (identique à `OfferCardItem`). */
export interface ExternalOfferCardItem {
  id: string;
  title: string;
  sector: string;
  city: string;
  duration: string;
  workMode: string; // SUR_SITE | HYBRIDE | TELETRAVAIL
  contractType: string; // STAGE_ACADEMIQUE | PRE_EMBAUCHE
  gratification: string | null;
  description: string;
  missions: string[];
  skills: string[];
  company: { name: string; city: string; website: string | null };
  score: number;
  applied: boolean;
  postedISO: string;
  /** Offre agrégée d'une source externe (postulez sur le site d'origine). */
  external: true;
  url: string;
}

interface StudentForScoring {
  skills: string[];
  fieldOfStudy: string;
}

/** Délai maximal par source (ms) — au-delà, la source est ignorée. */
const FETCH_TIMEOUT_MS = 6000;
/** Volume maximum par source. */
const MAX_PER_SOURCE = 12;

/** Supprime les balises HTML et compacte les espaces d'une description. */
function stripHtml(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|li|div|h[1-6])>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, 1600);
}

/** Extrait des compétences plausibles d'un texte libre (tags, description). */
function extractSkills(tags: string[], description: string): string[] {
  const KNOWN = [
    "JavaScript", "TypeScript", "Python", "Java", "PHP", "SQL", "React", "Next.js", "Node.js",
    "Laravel", "Django", "Flutter", "Vue.js", "Angular", "Docker", "Kubernetes", "AWS", "Git",
    "Figma", "Excel", "Comptabilité", "Marketing", "Communication", "WordPress", "Data",
    "Power BI", "Salesforce", "SEO", "CSS", "HTML", "NoSQL", "MongoDB", "PostgreSQL", "MySQL",
  ];
  const found = new Set<string>();
  for (const tag of tags) {
    const clean = tag.trim();
    if (!clean || clean.length > 24) continue;
    const match = KNOWN.find((k) => k.toLowerCase() === clean.toLowerCase());
    if (match) found.add(match);
  }
  const haystack = description.toLowerCase();
  for (const skill of KNOWN) {
    if (found.size >= 8) break;
    if (haystack.includes(skill.toLowerCase())) found.add(skill);
  }
  return [...found].slice(0, 8);
}

/** Mappe un type d'emploi externe sur le mode de travail StageTrack. */
function workModeOf(remote: boolean): string {
  return remote ? "TELETRAVAIL" : "SUR_SITE";
}

/** Date ISO à partir d'une valeur unix (secondes) ou d'une chaîne. */
function isoOf(value: string | number | undefined): string {
  if (!value) return new Date().toISOString();
  const date = typeof value === "number" ? new Date(value * 1000) : new Date(value);
  return Number.isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString();
}

/** Normalise un id externe en identifiant stable préfixé. */
function externalId(prefix: string, raw: string | number): string {
  return `ext-${prefix}-${String(raw).replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40)}`;
}

interface RemotiveJob {
  id: number;
  url: string;
  title: string;
  company_name: string;
  category: string;
  job_type: string | null;
  candidate_required_location: string | null;
  description: string;
  publication_date: string;
}

interface ArbeitnowJob {
  slug: string;
  company_name: string;
  title: string;
  description: string;
  remote: boolean;
  url: string;
  tags: string[];
  job_types: string[];
  location: string | null;
  created_at: number;
}

/** Requête JSON avec timeout — renvoie null en cas d'échec. */
async function fetchJson<T>(url: string): Promise<T | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: "application/json", "User-Agent": "StageTrack/1.0 (plateforme stages Bénin)" },
      next: { revalidate: 3600 },
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

/** Sources Remotive — postes en télétravail, catégorisés. */
async function fetchRemotive(student: StudentForScoring): Promise<ExternalOfferCardItem[]> {
  const payload = await fetchJson<{ jobs: RemotiveJob[] }>(
    `https://remotive.com/api/remote-jobs?limit=${MAX_PER_SOURCE}`,
  );
  if (!payload?.jobs?.length) return [];
  return payload.jobs.slice(0, MAX_PER_SOURCE).map((job) => {
    const description = stripHtml(job.description);
    const skills = extractSkills(job.category ? [job.category] : [], description);
    const score = compatScore(
      student.skills,
      student.fieldOfStudy,
      { skills: skills.join("\n"), sector: job.category ?? "", city: "Télétravail", workMode: "TELETRAVAIL" },
    );
    return {
      id: externalId("remotive", job.id),
      title: job.title.slice(0, 120),
      sector: job.category || "Digital",
      city: job.candidate_required_location?.slice(0, 60) || "Télétravail",
      duration: "À négocier",
      workMode: "TELETRAVAIL",
      contractType: "STAGE_ACADEMIQUE",
      gratification: null,
      description: description || "Opportunité à distance publiée sur Remotive.",
      missions: [],
      skills,
      company: { name: job.company_name.slice(0, 60), city: "Télétravail", website: null },
      score: Math.round(score),
      applied: false,
      postedISO: isoOf(job.publication_date),
      external: true,
      url: job.url,
    };
  });
}

/** Sources Arbeitnow — job board européen ouvert. */
async function fetchArbeitnow(student: StudentForScoring): Promise<ExternalOfferCardItem[]> {
  const payload = await fetchJson<{ data: ArbeitnowJob[] }>("https://www.arbeitnow.com/api/job-board-api");
  if (!payload?.data?.length) return [];
  return payload.data.slice(0, MAX_PER_SOURCE).map((job) => {
    const description = stripHtml(job.description);
    const skills = extractSkills(job.tags ?? [], description);
    const score = compatScore(
      student.skills,
      student.fieldOfStudy,
      { skills: skills.join("\n"), sector: job.job_types?.[0] ?? "", city: job.location ?? "Europe", workMode: workModeOf(job.remote) },
    );
    return {
      id: externalId("arbeitnow", job.slug),
      title: job.title.slice(0, 120),
      sector: (job.job_types?.[0] ?? "Généraliste").replaceAll("_", " "),
      city: job.location?.slice(0, 60) || "Europe",
      duration: "À négocier",
      workMode: workModeOf(job.remote),
      contractType: "STAGE_ACADEMIQUE",
      gratification: null,
      description: description || "Opportunité publiée sur le job board Arbeitnow.",
      missions: [],
      skills,
      company: { name: (job.company_name || "Entreprise internationale").slice(0, 60), city: job.location ?? "Europe", website: job.url },
      score: Math.round(score),
      applied: false,
      postedISO: isoOf(job.created_at),
      external: true,
      url: job.url,
    };
  });
}

/**
 * Agrège les offres externes (Remotive + Arbeitnow) et les trie par score
 * de compatibilité décroissant. Ne lève jamais : renvoie [] si les deux
 * sources sont indisponibles. La source est également DÉSACTIVÉE ([]) tant
 * que la console admin (stagetrack-admin) garde externalOffersEnabled = false,
 * ainsi que pendant une maintenance.
 */
export async function fetchExternalOffers(student: StudentForScoring): Promise<ExternalOfferCardItem[]> {
  const { externalOffersEnabled, maintenanceMode } = await getSystemConfig();
  if (!externalOffersEnabled || maintenanceMode) return [];
  const [remotive, arbeitnow] = await Promise.all([
    fetchRemotive(student).catch(() => [] as ExternalOfferCardItem[]),
    fetchArbeitnow(student).catch(() => [] as ExternalOfferCardItem[]),
  ]);
  return [...remotive, ...arbeitnow].sort((a, b) => b.score - a.score);
}
