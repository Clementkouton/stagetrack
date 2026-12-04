import { db } from "@/lib/db";
import { getActivePartnerships, getEntrepriseCompanyId } from "@/lib/entreprise-data";
import { OffersClient, type OfferRow } from "@/components/entreprise/offers-client";

export const dynamic = "force-dynamic";

export default async function EntrepriseOffersPage({
  searchParams,
}: {
  searchParams: Promise<{ create?: string }>;
}) {
  const params = await searchParams;
  const companyId = await getEntrepriseCompanyId();
  const [offers, partnerships] = await Promise.all([
    db.offer.findMany({
      where: { companyId, deletedAt: null }, // Corbeille stagetrack-admin
      orderBy: { createdAt: "desc" },
      include: {
        _count: { select: { candidatures: true } },
        exclusiveUniversity: { select: { acronym: true } },
      },
    }),
    getActivePartnerships(companyId),
  ]);

  const rows: OfferRow[] = offers.map((o) => ({
    id: o.id,
    title: o.title,
    sector: o.sector,
    city: o.city,
    duration: o.duration,
    workMode: o.workMode,
    contractType: o.contractType,
    gratification: o.gratification,
    status: o.status,
    aiGenerated: o.aiGenerated,
    candidateCount: o._count.candidatures,
    academicYear: o.academicYear,
    exclusiveAcronym: o.exclusiveUniversity?.acronym ?? null,
    exclusiveUntil: o.exclusiveUntil ? o.exclusiveUntil.toISOString() : null,
    createdAt: o.createdAt.toISOString(),
  }));

  return <OffersClient offers={rows} partnerships={partnerships} autoOpen={params.create === "1"} />;
}
