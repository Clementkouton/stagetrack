/**
 * Requêtes de données « Coordination & Archives » du Dashboard Établissement.
 * ---------------------------------------------------------------------------
 * Axe Université ↔ Chef de Département / Université ↔ Entreprise porté par la
 * Direction des Stages (ADMIN_SCHOOL) : calendrier académique global,
 * partenariats & accords-cadres entreprises, transferts inter-départements,
 * PV de jury en attente de visa institutionnel et archives par promotion.
 *
 * Chaque fonction prend `universityId` en paramètre (périmètre de l'Admin
 * Université) et renvoie des structures 100 % sérialisables (Dates → chaînes
 * formatées côté serveur) pour passage direct aux Client Components.
 */
import { db } from "@/lib/db";
import { academicYearOptions, academicYearWhere, formatDateFr, formatDateTimeFr } from "@/lib/academic-year";

/* ============================== TYPES PUBLIQUES ============================== */

/** Repères du calendrier académique global (UniversitéProfile). */
export interface AcademicCalendarData {
  currentAcademicYear: string;
  /** Valeurs « datetime-local » (ex. « 2026-11-03T09:00 ») pour pré-remplir les inputs. */
  internshipStartWindowLocal: string | null;
  conventionDeadlineLocal: string | null;
  defenseSessionDateLocal: string | null;
  /** Libellés français formatés pour l'affichage des repères enregistrés. */
  internshipStartWindowLabel: string;
  conventionDeadlineLabel: string;
  defenseSessionDateLabel: string;
}

/** Ligne de partenariat université ↔ entreprise (accord-cadre). */
export interface PartnershipRow {
  id: string;
  companyId: string;
  companyName: string;
  companySector: string;
  companyCity: string;
  status: string; // ACTIVE | PENDING
  agreementTitle: string;
  createdAtLabel: string;
  /** Offres exclusives « en cours » (PUBLIEE) réservées à l'université chez cette entreprise. */
  exclusiveOffers: number;
}

/** Entreprise sélectionnable dans le formulaire de liaison d'accord-cadre. */
export interface CompanyOption {
  id: string;
  name: string;
  sector: string;
  city: string;
}

export interface PartnershipsData {
  partnerships: PartnershipRow[];
  companies: CompanyOption[];
  activeCount: number;
  pendingCount: number;
  totalExclusiveOffers: number;
}

/** Demande de transfert inter-départements arbitrée par la Direction des Stages. */
export interface TransferRow {
  id: string;
  studentName: string;
  studentMatricule: string;
  studentLevel: string | null;
  fromCode: string;
  fromName: string;
  toCode: string;
  toName: string;
  reason: string;
  status: string; // PENDING | APPROVED | REJECTED
  createdAtLabel: string;
}

/** PV consolidé d'un stage défendu (note entreprise + Rapporteur + jury). */
export interface DefensePvRow {
  internId: string;
  studentName: string;
  matricule: string;
  departmentCode: string | null;
  departmentName: string | null;
  companyName: string;
  thesisTitle: string | null;
  isConfidentialThesis: boolean;
  /** Note entreprise /20 (moyenne des 4 critères /5 × 4). */
  companyGrade: number | null;
  /** Note Rapporteur /15 (somme des 3 grilles /5). */
  rapporteurScore: number | null;
  rapporteurReport: string | null;
  finalDefenseGrade: number | null;
  finalMention: string | null;
  defenseDateLabel: string | null;
  defenseRoom: string | null;
  juryPresident: string | null;
  juryExaminer: string | null;
  pvVisaStatus: string; // NONE | SUBMITTED | VISA_OK
  pvVisaAtLabel: string | null;
}

/** Convention archivée de l'université (via ses départements). */
export interface ArchivedConventionRow {
  id: string;
  reference: string;
  studentName: string;
  companyName: string;
  departmentCode: string | null;
  position: string;
  statusLabel: string;
  createdAtLabel: string;
  startDateLabel: string;
  endDateLabel: string;
}

