import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { EntrepriseShell } from "@/components/entreprise/shell";
import { MaintenanceScreen } from "@/components/system/maintenance-screen";
import { getSystemConfig } from "@/lib/system-config";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Espace Entreprise (Admin RH) — StageTrack",
  description:
    "Portail entreprise StageTrack (Admin RH) : offres de stage, pipeline ATS, stagiaires en poste, présences, conventions avec QR Code, évaluations, équipe de tuteurs et Assistant IA RH propulsé par Groq.",
  robots: { index: false },
};

export default async function EntrepriseLayout({ children }: { children: React.ReactNode }) {
  // Mode maintenance activé depuis la console admin stagetrack-admin :
  // l'écran de maintenance remplace tout le contenu de l'espace.
  const { maintenanceMode, maintenanceMessage } = await getSystemConfig();
  if (maintenanceMode) {
    return <MaintenanceScreen message={maintenanceMessage} />;
  }

  // Le proxy protège déjà les routes ; ce garde-fou couvre les rechargements directs.
  const user = await getSessionUser();
  if (!user || user.role !== "COMPANY" || !user.teamMember) {
    redirect("/api/auth/logout");
  }

  const isAdmin = user.teamMember.role === "ADMIN_RH";
  // Isolation stricte : le Tuteur / Maître de Stage dispose du dossier /tuteur.
  if (!isAdmin) redirect("/tuteur/dashboard");

  const company = await db.company.findUnique({
    where: { id: user.teamMember.companyId },
    select: { name: true, logoUrl: true },
  });

  return (
    <EntrepriseShell
      isAdmin
      memberName={user.fullName}
      memberPosition="Administrateur RH"
      companyName={company?.name ?? user.teamMember.company.name}
      logoUrl={company?.logoUrl ?? null}
    >
      {children}
    </EntrepriseShell>
  );
}
