/**
 * Données & permissions du Dashboard Établissement StageTrack.
 * ------------------------------------------------------------
 * Triple vue strictement isolée, pilotée par la session réelle (JWT) :
 *  - ADMIN_SCHOOL (Direction des Stages) : périmètre = toute l'université → /etablissement ;
 *  - HEAD_OF_DEPARTMENT (Chef de Département) : requêtes filtrées sur
 *    `departmentId` du chef connecté → /chef-departement ;
 *  - ACADEMIC_SUPERVISOR (Maître de Mémoire) : requêtes filtrées sur
 *    `thesisSupervisorId` du membre connecté → /maitre-memoire.
 */
import { db } from "@/lib/db";
import { ensureUniversitySeedData } from "@/lib/etablissement-seed";
import { getSessionUser } from "@/lib/session";

export type EtablissementRole = "ADMIN_SCHOOL" | "HEAD_OF_DEPARTMENT" | "ACADEMIC_SUPERVISOR";

export interface EtablissementContext {
  role: EtablissementRole;
  isChef: boolean;
  isSupervisor: boolean;
  /** User.id de la session réelle (onboarding / rafraîchissement du JWT). */
  sessionUserId: string;
  universityId: string;
  universityName: string;
  universityAcronym: string;
  universityCity: string | null;
  /** Logo officiel de l'établissement (Vercel Blob / data URL). */
  universityLogoUrl: string | null;
  memberId: string;
  memberName: string;
  memberEmail: string;
  memberTitle: string | null;
  departmentId: string | null;
  departmentName: string | null;
  departmentCode: string | null;
  /** Filtre « périmètre » pour les requêtes Intern : département du chef ou
   *  encadrement du Maître de Mémoire ; rien pour l'admin (toute l'école). */
  internScope: { universityId: string; departmentId?: string; thesisSupervisorId?: string };
  /** Ancien filtre départemental (chef) — conservé pour les jointures Convention. */
  departmentScope: { departmentId: string } | null;
  /** Filtre encadrement (Maître de Mémoire). */
  supervisorScope: { thesisSupervisorId: string } | null;
}

/**
 * Résout le contexte courant depuis la session réelle (JWT) : Admin Université,
 * Chef de Département ou Maître de Mémoire. Un cookie de prévisualisation peut
 * basculer vers un autre membre du MÊME établissement (session démo du header).
 * Retourne null si la base est inaccessible (écran d'erreur côté layout) —
 * l'absence de session est gérée en amont par le proxy et le layout.
 */
export async function getEtablissementContext(): Promise<EtablissementContext | null> {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser || sessionUser.role !== "UNIVERSITY" || !sessionUser.universityMember) return null;

    const refs = await ensureUniversitySeedData();

    // Le membre « actif » est TOUJOURS celui de la session réelle (JWT) —
    // le sélecteur de session démo a été retiré au profit des 6 espaces dédiés.
    const activeMember = await db.universityMember.findUnique({
      where: { id: sessionUser.universityMember.id },
      include: { user: true, department: true, university: true },
    });
    if (!activeMember) return null;

    const base = {
      sessionUserId: sessionUser.id,
      universityId: activeMember.universityId,
      universityCity: activeMember.university.city,
      universityLogoUrl: activeMember.university.logoUrl ?? null,
      universityName:
        refs.universityId === activeMember.universityId ? refs.universityName : activeMember.university.name,
      universityAcronym:
        refs.universityId === activeMember.universityId ? refs.universityAcronym : activeMember.university.acronym,
    };

    if (activeMember.role === "HEAD_OF_DEPARTMENT" && activeMember.departmentId && activeMember.department) {
      return {
        ...base,
        role: "HEAD_OF_DEPARTMENT",
        isChef: true,
        isSupervisor: false,
        memberId: activeMember.id,
        memberName: activeMember.user.fullName,
        memberEmail: activeMember.user.email,
        memberTitle: activeMember.title ?? `Chef du Département ${activeMember.department.code}`,
        departmentId: activeMember.department.id,
        departmentName: activeMember.department.name,
        departmentCode: activeMember.department.code,
        internScope: { universityId: activeMember.universityId, departmentId: activeMember.department.id },
        departmentScope: { departmentId: activeMember.department.id },
        supervisorScope: null,
      };
    }

    if (activeMember.role === "ACADEMIC_SUPERVISOR") {
      return {
        ...base,
        role: "ACADEMIC_SUPERVISOR",
        isChef: false,
        isSupervisor: true,
        memberId: activeMember.id,
        memberName: activeMember.user.fullName,
        memberEmail: activeMember.user.email,
        memberTitle: activeMember.title ?? "Maître de Mémoire",
        departmentId: activeMember.departmentId,
        departmentName: activeMember.department?.name ?? null,
        departmentCode: activeMember.department?.code ?? null,
        internScope: { universityId: activeMember.universityId, thesisSupervisorId: activeMember.id },
        departmentScope: null,
        supervisorScope: { thesisSupervisorId: activeMember.id },
      };
    }

    return {
      ...base,
      role: "ADMIN_SCHOOL",
      isChef: false,
      isSupervisor: false,
      memberId: activeMember.id,
      memberName: activeMember.user.fullName,
      memberEmail: activeMember.user.email,
      memberTitle: activeMember.title ?? "Direction des Stages",
      departmentId: null,
      departmentName: null,
      departmentCode: null,
      internScope: { universityId: activeMember.universityId },
      departmentScope: null,
      supervisorScope: null,
    };
  } catch {
    return null;
  }
}

