"use client";

/**
 * Shell du Dashboard Entreprise (Admin RH) — style SaaS moderne (Taskly / Metis) :
 * sidebar Bleu Royal rétractable en mode icônes avec tooltips, tiroir mobile
 * Sheet, logo officiel de l'entreprise (obligatoire à l'onboarding), indicateur
 * d'activité Vert Sauge, Copilote IA RH et déconnexion.
 * Le Tuteur / Maître de Stage dispose de son propre dossier /tuteur.
 */
import { useState, type ComponentType } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  IconBriefcase,
  IconShieldCheck,
  IconCalendarCheck,
  IconClipboardList,
  IconFiles,
  IconHistory,
  IconLayoutDashboard,
  IconReportAnalytics,
  IconRobotFace,
  IconSettings,
  IconSparkles,
  IconLogout,
  IconUsersGroup,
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
  useSidebar,
} from "@/components/ui/sidebar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AiAssistantSheet } from "./ai-assistant";
import { cn } from "@/lib/utils";
import { NotificationBell } from "@/components/notifications/notification-bell";

interface NavItem {
  href: string;
  label: string;
  icon: ComponentType<{ size?: number | string; className?: string; stroke?: number }>;
}

const NAV_MAIN: NavItem[] = [
  { href: "/entreprise/dashboard", label: "Tableau de bord", icon: IconLayoutDashboard },
  { href: "/entreprise/offres", label: "Offres de stage", icon: IconBriefcase },
  { href: "/entreprise/candidatures", label: "Candidatures", icon: IconClipboardList },
  { href: "/entreprise/stagiaires", label: "Stagiaires & Vivier", icon: IconUsersGroup },
  { href: "/entreprise/suivi", label: "Missions & Présences", icon: IconCalendarCheck },
];

const NAV_SECONDARY: NavItem[] = [
  { href: "/entreprise/documents", label: "Documents & Conventions", icon: IconFiles },
  { href: "/entreprise/evaluations", label: "Évaluations", icon: IconReportAnalytics },
  { href: "/entreprise/historique", label: "Historique & Archives", icon: IconHistory },
  { href: "/entreprise/parametres", label: "Paramètres & Équipe", icon: IconSettings },
];

export interface EntrepriseShellProps {
  isAdmin: boolean;
  memberName: string;
  memberPosition: string;
  companyName: string;
  /** Logo officiel de l'entreprise (Vercel Blob / data URL). */
  logoUrl: string | null;
}

