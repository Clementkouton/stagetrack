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
  title: "Espace Maître de Mémoire — StageTrack",
  description:
    "Espace personnel du Maître de Mémoire StageTrack : mémorants encadrés, validation des thèmes, « Bon à Soutenir », notes de service du département, concertation pédagogique privée, co-validation du cahier des charges, grille du Rapporteur, messagerie tripartite, journaux hebdomadaires, attestations et archives par promotion.",
  robots: { index: false },
};

export default async function MaitreMemoireLayout({ children }: { children: React.ReactNode }) {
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
    console.error("[maitre-memoire/layout] Base indisponible — session préservée :", error);
    return <SessionDbError />;
  }
  if (!sessionUser || sessionUser.role !== "UNIVERSITY" || !sessionUser.universityMember) {
    redirect("/auth");
  }

  const ctx = await getEtablissementContext().catch(() => null);
  if (!ctx) return <EtabDbError message="Base de données inaccessible." />;

  // Isolation stricte : dossier réservé au Maître de Mémoire.
  if (ctx.role !== "ACADEMIC_SUPERVISOR") {
    redirect(ctx.role === "ADMIN_SCHOOL" ? "/etablissement/dashboard" : "/chef-departement/dashboard");
  }

  /** Grade académique affiché dans le badge (partie du titre avant « — »). */
  const grade =
    ctx.memberTitle?.split("—")[0]?.trim().toLowerCase() === "maître de mémoire"
      ? ""
      : ctx.memberTitle?.split("—")[0]?.trim() ?? "";

  return (
    <MemberShell
      assistant="academique"
      logoUrl={ctx.universityLogoUrl}
      entityName={ctx.universityAcronym}
      entitySubtitle="Maître de Mémoire"
      badgeLabel={grade ? `Maître de Mémoire — ${grade} ${ctx.memberName}` : `Maître de Mémoire — ${ctx.memberName}`}
      badgeLabelShort="Mémoire"
      badgeIcon="memorants"
      navGroups={[
        {
          label: "Encadrement",
          items: [
            { href: "/maitre-memoire/dashboard", label: "Tableau de bord", icon: "dashboard" },
            { href: "/maitre-memoire/memorants", label: "Mes Mémorants", icon: "memorants" },
            { href: "/maitre-memoire/messagerie", label: "Messagerie Tripartite", icon: "messagerie" },
          ],
        },
        {
          label: "Suivi & Attestations",
          items: [
            { href: "/maitre-memoire/suivi", label: "Journaux de bord", icon: "suivi" },
            { href: "/maitre-memoire/evaluations", label: "Évaluations & Attestations", icon: "evaluations" },
            { href: "/maitre-memoire/historique", label: "Historique & Archives", icon: "historique" },
            { href: "/maitre-memoire/profil", label: "Mon Profil", icon: "profil" },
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