/* ============================== DASHBOARD ============================== */

export interface EtabKpis {
  students: number;
  placementRate: number;
  pendingConventions: number;
  activeInterns: number;
}

export interface PlacementRow {
  label: string;
  placed: number;
  searching: number;
}

export interface PriorityAction {
  conventionId: string;
  reference: string;
  studentName: string;
  position: string;
  departmentCode: string | null;
  kind: "visa" | "signature";
  label: string;
}

export async function getDashboardData(ctx: EtablissementContext) {
  const studentWhere =
    ctx.isSupervisor
      ? {
          universityId: ctx.universityId,
          internships: { some: { thesisSupervisorId: ctx.memberId } },
        }
      : {
          universityId: ctx.universityId,
          ...(ctx.departmentScope ? { departmentId: ctx.departmentScope.departmentId } : {}),
        };

  /** Périmètre convention : département du chef, encadrement du Maître de
   *  Mémoire, ou université entière pour l'admin. */
  const conventionScope = ctx.isChef
    ? {
        OR: [
          { departmentId: ctx.departmentId },
          { intern: { departmentId: ctx.departmentId } },
        ],
      }
    : ctx.isSupervisor
      ? { intern: { thesisSupervisorId: ctx.memberId } }
      : { intern: { universityId: ctx.universityId } };

  const [studentCount, placedCount, pendingCount, activeCount, students] = await Promise.all([
    db.studentProfile.count({ where: studentWhere }),
    db.intern.count({
      where: {
        ...ctx.internScope,
        status: "ACTIF",
      },
    }),
    db.convention.count({
      where: {
        AND: [
          conventionScope,
          { studentName: { not: "" } },
          {
            OR: [
              {
                pedagogicalApproved: false,
                signedStudent: true,
                signedCompany: true,
                signedUniversity: false,
              },
              { pedagogicalApproved: true, signedStudent: true, signedCompany: true, signedUniversity: false },
            ],
          },
        ],
      },
    }),
    db.intern.count({
      where: {
        ...ctx.internScope,
        status: "ACTIF",
      },
    }),
    db.studentProfile.findMany({
      where: studentWhere,
      select: { department: { select: { code: true, name: true } }, level: true, internships: { select: { id: true, status: true } } },
    }),
  ]);

  const placementRate = studentCount === 0 ? 0 : Math.round((placedCount / studentCount) * 100);

  // Vue Admin : placés vs en recherche par département ; vue Chef & Maître de
  // Mémoire : par niveau d'étude.
  let chartRows: PlacementRow[] = [];
  if (!ctx.isChef && !ctx.isSupervisor) {
    const departments = await db.department.findMany({
      where: { universityId: ctx.universityId },
      orderBy: { code: "asc" },
      select: { code: true },
    });
    chartRows = departments.map((d) => {
      const group = students.filter((s) => s.department?.code === d.code);
      const placed = group.filter((s) => s.internships.some((i) => i.status === "ACTIF")).length;
      return { label: d.code, placed, searching: group.length - placed };
    });
  } else {
    const levels = ["Licence 1", "Licence 2", "Licence 3", "Master 1", "Master 2"];
    chartRows = levels.map((level) => {
      const group = students.filter((s) => (s.level ?? "") === level);
      const placed = group.filter((s) => s.internships.some((i) => i.status === "ACTIF")).length;
      return { label: level, placed, searching: group.length - placed };
    });
  }

  // File d'actions prioritaires : conventions à viser (chef) ou à signer (admin).
  // Le Maître de Mémoire n'intervient pas dans le circuit — liste vide.
  const actions: PriorityAction[] = [];
  if (!ctx.isSupervisor) {
    const actionWhere = ctx.isChef
      ? {
          OR: [
            { departmentId: ctx.departmentId },
            { intern: { departmentId: ctx.departmentId } },
          ],
          signedStudent: true,
          signedCompany: true,
          pedagogicalApproved: false,
        }
      : {
          intern: { universityId: ctx.universityId },
          signedStudent: true,
          signedCompany: true,
          pedagogicalApproved: true,
          signedUniversity: false,
        };
    const pendingConventions = await db.convention.findMany({
      where: actionWhere,
      include: { department: { select: { code: true } } },
      orderBy: { updatedAt: "desc" },
      take: 6,
    });
    actions.push(
      ...pendingConventions.map((c) => ({
        conventionId: c.id,
        reference: c.reference,
        studentName: c.studentName,
        position: c.position,
        departmentCode: c.department?.code ?? null,
        kind: (ctx.isChef ? "visa" : "signature") as "visa" | "signature",
        label: ctx.isChef
          ? `Visa pédagogique à accorder — ${c.studentName}`
          : `Signature finale à apposer — ${c.studentName}`,
      })),
    );
  }

  const kpis: EtabKpis = {
    students: studentCount,
    placementRate,
    pendingConventions: pendingCount,
    activeInterns: activeCount,
  };

  return { kpis, chartRows, actions };
}