export function EntrepriseShell({ isAdmin, memberName, memberPosition, companyName, logoUrl, children }: EntrepriseShellProps & { children: React.ReactNode }) {
  const pathname = usePathname();
  /** Ferme le tiroir mobile au clic sur un lien (double sécurité avec la fermeture automatique par route). */
  const { setOpenMobile } = useSidebar();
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
    <SidebarMenu className="gap-0.5">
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
            <SidebarMenuButton
              asChild
              isActive={active}
              tooltip={item.label}
              className="h-auto gap-2.5 px-2.5 py-1.5 text-[13px] [&>svg]:size-4"
            >
              <Link
                href={item.href}
                onClick={() => setOpenMobile(false)}
                className={cn(
                  "group/menu-item",
                  active
                    ? "!bg-white/[0.14] !text-sage font-semibold"
                    : "text-white/80 hover:!bg-white/10 hover:!text-white",
                )}
              >
                <item.icon size={16} className="shrink-0" />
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
        {/* En-tête de marque : logo officiel de l'entreprise (masqué en mode icônes) */}
        <SidebarHeader className="border-b border-white/10 px-3 py-5">
          <div className="flex items-center justify-between gap-2">
            <Link
              href="/"
              onClick={() => setOpenMobile(false)}
              className="flex min-w-0 items-center gap-2.5 px-1"
              aria-label="StageTrack — retour à l'accueil"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white p-1 shadow-sm ring-1 ring-white/20">
                {logoUrl ? (
                  <img src={logoUrl} alt={`Logo ${companyName}`} className="h-full w-full object-contain" />
                ) : (
                  <img src="/logo-icon.png" alt="Logo StageTrack" className="h-6 w-6 shrink-0 object-contain" />
                )}
              </span>
              <span className="flex min-w-0 flex-col group-data-[collapsible=icon]:hidden">
                <span className="truncate text-sm font-bold leading-none text-white">StageTrack</span>
                <span className="mt-1 truncate text-[11.5px] font-medium text-white/70" title={`Espace ${companyName}`}>
                  Espace {companyName}
                </span>
              </span>
            </Link>
            {/* Fermeture explicite du tiroir mobile (masquée sur desktop) */}
            <SidebarTrigger
              className="!h-7 !w-7 shrink-0 !text-white/80 hover:!bg-white/10 hover:!text-white md:hidden"
              aria-label="Fermer le menu"
            />
          </div>
        </SidebarHeader>

        <SidebarContent className="gap-0 px-2 py-3">
          <SidebarGroup className="p-0">
            <SidebarGroupLabel className="h-6 px-2 text-[10.5px] font-bold uppercase tracking-wider text-white/50 group-data-[collapsible=icon]:hidden">
              Pilotage
            </SidebarGroupLabel>
            <SidebarGroupContent>{renderMenu(NAV_MAIN)}</SidebarGroupContent>
          </SidebarGroup>
          <SidebarGroup className="mt-2 p-0">
            <SidebarGroupLabel className="h-6 px-2 text-[10.5px] font-bold uppercase tracking-wider text-white/50 group-data-[collapsible=icon]:hidden">
              Ressources humaines
            </SidebarGroupLabel>
            <SidebarGroupContent>{renderMenu(NAV_SECONDARY)}</SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>

        <SidebarFooter className="gap-1.5 border-t border-white/10 p-2">
          <button
            type="button"
            onClick={() => setAiOpen(true)}
            title="Copilote IA RH"
            className="group flex w-full items-center gap-2 rounded-xl border border-sage/25 bg-white/[0.06] px-2 py-1.5 text-left transition-colors hover:bg-white/[0.12]"
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-sage/20">
              <IconRobotFace size={14} className="text-sage" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col group-data-[collapsible=icon]:hidden">
              <span className="truncate text-xs font-semibold text-gold">Copilote IA RH</span>
              <span className="truncate text-[11px] text-white/60">Assistant Groq · toujours disponible</span>
            </span>
            <IconSparkles size={14} className="shrink-0 text-sage transition-transform group-hover:scale-110 group-data-[collapsible=icon]:hidden" />
          </button>
          <div className="flex items-center gap-2 rounded-xl bg-white/[0.06] p-2 ring-1 ring-white/10">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-sage/25 text-[10px] font-bold text-sage">
              {memberName.split(" ").map((p) => p[0]).slice(0, 2).join("")}
            </span>
            <span className="min-w-0 flex-1 flex-col group-data-[collapsible=icon]:hidden">
              <span className="block truncate text-xs font-semibold text-white">{memberName}</span>
              <span className="block truncate text-[11px] text-white/65">{memberPosition} · {companyName}</span>
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => void logout()}
              aria-label="Se déconnecter"
              className="!h-7 !w-7 shrink-0 !rounded-lg !text-white/70 hover:!bg-red-500/20 hover:!text-red-300 group-data-[collapsible=icon]:hidden"
            >
              <IconLogout size={14} />
            </Button>
          </div>
          <Link
            href="/"
            onClick={() => setOpenMobile(false)}
            title="Voir le site public"
            className="mt-0.5 flex items-center gap-2 rounded-lg px-2 py-1.5 text-[11.5px] font-medium text-white/60 transition-colors hover:bg-white/10 hover:text-white"
          >
            <IconWorld size={14} />
            <span className="group-data-[collapsible=icon]:hidden">Voir le site public</span>
          </Link>
        </SidebarFooter>
        <SidebarRail />
      </Sidebar>

      <SidebarInset className="bg-[#F8FAFC]">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-slate-200/80 bg-white/95 px-3 backdrop-blur sm:h-16 sm:gap-3 sm:px-6">
          {/* Bloc gauche : tiroir mobile + logo compact (mobile uniquement) */}
          <div className="flex shrink-0 items-center gap-2">
            <SidebarTrigger className="!h-9 !w-9 shrink-0 !text-ink md:hidden" aria-label="Ouvrir le menu" />
            <img src="/logo-full.png" alt="StageTrack" className="h-4 w-auto shrink-0 md:hidden" />
          </div>
          {/* Bloc central : badge Administrateur RH (desktop) */}
          <div className="flex min-w-0 items-center gap-2">
            {isAdmin ? (
              <Badge variant="outline" className="hidden shrink-0 border-brand/20 bg-brand-50 text-sm font-bold text-brand sm:inline-flex">
                <IconShieldCheck size={14} className="mr-1" />
                Administrateur RH — {companyName}
              </Badge>
            ) : null}
          </div>
          {/* Bloc droit : notifications et IA toujours collées à droite */}
          <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
            <NotificationBell />
            {/* Déconnexion — session réelle */}
            <Button
              type="button"
              onClick={() => void logout()}
              variant="outline"
              className="hidden h-10 shrink-0 gap-1.5 rounded-xl border-slate-200/80 bg-white px-2.5 text-sm font-semibold text-slate-800 hover:bg-red-50 hover:text-red-600 md:inline-flex"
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
              <span className="hidden sm:inline">Assistant IA RH</span>
              <span className="sm:hidden">IA</span>
            </Button>
          </div>
        </header>

        {/* Contenu : min-w-0 pour ne jamais recouvrir la sidebar ni déborder */}
        <main className="min-h-[calc(100vh-4rem)] min-w-0 px-4 py-6 sm:px-6 lg:px-8">{children}</main>

        <button
          type="button"
          onClick={() => setAiOpen(true)}
          aria-label="Ouvrir le Copilote IA RH"
          className="fixed bottom-5 right-5 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-brand text-white shadow-xl shadow-brand/30 transition-transform hover:scale-105 hover:bg-brand-dark"
        >
          <IconRobotFace size={24} className="text-gold" />
          <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-gold text-[11px] font-bold text-brand">
            IA
          </span>
        </button>
      </SidebarInset>

      <AiAssistantSheet open={aiOpen} onOpenChange={setAiOpen} />
    </SidebarProvider>
  );
}
