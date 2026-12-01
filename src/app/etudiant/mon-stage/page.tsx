/**
 * Module 5 — Mon stage actif : récapitulatif (entreprise, tuteur, dates,
 * progression) + 3 onglets (Missions, Présences, Journal de bord) +
 * Messagerie Tripartite intégrée (étudiant · tuteur · maître de mémoire).
 */
import { db } from "@/lib/db";
import { getSessionDemoStudent } from "@/lib/etudiant-seed";
import { repairAcceptedStudentInternships } from "@/lib/internship-ensure";
import { computeCurrentWeek, currentWeekLabel, getDepartmentAnnouncementsForStudent, type AnnouncementItem } from "@/lib/etudiant-data";
import { DbErrorInline } from "@/components/etudiant/shell";
import { AnnouncementsBanner } from "@/components/etudiant/announcements-banner";
import { StageClient, type StageData } from "@/components/etudiant/stage-client";
import type { MemoirePriveData } from "@/components/etudiant/memoire-prive";
import { decodeThesisMilestones } from "@/lib/etablissement-data";
import { TripartiteChat } from "@/components/espace-membre/tripartite-chat";

export const dynamic = "force-dynamic";

async function loadStage(): Promise<{ ok: true; data: StageData | null } | { ok: false; error: string }> {
  try {
    const student = await getSessionDemoStudent();
    // Réparation rétroactive : toute candidature acceptée obtient son stage ACTIF lié.
    await repairAcceptedStudentInternships(student.id);
    const intern = await db.intern.findFirst({
      where: { studentId: student.id, status: { in: ["ACTIF", "TERMINE"] } },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      include: {
        company: { select: { name: true, city: true, sector: true } },
        tutor: { select: { id: true, name: true, email: true, role: true } },
        tasks: { orderBy: [{ week: "asc" }, { createdAt: "asc" }] },
        presenceSheets: { orderBy: { submittedAt: "desc" } },
        journals: { orderBy: [{ week: "desc" }, { createdAt: "desc" }] },
        conventions: { select: { reference: true, signedStudent: true, status: true } },
        thesisSupervisor: { select: { user: { select: { fullName: true } } } },
        student: { select: { departmentId: true, level: true, specialty: true } },
      },
    });

    if (!intern) return { ok: true, data: null };

    /* Stagiaire PROFESSIONNEL (hors cursus universitaire) : le circuit se
       limite au binôme Entreprise ↔ Stagiaire — pas de mémoire, pas d'espace
       académique privé, pas de Maître de Mémoire ni de Chef de Département. */
    const isDirectHire = intern.universityId === null && intern.departmentId === null;

    const currentWeek = computeCurrentWeek(intern.startDate, intern.endDate, intern.totalWeeks);

    // Admin RH de l'entreprise d'accueil (contact administratif du stagiaire pro).
    const adminRH = isDirectHire
      ? await db.teamMember.findFirst({
          where: { companyId: intern.companyId, role: "ADMIN_RH", active: true },
          orderBy: { createdAt: "asc" },
          select: { name: true, email: true, position: true },
        })
      : null;

    /* 🔒 Données de l'espace privé d'encadrement académique (jamais exposées à l'entreprise). */
    const [revisions, sessions, chefMember] = await Promise.all([
      db.thesisRevision.findMany({ where: { internshipId: intern.id }, orderBy: { createdAt: "desc" } }),
      db.supervisionSession.findMany({ where: { internshipId: intern.id }, orderBy: { scheduledAt: "desc" } }),
      intern.student?.departmentId
        ? db.universityMember.findFirst({
            where: { departmentId: intern.student.departmentId, role: "HEAD_OF_DEPARTMENT" },
            include: { user: { select: { fullName: true, email: true } } },
          })
        : Promise.resolve(null),
    ]);

    // Jalon 0 « Thème validé » et jalon 4 « Bon à Soutenir » dérivés du circuit officiel.
    const storedMilestones = decodeThesisMilestones(intern.thesisMilestones);
    const milestones = [...storedMilestones];
    const thesisStatusTyped = intern.thesisStatus as MemoirePriveData["thesisStatus"];
    milestones[0] = thesisStatusTyped === "TOPIC_APPROVED" || thesisStatusTyped === "READY_TO_DEFEND";
    milestones[4] = thesisStatusTyped === "READY_TO_DEFEND";

    const supervisorFull = intern.thesisSupervisorId
      ? await db.universityMember.findUnique({
          where: { id: intern.thesisSupervisorId },
          select: {
            title: true,
            user: { select: { fullName: true, email: true, avatarUrl: true } },
          },
        })
      : null;

    const academy: MemoirePriveData = {
      internshipId: intern.id,
      supervisor: supervisorFull
        ? {
            name: supervisorFull.user.fullName,
            grade: supervisorFull.title?.split("—")[0]?.trim() ?? null,
            email: supervisorFull.user.email,
            avatarUrl: supervisorFull.user.avatarUrl,
          }
        : null,
      chefWaiting: chefMember
        ? {
            fullName: chefMember.user.fullName,
            title: chefMember.title,
            email: chefMember.user.email,
          }
        : null,
      thesisTitle: intern.thesisTitle ?? "",
      thesisTopic: intern.thesisTopic ?? "",
      thesisPlan: intern.thesisPlan ?? "",
      level: intern.student?.level ?? null,
      specialty: intern.student?.specialty ?? null,
      position: intern.position,
      companyName: intern.company.name,
      thesisStatus: thesisStatusTyped,
      milestones,
      revisions: revisions.map((r) => ({
        id: r.id,
        versionLabel: r.versionLabel,
        fileUrl: r.fileUrl,
        studentNote: r.studentNote,
        supervisorNote: r.supervisorNote,
        aiAnalysis: r.aiAnalysis,
        createdAtISO: r.createdAt.toISOString(),
      })),
      sessions: sessions.map((s) => ({
        id: s.id,
        scheduledAtISO: s.scheduledAt.toISOString(),
        mode: s.mode,
        locationOrUrl: s.locationOrUrl,
        agenda: s.agenda,
        minutes: s.minutes,
        completed: s.completed,
      })),
    };
    return {
      ok: true,
      data: {
        intern: {
          id: intern.id,
          position: intern.position,
          company: intern.company.name,
          companyCity: intern.company.city,
          sector: intern.company.sector,
          tutorName: intern.tutor?.name ?? "Tuteur à assigner",
          tutorEmail: intern.tutor?.email ?? null,
          tutorRole: intern.tutor?.role ?? null,
          startDateISO: intern.startDate.toISOString(),
          endDateISO: intern.endDate.toISOString(),
          totalWeeks: intern.totalWeeks,
          currentWeek,
          weekLabel: currentWeekLabel(currentWeek, intern.startDate),
          onboarding: intern.onboarding.split("\n").filter(Boolean).map((line) => {
            const [, label, checked] = line.split("|");
            return { label: label ?? "", done: checked === "[x]" };
          }),
        },
        isDirectHire,
        companyAdmin: adminRH
          ? { name: adminRH.name, email: adminRH.email, position: adminRH.position }
          : null,
        tasks: intern.tasks.map((t) => ({
          id: t.id,
          title: t.title,
          description: t.description,
          week: t.week,
          status: t.status as "A_FAIRE" | "EN_COURS" | "VALIDE",
          aiSuggested: t.aiSuggested,
        })),
        presenceSheets: intern.presenceSheets.map((s) => ({
          id: s.id,
          periodLabel: s.periodLabel,
          daysPresent: s.daysPresent,
          totalDays: s.totalDays,
          status: s.status as "A_VALIDER" | "VALIDEE" | "REJETEE",
          submittedISO: s.submittedAt.toISOString(),
        })),
        journals: intern.journals.map((j) => ({
          id: j.id,
          week: j.week,
          content: j.content,
          createdISO: j.createdAt.toISOString(),
        })),
        convention:
          intern.conventions.length > 0
            ? {
                reference: intern.conventions[0].reference,
                signedStudent: intern.conventions[0].signedStudent,
                status: intern.conventions[0].status,
              }
            : null,
        thesis: {
          title: intern.thesisTitle ?? "",
          topic: intern.thesisTopic ?? "",
          plan: intern.thesisPlan ?? "",
          fileUrl: intern.thesisFileUrl,
          status: intern.thesisStatus as "A_VALIDER" | "TOPIC_APPROVED" | "REVISION_REQUESTED" | "READY_TO_DEFEND",
          feedback: intern.supervisorFeedback,
          supervisorName: intern.thesisSupervisor?.user.fullName ?? null,
        },
        academy: isDirectHire ? null : academy,
      },
    };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Erreur de base de données" };
  }
}

