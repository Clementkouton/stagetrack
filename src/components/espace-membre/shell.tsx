"use client";

/**
 * Shell générique des espaces membres StageTrack (Tuteur / Maître de Stage,
 * Chef de Département, Maître de Mémoire) — style SaaS moderne (Taskly / Metis) :
 *  - sidebar Bleu Royal rétractable en mode « icônes seules » sur desktop avec
 *    tooltips au survol, tiroir mobile (Sheet) parfaitement responsive ;
 *  - hiérarchie claire : en-tête de marque (logo officiel + entité), groupes de
 *    navigation étiquetés, indicateur d'activité Vert Sauge (#d9f2b4) ;
 *  - Copilote IA (Groq), cloche de notifications, déconnexion et lien vers le
 *    site public ;
 *  - contenu principal `min-w-0` + `overflow-x-clip` : jamais de chevauchement
 *    avec la sidebar ni de débordement horizontal de la page.
 */
import { useEffect, useState, type ComponentType } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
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
  useSidebar,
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

/**
 * Wrapper : fournit le SidebarProvider + l'état du Copilote IA, puis délègue à
 * l'Inner (nécessaire car useSidebar() n'est disponible que DANS le provider).
 */
export function MemberShell(props: MemberShellProps) {
  const [aiOpen, setAiOpen] = useState(false);
  return (
    <SidebarProvider>
      <MemberShellInner {...props} setAiOpen={setAiOpen} />
      {props.assistant === "academique" ? (
        <CopiloteSheet open={aiOpen} onOpenChange={setAiOpen} />
      ) : (
        <AiAssistantSheet open={aiOpen} onOpenChange={setAiOpen} />
      )}
    </SidebarProvider>
  );
}

