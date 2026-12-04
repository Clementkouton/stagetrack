/**
 * Vues serveur partagées de l'espace Tuteur / Maître de Stage.
 * -----------------------------------------------------------------
 * Utilisées à la fois par le dossier dédié /tuteur (profils COMPANY
 * non-admin) et par les pages /entreprise correspondantes (Admin RH) :
 * la portée des données vient de getEntrepriseInternWhere() — filtrée
 * sur tutorId pour un tuteur, sur companyId pour l'Admin RH.
 */
import { db } from "@/lib/db";
import {
  getEntrepriseCompanyId,
  getEntrepriseInternWhere,
} from "@/lib/entreprise-data";
import { InternsClient, type AmendmentRow, type IncidentRow, type InternCard } from "@/components/entreprise/interns-client";
import {
  SuiviClient,
  type JournalRow,
  type PresenceRow,
  type SuiviIntern,
  type TaskRow,
} from "@/components/entreprise/suivi-client";
import { EvaluationsClient, type EvaluableIntern } from "@/components/entreprise/evaluations-client";

/** Répertoire des stagiaires du périmètre courant (360° + coordination transverse). */
export async function StagiairesView() {
  const [internWhere, companyId] = await Promise.all([
    getEntrepriseInternWhere(),
    getEntrepriseCompanyId(),
  ]);
  // Tous les membres actifs de la société (Admin RH + Tuteurs) : cibles des
  // affectations « Maître de Stage » (recrutement direct, avenants TUTOR_CHANGE).
  const [interns, tutors] = await Promise.all([
    db.intern.findMany({
      where: internWhere,
      orderBy: [{ status: "asc" }, { name: "asc" }],
      include: {
        tutor: { select: { name: true } },
        department: { select: { name: true, code: true } },
        universityRef: { select: { name: true, acronym: true } },
        thesisSupervisor: {
          include: { user: { select: { fullName: true, email: true } } },
        },
        amendments: {
          orderBy: { createdAt: "desc" },
          include: { newTutor: { select: { name: true } } },
        },
        incidents: { orderBy: { createdAt: "desc" } },
      },
    }),
    db.teamMember.findMany({
      where: { companyId, active: true },
      orderBy: [{ role: "asc" }, { name: "asc" }],
      select: { id: true, name: true, position: true },
    }),
  ]);

  const rows: InternCard[] = interns.map((intern) => {
    const isActif = intern.status === "ACTIF";
    const elapsed = Math.floor((Date.now() - intern.startDate.getTime()) / (7 * 86400000));
    const currentWeek = isActif ? Math.max(1, Math.min(intern.totalWeeks, elapsed + 1)) : intern.totalWeeks;
    const amendments: AmendmentRow[] = intern.amendments.map((a) => ({
      id: a.id,
      type: a.type,
      details: a.details,
      newEndDate: a.newEndDate ? a.newEndDate.toISOString() : null,
      newTutorName: a.newTutor?.name ?? null,
      departmentApproved: a.departmentApproved,
      universitySigned: a.universitySigned,
      createdAt: a.createdAt.toISOString(),
    }));
    const incidents: IncidentRow[] = intern.incidents.map((inc) => ({
      id: inc.id,
      reportedByName: inc.reportedByName,
      severity: inc.severity,
      description: inc.description,
      resolved: inc.resolved,
      universityResolution: inc.universityResolution,
      createdAt: inc.createdAt.toISOString(),
    }));
    return {
      id: intern.id,
      name: intern.name,
      matricule: intern.matricule,
      university: intern.universityRef?.name ?? intern.university,
      department: intern.department ? `${intern.department.name} (${intern.department.code})` : null,
      email: intern.email,
      position: intern.position,
      tutorName: intern.tutor?.name ?? "Non assigné",
      thesisSupervisor: intern.thesisSupervisor
        ? {
            fullName: intern.thesisSupervisor.user.fullName,
            email: intern.thesisSupervisor.user.email,
            title: intern.thesisSupervisor.title,
          }
        : null,
      thesisTitle: intern.thesisTitle,
      thesisStatus: intern.thesisStatus,
      startDate: intern.startDate.toISOString(),
      endDate: intern.endDate.toISOString(),
      totalWeeks: intern.totalWeeks,
      currentWeek,
      status: intern.status,
      vivierTag: intern.vivierTag,
      onboarding: intern.onboarding.split("\n").filter(Boolean).map((line) => {
        const [, label, state] = line.split("|");
        return { label: label ?? "", done: state === "[x]" };
      }),
      academicYear: intern.academicYear,
      isConfidentialThesis: intern.isConfidentialThesis,
      scopingApprovedByTutor: intern.scopingApprovedByTutor,
      scopingApprovedBySupervisor: intern.scopingApprovedBySupervisor,
      midtermReviewNote: intern.midtermReviewNote,
      tutorInvitedToJury: intern.tutorInvitedToJury,
      defenseDate: intern.defenseDate ? intern.defenseDate.toISOString() : null,
      defenseRoom: intern.defenseRoom,
      amendments,
      incidents,
      isDirectHire: intern.universityId === null,
    };
  });

  return <InternsClient interns={rows} tutors={tutors} />;
}