/** Statistiques d'une promotion (tableau comparaison inter-promotions). */
export interface HistoryYearStats {
  academicYear: string;
  placements: number;
  defenses: number;
  successRate: number; // pourcentage arrondi
  averageGrade: number | null; // moyenne /20
}

/** KPIs de la période sélectionnée (« ALL » ou une promotion). */
export interface HistoryKpis {
  periodLabel: string;
  placements: number;
  signedConventions: number;
  defenses: number;
  successRate: number; // pourcentage arrondi
  averageGrade: number | null; // moyenne /20
}

export interface HistoriqueData {
  kpis: HistoryKpis;
  yearStats: HistoryYearStats[];
  conventions: ArchivedConventionRow[];
}

/* ============================== HELPERS PRIVÉS ============================== */

/** Convertit une Date en valeur « datetime-local » (heure locale du serveur). */
function toDatetimeLocalValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Période [1er septembre N → 31 août N+1] d'une année académique « N-N+1 ». */
function academicYearPeriod(year: string): { gte: Date; lte: Date } | null {
  const startYear = Number(year.split("-")[0]);
  if (!Number.isFinite(startYear)) return null;
  return {
    gte: new Date(startYear, 8, 1, 0, 0, 0),
    lte: new Date(startYear + 1, 7, 31, 23, 59, 59),
  };
}

/** Statistiques agrégées d'un sous-ensemble de stages. */
function statsForInterns(
  interns: { defenseStatus: string; finalDefenseGrade: number | null }[],
): { defenses: number; successRate: number; averageGrade: number | null } {
  const defended = interns.filter((i) => i.defenseStatus === "DEFENDED");
  const graded = defended.filter((i) => typeof i.finalDefenseGrade === "number");
  const passed = graded.filter((i) => (i.finalDefenseGrade ?? 0) >= 10);
  const averageGrade = graded.length
    ? Math.round((graded.reduce((acc, i) => acc + (i.finalDefenseGrade ?? 0), 0) / graded.length) * 100) / 100
    : null;
  return {
    defenses: defended.length,
    successRate: graded.length ? Math.round((passed.length / graded.length) * 100) : 0,
    averageGrade,
  };
}

/* ============================== CALENDRIER ACADÉMIQUE ============================== */

/** Lit les repères du calendrier académique global de l'établissement. */
export async function getAcademicCalendar(universityId: string): Promise<AcademicCalendarData> {
  const university = await db.universityProfile.findUnique({
    where: { id: universityId },
    select: {
      currentAcademicYear: true,
      internshipStartWindow: true,
      conventionDeadline: true,
      defenseSessionDate: true,
    },
  });
  if (!university) throw new Error("Établissement introuvable.");

  return {
    currentAcademicYear: university.currentAcademicYear,
    internshipStartWindowLocal: university.internshipStartWindow
      ? toDatetimeLocalValue(university.internshipStartWindow)
      : null,
    conventionDeadlineLocal: university.conventionDeadline
      ? toDatetimeLocalValue(university.conventionDeadline)
      : null,
    defenseSessionDateLocal: university.defenseSessionDate
      ? toDatetimeLocalValue(university.defenseSessionDate)
      : null,
    internshipStartWindowLabel: formatDateFr(university.internshipStartWindow),
    conventionDeadlineLabel: formatDateFr(university.conventionDeadline),
    defenseSessionDateLabel: formatDateTimeFr(university.defenseSessionDate),
  };
}

/* ============================== PARTENARIATS ENTREPRISES ============================== */

/**
 * Liste des accords-cadres de l'université + entreprises sélectionnables +
 * compteur d'offres exclusives « en cours » par entreprise partenaire ACTIVE.
 */
