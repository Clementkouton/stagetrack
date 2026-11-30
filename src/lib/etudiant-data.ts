/**
 * Helpers serveur partagés du Dashboard Étudiant (données + calculs).
 * Utilisés par le layout (notifications) et les 7 modules.
 *
 * Robustesse stage : toutes les lectures du stage courant acceptent les
 * statuts « ACTIF » ET « TERMINE » (tri ACTIF d'abord, puis plus récent) —
 * un stage ne peut plus être masqué par un filtre de statut trop strict.
 * Avant chaque lecture, repairAcceptedStudentInternships() répare
 * rétroactivement les candidatures acceptées sans stage lié.
 */
import { db } from "@/lib/db";
import { academicYearWhere, countdownLabel, formatDateFr } from "@/lib/academic-year";
import { repairAcceptedStudentInternships } from "@/lib/internship-ensure";

/** Statuts acceptés pour les lectures du stage courant (ACTIF prioritaire). */
const CURRENT_STAGE_STATUSES = ["ACTIF", "TERMINE"] as const;

/** Tri commun : statut ACTIF d'abord, puis le plus récemment créé. */
const CURRENT_STAGE_ORDER = [{ status: "asc" }, { createdAt: "desc" }] as const;

export interface StudentAlert {
  id: string;
  severity: "urgent" | "info";
  label: string;
  description: string;
  href: string;
}

export interface ActiveInternSummary {
  id: string;
  position: string;
  companyName: string;
  tutorName: string;
  startDate: Date;
  endDate: Date;
  totalWeeks: number;
  currentWeek: number;
}

/** Semaine en cours d'un stage, bornée entre 1 et totalWeeks. */
export function computeCurrentWeek(startDate: Date, endDate: Date, totalWeeks: number): number {
  const now = Date.now();
  const span = Math.max(endDate.getTime() - startDate.getTime(), 7 * 86400000);
  const week = Math.floor(((now - startDate.getTime()) / span) * totalWeeks) + 1;
  return Math.min(Math.max(week, 1), totalWeeks);
}

export function currentWeekLabel(week: number, startDate: Date): string {
  const start = new Date(startDate.getTime() + (week - 1) * 7 * 86400000);
  const end = new Date(start.getTime() + 4 * 86400000);
  const fmt = (d: Date) => d.toLocaleDateString("fr-FR", { day: "2-digit", month: "short" });
  return `Semaine ${week} (${fmt(start)} – ${fmt(end)})`;
}

/**
 * Récupère le stage actif résumé de l'étudiant (ou null).
 * Répare d'abord rétroactivement les candidatures acceptées sans stage,
 * puis lit avec les statuts ACTIF/TERMINE (ACTIF prioritaire).
 */
export async function getActiveIntern(studentId: string): Promise<ActiveInternSummary | null> {
  await repairAcceptedStudentInternships(studentId);
  const intern = await db.intern.findFirst({
    where: { studentId, status: { in: [...CURRENT_STAGE_STATUSES] } },
    orderBy: [...CURRENT_STAGE_ORDER],
    include: { company: { select: { name: true } }, tutor: { select: { name: true } } },
  });
  if (!intern) return null;
  const currentWeek = computeCurrentWeek(intern.startDate, intern.endDate, intern.totalWeeks);
  return {
    id: intern.id,
    position: intern.position,
    companyName: intern.company.name,
    tutorName: intern.tutor?.name ?? "Tuteur à assigner",
    startDate: intern.startDate,
    endDate: intern.endDate,
    totalWeeks: intern.totalWeeks,
    currentWeek,
  };
}

