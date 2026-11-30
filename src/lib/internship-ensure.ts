/**
 * Création IDEMPOTENTE et AUTORÉPARANTE du stage (Intern) d'une candidature
 * acceptée — source de vérité unique partagée par l'Espace Entreprise
 * (conversion guidée + acceptation Kanban) et le Dashboard Étudiant
 * (réparation rétroactive au chargement).
 * ---------------------------------------------------------------------------
 * Garanties produit :
 *  1. Le Intern est TOUJOURS créé avec `status: "ACTIF"` — l'étudiant accède
 *     immédiatement à /etudiant/mon-stage, ses tâches, présences, journaux
 *     et la messagerie tripartite, même si la date de début est future ;
 *  2. Les liens `studentId`, `universityId`, `departmentId` et `academicYear`
 *     sont renseignés depuis l'état ACTUEL du StudentProfile (jamais depuis
 *     des valeurs figées à la candidature) ;
 *  3. Un Intern existant mais mal lié (bug historique) est réparé
 *     silencieusement à la volée ;
 *  4. La Convention associée (tripartite si université rattachée, bipartite
 *     sinon) est créée avec un `verificationCode` unique si absente.
 * Toutes les fonctions sont résilientes : elles n'échouent jamais bruyamment.
 */
import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";

/* ------------------------------ Constantes ------------------------------ */

const MIN_WEEKS = 1;
const MAX_WEEKS = 52;
const DEFAULT_WEEKS = 12;

/* ------------------------------ Utilitaires ------------------------------ */

/**
 * Traduit une durée libre (« 6 mois », « 12 semaines », « 1 an »…) en
 * nombre de semaines, borné entre 1 et 52 (12 par défaut).
 */
export function parseDurationWeeks(duration: string | null | undefined): number {
  const text = (duration ?? "").toLowerCase();
  const months = /(\d+)\s*mois/.exec(text);
  if (months?.[1]) return clampWeeks(Math.round(Number(months[1]) * 4.33));
  const weeks = /(\d+)\s*(semaine|week)/.exec(text);
  if (weeks?.[1]) return clampWeeks(Number(weeks[1]));
  const years = /(\d+)\s*ans?\b/.exec(text);
  if (years?.[1]) return clampWeeks(Number(years[1]) * 52);
  return DEFAULT_WEEKS;
}

function clampWeeks(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_WEEKS;
  return Math.min(MAX_WEEKS, Math.max(MIN_WEEKS, Math.round(value)));
}

/** Checklist d'onboarding standard d'un nouveau stagiaire. */
function onboardingChecklist(): string {
  return [
    "Accès aux locaux et badge",
    "Configuration du poste de travail",
    "Création des accès Git, Figma & VPN",
    "Réunion de cadrage avec le tuteur",
    "Présentation de l'équipe et des outils",
    "Signature de la convention de stage",
    "Plan d'intégration validé avec le tuteur",
  ]
    .map((label, i) => `${i + 1}|${label}|[ ]`)
    .join("\n");
}

/* ------------------------------ Types publics ------------------------------ */

export interface EnsureInternOptions {
  /** Tuteur à assigner (conversion guidée de l'Admin RH). */
  tutorId?: string | null;
  /** Date de début explicite (conversion guidée). Sinon : maintenant. */
  startDate?: Date;
  /** Durée explicite en semaines (conversion guidée). Sinon : déduite de l'offre. */
  totalWeeks?: number;
}

export interface EnsureInternshipResult {
  internId: string;
  /** true si l'enregistrement Intern vient d'être créé. */
  created: boolean;
  /** true si des liens cassés (studentId / université / département / année) ont été réparés. */
  repaired: boolean;
  /** true si une Convention a été créée à l'occasion. */
  conventionCreated: boolean;
}

/* ------------------- Convention (tripartite ou bipartite) ------------------- */

/**
 * Crée la Convention du stage si aucune n'existe encore. Tripartite lorsque
 * le stagiaire est rattaché à une université (circuit à 4 signatures),
 * bipartite sinon. Le `verificationCode` unique alimente le QR Code du PDF.
 * @returns true si une Convention a été créée.
 */
export async function ensureConventionForIntern(internId: string): Promise<boolean> {
  try {
    const intern = await db.intern.findUnique({
      where: { id: internId },
      select: {
        id: true,
        companyId: true,
        name: true,
        university: true,
        position: true,
        universityId: true,
        departmentId: true,
        startDate: true,
        endDate: true,
        conventions: { select: { id: true } },
      },
    });
    if (!intern || intern.conventions.length > 0) return false;

    const count = await db.convention.count();
    const year = new Date().getFullYear();
    await db.convention.create({
      data: {
        companyId: intern.companyId,
        internId: intern.id,
        reference: `CONV-${year}-${String(count + 1).padStart(4, "0")}`,
        studentName: intern.name,
        university: intern.university || "Stage professionnel (bipartite)",
        position: intern.position,
        verificationCode: randomUUID(), // QR Code public /verifier/[code]
        departmentId: intern.departmentId,
        startDate: intern.startDate,
        endDate: intern.endDate,
        status: "EN_ATTENTE",
      },
    });
    return true;
  } catch {
    return false; // jamais bloquant
  }
}

/* ------------------------ Stage idempotent par candidature ------------------------ */

/**
 * Garantit qu'une candidature acceptée possède un stage ACTIF correctement
 * lié au profil étudiant actuel, ainsi que sa Convention. Peut être appelé
 * autant de fois que nécessaire : 2e appel = no-op vérifié.
 * @returns le résultat, ou null si la candidature est introuvable.
 */
