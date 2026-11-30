/**
 * Affichage & Notes de service (Chef de Département) : publication des
 * DepartmentAnnouncement de la filière (titre, contenu, date limite avec
 * compte à rebours J-X, audience) et suppression.
 */
import { db } from "@/lib/db";
import { getEtablissementContext } from "@/lib/etablissement-data";
import { countdownLabel } from "@/lib/academic-year";
import { ANNOUNCEMENT_AUDIENCE_LABELS } from "@/lib/coordination";
import { AffichageClient, type AffichagePayload, type AnnouncementRow } from "@/components/chef-departement/affichage-client";
import { EtabDbError } from "@/components/etablissement/shell";

export const dynamic = "force-dynamic";

export default async function ChefAffichagePage() {
  const ctx = await getEtablissementContext();
  if (!ctx) return <EtabDbError message="Base de données inaccessible." />;
  if (ctx.role !== "HEAD_OF_DEPARTMENT") {
    return <EtabDbError message="Accès réservé au Chef de Département." />;
  }

  let announcements: AnnouncementRow[] = [];
  try {
    const rows = await db.departmentAnnouncement.findMany({
      where: { departmentId: ctx.departmentId ?? "__none__" },
      orderBy: { createdAt: "desc" },
      take: 60,
    });
    announcements = rows.map((a) => ({
      id: a.id,
      title: a.title,
      content: a.content,
      authorName: a.authorName,
      audience: a.targetAudience === "SUPERVISORS_ONLY" ? "SUPERVISORS_ONLY" : "ALL_DEPARTMENT",
      audienceLabel: ANNOUNCEMENT_AUDIENCE_LABELS[a.targetAudience] ?? a.targetAudience,
      deadlineISO: a.deadline ? a.deadline.toISOString() : null,
      deadlineLabel: a.deadline
        ? new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric" }).format(a.deadline)
        : null,
      countdown: countdownLabel(a.deadline),
      createdAtISO: a.createdAt.toISOString(),
    }));
  } catch (error) {
    return <EtabDbError message={error instanceof Error ? error.message : "Erreur de base de données"} />;
  }

  const payload: AffichagePayload = {
    departmentCode: ctx.departmentCode,
    departmentName: ctx.departmentName,
    memberName: ctx.memberName,
    announcements,
  };

  return <AffichageClient payload={payload} />;
}