function MemberShellInner({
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
  setAiOpen,
  children,
}: MemberShellProps & { setAiOpen: (open: boolean) => void }) {
  const pathname = usePathname();
  const { setOpenMobile } = useSidebar();

  /** Fermeture immédiate du tiroir mobile au clic sur un lien ou bouton. */
  const closeMobile = () => setOpenMobile(false);

  // Ceinture de sécurité : le tiroir se ferme dès que l'URL change.
  useEffect(() => {
    setOpenMobile(false);
  }, [pathname, setOpenMobile]);

  /** Icône du badge doré — résolue côté client à partir de la clé textuelle. */
  const BadgeIcon = MEMBER_ICONS[badgeIcon] ?? MEMBER_ICONS.dashboard;

  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  /** Déconnexion : POST /api/auth/logout puis retour bénin à /auth. */
  const logout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      window.location.assign("/auth");
    }
  };

  return (
    <>
      <Sidebar
        collapsible="icon"
        className="border-none [&_[data-slot=sidebar-inner]]:border-none [&_[data-slot=sidebar-inner]]:bg-brand [&_[data-slot=sidebar-inner]]:text-white"
      >
        {/* En-tête de marque : logo officiel + entité + bouton fermer (mobile) */}
        <SidebarHeader className="border-b border-white/10 px-3 py-3">
          <div className="flex items-center justify-between gap-2">
            <Link
              href="/"
              className="flex min-w-0 items-center gap-2.5 px-1"
              aria-label="StageTrack — retour à l'accueil"
              onClick={closeMobile}
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white p-1 shadow-sm ring-1 ring-white/20">
                {logoUrl ? (
                  <img src={logoUrl} alt={`Logo ${entityName}`} className="h-full w-full object-contain" />
                ) : (
                  <img src="/logo-icon.png" alt="Logo StageTrack" className="h-5 w-5 shrink-0 object-contain" />
                )}
              </span>
              <span className="flex min-w-0 flex-col group-data-[collapsible=icon]:hidden">
                <span className="truncate text-sm font-bold leading-none text-white">StageTrack</span>
                <span className="mt-1 truncate text-[11.5px] font-medium text-white/70" title={entityName}>
                  {entityName}
                </span>
              </span>
            </Link>
            <SidebarTrigger
              className="!h-7 !w-7 shrink-0 !rounded-lg !text-white/80 hover:!bg-white/10 hover:!text-white md:hidden"
              aria-label="Fermer le menu"
            />
          </div>
        </SidebarHeader>

        {/* Navigation : groupes étiquetés, indicateur d'activité Vert Sauge */}
        <SidebarContent className="gap-0 px-2 py-3">
          {navGroups.map((group, index) => (
            <SidebarGroup key={group.label} className={cn("p-0", index > 0 && "mt-2")}>
              <SidebarGroupLabel className="h-6 px-2 text-[10.5px] font-bold uppercase tracking-wider text-white/50 group-data-[collapsible=icon]:hidden">
                {group.label}
              </SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu className="gap-0.5">
                  {group.items.map((item) => {
                    const ItemIcon = MEMBER_ICONS[item.icon] ?? MEMBER_ICONS.dashboard;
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
                            onClick={closeMobile}
                            className={cn(
                              "group/menu-item",
                              active
                                ? "!bg-white/[0.14] !text-sage font-semibold"
                                : "text-white/80 hover:!bg-white/10 hover:!text-white",
                            )}
                          >
                            <ItemIcon size={16} className="shrink-0" />
                            <span className="truncate">{item.label}</span>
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

        {/* Pied : Copilote IA, carte utilisateur + déconnexion, site public */}
        <SidebarFooter className="gap-1.5 border-t border-white/10 p-2">
          <button
            type="button"
            onClick={() => {
              closeMobile();
              setAiOpen(true);
            }}
            title={assistant === "academique" ? "Copilote IA Académique" : "Copilote IA du Tuteur"}
            className="group flex w-full items-center gap-2 rounded-xl border border-sage/25 bg-white/[0.06] px-2 py-1.5 text-left transition-colors hover:bg-white/[0.12]"
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-sage/20">
              <IconSparkles size={14} className="text-sage" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col group-data-[collapsible=icon]:hidden">
              <span className="truncate text-xs font-semibold text-gold">
                {assistant === "academique" ? "Copilote IA Académique" : "Copilote IA du Tuteur"}
              </span>
              <span className="truncate text-[11px] text-white/60">
                {assistant === "academique" ? "Groq · visas, mémoires, cohortes" : "Groq · tâches, appréciations"}
              </span>
            </span>
          </button>
          <div className="flex items-center gap-2 rounded-xl bg-white/[0.06] p-1.5 ring-1 ring-white/10">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-sage/25 text-[10px] font-bold text-sage">
              {userInitials}
            </span>
            <span className="min-w-0 flex-1 flex-col group-data-[collapsible=icon]:hidden">
              <span className="block truncate text-xs font-semibold text-white">{userName}</span>
              <span className="block truncate text-[11px] text-white/65">{userTitle ?? entitySubtitle}</span>
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => {
                closeMobile();
                void logout();
              }}
              aria-label="Se déconnecter"
              className="!h-7 !w-7 shrink-0 !rounded-lg !text-white/70 hover:!bg-red-500/20 hover:!text-red-300 group-data-[collapsible=icon]:hidden"
            >
              <IconLogout size={14} />
            </Button>
          </div>
          <Link
            href="/"
            onClick={closeMobile}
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
        {/* Topbar : tiroir mobile, badge de rôle, notifications, IA, déconnexion */}
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-slate-200/80 bg-white/95 px-3 backdrop-blur sm:h-16 sm:gap-3 sm:px-6">
          {/* Bloc gauche : tiroir mobile + logo compact (mobile uniquement) */}
          <div className="flex shrink-0 items-center gap-2">
            <SidebarTrigger className="!h-9 !w-9 shrink-0 !text-ink md:hidden" aria-label="Ouvrir ou replier le menu" />
            <img src="/logo-full.png" alt="StageTrack" className="h-4 w-auto shrink-0 md:hidden" />
          </div>
          {/* Bloc central : badge de rôle (desktop) */}
          <Badge className="shrink-0 gap-1.5 rounded-lg bg-gold px-2.5 py-1 text-[11px] font-bold text-white hover:bg-gold-dark sm:text-sm">
            <BadgeIcon size={15} />
            <span className="hidden sm:inline">{badgeLabel}</span>
            <span className="sm:hidden">{badgeLabelShort}</span>
          </Badge>
          {/* Bloc droit : notifications et IA toujours collées à droite */}
          <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
            <NotificationBell />
            {/* Déconnexion — masquée sur mobile : déjà accessible via le
                bouton déconnexion du SidebarFooter */}
            <Button
              type="button"
              onClick={() => void logout()}
              variant="outline"
              className="hidden h-10 shrink-0 gap-1.5 rounded-xl border-slate-200/80 bg-white px-2.5 text-xs font-semibold text-slate-800 hover:bg-red-50 hover:text-red-600 sm:text-sm md:inline-flex"
            >
              <IconLogout size={16} />
              <span className="hidden md:inline">Déconnexion</span>
            </Button>
            <Button
              type="button"
              onClick={() => setAiOpen(true)}
              className="h-10 shrink-0 gap-1.5 rounded-xl bg-brand px-3 text-xs font-semibold text-white shadow-sm hover:bg-brand-dark sm:px-4 sm:text-sm"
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
          aria-label="Ouvrir le Copilote IA"
          className="fixed bottom-5 right-5 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-brand text-white shadow-xl shadow-brand/30 transition-transform hover:scale-105 hover:bg-brand-dark"
        >
          <IconRobotFace size={24} className="text-gold" />
          <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-gold text-[11px] font-bold text-brand">
            IA
          </span>
        </button>
      </SidebarInset>
    </>
  );
}