/** Notifications du header : actions requises et rappels. */
export async function getStudentAlerts(studentId: string): Promise<StudentAlert[]> {
  const alerts: StudentAlert[] = [];
  const now = new Date();

  // Réparation rétroactive : toute candidature acceptée obtient son stage ACTIF.
  await repairAcceptedStudentInternships(studentId);

  const intern = await db.intern.findFirst({
    where: { studentId, status: { in: [...CURRENT_STAGE_STATUSES] } },
    orderBy: [...CURRENT_STAGE_ORDER],
    include: {
      tasks: { select: { id: true, status: true, week: true } },
      journals: { select: { week: true } },
      presenceSheets: { select: { periodLabel: true, status: true, submittedAt: true } },
      conventions: { select: { id: true, reference: true, signedStudent: true, status: true } },
    },
  });

  if (intern) {
    const currentWeek = computeCurrentWeek(intern.startDate, intern.endDate, intern.totalWeeks);
    const openTasks = intern.tasks.filter((t) => t.status !== "VALIDE" && t.week <= currentWeek);
    if (openTasks.length > 0) {
      alerts.push({
        id: "tasks",
        severity: "info",
        label: `${openTasks.length} tâche${openTasks.length > 1 ? "s" : ""} en cours`,
        description: "Mettez à jour l'avancement de vos missions du stage.",
        href: "/etudiant/mon-stage",
      });
    }
    const journalDone = intern.journals.some((j) => j.week === currentWeek);
    if (!journalDone) {
      alerts.push({
        id: "journal",
        severity: "urgent",
        label: `Journal de bord — semaine ${currentWeek}`,
        description: `Votre bilan de la semaine ${currentWeek}/${intern.totalWeeks} n'est pas encore soumis.`,
        href: "/etudiant/mon-stage",
      });
    }
    const weekLabel = currentWeekLabel(currentWeek, intern.startDate);
    const sheetDone = intern.presenceSheets.some((s) => s.periodLabel === weekLabel);
    if (!sheetDone) {
      alerts.push({
        id: "presence",
        severity: "urgent",
        label: "Feuille de présence à déclarer",
        description: `Déclarez vos jours de présence pour la semaine ${currentWeek}.`,
        href: "/etudiant/mon-stage",
      });
    }
    const convention = intern.conventions.find((c) => !c.signedStudent);
    if (convention) {
      alerts.push({
        id: "convention",
        severity: "urgent",
        label: `Convention ${convention.reference} à signer`,
        description: "Votre signature est la dernière étape du circuit tripartite.",
        href: "/etudiant/documents",
      });
    }
  }

  const upcomingInterview = await db.candidature.findFirst({
    where: { studentId, status: "ENTRETIEN_PLANIFIE", interviewAt: { gte: now } },
    include: { offer: { select: { title: true } } },
    orderBy: { interviewAt: "asc" },
  });
  if (upcomingInterview?.interviewAt) {
    alerts.push({
      id: "interview",
      severity: "info",
      label: "Entretien planifié",
      description: `${upcomingInterview.offer?.title ?? "Poste"} — ${upcomingInterview.interviewAt.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}. Préparez-vous dans le Studio IA.`,
      href: "/etudiant/studio-ia",
    });
  }

  const fourteenDaysAgo = new Date(now.getTime() - 14 * 86400000);
  const stale = await db.candidature.count({
    where: { studentId, status: "NOUVELLE", createdAt: { lt: fourteenDaysAgo } },
  });
  if (stale > 0) {
    alerts.push({
      id: "relance",
      severity: "info",
      label: `${stale} candidature${stale > 1 ? "s" : ""} sans réponse depuis 14 jours`,
      description: "Un email de relance généré par l'IA peut accélérer le retour.",
      href: "/etudiant/candidatures",
    });
  }

  return alerts;
}

/* ==========================================================================
   NOTES DE SERVICE DU DÉPARTEMENT (bandeau étudiant — Pilier 2 n°1)
   ==========================================================================
   Les étudiants ne voient QUE les notes ciblées « ALL_DEPARTMENT ». Les
   comptes à rebours J-X sont calculés côté serveur (countdownLabel) et
   transmis sous forme de chaînes sérialisables au Client Component. */