/* ============================== ÉTUDIANTS ============================== */

export interface EtabStudentRow {
  id: string;
  /** Identifiant du stage (Intern) actif ou terminé — pour l'affectation du mémoire. */
  internId: string | null;
  fullName: string;
  matricule: string;
  email: string;
  phone: string | null;
  departmentCode: string | null;
  departmentName: string | null;
  specialty: string | null;
  fieldOfStudy: string | null;
  level: string | null;
  headName: string | null;
  companyName: string | null;
  position: string | null;
  stageStatus: "ACTIF" | "TERMINE" | "RECHERCHE";
  currentWeek: number | null;
  totalWeeks: number | null;
  startDate: Date | null;
  endDate: Date | null;
  skills: string[];
  cvUrl: string | null;
  conventionRef: string | null;
  conventionState: { signedStudent: boolean; signedCompany: boolean; pedagogicalApproved: boolean; signedUniversity: boolean } | null;
  thesisSupervisorId: string | null;
  thesisSupervisorName: string | null;
}

export async function getStudentsData(ctx: EtablissementContext, search?: string): Promise<EtabStudentRow[]> {
  const headByDepartment = await db.universityMember.findMany({
    where: { universityId: ctx.universityId, role: "HEAD_OF_DEPARTMENT" },
    select: { departmentId: true, user: { select: { fullName: true } } },
  });
  const headMap = new Map(headByDepartment.filter((m) => m.departmentId).map((m) => [m.departmentId as string, m.user.fullName]));

  const students = await db.studentProfile.findMany({
    where: {
      universityId: ctx.universityId,
      ...(ctx.isSupervisor
        ? { internships: { some: { thesisSupervisorId: ctx.memberId } } }
        : ctx.departmentScope
          ? { departmentId: ctx.departmentScope.departmentId }
          : {}),
      ...(search && search.trim().length >= 2
        ? {
            OR: [
              { user: { fullName: { contains: search.trim() } } },
              { matricule: { contains: search.trim() } },
            ],
          }
        : {}),
    },
    include: {
      user: { select: { fullName: true, email: true } },
      department: { select: { code: true, name: true } },
      internships: {
        include: {
          company: { select: { name: true } },
          thesisSupervisor: { include: { user: { select: { fullName: true } } } },
          conventions: { select: { reference: true, signedStudent: true, signedCompany: true, pedagogicalApproved: true, signedUniversity: true } },
        },
      },
    },
    orderBy: { matricule: "asc" },
  });

  return students.map((s) => {
    const active = s.internships.find((i) => i.status === "ACTIF") ?? null;
    const done = s.internships.find((i) => i.status === "TERMINE") ?? null;
    const stage = active ?? done;
    const computeWeek = (start: Date, end: Date, total: number) => {
      const span = Math.max(end.getTime() - start.getTime(), 7 * 86400000);
      const w = Math.floor(((Date.now() - start.getTime()) / span) * total) + 1;
      return Math.min(Math.max(w, 1), total);
    };
    const convention = stage?.conventions[0] ?? null;
    return {
      id: s.id,
      internId: stage?.id ?? null,
      fullName: s.user.fullName,
      matricule: s.matricule,
      email: s.user.email,
      phone: s.phone,
      departmentCode: s.department?.code ?? null,
      departmentName: s.department?.name ?? null,
      specialty: s.specialty,
      fieldOfStudy: s.fieldOfStudy,
      level: s.level,
      headName: s.departmentId ? headMap.get(s.departmentId) ?? null : null,
      companyName: stage?.company.name ?? null,
      position: stage?.position ?? null,
      stageStatus: active ? "ACTIF" : done ? "TERMINE" : "RECHERCHE",
      currentWeek: active ? computeWeek(active.startDate, active.endDate, active.totalWeeks) : null,
      totalWeeks: active ? active.totalWeeks : null,
      startDate: stage?.startDate ?? null,
      endDate: stage?.endDate ?? null,
      skills: s.skills,
      cvUrl: s.cvUrl,
      conventionRef: convention?.reference ?? null,
      conventionState: convention
        ? {
            signedStudent: convention.signedStudent,
            signedCompany: convention.signedCompany,
            pedagogicalApproved: convention.pedagogicalApproved,
            signedUniversity: convention.signedUniversity,
          }
        : null,
      thesisSupervisorId: stage?.thesisSupervisorId ?? null,
      thesisSupervisorName: stage?.thesisSupervisor?.user.fullName ?? null,
    };
  });
}

/* ============================== CONVENTIONS ============================== */

export interface ConventionRow {
  id: string;
  reference: string;
  studentName: string;
  position: string;
  departmentCode: string | null;
  companyName: string;
  studentSpecialty: string | null;
  studentLevel: string | null;
  signedStudent: boolean;
  signedCompany: boolean;
  pedagogicalApproved: boolean;
  pedagogicalNote: string | null;
  signedUniversity: boolean;
  status: string;
  startDate: Date | null;
  endDate: Date | null;
  missions: string | null;
  updatedAt: Date;
}

