/**
 * Historique & Archives — Tuteur / Maître de Stage.
 * Stagiaires encadrés par le tuteur connecté (Intern.tutorId), par promotion
 * académique : grille d'évaluation finale, attestation PDF, CSV et impression.
 */
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getSessionUser, type SessionUser } from "@/lib/session";
import { academicYearOptions, academicYearWhere, computeCurrentAcademicYear } from "@/lib/academic-year";
import { TuteurHistoriqueClient, type ArchivedTutorInternRow } from "@/components/entreprise/tuteur-historique";
import { SessionDbError } from "@/components/system/session-db-error";

export const dynamic = "force-dynamic";

export default async function TuteurHistoriquePage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string }>;
}) {
  // Garde de session — JAMAIS de redirection vers /api/auth/logout (destruction
  // du cookie) : base indisponible → écran dédié (session préservée) ; session
  // absente/invalide → retour bénin à /auth.
  let sessionUser: SessionUser | null = null;
  try {
    sessionUser = await getSessionUser();
  } catch (error) {
    console.error("[tuteur/historique] Base indisponible — session préservée :", error);
    return <SessionDbError />;
  }
  if (!sessionUser || sessionUser.role !== "COMPANY" || !sessionUser.teamMember) {
    redirect("/auth");
  }
  const tutorId = sessionUser.teamMember.id;

  const params = await searchParams;
  const currentYear = computeCurrentAcademicYear();
  const yearOptions = academicYearOptions(currentYear);
  const selectedYear =
    params.year && (params.year === "ALL" || yearOptions.includes(params.year)) ? params.year : currentYear;

  const interns = await db.intern.findMany({
    where: { tutorId, ...academicYearWhere(selectedYear), deletedAt: null },
    orderBy: [{ academicYear: "desc" }, { endDate: "desc" }],
    include: {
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
      attestation: { select: { id: true, reference: true } },
      universityRef: { select: { name: true, acronym: true } },
      department: { select: { name: true, code: true } },
    },
  });

  const rows: ArchivedTutorInternRow[] = interns.map((intern) => ({
    id: intern.id,
    name: intern.name,
    matricule: intern.matricule,
    university: intern.universityRef?.name ?? intern.university,
    department: intern.department ? `${intern.department.name} (${intern.department.code})` : null,
    position: intern.position,
    status: intern.status,
    academicYear: intern.academicYear,
    startDate: intern.startDate.toISOString(),
    endDate: intern.endDate.toISOString(),
    isConfidentialThesis: intern.isConfidentialThesis,
    tutorInvitedToJury: intern.tutorInvitedToJury,
    thesisTitle: intern.thesisTitle,
    midtermReviewNote: intern.midtermReviewNote,
    defenseDate: intern.defenseDate ? intern.defenseDate.toISOString() : null,
    defenseRoom: intern.defenseRoom,
    evaluation: intern.evaluation
      ? {
          technique: intern.evaluation.technique,
          ponctualite: intern.evaluation.ponctualite,
          autonomie: intern.evaluation.autonomie,
          espritEquipe: intern.evaluation.espritEquipe,
          appreciation: intern.evaluation.appreciation,
          finalized: intern.evaluation.finalized,
        }
      : null,
    attestation: intern.attestation
      ? { id: intern.attestation.id, reference: intern.attestation.reference }
      : null,
  }));

  return (
    <TuteurHistoriqueClient selectedYear={selectedYear} yearOptions={yearOptions} interns={rows} />
  );
}