export interface AnnouncementItem {
  id: string;
  title: string;
  content: string;
  authorName: string;
  /** Compte à rebours J-X calculé côté serveur (« J-12 », « Dernier jour »…). */
  countdown: string | null;
  /** Date limite formatée en français (ex. « 12 mars 2027 ») ou null. */
  deadlineLabel: string | null;
  /** Date de publication formatée en français. */
  publishedLabel: string;
  /** Échéance future (badge doré actif) vs échéance dépassée (badge neutre). */
  deadlineActive: boolean;
}

/**
 * Notes de service visibles par l'étudiant (max 3) : ciblage « ALL_DEPARTMENT »,
 * priorité aux échéances futures (la plus proche d'abord), puis les plus
 * récentes. Aucun bandeau si l'étudiant n'est rattaché à aucun département.
 */
export async function getDepartmentAnnouncementsForStudent(
  departmentId: string | null,
): Promise<AnnouncementItem[]> {
  if (!departmentId) return [];
  const now = new Date();
  const rows = await db.departmentAnnouncement.findMany({
    where: { departmentId, targetAudience: "ALL_DEPARTMENT" },
    orderBy: { createdAt: "desc" },
    take: 8,
  });

  const futureDeadline = rows
    .filter((r) => r.deadline && r.deadline.getTime() >= now.getTime())
    .sort((a, b) => (a.deadline?.getTime() ?? 0) - (b.deadline?.getTime() ?? 0));
  const others = rows.filter((r) => !r.deadline || r.deadline.getTime() < now.getTime());

  return [...futureDeadline, ...others].slice(0, 3).map((r) => ({
    id: r.id,
    title: r.title,
    content: r.content,
    authorName: r.authorName,
    countdown: countdownLabel(r.deadline, now),
    deadlineLabel: r.deadline ? formatDateFr(r.deadline) : null,
    publishedLabel: formatDateFr(r.createdAt),
    deadlineActive: Boolean(r.deadline && r.deadline.getTime() >= now.getTime()),
  }));
}

/* ==========================================================================
   OFFRES PRIORITAIRES / EXCLUSIVES (Axe 2)
   ==========================================================================
   Une entreprise partenaire peut réserver une offre en priorité aux étudiants
   d'une université jusqu'à une date limite. Côté étudiant : badge doré si la
   priorité est la sienne, badge gris « verrouillé » + candidature refusée
   côté serveur si elle est réservée à une AUTRE université. */

export interface OfferPriorityInfo {
  /** L'exclusivité en cours est au profit de l'université de l'étudiant. */
  isPriorityForMe: boolean;
  /** Réservée à une autre université (priorité encore valide). */
  isLocked: boolean;
  /** Sigle de l'université bénéficiaire (ex. « IFRI »). */
  acronym: string | null;
  /** Nom complet de l'université bénéficiaire. */
  universityName: string | null;
  /** Fin de la période prioritaire, formatée en français. */
  untilLabel: string | null;
}

const NO_PRIORITY: OfferPriorityInfo = {
  isPriorityForMe: false,
  isLocked: false,
  acronym: null,
  universityName: null,
  untilLabel: null,
};

/** Détermine le statut prioritaire d'une offre pour l'étudiant connecté. */
export function computeOfferPriority(
  offer: {
    exclusiveUniversityId: string | null;
    exclusiveUntil: Date | null;
    exclusiveUniversity?: { acronym: string; name: string } | null;
  },
  studentUniversityId: string | null,
  now: Date = new Date(),
): OfferPriorityInfo {
  if (!offer.exclusiveUniversityId) return NO_PRIORITY;
  const stillValid = !offer.exclusiveUntil || offer.exclusiveUntil.getTime() >= now.getTime();
  if (!stillValid) return NO_PRIORITY;
  const mine = offer.exclusiveUniversityId === studentUniversityId;
  return {
    isPriorityForMe: mine,
    isLocked: !mine,
    acronym: offer.exclusiveUniversity?.acronym ?? null,
    universityName: offer.exclusiveUniversity?.name ?? null,
    untilLabel: offer.exclusiveUntil ? formatDateFr(offer.exclusiveUntil) : null,
  };
}

