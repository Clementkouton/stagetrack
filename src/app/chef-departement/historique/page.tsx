/**
 * Historique & Archives (Chef de Département) : PV de soutenance des
 * promotions passées de la filière, filtrables par année académique, avec
 * bibliothèque des mémoires (huis clos respecté), export CSV et impression
 * du bilan officiel.
 */
import { db } from "@/lib/db";
import { getEtablissementContext } from "@/lib/etablissement-data";
import { academicYearOptions } from "@/lib/academic-year";
import { HistoriqueClient, type ArchiveRow, type HistoriquePayload } from "@/components/chef-departement/historique-client";
import { EtabDbError } from "@/components/etablissement/shell";

export const dynamic = "force-dynamic";

export default async function ChefHistoriquePage() {
  const ctx = await getEtablissementContext();
  if (!ctx) return <EtabDbError message="Base de données inaccessible." />;
  if (ctx.role !== "HEAD_OF_DEPARTMENT") {
    return <EtabDbError message="Accès réservé au Chef de Département." />;
  }

  let archives: ArchiveRow[] = [];
  try {
    const interns = await db.intern.findMany({
      where: { departmentId: ctx.departmentId ?? "__none__", deletedAt: null },
      include: {
        student: { select: { user: { select: { fullName: true } }, level: true, specialty: true } },
        department: { select: { code: true, name: true } },
        company: { select: { name: true } },
        evaluation: {
          select: { technique: true, ponctualite: true, autonomie: true, espritEquipe: true, finalized: true },
        },
      },
      orderBy: [{ academicYear: "desc" }, { updatedAt: "desc" }],
      take: 300,
    });

    archives = interns.map((i) => {
      const e = i.evaluation;
      const companyTotal20 =
        e
          ? Math.round((e.technique + e.ponctualite + e.autonomie + e.espritEquipe) * 4) / 4
          : null;
      const rapporteurTotal15 =
        i.rapporteurWritingScore !== null && i.rapporteurMethodScore !== null && i.rapporteurResultsScore !== null
          ? i.rapporteurWritingScore + i.rapporteurMethodScore + i.rapporteurResultsScore
          : null;
      return {
        internId: i.id,
        studentName: i.student?.user.fullName ?? i.name,
        matricule: i.matricule,
        academicYear: i.academicYear,
        level: i.student?.level ?? null,
        specialty: i.student?.specialty ?? null,
        companyName: i.company?.name ?? "—",
        thesisTitle: i.thesisTitle,
        isConfidentialThesis: i.isConfidentialThesis,
        finalReportUrl: i.finalReportUrl,
        defenseStatus: i.defenseStatus,
        defenseDateISO: i.defenseDate ? i.defenseDate.toISOString() : null,
        companyCriteria: e
          ? {
              technique: e.technique,
              ponctualite: e.ponctualite,
              autonomie: e.autonomie,
              espritEquipe: e.espritEquipe,
              finalized: e.finalized,
            }
          : null,
        companyGrade20: companyTotal20,
        rapporteurTotal15,
        rapporteur: {
          writing: i.rapporteurWritingScore,
          method: i.rapporteurMethodScore,
          results: i.rapporteurResultsScore,
        },
        finalDefenseGrade: i.finalDefenseGrade,
        finalMention: i.finalMention,
        pvVisaStatus: i.pvVisaStatus,
      };
    });
  } catch (error) {
    return <EtabDbError message={error instanceof Error ? error.message : "Erreur de base de données"} />;
  }

  const payload: HistoriquePayload = {
    universityAcronym: ctx.universityAcronym,
    departmentCode: ctx.departmentCode,
    departmentName: ctx.departmentName,
    years: academicYearOptions(),
    currentYear: academicYearOptions()[0] ?? "",
    archives,
  };

  return <HistoriqueClient payload={payload} />;
}
