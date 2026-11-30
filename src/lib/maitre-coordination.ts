/**
 * Requêtes partagées de coordination pédagogique — Espace Maître de Mémoire.
 * ---------------------------------------------------------------------------
 * Alimente les fonctionnalités « Pilier 2 » côté encadreur : notes de service
 * épinglées (DepartmentAnnouncement), concertation pédagogique privée
 * (InternalPedagogicalNote), co-validation du cahier des charges, bilan
 * mi-parcours, grille du Rapporteur et archives historiques par promotion.
 *
 * Toutes les données renvoyées sont STRICTEMENT sérialisables (aucun Date ni
 * composant) : elles traversent la frontière Server → Client telles quelles.
 */
import { db } from "@/lib/db";
import { countdownLabel, mentionForGrade } from "@/lib/academic-year";
import { ANNOUNCEMENT_AUDIENCE_LABELS } from "@/lib/coordination";
import type { EtablissementContext } from "@/lib/etablissement-data";

/* ============================ Libellés partagés ============================ */

/** Libellés FR du circuit officiel du mémoire (Intern.thesisStatus). */
export const THESIS_STATUS_LABELS: Record<string, string> = {
  A_VALIDER: "Thème à valider",
  TOPIC_APPROVED: "Thème validé",
  REVISION_REQUESTED: "Corrections demandées",
  READY_TO_DEFEND: "Bon à Soutenir délivré",
};

/** Libellé FR sûr pour un statut de mémoire inconnu. */
export function thesisStatusLabel(status: string): string {
  return THESIS_STATUS_LABELS[status] ?? status;
}

/* ==================== Bandeau notes de service (épinglé) ==================== */

/** Note de service sérialisée pour le bandeau épinglé du Maître de Mémoire. */
export interface AnnouncementItem {
  id: string;
  title: string;
  content: string;
  authorName: string;
  /** Libellé FR de la cible (Maîtres de Mémoire uniquement / toute la filière). */
  audienceLabel: string;
  createdAtISO: string;
  deadlineISO: string | null;
  /** « J-12 », « Dernier jour » ou « Échu depuis X j » — calculé côté serveur. */
  countdown: string | null;
  isExpired: boolean;
}

/**
 * Notes de service visibles par l'encadrement du département connecté
 * (SUPERVISORS_ONLY + ALL_DEPARTMENT), les plus récentes d'abord.
 */
export async function getSupervisorAnnouncements(
  departmentId: string | null,
  take = 8,
): Promise<AnnouncementItem[]> {
  if (!departmentId) return [];
  const rows = await db.departmentAnnouncement.findMany({
    where: { departmentId, targetAudience: { in: ["SUPERVISORS_ONLY", "ALL_DEPARTMENT"] } },
    orderBy: { createdAt: "desc" },
    take,
  });
  return rows.map((a) => ({
    id: a.id,
    title: a.title,
    content: a.content,
    authorName: a.authorName,
    audienceLabel: ANNOUNCEMENT_AUDIENCE_LABELS[a.targetAudience] ?? a.targetAudience,
    createdAtISO: a.createdAt.toISOString(),
    deadlineISO: a.deadline ? a.deadline.toISOString() : null,
    countdown: countdownLabel(a.deadline),
    isExpired: a.deadline ? a.deadline.getTime() < Date.now() : false,
  }));
}

/* ============ Concertation pédagogique & coordination par mémorant ============ */

/** Note de concertation privée (Chef de Département ↔ Maître de Mémoire). */
export interface PedagogicalNoteItem {
  id: string;
  senderName: string;
  senderRoleLabel: string;
  content: string;
  createdAtISO: string;
}