/* ==========================================================================
   HISTORIQUE & ARCHIVES (onglet commun aux 6 espaces)
   ==========================================================================
   Parcours académique complet de l'étudiant : tous ses stages (toutes
   années), attestations & conventions archivées, candidatures clôturées,
   dernière demande de transfert. Toutes les dates sont pré-formatées en
   français côté serveur (props sérialisables strictes). */

export interface ArchiveIntern {
  id: string;
  academicYear: string;
  company: string;
  companyCity: string | null;
  position: string;
  periodLabel: string;
  status: "ACTIF" | "TERMINE";
  level: string | null;
  departmentCode: string | null;
  universityAcronym: string | null;
  thesisTitle: string | null;
  /** Statut du circuit de soutenance, lisible en français. */
  defenseLabel: string | null;
  defenseDateLabel: string | null;
  /** Note finale « 15,5 / 20 » si la soutenance a eu lieu. */
  defenseGradeLabel: string | null;
  defenseMention: string | null;
  attestationId: string | null;
  attestationReference: string | null;
  evaluationFinalized: boolean;
}

export interface ArchiveConvention {
  id: string;
  reference: string;
  company: string;
  position: string;
  status: "SIGNEE" | "EN_ATTENTE";
  signedStudent: boolean;
  signedCompany: boolean;
  signedUniversity: boolean;
  periodLabel: string | null;
  /** Année académique du stage rattaché (pour le filtre côté client). */
  internYear: string;
}

export interface ArchiveCandidature {
  id: string;
  offerTitle: string | null;
  company: string;
  status: "ACCEPTEE" | "REFUSEE";
  closedAtLabel: string;
}

export interface ArchiveTransfer {
  status: "PENDING" | "APPROVED" | "REJECTED";
  fromLabel: string;
  toLabel: string;
  updatedAtLabel: string;
}

export interface StudentArchivesData {
  student: {
    fullName: string;
    matricule: string;
    schoolName: string;
    level: string | null;
    fieldOfStudy: string | null;
  };
  interns: ArchiveIntern[];
  conventions: ArchiveConvention[];
  closedCandidatures: ArchiveCandidature[];
  transfer: ArchiveTransfer | null;
}

/** Libellés français du circuit officiel de soutenance (DefenseStatus). */
const DEFENSE_STATUS_LABELS: Record<string, string> = {
  NOT_DEPOSITED: "Rapport non déposé",
  DEPOSITED: "Rapport déposé — en vérification",
  MISSING_DOCS: "Pièce manquante",
  VALIDATED_FOR_JURY: "Dossier validé pour le jury",
  SCHEDULED: "Soutenance programmée",
  DEFENDED: "Soutenance effectuée",
};