export default async function StudentStagePage() {
  const result = await loadStage();
  if (!result.ok) return <DbErrorInline message={result.error} />;

  // Le chat est résolu depuis la session : stage actif (ou le plus récent).
  const hasStage = result.data !== null;

  // Bandeau notes de service du département (dégradation silencieuse).
  let announcements: AnnouncementItem[] = [];
  try {
    const student = await getSessionDemoStudent();
    const profile = await db.studentProfile.findUnique({
      where: { id: student.id },
      select: { departmentId: true },
    });
    announcements = await getDepartmentAnnouncementsForStudent(profile?.departmentId ?? null);
  } catch {
    announcements = [];
  }

  const isDirectHire = result.data?.isDirectHire === true;

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-6">
      {/* Bandeau notes de service : réservé au parcours académique (département). */}
      {!isDirectHire ? <AnnouncementsBanner items={announcements} /> : null}
      <StageClient data={result.data} />
      <section aria-label="Messagerie de stage">
        <div className="mb-3">
          <h2 className="text-lg font-bold text-ink">
            {isDirectHire ? "Messagerie Entreprise" : "Messagerie Tripartite"}
          </h2>
          <p className="text-[13px] text-body">
            {!hasStage
              ? "La messagerie s'activera dès que votre candidature sera convertie en stage."
              : isDirectHire
                ? "Échangez en direct avec votre Maître de Stage (entreprise) : missions, présences, journal de bord."
                : "Discutez directement avec votre Maître de Stage (entreprise) et votre Maître de Mémoire (université) : missions, mémoire, corrections."}
          </p>
        </div>
        <TripartiteChat mode="auto" heightClass="h-[440px]" />
      </section>
    </div>
  );
}