/** État de coordination sérialisé d'un mémorant (tiroir « Encadrer le mémoire »). */
export interface CoordinationDetail {
  internId: string;
  isConfidentialThesis: boolean;
  scopingApprovedByTutor: boolean;
  scopingApprovedBySupervisor: boolean;
  midtermReviewNote: string | null;
  tutorInvitedToJury: boolean;
  defenseDateISO: string | null;
  defenseRoom: string | null;
  /** Concertation pédagogique, par ordre chronologique. */
  notes: PedagogicalNoteItem[];
}

/**
 * Charge, pour chaque stage demandé : huis clos, co-validation du cahier des
 * charges, bilan mi-parcours, invitation du Maître de Stage au jury, date de
 * soutenance et fil privé de concertation pédagogique.
 */
export async function getCoordinationDetails(
  internIds: string[],
): Promise<Record<string, CoordinationDetail>> {
  if (internIds.length === 0) return {};
  const [interns, notes] = await Promise.all([
    db.intern.findMany({
      where: { id: { in: internIds } },
      select: {
        id: true,
        isConfidentialThesis: true,
        scopingApprovedByTutor: true,
        scopingApprovedBySupervisor: true,
        midtermReviewNote: true,
        tutorInvitedToJury: true,
        defenseDate: true,
        defenseRoom: true,
      },
    }),
    db.internalPedagogicalNote.findMany({
      where: { internshipId: { in: internIds } },
      orderBy: { createdAt: "asc" },
    }),
  ]);

  const notesByIntern = new Map<string, PedagogicalNoteItem[]>();
  for (const n of notes) {
    const list = notesByIntern.get(n.internshipId) ?? [];
    list.push({
      id: n.id,
      senderName: n.senderName,
      senderRoleLabel: n.senderRoleLabel,
      content: n.content,
      createdAtISO: n.createdAt.toISOString(),
    });
    notesByIntern.set(n.internshipId, list);
  }

  const details: Record<string, CoordinationDetail> = {};
  for (const i of interns) {
    details[i.id] = {
      internId: i.id,
      isConfidentialThesis: i.isConfidentialThesis,
      scopingApprovedByTutor: i.scopingApprovedByTutor,
      scopingApprovedBySupervisor: i.scopingApprovedBySupervisor,
      midtermReviewNote: i.midtermReviewNote,
      tutorInvitedToJury: i.tutorInvitedToJury,
      defenseDateISO: i.defenseDate ? i.defenseDate.toISOString() : null,
      defenseRoom: i.defenseRoom,
      notes: notesByIntern.get(i.id) ?? [],
    };
  }
  return details;
}

/* ==================== Grille d'évaluation du Rapporteur ==================== */

/** Ligne « Grille du Rapporteur » sérialisée (page Évaluations). */
export interface RapporteurRow {
  internId: string;
  studentName: string;
  matricule: string;
  level: string | null;
  specialty: string | null;
  position: string;
  companyName: string;
  thesisTitle: string | null;
  thesisStatusLabel: string;
  internStatusLabel: string;
  isConfidentialThesis: boolean;
  writing: number | null;
  method: number | null;
  results: number | null;
  report: string | null;
}

/**
 * Tous les mémorants encadrés (actifs + terminés) avec leur grille Rapporteur
 * éventuellement pré-remplie : rédaction /5, méthodologie /5, résultats /5.
 */
export async function getRapporteurRows(ctx: EtablissementContext): Promise<RapporteurRow[]> {
  const interns = await db.intern.findMany({
    where: { ...ctx.internScope, thesisSupervisorId: ctx.memberId },
    select: {
      id: true,
      name: true,
      matricule: true,
      position: true,
      thesisTitle: true,
      thesisStatus: true,
      status: true,
      isConfidentialThesis: true,
      rapporteurWritingScore: true,
      rapporteurMethodScore: true,
      rapporteurResultsScore: true,
      rapporteurReport: true,
      student: { select: { level: true, specialty: true } },
      company: { select: { name: true } },
    },
    orderBy: [{ status: "asc" }, { startDate: "desc" }],
  });

  return interns.map((i) => ({
    internId: i.id,
    studentName: i.name,
    matricule: i.matricule,
    level: i.student?.level ?? null,
    specialty: i.student?.specialty ?? null,
    position: i.position,
    companyName: i.company.name,
    thesisTitle: i.thesisTitle,
    thesisStatusLabel: thesisStatusLabel(i.thesisStatus),
    internStatusLabel: i.status === "ACTIF" ? "En cours" : "Terminé",
    isConfidentialThesis: i.isConfidentialThesis,
    writing: i.rapporteurWritingScore,
    method: i.rapporteurMethodScore,
    results: i.rapporteurResultsScore,
    report: i.rapporteurReport,
  }));
}

