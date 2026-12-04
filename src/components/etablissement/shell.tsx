"use client";

/**
 * Shell du Dashboard Établissement (Direction des Stages — Admin Université) —
 * style SaaS moderne (Taskly / Metis) : sidebar Bleu Royal rétractable en mode
 * icônes avec tooltips, tiroir mobile Sheet, logo officiel de l'établissement
 * dans son en-tête de marque, indicateur d'activité Vert Sauge et Copilote IA
 * Académique. Les espaces personnels Chef de Département et Maître de Mémoire
 * disposent de leurs propres dossiers (/chef-departement, /maitre-memoire).
 */
import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  IconBuildingBank,
  IconBuildingCommunity,
  IconClipboardCheck,
  IconFiles,
  IconGavel,
  IconHistory,
  IconLayoutDashboard,
  IconLogout,
  IconReportAnalytics,
  IconRobotFace,
  IconSchool,
  IconSettings,
  IconSparkles,
  IconWorld,
} from "@tabler/icons-react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CopiloteSheet } from "./ai-assistant";
import { cn } from "@/lib/utils";
import { NotificationBell } from "@/components/notifications/notification-bell";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ size?: number | string; className?: string; stroke?: number }>;
}

const NAV_MAIN: NavItem[] = [
  { href: "/etablissement/dashboard", label: "Tableau de bord", icon: IconLayoutDashboard },
  { href: "/etablissement/departements", label: "Départements & Chefs", icon: IconBuildingBank },
  { href: "/etablissement/etudiants", label: "Étudiants rattachés", icon: IconSchool },
  { href: "/etablissement/conventions", label: "Conventions & Signatures", icon: IconClipboardCheck },
];

const NAV_SECONDARY: NavItem[] = [
  { href: "/etablissement/suivi", label: "Suivi des Stages", icon: IconFiles },
  { href: "/etablissement/evaluations", label: "Évaluations & Jury", icon: IconReportAnalytics },
  { href: "/etablissement/parametres", label: "Paramètres de l'établissement", icon: IconSettings },
];

const NAV_COORDINATION: NavItem[] = [
  { href: "/etablissement/partenariats", label: "Partenariats & Accords", icon: IconBuildingCommunity },
  { href: "/etablissement/pv-jury", label: "Transferts & PV Jury", icon: IconGavel },
  { href: "/etablissement/historique", label: "Historique & Archives", icon: IconHistory },
];

