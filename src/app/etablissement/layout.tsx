//src/app/etablissement/layout.tsx
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getEtablissementContext } from "@/lib/etablissement-data";
import { getSessionUser } from "@/lib/session";
import { AdminEtabShell, EtabDbError } from "@/components/etablissement/shell";
import { MaintenanceScreen } from "@/components/system/maintenance-screen";
import { getSystemConfig } from "@/lib/system-config";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Espace Établissement — StageTrack",
  description:
    "Portail universitaire StageTrack (Direction des Stages) : départements & chefs de département, étudiants rattachés, conventions et signatures officielles, suivi des stages, évaluations jury et Copilote IA Académique Groq.",
  robots: { index: false },
};

export default async function EtablissementLayout({ children }: { children: React.ReactNode }) {
  // Mode maintenance activé depuis la console admin stagetrack-admin :
  // l'écran de maintenance remplace tout le contenu de l'espace.
  const { maintenanceMode, maintenanceMessage } = await getSystemConfig();
  if (maintenanceMode) {
    return <MaintenanceScreen message={maintenanceMessage} />;
  }

  // Session réelle obligatoire : le proxy redirige déjà les Chef / Maîtres de
  // Mémoire vers leurs dossiers dédiés ; ce garde-fou couvre les rechargements
  // directs (nouveau contexte de rendu).
  const sessionUser = await getSessionUser();
  if (!sessionUser || sessionUser.role !== "UNIVERSITY" || !sessionUser.universityMember) {
    redirect("/api/auth/logout");
  }

  const ctx = await getEtablissementContext().catch(() => null);
  if (!ctx) return <EtabDbError message="Base de données inaccessible." />;

  // Isolation stricte : ce dossier est réservé à l'Admin Université.
  if (ctx.role === "HEAD_OF_DEPARTMENT") redirect("/chef-departement/dashboard");
  if (ctx.role === "ACADEMIC_SUPERVISOR") redirect("/maitre-memoire/dashboard");

  return (
    <AdminEtabShell
      universityName={ctx.universityName}
      universityAcronym={ctx.universityAcronym}
      logoUrl={ctx.universityLogoUrl}
      memberName={ctx.memberName}
      memberTitle={ctx.memberTitle}
    >
      {children}
    </AdminEtabShell>
  );
}
