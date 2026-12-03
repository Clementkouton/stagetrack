import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { MemberShell } from "@/components/espace-membre/shell";
import { MaintenanceScreen } from "@/components/system/maintenance-screen";
import { getSystemConfig } from "@/lib/system-config";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Espace Tuteur / Maître de Stage — StageTrack",
  description:
    "Espace personnel du Tuteur / Maître de Stage StageTrack : stagiaires encadrés, missions & feuilles de présence, évaluations /5, messagerie tripartite et Copilote IA.",
  robots: { index: false },
};

export default async function TuteurLayout({ children }: { children: React.ReactNode }) {
  // Mode maintenance activé depuis la console admin stagetrack-admin :
  // l'écran de maintenance remplace tout le contenu de l'espace.
  const { maintenanceMode, maintenanceMessage } = await getSystemConfig();
  if (maintenanceMode) {
    return <MaintenanceScreen message={maintenanceMessage} />;
  }

  const sessionUser = await getSessionUser();
  if (!sessionUser || sessionUser.role !== "COMPANY" || !sessionUser.teamMember) {
    redirect("/api/auth/logout");
  }

  const isAdmin = sessionUser.teamMember.role === "ADMIN_RH";
  if (isAdmin) redirect("/entreprise/dashboard"); // l'Admin RH a son propre dossier

  const [member, company] = await Promise.all([
    db.teamMember.findUnique({
      where: { id: sessionUser.teamMember.id },
      select: { position: true },
    }),
    db.company.findUnique({
      where: { id: sessionUser.teamMember.companyId },
      select: { name: true, logoUrl: true },
    }),
  ]);

  return (
    <MemberShell
      assistant="rh"
      logoUrl={company?.logoUrl ?? null}
      entityName={company?.name ?? "Entreprise"}
      entitySubtitle="Tuteur / Maître de Stage"
      badgeLabel="Tuteur / Maître de Stage"
      badgeLabelShort="Tuteur"
      badgeIcon="stagiaires"
      navGroups={[
        {
          label: "Mes stagiaires",
          items: [
            { href: "/tuteur/dashboard", label: "Tableau de bord", icon: "dashboard" },
            { href: "/tuteur/stagiaires", label: "Mes Stagiaires", icon: "stagiaires" },
            { href: "/tuteur/suivi", label: "Missions & Présences", icon: "presences" },
          ],
        },
        {
          label: "Évaluation & profil",
          items: [
            { href: "/tuteur/evaluations", label: "Évaluations /5", icon: "evaluations" },
            { href: "/tuteur/messagerie", label: "Messagerie Tripartite", icon: "messagerie" },
            { href: "/tuteur/historique", label: "Historique & Archives", icon: "historique" },
            { href: "/tuteur/profil", label: "Mon Profil", icon: "profil" },
          ],
        },
      ]}
      userName={sessionUser.fullName}
      userTitle={member?.position ?? "Tuteur / Maître de Stage"}
      userInitials={sessionUser.fullName.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase()}
    >
      {children}
    </MemberShell>
  );
}
