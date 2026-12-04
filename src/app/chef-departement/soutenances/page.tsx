/**
 * Soutenances & Requêtes (Chef de Département) — circuit officiel de dépôt
 * final, contrôle de recevabilité, programmation des soutenances avec jury,
 * publication des notes finales et traitement des requêtes étudiantes
 * (DepartmentRequest) de sa filière.
 *
 * Coordination (nouveau) : avenants de stage en attente de visa du
 * département (InternshipAmendment), badge huis clos et grille Rapporteur
 * sur les dossiers de soutenance.
 */
import { db } from "@/lib/db";
import { getDepartmentRequestsData, getEtablissementContext, getSoutenancesData } from "@/lib/etablissement-data";
import { AMENDMENT_TYPE_LABELS } from "@/lib/coordination";
import { SoutenancesClient, type AmendmentRow, type RapporteurNote, type SoutenancesPayload } from "@/components/chef-departement/soutenances-client";
import { EtabDbError } from "@/components/etablissement/shell";

export const dynamic = "force-dynamic";

export default async function ChefSoutenancesPage() {
  const ctx = await getEtablissementContext();
  if (!ctx) return <EtabDbError message="Base de données inaccessible." />;
  if (ctx.role !== "HEAD_OF_DEPARTMENT") {
    return <EtabDbError message="Accès réservé au Chef de Département." />;
  }

  let defenses, requests;
  try {
    [defenses, requests] = await Promise.all([getSoutenancesData(ctx), getDepartmentRequestsData(ctx)]);
  } catch (error) {
    return <EtabDbError message={error instanceof Error ? error.message : "Erreur de base de données"} />;
  }

  /* Avenants de stage en attente de visa du département. */
  let amendments: AmendmentRow[] = [];
  const confidentialInterns: Record<string, boolean> = {};
  const rapporteurByIntern: Record<string, RapporteurNote> = {};
  try {
    const [rows, internFlags] = await Promise.all([
      db.internshipAmendment.findMany({
        where: { internship: { departmentId: ctx.departmentId ?? "__none__" }, departmentApproved: false },
        include: {
          internship: {
            select: {
              id: true,
              name: true,
              matricule: true,
              position: true,
              company: { select: { name: true } },
            },
          },
          newTutor: { select: { name: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
      db.intern.findMany({
        where: { departmentId: ctx.departmentId ?? "__none__", deletedAt: null },
        select: {
          id: true,
          isConfidentialThesis: true,
          rapporteurWritingScore: true,
          rapporteurMethodScore: true,
          rapporteurResultsScore: true,
          rapporteurReport: true,
        },
        take: 200,
      }),
    ]);

    amendments = rows.map((a) => ({
      id: a.id,
      internshipId: a.internship.id,
      studentName: a.internship.name,
      matricule: a.internship.matricule,
      position: a.internship.position,
      companyName: a.internship.company.name,
      typeLabel: AMENDMENT_TYPE_LABELS[a.type] ?? a.type,
      details: a.details,
      newEndDateISO: a.newEndDate ? a.newEndDate.toISOString() : null,
      newTutorName: a.newTutor?.name ?? null,
      createdAtISO: a.createdAt.toISOString(),
    }));

    for (const intern of internFlags) {
      if (intern.isConfidentialThesis) confidentialInterns[intern.id] = true;
      if (
        intern.rapporteurWritingScore !== null ||
        intern.rapporteurMethodScore !== null ||
        intern.rapporteurResultsScore !== null ||
        intern.rapporteurReport !== null
      ) {
        rapporteurByIntern[intern.id] = {
          writing: intern.rapporteurWritingScore,
          method: intern.rapporteurMethodScore,
          results: intern.rapporteurResultsScore,
          report: intern.rapporteurReport,
        };
      }
    }
  } catch {
    // Sections de coordination indisponibles : la page reste fonctionnelle.
  }

  const payload: SoutenancesPayload = {
    universityAcronym: ctx.universityAcronym,
    departmentCode: ctx.departmentCode,
    departmentName: ctx.departmentName,
    defenses,
    requests,
    amendments,
    confidentialInterns,
    rapporteurByIntern,
  };

  return <SoutenancesClient payload={payload} />;
}