export async function getPartnershipsData(universityId: string): Promise<PartnershipsData> {
  const [partnerships, companies, exclusiveCounts] = await Promise.all([
    db.universityCompanyPartnership.findMany({
      where: { universityId },
      include: { company: { select: { name: true, sector: true, city: true } } },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }], // ACTIVE avant PENDING
    }),
    db.company.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, sector: true, city: true },
    }),
    db.offer.groupBy({
      by: ["companyId"],
      where: { exclusiveUniversityId: universityId, status: "PUBLIEE" },
      _count: { _all: true },
    }),
  ]);

  const offersByCompany = new Map<string, number>(
    exclusiveCounts.map((g) => [g.companyId, g._count._all]),
  );

  const rows: PartnershipRow[] = partnerships.map((p) => ({
    id: p.id,
    companyId: p.companyId,
    companyName: p.company.name,
    companySector: p.company.sector,
    companyCity: p.company.city,
    status: p.status,
    agreementTitle: p.agreementTitle,
    createdAtLabel: formatDateFr(p.createdAt),
    exclusiveOffers: offersByCompany.get(p.companyId) ?? 0,
  }));

  return {
    partnerships: rows,
    companies: companies.map((c) => ({ id: c.id, name: c.name, sector: c.sector, city: c.city })),
    activeCount: rows.filter((p) => p.status === "ACTIVE").length,
    pendingCount: rows.filter((p) => p.status === "PENDING").length,
    totalExclusiveOffers: exclusiveCounts.reduce((acc, g) => acc + g._count._all, 0),
  };
}

/* ============================== TRANSFERTS INTER-DÉPARTEMENTS ============================== */

/**
 * Demandes de transfert de l'université : PENDING d'abord (arbitrage urgent),
 * puis décisions passées (plus récentes d'abord).
 */
