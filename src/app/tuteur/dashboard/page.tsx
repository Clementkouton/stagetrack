/**
 * Tableau de bord du Tuteur / Maître de Stage : 4 KPI personnels
 * (mes stagiaires actifs, feuilles de présence à valider, journaux sans
 * retour, évaluations à finaliser) + actions urgentes du périmètre tutorId.
 */
import { db } from "@/lib/db";
import { getEntrepriseInternWhere } from "@/lib/entreprise-data";
import { getSessionUser } from "@/lib/session";
import { TuteurDashboard } from "@/components/entreprise/tuteur-dashboard";

export const dynamic = "force-dynamic";

export default async function TuteurDashboardPage() {
  const sessionUser = await getSessionUser();
  const internWhere = await getEntrepriseInternWhere();

  const [internsActifs, presencesToValidate, journalsWithoutFeedback, tasksInReview, evaluations] = await Promise.all([
    db.intern.findMany({
      where: { ...internWhere, status: "ACTIF", deletedAt: null },
      orderBy: { name: "asc" },
      select: { id: true, name: true, position: true, startDate: true, totalWeeks: true, endDate: true },
    }),
    db.presenceSheet.findMany({
      where: { status: "A_VALIDER", intern: internWhere },
      include: { intern: { select: { id: true, name: true, position: true } } },
      orderBy: { submittedAt: "asc" },
    }),
    db.weeklyJournal.findMany({
      where: { intern: internWhere, tutorFeedback: null },
      include: { intern: { select: { id: true, name: true, position: true } } },
      orderBy: { week: "desc" },
    }),
    db.internshipTask.findMany({
      where: { intern: internWhere, status: { in: ["IN_REVIEW", "TODO"] } },
      include: { intern: { select: { id: true, name: true, position: true } } },
      orderBy: { updatedAt: "desc" },
      take: 8,
    }),
    db.evaluation.findMany({
      where: { intern: internWhere, finalized: false },
      select: { internId: true, intern: { select: { name: true, position: true, status: true } } },
    }),
  ]);

  return (
    <TuteurDashboard
      tutorName={sessionUser?.fullName ?? "Tuteur"}
      kpis={{
        internsActifs: internsActifs.length,
        presencesToValidate: presencesToValidate.length,
        journalsWithoutFeedback: journalsWithoutFeedback.length,
        evaluationsToFinalize: evaluations.length,
      }}
      interns={internsActifs.map((i) => ({
        id: i.id,
        name: i.name,
        position: i.position,
        currentWeek: Math.max(
          1,
          Math.min(i.totalWeeks, Math.floor((Date.now() - i.startDate.getTime()) / (7 * 86400000)) + 1),
        ),
        totalWeeks: i.totalWeeks,
      }))}
      presences={presencesToValidate.map((p) => ({
        id: p.id,
        internName: p.intern.name,
        periodLabel: p.periodLabel,
        daysPresent: p.daysPresent,
        totalDays: p.totalDays,
      }))}
      journals={journalsWithoutFeedback.slice(0, 6).map((j) => ({
        id: j.id,
        internId: j.intern.id,
        internName: j.intern.name,
        week: j.week,
      }))}
      tasks={tasksInReview.map((t) => ({
        id: t.id,
        internId: t.intern.id,
        internName: t.intern.name,
        title: t.title,
        status: t.status,
        week: t.week,
      }))}
      evaluations={evaluations.map((e) => ({
        internId: e.internId,
        internName: e.intern.name,
        position: e.intern.position,
      }))}
    />
  );
}