export async function getConventionsData(ctx: EtablissementContext): Promise<ConventionRow[]> {
  const conventions = await db.convention.findMany({
    where: {
      internId: { not: null },
      ...(ctx.isChef
        ? {
            OR: [
              { departmentId: ctx.departmentId },
              { intern: { departmentId: ctx.departmentId } },
            ],
          }
        : ctx.isSupervisor
          ? { intern: { thesisSupervisorId: ctx.memberId } }
          : { intern: { universityId: ctx.universityId } }),
    },
    include: {
      company: { select: { name: true } },
      department: { select: { code: true } },
      intern: {
        select: {
          position: true,
          startDate: true,
          endDate: true,
          student: { select: { specialty: true, level: true } },
          candidature: { select: { offer: { select: { missions: true } } } },
        },
      },
    },
    orderBy: [{ pedagogicalApproved: "asc" }, { updatedAt: "desc" }],
  });

  return conventions.map((c) => ({
    id: c.id,
    reference: c.reference,
    studentName: c.studentName,
    position: c.intern?.position ?? c.position,
    departmentCode: c.department?.code ?? null,
    companyName: c.company.name,
    studentSpecialty: c.intern?.student?.specialty ?? null,
    studentLevel: c.intern?.student?.level ?? null,
    signedStudent: c.signedStudent,
    signedCompany: c.signedCompany,
    pedagogicalApproved: c.pedagogicalApproved,
    pedagogicalNote: c.pedagogicalNote,
    signedUniversity: c.signedUniversity,
    status: c.status,
    startDate: c.intern?.startDate ?? c.startDate,
    endDate: c.intern?.endDate ?? c.endDate,
    missions: c.intern?.candidature?.offer?.missions ?? null,
    updatedAt: c.updatedAt,
  }));
}

/* ============================== SUIVI DES STAGES ============================== */

export interface SuiviRow {
  internId: string;
  studentName: string;
  matricule: string;
  position: string;
  companyName: string;
  departmentCode: string | null;
  tutorName: string | null;
  startDate: Date;
  endDate: Date;
  totalWeeks: number;
  currentWeek: number;
  presenceRate: number;
  sheetsCount: number;
  journals: { week: number; content: string; createdAt: Date }[];
  tasksDone: number;
  tasksTotal: number;
}

export async function getSuiviData(ctx: EtablissementContext): Promise<SuiviRow[]> {
  const interns = await db.intern.findMany({
    where: {
      ...ctx.internScope,
      status: "ACTIF",
    },
    include: {
      company: { select: { name: true } },
      department: { select: { code: true } },
      tutor: { select: { name: true } },
      tasks: { select: { status: true } },
      presenceSheets: { select: { daysPresent: true, totalDays: true } },
      journals: { orderBy: { week: "asc" }, select: { week: true, content: true, createdAt: true } },
    },
    orderBy: { startDate: "asc" },
  });

  return interns.map((i) => {
    const span = Math.max(i.endDate.getTime() - i.startDate.getTime(), 7 * 86400000);
    const week = Math.min(Math.max(Math.floor(((Date.now() - i.startDate.getTime()) / span) * i.totalWeeks) + 1, 1), i.totalWeeks);
    const presence = i.presenceSheets.length
      ? Math.round(
          (i.presenceSheets.reduce((acc, s) => acc + s.daysPresent / Math.max(s.totalDays, 1), 0) /
            i.presenceSheets.length) *
            100,
        )
      : 0;
    return {
      internId: i.id,
      studentName: i.name,
      matricule: i.matricule,
      position: i.position,
      companyName: i.company.name,
      departmentCode: i.department?.code ?? null,
      tutorName: i.tutor?.name ?? null,
      startDate: i.startDate,
      endDate: i.endDate,
      totalWeeks: i.totalWeeks,
      currentWeek: week,
      presenceRate: presence,
      sheetsCount: i.presenceSheets.length,
      journals: i.journals,
      tasksDone: i.tasks.filter((t) => t.status === "DONE").length,
      tasksTotal: i.tasks.length,
    };
  });
}

/* ============================== ÉVALUATIONS ============================== */

export interface EvaluationRow {
  id: string;
  studentName: string;
  matricule: string;
  departmentCode: string | null;
  level: string | null;
  position: string;
  companyName: string;
  technique: number;
  ponctualite: number;
  autonomie: number;
  espritEquipe: number;
  average: number;
  appreciation: string;
  finalized: boolean;
  attestationRef: string | null;
  attestationContent: string | null;
}

export async function getEvaluationsData(ctx: EtablissementContext): Promise<EvaluationRow[]> {
  const interns = await db.intern.findMany({
    where: {
      ...ctx.internScope,
      status: "TERMINE",
    },
    include: {
      company: { select: { name: true } },
      department: { select: { code: true } },
      student: { select: { level: true } },
      evaluation: {
        select: {
          id: true,
          technique: true,
          ponctualite: true,
          autonomie: true,
          espritEquipe: true,
          appreciation: true,
          finalized: true,
        },
      },
      attestation: { select: { reference: true, content: true } },
    },
    orderBy: { endDate: "desc" },
  });

  return interns.map((i) => {
    const e = i.evaluation;
    return {
      id: i.evaluation?.id ?? i.id,
      studentName: i.name,
      matricule: i.matricule,
      departmentCode: i.department?.code ?? null,
      level: i.student?.level ?? null,
      position: i.position,
      companyName: i.company.name,
      technique: e?.technique ?? 0,
      ponctualite: e?.ponctualite ?? 0,
      autonomie: e?.autonomie ?? 0,
      espritEquipe: e?.espritEquipe ?? 0,
      average: e ? Math.round(((e.technique + e.ponctualite + e.autonomie + e.espritEquipe) / 4) * 10) / 10 : 0,
      appreciation: e?.appreciation ?? "",
      finalized: e?.finalized ?? false,
      attestationRef: i.attestation?.reference ?? null,
      attestationContent: i.attestation?.content ?? null,
    };
  });
}

