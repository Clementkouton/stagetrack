import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getEtablissementContext } from "@/lib/etablissement-data";
import { getSessionUser, type SessionUser } from "@/lib/session";
import { MemberShell } from "@/components/espace-membre/shell";
import { EtabDbError } from "@/components/etablissement/shell";
import { SessionDbError } from "@/components/system/session-db-error";
import { MaintenanceScreen } from "@/components/system/maintenance-screen";
import { getSystemConfig } from "@/lib/system-config";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Espace Chef de Département — StageTrack",
  description:
    "Espace personnel du Chef de Département StageTrack : étudiants de sa filière, visa pédagogique des conventions, Maîtres de Mémoire du département, suivi des stages, évaluations & PV jury et Copilote IA Académique.",
  robots: { index: false },
};

export default async function ChefDepartementLayout({ children }: { children: React.ReactNode }) {
  // Mode maintenance activé depuis la console admin stagetrack-admin :
  // l'écran de maintenance remplace tout le contenu de l'espace.
  const { maintenanceMode, maintenanceMessage } = await getSystemConfig();
  if (maintenanceMode) {
    return <MaintenanceScreen message={maintenanceMessage} />;
  }

  // Garde de session — JAMAIS de redirection vers /api/auth/logout (destruction
  // du cookie) : base indisponible → écran dédié (session préservée) ; session
  // absente/invalide → retour bénin à /auth.
  let sessionUser: SessionUser | null = null;
  try {
    sessionUser = await getSessionUser();
  } catch (error) {
    console.error("[chef-departement/layout] Base indisponible — session préservée :", error);
    return <SessionDbError />;
  }
  if (!sessionUser || sessionUser.role !== "UNIVERSITY" || !sessionUser.universityMember) {
    redirect("/auth");
  }

  const ctx = await getEtablissementContext().catch(() => null);
  if (!ctx) return <EtabDbError message="Base de données inaccessible." />;

  // Isolation stricte : dossier réservé au Chef de Département.
  if (ctx.role !== "HEAD_OF_DEPARTMENT") {
    redirect(ctx.role === "ADMIN_SCHOOL" ? "/etablissement/dashboard" : "/maitre-memoire/dashboard");
  }

  return (
    <MemberShell
      assistant="academique"
      logoUrl={ctx.universityLogoUrl}
      entityName={ctx.universityAcronym}
      entitySubtitle="Chef de Département"
      badgeLabel={`Chef Dépt. ${ctx.departmentCode ?? "—"}`}
      badgeLabelShort={ctx.departmentCode ?? "DPT"}
      badgeIcon="etudiants"
      navGroups={[
        {
          label: "Ma filière",
          items: [
            { href: "/chef-departement/dashboard", label: "Tableau de bord", icon: "dashboard" },
            { href: "/chef-departement/etudiants", label: "Étudiants de ma filière", icon: "etudiants" },
            { href: "/chef-departement/conventions", label: "Conventions & Visas", icon: "conventions" },
            { href: "/chef-departement/encadreurs", label: "Maîtres de Mémoire", icon: "encadreurs" },
            { href: "/chef-departement/affichage", label: "Affichage & Notes de service", icon: "affichage" },
          ],
        },
        {
          label: "Suivi & Jury",
          items: [
            { href: "/chef-departement/suivi", label: "Suivi des Stages", icon: "suivi" },
            { href: "/chef-departement/soutenances", label: "Soutenances & Requêtes", icon: "soutenances" },
            { href: "/chef-departement/evaluations", label: "Évaluations & Jury", icon: "evaluations" },
            { href: "/chef-departement/historique", label: "Historique & Archives", icon: "historique" },
            { href: "/chef-departement/profil", label: "Mon Profil", icon: "profil" },
          ],
        },
      ]}
      userName={ctx.memberName}
      userTitle={ctx.memberTitle}
      userInitials={ctx.memberName.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase()}
    >
      {children}
    </MemberShell>
  );
}