/* ====================== Historique & Archives (promotions) ====================== */

/** Ligne d'archive sérialisée : un ancien mémorant d'une promotion donnée. */
export interface HistoriqueRow {
  internId: string;
  academicYear: string;
  studentName: string;
  matricule: string;
  departmentCode: string | null;
  departmentName: string | null;
  level: string | null;
  specialty: string | null;
  companyName: string;
  position: string;
  thesisTitle: string | null;
  thesisStatusLabel: string;
  internStatusLabel: string;
  defenseDateISO: string | null;
  finalDefenseGrade: number | null;
  finalMention: string | null;
  /** Lien « Version Finale » du mémoire — masqué (null) si huis clos. */
  finalReportUrl: string | null;
  finalVersionLabel: string | null;
  isConfidentialThesis: boolean;
  startDateISO: string;
  endDateISO: string;
}

/**
 * TOUTS les mémorants encadrés par le membre connecté, toutes promotions
 * confondues (filtrage par année appliqué côté client via le sélecteur) :
 * sujet soutenu, statut, note finale /20 + mention, date de soutenance et
 * lien vers la « Version Finale » du mémoire (masqué si huis clos).
 */
export async function getSupervisorHistorique(ctx: EtablissementContext): Promise<HistoriqueRow[]> {
  const interns = await db.intern.findMany({
    where: { ...ctx.internScope, thesisSupervisorId: ctx.memberId },
    include: {
      student: { select: { user: { select: { fullName: true } }, level: true, specialty: true } },
      department: { select: { code: true, name: true } },
      company: { select: { name: true } },
      thesisRevisions: {
        orderBy: { createdAt: "desc" },
        select: { versionLabel: true, fileUrl: true, createdAt: true },
      },
    },
    orderBy: [{ academicYear: "desc" }, { startDate: "desc" }],
  });

  return interns.map((i) => {
    const finale =
      i.thesisRevisions.find((r) => r.versionLabel.toLowerCase().includes("finale")) ?? null;
    const confidential = i.isConfidentialThesis;
    return {
      internId: i.id,
      academicYear: i.academicYear,
      studentName: i.student?.user.fullName ?? i.name,
      matricule: i.matricule,
      departmentCode: i.department?.code ?? null,
      departmentName: i.department?.name ?? null,
      level: i.student?.level ?? null,
      specialty: i.student?.specialty ?? null,
      companyName: i.company.name,
      position: i.position,
      thesisTitle: i.thesisTitle,
      thesisStatusLabel: thesisStatusLabel(i.thesisStatus),
      internStatusLabel: i.status === "ACTIF" ? "En cours" : "Terminé",
      defenseDateISO: i.defenseDate ? i.defenseDate.toISOString() : null,
      finalDefenseGrade: i.finalDefenseGrade,
      finalMention: i.finalMention ?? (i.finalDefenseGrade !== null ? mentionForGrade(i.finalDefenseGrade) : null),
      finalReportUrl: confidential ? null : finale?.fileUrl ?? i.finalReportUrl,
      finalVersionLabel: confidential ? null : finale?.versionLabel ?? null,
      isConfidentialThesis: confidential,
      startDateISO: i.startDate.toISOString(),
      endDateISO: i.endDate.toISOString(),
    };
  });
}