/* ============================== DÉPARTEMENTS ============================== */

export interface DepartmentRow {
  id: string;
  name: string;
  code: string;
  specialties: string[];
  students: number;
  placed: number;
  headName: string | null;
  headEmail: string | null;
  headMemberId: string | null;
}

export async function getDepartmentsData(universityId: string): Promise<DepartmentRow[]> {
  const departments = await db.department.findMany({
    where: { universityId },
    orderBy: { code: "asc" },
    include: {
      members: { where: { role: "HEAD_OF_DEPARTMENT" }, include: { user: { select: { fullName: true, email: true } } }, take: 1 },
      students: { select: { id: true, internships: { select: { id: true, status: true } } } },
    },
  });
  return departments.map((d) => {
    const head = d.members[0] ?? null;
    return {
      id: d.id,
      name: d.name,
      code: d.code,
      specialties: d.specialties,
      students: d.students.length,
      placed: d.students.filter((s) => s.internships.some((i) => i.status === "ACTIF")).length,
      headName: head?.user.fullName ?? null,
      headEmail: head?.user.email ?? null,
      headMemberId: head?.id ?? null,
    };
  });
}

/* ============================== ENCADREMENT (MAÎTRE DE MÉMOIRE) ============================== */

export type ThesisStatus = "A_VALIDER" | "TOPIC_APPROVED" | "REVISION_REQUESTED" | "READY_TO_DEFEND";

export interface EncadrementRow {
  internId: string;
  studentName: string;
  matricule: string;
  email: string;
  phone: string | null;
  position: string;
  companyName: string;
  departmentCode: string | null;
  level: string | null;
  specialty: string | null;
  thesisTitle: string | null;
  thesisTopic: string | null;
  thesisPlan: string | null;
  thesisFileUrl: string | null;
  thesisStatus: ThesisStatus;
  supervisorFeedback: string | null;
  approvedToDefendAt: Date | null;
  tutor: { name: string; email: string; phone: string | null; position: string | null } | null;
  status: "ACTIF" | "TERMINE";
  startDate: Date;
  endDate: Date;
  totalWeeks: number;
  currentWeek: number;
  presenceRate: number;
  journals: { week: number; content: string; createdAt: Date }[];
  tasksDone: number;
  tasksTotal: number;
  evaluation: {
    technique: number;
    ponctualite: number;
    autonomie: number;
    espritEquipe: number;
    average: number;
    appreciation: string;
    finalized: boolean;
  } | null;
}

/**
 * Stages encadrés par le Maître de Mémoire connecté (actifs + terminés) :
 * intitulé du mémoire, progression, assiduité, journaux hebdomadaires et
 * évaluation finale de l'entreprise.
 */
export async function getEncadrementData(ctx: EtablissementContext): Promise<EncadrementRow[]> {
  const interns = await db.intern.findMany({
    where: { ...ctx.internScope, thesisSupervisorId: ctx.memberId },
    include: {
      company: { select: { name: true } },
      department: { select: { code: true } },
      student: { select: { level: true, specialty: true, phone: true } },
      tutor: { select: { name: true, email: true, phone: true, position: true } },
      tasks: { select: { status: true } },
      presenceSheets: { select: { daysPresent: true, totalDays: true } },
      journals: { orderBy: { week: "asc" }, select: { week: true, content: true, createdAt: true } },
      evaluation: {
        select: {
          technique: true,
          ponctualite: true,
          autonomie: true,
          espritEquipe: true,
          appreciation: true,
          finalized: true,
        },
      },
    },
    orderBy: [{ status: "asc" }, { startDate: "desc" }],
  });

  return interns.map((i) => {
    const span = Math.max(i.endDate.getTime() - i.startDate.getTime(), 7 * 86400000);
    const week = Math.min(
      Math.max(Math.floor(((Date.now() - i.startDate.getTime()) / span) * i.totalWeeks) + 1, 1),
      i.totalWeeks,
    );
    const presence = i.presenceSheets.length
      ? Math.round(
          (i.presenceSheets.reduce((acc, s) => acc + s.daysPresent / Math.max(s.totalDays, 1), 0) /
            i.presenceSheets.length) *
            100,
        )
      : 0;
    const e = i.evaluation;
    return {
      internId: i.id,
      studentName: i.name,
      matricule: i.matricule,
      email: i.email,
      phone: i.student?.phone ?? null,
      position: i.position,
      companyName: i.company.name,
      departmentCode: i.department?.code ?? null,
      level: i.student?.level ?? null,
      specialty: i.student?.specialty ?? null,
      thesisTitle: i.thesisTitle,
      thesisTopic: i.thesisTopic,
      thesisPlan: i.thesisPlan,
      thesisFileUrl: i.thesisFileUrl,
      thesisStatus: i.thesisStatus as ThesisStatus,
      supervisorFeedback: i.supervisorFeedback,
      approvedToDefendAt: i.approvedToDefendAt,
      tutor: i.tutor
        ? { name: i.tutor.name, email: i.tutor.email, phone: i.tutor.phone, position: i.tutor.position }
        : null,
      status: i.status as "ACTIF" | "TERMINE",
      startDate: i.startDate,
      endDate: i.endDate,
      totalWeeks: i.totalWeeks,
      currentWeek: week,
      presenceRate: presence,
      journals: i.journals,
      tasksDone: i.tasks.filter((t) => t.status === "DONE").length,
      tasksTotal: i.tasks.length,
      evaluation: e
        ? {
            technique: e.technique,
            ponctualite: e.ponctualite,
            autonomie: e.autonomie,
            espritEquipe: e.espritEquipe,
            average: Math.round(((e.technique + e.ponctualite + e.autonomie + e.espritEquipe) / 4) * 10) / 10,
            appreciation: e.appreciation,
            finalized: e.finalized,
          }
        : null,
    };
  });
}