/** Missions, feuilles de présence et journaux hebdomadaires du périmètre. */
export async function SuiviView() {
  const internWhere = await getEntrepriseInternWhere();
  const [interns, tasks, presences, journals] = await Promise.all([
    db.intern.findMany({
      where: { ...internWhere, status: "ACTIF", deletedAt: null },
      orderBy: { name: "asc" },
      select: { id: true, name: true, position: true, startDate: true, totalWeeks: true },
    }),
    db.internshipTask.findMany({
      where: { intern: internWhere },
      orderBy: [{ week: "desc" }, { createdAt: "desc" }],
      include: { intern: { select: { name: true } } },
    }),
    db.presenceSheet.findMany({
      where: { intern: internWhere },
      orderBy: [{ status: "asc" }, { submittedAt: "desc" }],
      include: { intern: { select: { name: true, position: true } } },
    }),
    db.weeklyJournal.findMany({
      where: { intern: internWhere },
      orderBy: { week: "desc" },
      include: { intern: { select: { name: true, position: true } } },
    }),
  ]);

  const now = Date.now();
  const suiviInterns: SuiviIntern[] = interns.map((i) => {
    const elapsed = Math.floor((now - i.startDate.getTime()) / (7 * 86400000));
    return {
      id: i.id,
      name: i.name,
      position: i.position,
      currentWeek: Math.max(1, Math.min(i.totalWeeks, elapsed + 1)),
      totalWeeks: i.totalWeeks,
    };
  });

  const taskRows: TaskRow[] = tasks.map((t) => ({
    id: t.id,
    internId: t.internId,
    internName: t.intern.name,
    title: t.title,
    description: t.description,
    week: t.week,
    status: t.status,
    aiSuggested: t.aiSuggested,
  }));

  const presenceRows: PresenceRow[] = presences.map((p) => ({
    id: p.id,
    internId: p.internId,
    internName: p.intern.name,
    position: p.intern.position,
    periodLabel: p.periodLabel,
    daysPresent: p.daysPresent,
    totalDays: p.totalDays,
    status: p.status,
    submittedAt: p.submittedAt.toISOString(),
  }));

  const journalRows: JournalRow[] = journals.map((j) => ({
    id: j.id,
    internId: j.internId,
    internName: j.intern.name,
    position: j.intern.position,
    week: j.week,
    content: j.content,
    tutorFeedback: j.tutorFeedback,
  }));

  return <SuiviClient interns={suiviInterns} tasks={taskRows} presences={presenceRows} journals={journalRows} />;
}

/** Grille d'évaluation /5 du périmètre courant. */
export async function EvaluationsView() {
  const internWhere = await getEntrepriseInternWhere();
  const interns = await db.intern.findMany({
    where: internWhere,
    orderBy: [{ status: "desc" }, { endDate: "desc" }],
    include: { evaluation: true },
  });

  const rows: EvaluableIntern[] = interns.map((intern) => ({
    id: intern.id,
    name: intern.name,
    matricule: intern.matricule,
    university: intern.university,
    position: intern.position,
    status: intern.status,
    endDate: intern.endDate.toISOString(),
    technique: intern.evaluation?.technique ?? 0,
    ponctualite: intern.evaluation?.ponctualite ?? 0,
    autonomie: intern.evaluation?.autonomie ?? 0,
    espritEquipe: intern.evaluation?.espritEquipe ?? 0,
    appreciation: intern.evaluation?.appreciation ?? "",
    recommandation: (intern.evaluation?.recommandation ?? "NEUTRE") as EvaluableIntern["recommandation"],
    finalized: intern.evaluation?.finalized ?? false,
  }));

  return <EvaluationsClient interns={rows} />;
}
