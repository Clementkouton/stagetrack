"use client";

/**
 * Shell générique des espaces membres StageTrack (Tuteur / Maître de Stage,
 * Chef de Département, Maître de Mémoire) : sidebar Vert Sapin avec le logo
 * officiel de l'entité (entreprise ou établissement), badge doré du profil,
 * groupes de navigation, Copilote IA et déconnexion.
 */
import { useState, type ComponentType } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  IconBooks,
  IconSpeakerphone,
  IconCalendarCheck,
  IconClipboardCheck,
  IconFiles,
  IconHistory,
  IconLayoutDashboard,
  IconLogout,
  IconMessages,
  IconPresentation,
  IconReportAnalytics,
  IconRobotFace,
  IconSchool,
  IconSettings,
  IconSparkles,
  IconUserStar,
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
} from "@/components/ui/sidebar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { CopiloteSheet } from "@/components/etablissement/ai-assistant";
import { AiAssistantSheet } from "@/components/entreprise/ai-assistant";
import { NotificationBell } from "@/components/notifications/notification-bell";

/**
 * Clés d'icônes autorisées dans la navigation des espaces membres.
 *
 * IMPORTANT — frontière Server → Client : les layouts des espaces membres sont
 * des Server Components (session + base de données). Ils ne peuvent PAS passer
 * des composants d'icônes (fonctions) en props à ce Client Component. On passe
 * donc des clés textuelles, résolues ici via MEMBER_ICONS.
 */
export type MemberIconKey =
  | "dashboard"
  | "stagiaires"
  | "presences"
  | "evaluations"
  | "messagerie"
  | "profil"
  | "etudiants"
  | "conventions"
  | "encadreurs"
  | "suivi"
  | "memorants"
  | "soutenances"
  | "affichage"
  | "historique";

/** Registre d'icônes résolu CÔTÉ CLIENT — aucune fonction ne traverse la frontière. */
const MEMBER_ICONS: Record<
  MemberIconKey,
  ComponentType<{ size?: number | string; className?: string; stroke?: number }>
> = {
  dashboard: IconLayoutDashboard,
  stagiaires: IconUsersGroup,
  presences: IconCalendarCheck,
  evaluations: IconReportAnalytics,
  messagerie: IconMessages,
  profil: IconSettings,
  etudiants: IconSchool,
  conventions: IconClipboardCheck,
  encadreurs: IconUserStar,
  suivi: IconFiles,
  memorants: IconBooks,
  soutenances: IconPresentation,
  affichage: IconSpeakerphone,
  historique: IconHistory,
};

interface NavItem {
  href: string;
  label: string;
  icon: MemberIconKey;
}

export interface MemberShellProps {
  /** Type d'entité affichée dans la sidebar (choisit le Copilote IA adapté). */
  assistant: "academique" | "rh";
  /** Logo officiel de l'entité (Vercel Blob / data URL) — fallback logo StageTrack. */
  logoUrl: string | null;
  /** Nom affiché sous le logo (sigle de l'université ou nom de l'entreprise). */
  entityName: string;
  /** Sous-titre sous le nom d'entité. */
  entitySubtitle: string;
  /** Badge doré du header : libellé complet + version courte mobile. */
  badgeLabel: string;
  badgeLabelShort: string;
  /** Clé de l'icône du badge (résolue côté client via MEMBER_ICONS). */
  badgeIcon: MemberIconKey;
  navGroups: { label: string; items: NavItem[] }[];
  userName: string;
  userTitle: string | null;
  userInitials: string;
  children: React.ReactNode;
}

