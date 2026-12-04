/**
 * Historique & Archives — Admin RH (la page /entreprise est gardée par le
 * proxy + le layout). Bilan annuel des offres et des anciens stagiaires.
 */
import { db } from "@/lib/db";
import { getEntrepriseCompanyId } from "@/lib/entreprise-data";
import { academicYearOptions, academicYearWhere, computeCurrentAcademicYear } from "@/lib/academic-year";
import { HistoriqueClient, type ArchivedInternRow, type ArchivedOfferRow } from "@/components/entreprise/historique-client";

export const dynamic = "force-dynamic";

export default async function EntrepriseHistoriquePage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string }>;
}) {
  const params = await searchParams;
  const currentYear = computeCurrentAcademicYear();
  const yearOptions = academicYearOptions(currentYear);
  const selectedYear =
    params.year && (params.year === "ALL" || yearOptions.includes(params.year)) ? params.year : currentYear;
  const companyId = await getEntrepriseCompanyId();

  const [offers, interns] = await Promise.all([
    db.offer.findMany({
      where: { companyId, deletedAt: null, ...academicYearWhere(selectedYear) },
      orderBy: { createdAt: "desc" },
      include: {
        _count: { select: { candidatures: true } },
        exclusiveUniversity: { select: { acronym: true } },
      },
    }),
    db.intern.findMany({
      where: { companyId, status: "TERMINE", ...academicYearWhere(selectedYear), deletedAt: null },
      orderBy: { endDate: "desc" },
      include: {
        evaluation: {
          select: {
            technique: true,
            ponctualite: true,
            autonomie: true,
            espritEquipe: true,
            appreciation: true,
            recommandation: true,
            finalized: true,
          },
        },
        universityRef: { select: { name: true, acronym: true } },
      },
    }),
  ]);

  const offerRows: ArchivedOfferRow[] = offers.map((o) => ({
    id: o.id,
    title: o.title,
    sector: o.sector,
    city: o.city,
    duration: o.duration,
    status: o.status,
    academicYear: o.academicYear,
    candidateCount: o._count.candidatures,
    exclusiveAcronym: o.exclusiveUniversity?.acronym ?? null,
    createdAt: o.createdAt.toISOString(),
  }));

  const internRows: ArchivedInternRow[] = interns.map((i) => ({
    id: i.id,
    name: i.name,
    matricule: i.matricule,
    university: i.universityRef?.name ?? i.university,
    position: i.position,
    academicYear: i.academicYear,
    startDate: i.startDate.toISOString(),
    endDate: i.endDate.toISOString(),
    vivierTag: i.vivierTag,
    evaluation: i.evaluation
      ? {
          technique: i.evaluation.technique,
          ponctualite: i.evaluation.ponctualite,
          autonomie: i.evaluation.autonomie,
          espritEquipe: i.evaluation.espritEquipe,
          appreciation: i.evaluation.appreciation,
          recommandation: i.evaluation.recommandation,
          finalized: i.evaluation.finalized,
        }
      : null,
  }));

  return (
    <HistoriqueClient
      selectedYear={selectedYear}
      yearOptions={yearOptions}
      offers={offerRows}
      interns={internRows}
    />
  );
}