function formatGradeLabel(grade: number): string {
  const formatted = grade.toLocaleString("fr-FR", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
  return `${formatted} / 20`;
}

/**
 * Charge l'intégralité du parcours de l'étudiant pour l'onglet
 * « Historique & Archives », filtré par année académique ("ALL" = tout).
 */
export async function loadStudentArchives(
  studentId: string,
  year: string,
  basics: { fullName: string; matricule: string; schoolName: string },
): Promise<StudentArchivesData> {
  const now = new Date();

  const [profile, interns, closedCandidatures] = await Promise.all([
    db.studentProfile.findUnique({
      where: { id: studentId },
      select: {
        level: true,
        fieldOfStudy: true,
        transferRequests: {
          orderBy: { updatedAt: "desc" },
          take: 1,
          include: {
            fromDepartment: { select: { code: true, name: true } },
            toDepartment: { select: { code: true, name: true } },
          },
        },
      },
    }),
    db.intern.findMany({
      where: { studentId, ...academicYearWhere(year) },
      include: {
        company: { select: { name: true, city: true } },
        evaluation: { select: { finalized: true } },
        attestation: { select: { id: true, reference: true } },
        department: { select: { code: true } },
        universityRef: { select: { acronym: true } },
        conventions: {
          select: {
            id: true,
            reference: true,
            position: true,
            status: true,
            signedStudent: true,
            signedCompany: true,
            signedUniversity: true,
            startDate: true,
            endDate: true,
          },
        },
      },
      orderBy: [{ academicYear: "desc" }, { startDate: "desc" }],
    }),
    db.candidature.findMany({
      where: { studentId, status: { in: ["REFUSEE", "ACCEPTEE"] } },
      include: {
        offer: { select: { title: true } },
        company: { select: { name: true } },
      },
      orderBy: { updatedAt: "desc" },
      take: 50,
    }),
  ]);

  const archiveInterns: ArchiveIntern[] = interns.map((intern) => ({
    id: intern.id,
    academicYear: intern.academicYear,
    company: intern.company.name,
    companyCity: intern.company.city,
    position: intern.position,
    periodLabel: `${formatDateFr(intern.startDate)} → ${formatDateFr(intern.endDate)}`,
    status: intern.status === "ACTIF" ? "ACTIF" : "TERMINE",
    level: profile?.level ?? null,
    departmentCode: intern.department?.code ?? null,
    universityAcronym: intern.universityRef?.acronym ?? null,
    thesisTitle: intern.thesisTitle,
    defenseLabel: DEFENSE_STATUS_LABELS[intern.defenseStatus] ?? intern.defenseStatus,
    defenseDateLabel: intern.defenseDate ? formatDateFr(intern.defenseDate) : null,
    defenseGradeLabel:
      intern.defenseStatus === "DEFENDED" && intern.finalDefenseGrade !== null
        ? formatGradeLabel(intern.finalDefenseGrade)
        : null,
    defenseMention: intern.defenseStatus === "DEFENDED" ? intern.finalMention : null,
    attestationId: intern.attestation?.id ?? null,
    attestationReference: intern.attestation?.reference ?? null,
    evaluationFinalized: Boolean(intern.evaluation?.finalized),
  }));

  const archiveConventions: ArchiveConvention[] = interns.flatMap((intern) =>
    intern.conventions.map((c) => ({
      id: c.id,
      reference: c.reference,
      company: intern.company.name,
      position: c.position || intern.position,
      status: c.status === "SIGNEE" ? "SIGNEE" : "EN_ATTENTE",
      signedStudent: c.signedStudent,
      signedCompany: c.signedCompany,
      signedUniversity: c.signedUniversity,
      periodLabel:
        c.startDate && c.endDate
          ? `${formatDateFr(c.startDate)} → ${formatDateFr(c.endDate)}`
          : null,
      internYear: intern.academicYear,
    })),
  );

  const transfer = profile?.transferRequests[0];
  const archiveTransfer: ArchiveTransfer | null = transfer
    ? {
        status:
          transfer.status === "APPROVED"
            ? "APPROVED"
            : transfer.status === "REJECTED"
              ? "REJECTED"
              : "PENDING",
        fromLabel: transfer.fromDepartment.code || transfer.fromDepartment.name,
        toLabel: transfer.toDepartment.code || transfer.toDepartment.name,
        updatedAtLabel: formatDateFr(transfer.updatedAt),
      }
    : null;

  return {
    student: {
      fullName: basics.fullName,
      matricule: basics.matricule,
      schoolName: basics.schoolName,
      level: profile?.level ?? null,
      fieldOfStudy: profile?.fieldOfStudy ?? null,
    },
    interns: archiveInterns,
    conventions: archiveConventions,
    closedCandidatures: closedCandidatures.map((c) => ({
      id: c.id,
      offerTitle: c.offer?.title ?? null,
      company: c.company.name,
      status: c.status === "ACCEPTEE" ? "ACCEPTEE" : "REFUSEE",
      closedAtLabel: formatDateFr(c.updatedAt),
    })),
    transfer: archiveTransfer,
  };
}