export function MemberShell({
  assistant,
  logoUrl,
  entityName,
  entitySubtitle,
  badgeLabel,
  badgeLabelShort,
  badgeIcon,
  navGroups,
  userName,
  userTitle,
  userInitials,
  children,
}: MemberShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [aiOpen, setAiOpen] = useState(false);

  /** Icône du badge doré — résolue côté client à partir de la clé textuelle. */
  const BadgeIcon = MEMBER_ICONS[badgeIcon] ?? MEMBER_ICONS.dashboard;

  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  const logout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.push("/auth");
      router.refresh();
    }
  };

  return (
    <SidebarProvider>
      {/* Sidebar mobile (portal Sheet) : fond de marque — règle scopée au shell */}
      <style
        dangerouslySetInnerHTML={{
          __html:
            'div[data-slot="sidebar"][data-sidebar="sidebar"][data-mobile="true"]{background-color:#0B393C;color:#fff;border:none}',
        }}
      />
      <Sidebar
        collapsible="offcanvas"
        className="border-none [&_[data-slot=sidebar-inner]]:border-none [&_[data-slot=sidebar-inner]]:bg-brand [&_[data-slot=sidebar-inner]]:text-white"
      >
        <SidebarHeader className="border-b border-white/10 px-4 py-5">
          <Link href="/" className="flex items-center gap-3" aria-label="StageTrack — retour à l'accueil">
            {/* Logo officiel de l'entité (obligatoire à l'onboarding) */}
            <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white p-1">
              {logoUrl ? (
                <img src={logoUrl} alt={`Logo ${entityName}`} className="h-full w-full object-contain" />
              ) : (
                <img src="/logo-icon.png" alt="Logo StageTrack" className="h-7 w-7" />
              )}
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="inline-flex w-fit rounded-md bg-white px-2 py-1">
                <img src="/logo-full.png" alt="StageTrack" className="h-4 w-auto" />
              </span>
              <span className="mt-1 truncate text-[11px] font-medium text-white/60">
                {entityName}
              </span>
            </span>
          </Link>
        </SidebarHeader>

        <SidebarContent className="gap-0 px-2 py-3">
          {navGroups.map((group, index) => (
            <SidebarGroup key={group.label} className={cn("p-0", index > 0 && "mt-4")}>
              <SidebarGroupLabel className="text-[10px] font-bold uppercase tracking-widest text-white/40">
                {group.label}
              </SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {group.items.map((item) => {
                    const ItemIcon = MEMBER_ICONS[item.icon] ?? MEMBER_ICONS.dashboard;
                    return (
                      <SidebarMenuItem key={item.href}>
                        <SidebarMenuButton asChild isActive={isActive(item.href)} tooltip={item.label}>
                          <Link
                            href={item.href}
                            className={cn(
                              "group/menu-item",
                              isActive(item.href)
                                ? "!bg-white/12 !text-gold font-semibold"
                                : "text-white/85 hover:!bg-white/10 hover:!text-white",
                            )}
                          >
                            <ItemIcon size={18} className="shrink-0" />
                            <span>{item.label}</span>
                          </Link>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          ))}
        </SidebarContent>

        <SidebarFooter className="border-t border-white/10 p-3">
          <button
            type="button"
            onClick={() => setAiOpen(true)}
            className="group flex w-full items-center gap-3 rounded-xl border border-gold/30 bg-gold/10 px-3 py-2.5 text-left transition-colors hover:bg-gold/20"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gold/25">
              <IconSparkles size={17} className="text-gold" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-sm font-semibold text-gold">
                {assistant === "academique" ? "Copilote IA Académique" : "Copilote IA du Tuteur"}
              </span>
              <span className="truncate text-[11px] text-white/60">
                {assistant === "academique" ? "Groq · visas, mémoires, cohortes" : "Groq · tâches, appréciations"}
              </span>
            </span>
          </button>
          <div className="flex items-center gap-3 rounded-xl px-2 py-1.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gold/20 text-xs font-bold text-gold">
              {userInitials}
            </span>
            <span className="min-w-0 flex-col">
              <span className="block truncate text-sm font-semibold text-white">{userName}</span>
              <span className="block truncate text-[11px] text-white/60">{userTitle ?? "Membre"}</span>
            </span>
          </div>
          <Link
            href="/"
            className="mt-1 flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-white/60 transition-colors hover:bg-white/10 hover:text-white"
          >
            <IconWorld size={15} />
            Voir le site public
          </Link>
        </SidebarFooter>
        <SidebarRail />
      </Sidebar>

      <SidebarInset className="bg-[#F8FAFC]">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-slate-200/80 bg-white/90 px-4 backdrop-blur sm:px-6">
          <SidebarTrigger className="!h-9 !w-9 !text-ink lg:hidden" aria-label="Ouvrir le menu" />
          <span className="hidden lg:inline-flex lg:h-9 lg:w-9" aria-hidden />
          <img src="/logo-full.png" alt="StageTrack" className="h-4 w-auto shrink-0 md:hidden" />
          <Badge className="shrink-0 gap-1.5 rounded-lg bg-gold px-2.5 py-1 text-[11px] font-bold text-white hover:bg-gold-dark">
            <BadgeIcon size={13} />
            <span className="hidden sm:inline">{badgeLabel}</span>
            <span className="sm:hidden">{badgeLabelShort}</span>
          </Badge>
          <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
            <NotificationBell />
            <Button
              type="button"
              onClick={() => void logout()}
              variant="outline"
              className="h-9 shrink-0 gap-1.5 rounded-xl border-slate-200/80 bg-white px-2.5 text-xs font-semibold text-slate-600 hover:bg-red-50 hover:text-red-600"
            >
              <IconLogout size={15} />
              <span className="hidden md:inline">Déconnexion</span>
            </Button>
            <Button
              type="button"
              onClick={() => setAiOpen(true)}
              className="h-9 shrink-0 gap-1.5 rounded-xl bg-brand px-3 text-xs font-semibold text-white shadow-sm hover:bg-brand-dark sm:px-4"
            >
              <IconRobotFace size={16} className="text-gold" />
              <span className="hidden sm:inline">Copilote IA</span>
              <span className="sm:hidden">IA</span>
            </Button>
          </div>
        </header>

        <main className="min-h-[calc(100vh-4rem)] px-4 py-6 sm:px-6 lg:px-8">{children}</main>

        <button
          type="button"
          onClick={() => setAiOpen(true)}
          aria-label="Ouvrir le Copilote IA"
          className="fixed bottom-5 right-5 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-brand text-white shadow-xl shadow-brand/30 transition-transform hover:scale-105 hover:bg-brand-dark"
        >
          <IconRobotFace size={24} className="text-gold" />
          <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-gold text-[9px] font-bold text-brand">
            IA
          </span>
        </button>
      </SidebarInset>

      {assistant === "academique" ? (
        <CopiloteSheet open={aiOpen} onOpenChange={setAiOpen} />
      ) : (
        <AiAssistantSheet open={aiOpen} onOpenChange={setAiOpen} />
      )}
    </SidebarProvider>
  );
}