/* ============================== MAÎTRES DE MÉMOIRE (CHEF) ============================== */

export interface SupervisorRow {
  memberId: string;
  userId: string;
  fullName: string;
  email: string;
  title: string | null;
  grade: string | null;
  avatarUrl: string | null;
  profileCompleted: boolean;
  workload: number;
  maxWorkload: number;
  students: { name: string; matricule: string; level: string | null; thesisTitle: string | null; status: string }[];
}

/** Charge maximale d'encadrement d'un Maître de Mémoire. */
export const SUPERVISOR_WORKLOAD_LIMIT = 6;

/**
 * Maîtres de Mémoire rattachés au département du Chef connecté : charge
 * d'encadrement (stagiaires supervisés) et étudiants affectés.
 */
export async function getSupervisorsData(ctx: EtablissementContext): Promise<SupervisorRow[]> {
  const supervisors = await db.universityMember.findMany({
    where: {
      universityId: ctx.universityId,
      role: "ACADEMIC_SUPERVISOR",
      ...(ctx.departmentId ? { OR: [{ departmentId: ctx.departmentId }, { departmentId: null }] } : {}),
    },
    include: {
      user: { select: { id: true, fullName: true, email: true, avatarUrl: true, profileCompleted: true } },
      supervisedInternships: {
        select: {
          id: true,
          name: true,
          matricule: true,
          thesisTitle: true,
          status: true,
          student: { select: { level: true } },
        },
        orderBy: { matricule: "asc" },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  return supervisors.map((s) => ({
    memberId: s.id,
    userId: s.user.id,
    fullName: s.user.fullName,
    email: s.user.email,
    title: s.title,
    grade: s.title?.split("—")[0]?.trim() ?? null,
    avatarUrl: s.user.avatarUrl,
    profileCompleted: s.user.profileCompleted,
    workload: s.supervisedInternships.length,
    maxWorkload: SUPERVISOR_WORKLOAD_LIMIT,
    students: s.supervisedInternships.slice(0, 8).map((i) => ({
      name: i.name,
      matricule: i.matricule,
      level: i.student?.level ?? null,
      thesisTitle: i.thesisTitle,
      status: i.status,
    })),
  }));
}

/** Étudiants du département du chef (pour l'affectation d'un Maître de Mémoire). */
export async function getDepartmentInternsForAssignment(
  ctx: EtablissementContext,
): Promise<{ id: string; name: string; matricule: string; thesisSupervisorId: string | null; supervisorName: string | null }[]> {
  if (!ctx.departmentId) return [];
  const interns = await db.intern.findMany({
    where: { departmentId: ctx.departmentId, status: "ACTIF" },
    select: {
      id: true,
      name: true,
      matricule: true,
      thesisSupervisorId: true,
      thesisSupervisor: { select: { user: { select: { fullName: true } } } },
    },
    orderBy: { matricule: "asc" },
    take: 40,
  });
  return interns.map((i) => ({
    id: i.id,
    name: i.name,
    matricule: i.matricule,
    thesisSupervisorId: i.thesisSupervisorId,
    supervisorName: i.thesisSupervisor?.user.fullName ?? null,
  }));
}

/* =================== ESPACE PRIVÉ D'ENCADREMENT DU MÉMOIRE =================== */

/** Décodage commun des jalons stockés en Json ("1"/"0"). */
export function decodeThesisMilestones(raw: unknown): boolean[] {
  const base = [false, false, false, false, false];
  if (Array.isArray(raw)) {
    for (let i = 0; i < 5; i += 1) base[i] = raw[i] === "1" || raw[i] === 1 || raw[i] === true;
  }
  return base;
}

export interface ThesisRevisionRow {
  id: string;
  versionLabel: string;
  fileUrl: string | null;
  studentNote: string | null;
  supervisorNote: string | null;
  aiAnalysis: string | null;
  createdAtISO: string;
}

export interface SupervisionSessionRow {
  id: string;
  scheduledAtISO: string;
  mode: string;
  locationOrUrl: string;
  agenda: string;
  minutes: string | null;
  completed: boolean;
}

export interface MemorantDetail {
  internId: string;
  milestones: boolean[];
  revisions: ThesisRevisionRow[];
  sessions: SupervisionSessionRow[];
  /** Thèmes similaires déjà pris dans le même département (alerte doublon). */
  duplicateThemes: { studentName: string; thesisTitle: string }[];
  defenseStatus: "NOT_DEPOSITED" | "DEPOSITED" | "MISSING_DOCS" | "VALIDATED_FOR_JURY" | "SCHEDULED" | "DEFENDED";
  finalReportUrl: string | null;
  finalDefenseGrade: number | null;
  finalMention: string | null;
}

export interface MemorantsPayload {
  memberName: string;
  memberTitle: string | null;
  universityName: string;
  universityAcronym: string;
  stages: EncadrementRow[];
  details: Record<string, MemorantDetail>;
}

/**
 * Charge, pour chaque mémorant du Maître de Mémoire connecté : les jalons
 * académiques, l'historique des versions (ThesisRevision), les séances
 * d'encadrement (SupervisionSession), le circuit soutenance et les doublons
 * de thème au sein du même département (similarité de titres par recouvrement
 * de mots significatifs).
 */
export async function getMemorantsPayload(ctx: EtablissementContext): Promise<MemorantsPayload> {
  const rows = await getEncadrementData(ctx);
  const internIds = rows.map((r) => r.internId);
  if (internIds.length === 0) {
    return {
      memberName: ctx.memberName,
      memberTitle: ctx.memberTitle,
      universityName: ctx.universityName,
      universityAcronym: ctx.universityAcronym,
      stages: rows,
      details: {},
    };
  }

  const [revisions, sessions, deptInterns] = await Promise.all([
    db.thesisRevision.findMany({
      where: { internshipId: { in: internIds } },
      orderBy: { createdAt: "desc" },
    }),
    db.supervisionSession.findMany({
      where: { internshipId: { in: internIds } },
      orderBy: { scheduledAt: "desc" },
    }),
    db.intern.findMany({
      where: { universityId: ctx.universityId, thesisStatus: { in: ["TOPIC_APPROVED", "READY_TO_DEFEND"] } },
      select: {
        id: true,
        name: true,
        thesisTitle: true,
        departmentId: true,
        student: { select: { departmentId: true } },
      },
    }),
  ]);

  // Détection de doublons de thème au sein d'un même département :
  // recouvrement de mots significatifs (> 55 %) entre deux intitulés.
  const STOP_WORDS = new Set([
    "le", "la", "les", "de", "des", "du", "et", "au", "aux", "dans", "pour", "sur", "par", "une", "un",
    "cas", "impact", "etude", "étude", "analyse", "gestion", "contribution", "role", "rôle",
  ]);
  const tokenize = (title: string): Set<string> =>
    new Set(
      title
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9\s]/g, " ")
        .split(/\s+/)
        .filter((t) => t.length > 3 && !STOP_WORDS.has(t)),
    );

  const deptOf = new Map<string, string | null>();
  for (const i of deptInterns) {
    deptOf.set(i.id, i.student?.departmentId ?? i.departmentId ?? null);
  }
  const myInternDept = new Map<string, string | null>();
  for (const r of rows) myInternDept.set(r.internId, deptOf.get(r.internId) ?? null);

  const details: Record<string, MemorantDetail> = {};
  for (const row of rows) {
    const myDept = myInternDept.get(row.internId) ?? null;
    const myTokens = tokenize(row.thesisTitle ?? row.position);
    const duplicates: { studentName: string; thesisTitle: string }[] = [];
    if (row.thesisTitle && myDept) {
      for (const other of deptInterns) {
        if (other.id === row.internId) continue;
        if ((deptOf.get(other.id) ?? null) !== myDept) continue;
        const otherTokens = tokenize(other.thesisTitle ?? "");
        if (otherTokens.size === 0 || myTokens.size === 0) continue;
        let shared = 0;
        for (const t of myTokens) if (otherTokens.has(t)) shared += 1;
        const overlap = shared / Math.min(myTokens.size, otherTokens.size);
        if (overlap >= 0.55) {
          duplicates.push({ studentName: other.name, thesisTitle: other.thesisTitle ?? "—" });
        }
      }
    }

    const internRevisions = revisions.filter((r) => r.internshipId === row.internId);
    const internSessions = sessions.filter((s) => s.internshipId === row.internId);
    const intern = await db.intern.findUnique({
      where: { id: row.internId },
      select: {
        thesisMilestones: true,
        defenseStatus: true,
        finalReportUrl: true,
        finalDefenseGrade: true,
        finalMention: true,
      },
    });

    // Jalon 0 « Thème validé » et jalon 4 « Bon à Soutenir » : dérivés du circuit officiel.
    const stored = decodeThesisMilestones(intern?.thesisMilestones);
    const milestones = [...stored];
    milestones[0] = row.thesisStatus === "TOPIC_APPROVED" || row.thesisStatus === "READY_TO_DEFEND";
    milestones[4] = row.thesisStatus === "READY_TO_DEFEND";

    details[row.internId] = {
      internId: row.internId,
      milestones,
      revisions: internRevisions.map((r) => ({
        id: r.id,
        versionLabel: r.versionLabel,
        fileUrl: r.fileUrl,
        studentNote: r.studentNote,
        supervisorNote: r.supervisorNote,
        aiAnalysis: r.aiAnalysis,
        createdAtISO: r.createdAt.toISOString(),
      })),
      sessions: internSessions.map((s) => ({
        id: s.id,
        scheduledAtISO: s.scheduledAt.toISOString(),
        mode: s.mode,
        locationOrUrl: s.locationOrUrl,
        agenda: s.agenda,
        minutes: s.minutes,
        completed: s.completed,
      })),
      duplicateThemes: duplicates,
      defenseStatus: intern?.defenseStatus ?? "NOT_DEPOSITED",
      finalReportUrl: intern?.finalReportUrl ?? null,
      finalDefenseGrade: intern?.finalDefenseGrade ?? null,
      finalMention: intern?.finalMention ?? null,
    };
  }

  return {
    memberName: ctx.memberName,
    memberTitle: ctx.memberTitle,
    universityName: ctx.universityName,
    universityAcronym: ctx.universityAcronym,
    stages: rows,
    details,
  };
}

/* ================= SOUTENANCES & REQUÊTES (CHEF DE DÉPARTEMENT) ================= */

export interface DefenseRow {
  internId: string;
  studentName: string;
  matricule: string;
  level: string | null;
  specialty: string | null;
  thesisTitle: string | null;
  position: string;
  companyName: string;
  thesisStatus: ThesisStatus;
  approvedToDefendAt: Date | null;
  defenseStatus: "NOT_DEPOSITED" | "DEPOSITED" | "MISSING_DOCS" | "VALIDATED_FOR_JURY" | "SCHEDULED" | "DEFENDED";
  finalReportUrl: string | null;
  depositedAtISO: string | null;
  departmentRemark: string | null;
  defenseDateISO: string | null;
  defenseRoom: string | null;
  juryPresident: string | null;
  juryExaminer: string | null;
  supervisorName: string | null;
  companyGrade: number | null;
  companyGradeFinalized: boolean;
  finalDefenseGrade: number | null;
  finalMention: string | null;
}

/** Dossiers de soutenance de la filière du Chef (dépôts + prêts à soutenir). */
export async function getSoutenancesData(ctx: EtablissementContext): Promise<DefenseRow[]> {
  if (!ctx.departmentId) return [];
  const interns = await db.intern.findMany({
    where: { departmentId: ctx.departmentId },
    include: {
      company: { select: { name: true } },
      student: { select: { level: true, specialty: true } },
      thesisSupervisor: { select: { user: { select: { fullName: true } } } },
      evaluation: { select: { technique: true, ponctualite: true, autonomie: true, espritEquipe: true, finalized: true } },
    },
    orderBy: [{ defenseStatus: "desc" }, { updatedAt: "desc" }],
  });

  return interns
    .filter((i) => i.defenseStatus !== "NOT_DEPOSITED" || i.thesisStatus === "READY_TO_DEFEND")
    .map((i) => {
      const e = i.evaluation;
      return {
        internId: i.id,
        studentName: i.name,
        matricule: i.matricule,
        level: i.student?.level ?? null,
        specialty: i.student?.specialty ?? null,
        thesisTitle: i.thesisTitle,
        position: i.position,
        companyName: i.company.name,
        thesisStatus: i.thesisStatus as ThesisStatus,
        approvedToDefendAt: i.approvedToDefendAt,
        defenseStatus: i.defenseStatus,
        finalReportUrl: i.finalReportUrl,
        depositedAtISO: i.depositedAt ? i.depositedAt.toISOString() : null,
        departmentRemark: i.departmentRemark,
        defenseDateISO: i.defenseDate ? i.defenseDate.toISOString() : null,
        defenseRoom: i.defenseRoom,
        juryPresident: i.juryPresident,
        juryExaminer: i.juryExaminer,
        supervisorName: i.thesisSupervisor?.user.fullName ?? null,
        companyGrade: e
          ? Math.round(((e.technique + e.ponctualite + e.autonomie + e.espritEquipe) / 4) * 5 * 2) / 2
          : null,
        companyGradeFinalized: e?.finalized ?? false,
        finalDefenseGrade: i.finalDefenseGrade,
        finalMention: i.finalMention,
      };
    });
}

export interface DepartmentRequestRow {
  id: string;
  studentName: string;
  matricule: string;
  subject: string;
  message: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  adminReply: string | null;
  createdAtISO: string;
  repliedAtISO: string | null;
}

/** Requêtes officielles des étudiants de la filière du Chef. */
export async function getDepartmentRequestsData(ctx: EtablissementContext): Promise<DepartmentRequestRow[]> {
  if (!ctx.departmentId) return [];
  const requests = await db.departmentRequest.findMany({
    where: { departmentId: ctx.departmentId },
    include: { student: { select: { matricule: true, user: { select: { fullName: true } } } } },
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    take: 60,
  });
  return requests.map((r) => ({
    id: r.id,
    studentName: r.student.user.fullName,
    matricule: r.student.matricule,
    subject: r.subject,
    message: r.message,
    status: r.status as "PENDING" | "APPROVED" | "REJECTED",
    adminReply: r.adminReply,
    createdAtISO: r.createdAt.toISOString(),
    repliedAtISO: r.updatedAt.toISOString(),
  }));
}