export async function getTransferRequests(universityId: string): Promise<TransferRow[]> {
  const requests = await db.departmentTransferRequest.findMany({
    where: {
      OR: [{ fromDepartment: { universityId } }, { toDepartment: { universityId } }],
    },
    include: {
      student: { select: { matricule: true, level: true, user: { select: { fullName: true } } } },
      fromDepartment: { select: { code: true, name: true } },
      toDepartment: { select: { code: true, name: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  const statusRank = (status: string) => (status === "PENDING" ? 0 : 1);
  return requests
    .sort((a, b) => statusRank(a.status) - statusRank(b.status))
    .map((r) => ({
      id: r.id,
      studentName: r.student?.user.fullName ?? "Étudiant",
      studentMatricule: r.student?.matricule ?? "—",
      studentLevel: r.student?.level ?? null,
      fromCode: r.fromDepartment.code,
      fromName: r.fromDepartment.name,
      toCode: r.toDepartment.code,
      toName: r.toDepartment.name,
      reason: r.reason,
      status: r.status,
      createdAtLabel: formatDateTimeFr(r.createdAt),
    }));
}

/* ============================== PV DE JURY — VISA INSTITUTIONNEL ============================== */

/**
 * PV consolidés des soutenances tenues (defenseStatus DEFENDED) de
 * l'université : note entreprise /20, note Rapporteur /15, note finale /20,
 * mention et circuit de visa (NONE → SUBMITTED → VISA_OK).
 */
export async function getDefensePvs(universityId: string): Promise<DefensePvRow[]> {
  const interns = await db.intern.findMany({
    where: { universityId, defenseStatus: "DEFENDED" },
    include: {
      student: { select: { matricule: true, user: { select: { fullName: true } } } },
      department: { select: { code: true, name: true } },
      company: { select: { name: true } },
      evaluation: {
        select: { technique: true, ponctualite: true, autonomie: true, espritEquipe: true },
      },
    },
    orderBy: { defenseDate: "desc" },
  });

  const visaRank = (status: string) => (status === "SUBMITTED" ? 0 : status === "NONE" ? 1 : 2);

  return interns
    .map((i) => {
      const evaluation = i.evaluation;
      const companyGrade = evaluation
        ? Math.round(((evaluation.technique + evaluation.ponctualite + evaluation.autonomie + evaluation.espritEquipe) / 4) * 4 * 100) / 100
        : null;
      const rapporteurScore =
        typeof i.rapporteurWritingScore === "number" &&
        typeof i.rapporteurMethodScore === "number" &&
        typeof i.rapporteurResultsScore === "number"
          ? i.rapporteurWritingScore + i.rapporteurMethodScore + i.rapporteurResultsScore
          : null;
      return {
        internId: i.id,
        studentName: i.student?.user.fullName ?? i.name,
        matricule: i.student?.matricule ?? i.matricule,
        departmentCode: i.department?.code ?? null,
        departmentName: i.department?.name ?? null,
        companyName: i.company.name,
        thesisTitle: i.thesisTitle,
        isConfidentialThesis: i.isConfidentialThesis,
        companyGrade,
        rapporteurScore,
        rapporteurReport: i.rapporteurReport,
        finalDefenseGrade: i.finalDefenseGrade,
        finalMention: i.finalMention,
        defenseDateLabel: i.defenseDate ? formatDateTimeFr(i.defenseDate) : null,
        defenseRoom: i.defenseRoom,
        juryPresident: i.juryPresident,
        juryExaminer: i.juryExaminer,
        pvVisaStatus: i.pvVisaStatus,
        pvVisaAtLabel: i.pvVisaAt ? formatDateTimeFr(i.pvVisaAt) : null,
      } satisfies DefensePvRow;
    })
    .sort((a, b) => visaRank(a.pvVisaStatus) - visaRank(b.pvVisaStatus));
}

/* ============================== HISTORIQUE & ARCHIVES ============================== */

/**
 * Archives globales par année académique : KPIs de la période, tableau
 * comparatif inter-promotions et conventions archivées (période de l'année
 * académique : 1er septembre N → 31 août N+1). `year = "ALL"` → tout.
 */
export async function getHistoriqueData(universityId: string, year: string): Promise<HistoriqueData> {
  const yearFilter = academicYearWhere(year);
  const period = year === "ALL" ? null : academicYearPeriod(year);
  const options = academicYearOptions();

  const [interns, allInterns, conventions] = await Promise.all([
    db.intern.findMany({
      where: { universityId, ...yearFilter },
      select: { defenseStatus: true, finalDefenseGrade: true },
    }),
    db.intern.findMany({
      where: { universityId },
      select: { academicYear: true, defenseStatus: true, finalDefenseGrade: true },
    }),
    db.convention.findMany({
      where: {
        department: { universityId },
        ...(period ? { createdAt: period } : {}),
      },
      include: {
        company: { select: { name: true } },
        department: { select: { code: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const selectedStats = statsForInterns(interns);
  const signedConventions = conventions.filter((c) => c.signedUniversity).length;

  const yearStats: HistoryYearStats[] = options.map((optionYear) => {
    const cohort = allInterns.filter((i) => i.academicYear === optionYear);
    const stats = statsForInterns(cohort);
    return {
      academicYear: optionYear,
      placements: cohort.length,
      defenses: stats.defenses,
      successRate: stats.successRate,
      averageGrade: stats.averageGrade,
    };
  });

  const conventionRows: ArchivedConventionRow[] = conventions.map((c) => ({
    id: c.id,
    reference: c.reference,
    studentName: c.studentName,
    companyName: c.company.name,
    departmentCode: c.department?.code ?? null,
    position: c.position,
    statusLabel: c.signedUniversity ? "Signée" : c.status === "SIGNEE" ? "Signée" : "En attente",
    createdAtLabel: formatDateTimeFr(c.createdAt),
    startDateLabel: formatDateFr(c.startDate),
    endDateLabel: formatDateFr(c.endDate),
  }));

  return {
    kpis: {
      periodLabel: year === "ALL" ? "Toutes promotions" : `Promotion ${year}`,
      placements: interns.length,
      signedConventions,
      defenses: selectedStats.defenses,
      successRate: selectedStats.successRate,
      averageGrade: selectedStats.averageGrade,
    },
    yearStats,
    conventions: conventionRows,
  };
}