export function AdminEtabShell({
  universityName,
  universityAcronym,
  logoUrl,
  memberName,
  memberTitle,
  children,
}: {
  universityName: string;
  universityAcronym: string;
  logoUrl: string | null;
  memberName: string;
  memberTitle: string | null;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [aiOpen, setAiOpen] = useState(false);

  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  /** Déconnexion : POST /api/auth/logout puis retour bénin à /auth. */
  const logout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      window.location.assign("/auth");
    }
  };

  const renderMenu = (items: NavItem[]) => (
    <SidebarMenu>
      {items.map((item) => {
        const active = isActive(item.href);
        return (
          <SidebarMenuItem key={item.href}>
            {active ? (
              <span
                aria-hidden
                className="absolute left-0 top-1/2 z-10 h-6 w-1.5 -translate-y-1/2 rounded-r-full bg-sage transition-all duration-200"
              />
            ) : null}
            <SidebarMenuButton asChild isActive={active} tooltip={item.label}>
              <Link
                href={item.href}
                className={cn(
                  "group/menu-item",
                  active
                    ? "!bg-white/[0.14] !text-sage font-semibold"
                    : "text-white/80 hover:!bg-white/10 hover:!text-white",
                )}
              >
                <item.icon size={18} className="shrink-0" />
                <span>{item.label}</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        );
      })}
    </SidebarMenu>
  );

  return (
    <SidebarProvider>
      <Sidebar
        collapsible="icon"
        className="border-none [&_[data-slot=sidebar-inner]]:border-none [&_[data-slot=sidebar-inner]]:bg-brand [&_[data-slot=sidebar-inner]]:text-white"
      >
        {/* En-tête de marque : logo officiel de l'établissement (masqué en mode icônes) */}
        <SidebarHeader className="border-b border-white/10 px-3 py-5">
          <Link href="/" className="flex items-center gap-3 px-1" aria-label="StageTrack — retour à l'accueil">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-white p-1.5 shadow-sm ring-1 ring-white/20">
              {logoUrl ? (
                <img src={logoUrl} alt={`Logo ${universityAcronym}`} className="h-full w-full object-contain" />
              ) : (
                <img src="/logo-icon.png" alt="Logo StageTrack" className="h-7 w-7 shrink-0 object-contain" />
              )}
            </span>
            <span className="flex min-w-0 flex-col group-data-[collapsible=icon]:hidden">
              <span className="truncate text-sm font-bold tracking-tight text-white">StageTrack</span>
              <span className="truncate text-xs font-medium text-sage/90" title={universityName}>
                Espace {universityAcronym}
              </span>
            </span>
          </Link>
        </SidebarHeader>

        <SidebarContent className="gap-0 px-2 py-3">
          <SidebarGroup className="p-0">
            <SidebarGroupLabel className="text-white/45 group-data-[collapsible=icon]:hidden">
              Pilotage académique
            </SidebarGroupLabel>
            <SidebarGroupContent>{renderMenu(NAV_MAIN)}</SidebarGroupContent>
          </SidebarGroup>
          <SidebarGroup className="mt-5 p-0">
            <SidebarGroupLabel className="text-white/45 group-data-[collapsible=icon]:hidden">
              Suivi &amp; Jury
            </SidebarGroupLabel>
            <SidebarGroupContent>{renderMenu(NAV_SECONDARY)}</SidebarGroupContent>
          </SidebarGroup>
          <SidebarGroup className="mt-5 p-0">
            <SidebarGroupLabel className="text-white/45 group-data-[collapsible=icon]:hidden">
              Coordination &amp; Archives
            </SidebarGroupLabel>
            <SidebarGroupContent>{renderMenu(NAV_COORDINATION)}</SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>

        <SidebarFooter className="border-t border-white/10 p-3">
          <div className="flex items-center gap-2 rounded-xl bg-white/[0.06] p-2 ring-1 ring-white/10">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sage/25 text-sm font-bold text-sage">
              DS
            </span>
            <span className="min-w-0 flex-1 flex-col group-data-[collapsible=icon]:hidden">
              <span className="block truncate text-sm font-semibold text-white">{memberName}</span>
              <span className="block truncate text-xs text-white/60">{memberTitle ?? "Direction des Stages"}</span>
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => void logout()}
              aria-label="Se déconnecter"
              className="!h-8 !w-8 shrink-0 !rounded-lg !text-white/70 hover:!bg-red-500/20 hover:!text-red-300 group-data-[collapsible=icon]:hidden"
            >
              <IconLogout size={16} />
            </Button>
          </div>
          <button
            type="button"
            onClick={() => setAiOpen(true)}
            title="Copilote IA Académique"
            className="group flex w-full items-center gap-3 rounded-xl border border-sage/25 bg-white/[0.06] px-3 py-2.5 text-left transition-colors hover:bg-white/[0.12]"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sage/20">
              <IconSparkles size={17} className="text-sage" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col group-data-[collapsible=icon]:hidden">
              <span className="truncate text-sm font-semibold text-sage">Copilote IA Académique</span>
              <span className="truncate text-xs text-white/60">Groq · visas, cohortes, jury</span>
            </span>
          </button>
          <Link
            href="/"
            title="Voir le site public"
            className="mt-1 flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-white/60 transition-colors hover:bg-white/10 hover:text-white"
          >
            <IconWorld size={16} />
            <span className="group-data-[collapsible=icon]:hidden">Voir le site public</span>
          </Link>
        </SidebarFooter>
        <SidebarRail />
      </Sidebar>

      <SidebarInset className="bg-[#F8FAFC]">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-slate-200/80 bg-white/90 px-4 backdrop-blur sm:px-6">
          <SidebarTrigger className="!h-9 !w-9 shrink-0 !text-ink" aria-label="Ouvrir ou replier le menu" />
          <Badge className="shrink-0 gap-1.5 rounded-lg bg-brand px-2.5 py-1 text-sm font-bold text-white hover:bg-brand-dark">
            <IconBuildingBank size={15} />
            <span className="hidden sm:inline">Direction des Stages — {universityAcronym}</span>
            <span className="sm:hidden">Admin École</span>
          </Badge>
          <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
            <NotificationBell />
            <Button
              type="button"
              onClick={() => void logout()}
              variant="outline"
              className="h-10 shrink-0 gap-1.5 rounded-xl border-slate-200/80 bg-white px-2.5 text-sm font-semibold text-slate-800 hover:bg-red-50 hover:text-red-600"
            >
              <IconLogout size={16} />
              <span className="hidden md:inline">Déconnexion</span>
            </Button>
            <Button
              type="button"
              onClick={() => setAiOpen(true)}
              className="h-10 shrink-0 gap-1.5 rounded-xl bg-brand px-3 text-sm font-semibold text-white shadow-sm hover:bg-brand-dark sm:px-4"
            >
              <IconRobotFace size={17} className="text-gold" />
              <span className="hidden sm:inline">Copilote IA</span>
              <span className="sm:hidden">IA</span>
            </Button>
          </div>
        </header>

        {/* Contenu : min-w-0 pour ne jamais recouvrir la sidebar ni déborder */}
        <main className="min-h-[calc(100vh-4rem)] min-w-0 px-4 py-6 sm:px-6 lg:px-8">{children}</main>

        <button
          type="button"
          onClick={() => setAiOpen(true)}
          aria-label="Ouvrir le Copilote IA Académique"
          className="fixed bottom-5 right-5 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-brand text-white shadow-xl shadow-brand/30 transition-transform hover:scale-105 hover:bg-brand-dark"
        >
          <IconRobotFace size={24} className="text-gold" />
          <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-gold text-[11px] font-bold text-brand">
            IA
          </span>
        </button>
      </SidebarInset>

      <CopiloteSheet open={aiOpen} onOpenChange={setAiOpen} />
    </SidebarProvider>
  );
}

/** Bandeau d'erreur de connexion (utilisé par le layout si la base est inaccessible). */
export function EtabDbError({ message }: { message: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] px-4">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200/80 bg-white p-8 text-center shadow-sm">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50">
          <IconBuildingBank size={26} className="text-brand" />
        </span>
        <h1 className="mt-4 text-lg font-bold text-ink">Connexion à la base impossible</h1>
        <p className="mt-2 text-sm leading-relaxed text-body">
          L&apos;espace établissement nécessite la base <strong>PostgreSQL / Neon</strong>. Vérifiez que les variables
          <code className="mx-1 rounded bg-slate-100 px-1.5 py-0.5 text-sm">DATABASE_URL</code> et
          <code className="mx-1 rounded bg-slate-100 px-1.5 py-0.5 text-sm">DIRECT_URL</code>
          sont définies dans votre fichier <code className="rounded bg-slate-100 px-1.5 py-0.5 text-sm">.env</code>,
          puis exécutez <code className="rounded bg-slate-100 px-1.5 py-0.5 text-sm">npx prisma db push</code>.
        </p>
        <p className="mt-4 rounded-lg bg-slate-50 p-3 text-left text-sm text-slate-700">{message}</p>
      </div>
    </div>
  );
}