export async function ensureInternshipForCandidature(
  candidatureId: string,
  opts: EnsureInternOptions = {},
): Promise<EnsureInternshipResult | null> {
  try {
    const candidature = await db.candidature.findUnique({
      where: { id: candidatureId },
      include: {
        offer: { select: { title: true, academicYear: true, duration: true } },
        // État ACTUEL du profil étudiant (jamais figé à la candidature).
        student: { select: { id: true, universityId: true, departmentId: true } },
        intern: {
          select: {
            id: true,
            studentId: true,
            universityId: true,
            departmentId: true,
            academicYear: true,
            tutorId: true,
            status: true,
          },
        },
      },
    });
    if (!candidature) return null;

    /* 1. Le stage existe déjà : réparation silencieuse des liens manquants. */
    if (candidature.intern) {
      const intern = candidature.intern;
      const patch: {
        studentId?: string;
        universityId?: string | null;
        departmentId?: string | null;
        academicYear?: string;
        status?: string;
        tutorId?: string;
      } = {};
      if (!intern.studentId && candidature.studentId) patch.studentId = candidature.studentId;
      if (!intern.universityId && candidature.student?.universityId) {
        patch.universityId = candidature.student.universityId;
      }
      if (!intern.departmentId && candidature.student?.departmentId) {
        patch.departmentId = candidature.student.departmentId;
      }
      if (!intern.academicYear && candidature.offer?.academicYear) {
        patch.academicYear = candidature.offer.academicYear;
      }
      // Statut inconnu ou incohérent → ACTIF (jamais masqué côté étudiant).
      if (intern.status !== "ACTIF" && intern.status !== "TERMINE") patch.status = "ACTIF";
      if (opts.tutorId && !intern.tutorId) patch.tutorId = opts.tutorId;

      if (Object.keys(patch).length > 0) {
        await db.intern.update({ where: { id: intern.id }, data: patch });
        const conventionCreated = await ensureConventionForIntern(intern.id);
        return { internId: intern.id, created: false, repaired: true, conventionCreated };
      }
      return { internId: intern.id, created: false, repaired: false, conventionCreated: false };
    }

    /* 2. Aucun stage : création immédiate en ACTIF, liens profil actuels. */
    const company = await db.company.findUnique({
      where: { id: candidature.companyId },
      select: { id: true },
    });
    if (!company) return null;

    // Tuteur : explicite (conversion guidée) sinon premier TUTEUR actif de la société.
    let tutorId = opts.tutorId ?? null;
    if (!tutorId) {
      const defaultTutor = await db.teamMember.findFirst({
        where: { companyId: candidature.companyId, role: "TUTEUR", active: true },
        orderBy: { createdAt: "asc" },
        select: { id: true },
      });
      tutorId = defaultTutor?.id ?? null;
    }

    const start = opts.startDate ?? new Date();
    const totalWeeks = clampWeeks(opts.totalWeeks ?? parseDurationWeeks(candidature.offer?.duration));

    const intern = await db.intern.create({
      data: {
        companyId: candidature.companyId,
        candidatureId: candidature.id,
        studentId: candidature.studentId, // lien indispensable aux vues étudiant
        universityId: candidature.student?.universityId ?? null,
        departmentId: candidature.student?.departmentId ?? null,
        name: candidature.studentName,
        matricule: candidature.matricule,
        university: candidature.university,
        email: candidature.email,
        position: candidature.offer?.title ?? "Stagiaire",
        tutorId,
        academicYear: candidature.offer?.academicYear ?? "2026-2027",
        startDate: start,
        endDate: new Date(start.getTime() + totalWeeks * 7 * 86400000),
        totalWeeks,
        status: "ACTIF", // accès immédiat à /etudiant/mon-stage
        onboarding: onboardingChecklist(),
      },
    });

    const conventionCreated = await ensureConventionForIntern(intern.id);
    return { internId: intern.id, created: true, repaired: false, conventionCreated };
  } catch {
    return null; // jamais bloquant pour l'appelant
  }
}

/* ------------------- Réparation rétroactive d'un étudiant ------------------- */

export interface RepairSummary {
  /** Candidatures acceptées examinées. */
  checked: number;
  /** Stages créés à la volée. */
  created: number;
  /** Liens réparés sur des stages existants. */
  repaired: number;
}

/**
 * Réparation rétroactive au chargement des vues étudiant : pour chaque
 * candidature ACCEPTEE de l'étudiant, garantit l'existence du stage ACTIF
 * (création + liens + Convention). Idempotent — aucune écriture si tout est
 * déjà en ordre. Appelée par getStudentAlerts (layout) et les pages
 * /etudiant/mon-stage, /etudiant/dashboard et /etudiant/documents.
 */
export async function repairAcceptedStudentInternships(studentId: string): Promise<RepairSummary> {
  const summary: RepairSummary = { checked: 0, created: 0, repaired: 0 };
  try {
    const accepted = await db.candidature.findMany({
      where: { studentId, status: "ACCEPTEE" },
      select: { id: true },
      take: 20,
    });
    for (const row of accepted) {
      summary.checked += 1;
      const result = await ensureInternshipForCandidature(row.id);
      if (!result) continue;
      if (result.created) summary.created += 1;
      if (result.repaired) summary.repaired += 1;
    }
  } catch {
    // réparation best-effort : jamais bloquante
  }
  return summary;
}
