/**
 * Étudiants de ma filière (Chef de Département) : recherche, filtres
 * (spécialité, niveau, statut), tableau détaillé et fiche complète en
 * tiroir — avec sélecteur d'attribution d'un Maître de Mémoire.
 *
 * Coordination pédagogique (nouveau) : la fiche embarque les données du
 * circuit PV de jury (note entreprise, grille Rapporteur, huis clos,
 * co-validation du cahier des charges, visa institutionnel), la
 * concertation pédagogique privée Chef ↔ Maître de Mémoire et la demande
 * de transfert inter-départements.
 */
import { db } from "@/lib/db";
import { getEtablissementContext, getStudentsData, getSupervisorsData, type EtabStudentRow } from "@/lib/etablissement-data";
import { EtudiantsClient, type ChefInternDetail, type EtudiantsPayload } from "@/components/etablissement/etudiants-client";
import { EtabDbError } from "@/components/etablissement/shell";

export const dynamic = "force-dynamic";

export default async function ChefEtudiantsPage() {
  const ctx = await getEtablissementContext();
  if (!ctx) return <EtabDbError message="Base de données inaccessible." />;

  let rows: EtabStudentRow[];
  try {
    rows = await getStudentsData(ctx);
  } catch (error) {
    return <EtabDbError message={error instanceof Error ? error.message : "Erreur de base de données"} />;
  }

  // Maîtres de Mémoire disponibles pour l'affectation.
  const supervisors = await getSupervisorsData(ctx).catch(() => []);

  /* Coordination pédagogique : données PV / huis clos / notes privées. */
  const chefDetails: Record<string, ChefInternDetail> = {};
  let otherDepartments: { id: string; code: string; name: string }[] = [];
  try {
    const interns = await db.intern.findMany({
      where: { departmentId: ctx.departmentId ?? "__none__", deletedAt: null },
      select: {
        id: true,
        thesisTitle: true,
        isConfidentialThesis: true,
        scopingApprovedByTutor: true,
        scopingApprovedBySupervisor: true,
        defenseStatus: true,
        defenseDate: true,
        defenseRoom: true,
        tutorInvitedToJury: true,
        pvVisaStatus: true,
        pvVisaAt: true,
        rapporteurWritingScore: true,
        rapporteurMethodScore: true,
        rapporteurResultsScore: true,
        rapporteurReport: true,
        tutor: { select: { name: true } },
        evaluation: {
          select: {
            technique: true,
            ponctualite: true,
            autonomie: true,
            espritEquipe: true,
            finalized: true,
          },
        },
      },
      take: 200,
    });

    const internIds = interns.map((i) => i.id);
    const notes = internIds.length
      ? await db.internalPedagogicalNote.findMany({
          where: { internshipId: { in: internIds } },
          orderBy: { createdAt: "asc" },
          take: 400,
        })
      : [];
    const notesByIntern = new Map<string, ChefInternDetail["pedagogicalNotes"]>();
    for (const note of notes) {
      const list = notesByIntern.get(note.internshipId) ?? [];
      list.push({
        id: note.id,
        senderName: note.senderName,
        senderRoleLabel: note.senderRoleLabel,
        content: note.content,
        createdAtISO: note.createdAt.toISOString(),
      });
      notesByIntern.set(note.internshipId, list);
    }

    for (const intern of interns) {
      chefDetails[intern.id] = {
        internId: intern.id,
        thesisTitle: intern.thesisTitle,
        isConfidentialThesis: intern.isConfidentialThesis,
        scopingApprovedByTutor: intern.scopingApprovedByTutor,
        scopingApprovedBySupervisor: intern.scopingApprovedBySupervisor,
        defenseStatus: intern.defenseStatus,
        defenseDateISO: intern.defenseDate ? intern.defenseDate.toISOString() : null,
        defenseRoom: intern.defenseRoom,
        tutorInvitedToJury: intern.tutorInvitedToJury,
        tutorName: intern.tutor?.name ?? null,
        pvVisaStatus: intern.pvVisaStatus,
        pvVisaAtISO: intern.pvVisaAt ? intern.pvVisaAt.toISOString() : null,
        companyEvaluation: intern.evaluation
          ? {
              technique: intern.evaluation.technique,
              ponctualite: intern.evaluation.ponctualite,
              autonomie: intern.evaluation.autonomie,
              espritEquipe: intern.evaluation.espritEquipe,
              finalized: intern.evaluation.finalized,
            }
          : null,
        rapporteur:
          intern.rapporteurWritingScore !== null ||
          intern.rapporteurMethodScore !== null ||
          intern.rapporteurResultsScore !== null ||
          intern.rapporteurReport !== null
            ? {
                writing: intern.rapporteurWritingScore,
                method: intern.rapporteurMethodScore,
                results: intern.rapporteurResultsScore,
                report: intern.rapporteurReport,
              }
            : null,
        pedagogicalNotes: notesByIntern.get(intern.id) ?? [],
      };
    }

    otherDepartments = await db.department.findMany({
      where: { universityId: ctx.universityId, id: { not: ctx.departmentId ?? "__none__" } },
      select: { id: true, code: true, name: true },
      orderBy: { code: "asc" },
    });
  } catch {
    // Coordination indisponible : la fiche reste fonctionnelle sans ces sections.
  }

  const payload: EtudiantsPayload = {
    isChef: true,
    universityAcronym: ctx.universityAcronym,
    departmentFilter: ctx.departmentCode,
    students: rows,
    supervisors: supervisors.map((s) => ({
      memberId: s.memberId,
      fullName: s.fullName,
      grade: s.grade,
      workload: s.workload,
      maxWorkload: s.maxWorkload,
    })),
    matricules: { pending: 0, claimed: 0 },
    chefDetails,
    otherDepartments,
  };

  return <EtudiantsClient payload={payload} />;
}
