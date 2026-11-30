"use client";

/**
 * Shell du Dashboard Établissement (Direction des Stages — Admin Université).
 * Sidebar Vert Sapin avec le logo officiel de l'établissement (obligatoire à
 * l'onboarding), menu dédié à l'administration et Copilote IA Académique.
 * Les espaces personnels Chef de Département et Maître de Mémoire disposent
 * de leurs propres dossiers (/chef-departement, /maitre-memoire).
 */
import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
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
  const router = useRouter();
  const [aiOpen, setAiOpen] = useState(false);

  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  const renderMenu = (items: NavItem[]) => (
    <SidebarMenu>
      {items.map((item) => (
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
              <item.icon size={18} className="shrink-0" />
              <span>{item.label}</span>
            </Link>
          </SidebarMenuButton>
        </SidebarMenuItem>
      ))}
    </SidebarMenu>
  );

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
        collapsible="icon"
        className="border-none [&_[data-slot=sidebar-inner]]:border-none [&_[data-slot=sidebar-inner]]:bg-brand [&_[data-slot=sidebar-inner]]:text-white"
      >
        <SidebarHeader className="border-b border-white/10 px-3 py-5">
          <Link href="/" className="flex items-center gap-3" aria-label="StageTrack — retour à l'accueil">
            {/* Logo officiel de l'établissement (obligatoire à l'onboarding) */}
            <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white p-1">
              {logoUrl ? (
                <img src={logoUrl} alt={`Logo ${universityAcronym}`} className="h-full w-full object-contain" />
              ) : (
                <img src="/logo-icon.png" alt="Logo StageTrack" className="h-7 w-7" />
              )}
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="inline-flex w-fit rounded-md bg-white px-2 py-1">
                <img src="/logo-full.png" alt="StageTrack" className="h-4 w-auto" />
              </span>
              <span className="mt-1 truncate text-[11px] font-medium text-white/60">
                Espace {universityAcronym}
              </span>
            </span>
          </Link>
        </SidebarHeader>

        <SidebarContent className="gap-0 px-2 py-3">
          <SidebarGroup className="p-0">
            <SidebarGroupLabel className="text-[10px] font-bold uppercase tracking-widest text-white/40">
              Pilotage académique
            </SidebarGroupLabel>
            <SidebarGroupContent>{renderMenu(NAV_MAIN)}</SidebarGroupContent>
          </SidebarGroup>
          <SidebarGroup className="mt-4 p-0">
            <SidebarGroupLabel className="text-[10px] font-bold uppercase tracking-widest text-white/40">
              Suivi & Jury
            </SidebarGroupLabel>
            <SidebarGroupContent>{renderMenu(NAV_SECONDARY)}</SidebarGroupContent>
          </SidebarGroup>
          <SidebarGroup className="mt-4 p-0">
            <SidebarGroupLabel className="text-[10px] font-bold uppercase tracking-widest text-white/40">
              Coordination &amp; Archives
            </SidebarGroupLabel>
            <SidebarGroupContent>{renderMenu(NAV_COORDINATION)}</SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>

        <SidebarFooter className="border-t border-white/10 p-3">
          <div className="flex items-center gap-3 rounded-xl px-2 py-1.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gold/20 text-xs font-bold text-gold">
              DS
            </span>
            <span className="min-w-0 flex-col">
              <span className="block truncate text-sm font-semibold text-white">{memberName}</span>
              <span className="block truncate text-[11px] text-white/60">{memberTitle ?? "Direction des Stages"}</span>
            </span>
          </div>
          <button
            type="button"
            onClick={() => setAiOpen(true)}
            className="group flex w-full items-center gap-3 rounded-xl border border-gold/30 bg-gold/10 px-3 py-2.5 text-left transition-colors hover:bg-gold/20"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gold/25">
              <IconSparkles size={17} className="text-gold" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-sm font-semibold text-gold">Copilote IA Académique</span>
              <span className="truncate text-[11px] text-white/60">Groq · visas, cohortes, jury</span>
            </span>
          </button>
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
          <Badge className="shrink-0 gap-1.5 rounded-lg bg-brand px-2.5 py-1 text-[11px] font-bold text-white hover:bg-brand-dark">
            <IconBuildingBank size={13} />
            <span className="hidden sm:inline">Direction des Stages — {universityAcronym}</span>
            <span className="sm:hidden">Admin École</span>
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
          aria-label="Ouvrir le Copilote IA Académique"
          className="fixed bottom-5 right-5 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-brand text-white shadow-xl shadow-brand/30 transition-transform hover:scale-105 hover:bg-brand-dark"
        >
          <IconRobotFace size={24} className="text-gold" />
          <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-gold text-[9px] font-bold text-brand">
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
          <code className="mx-1 rounded bg-slate-100 px-1.5 py-0.5 text-xs">DATABASE_URL</code> et
          <code className="mx-1 rounded bg-slate-100 px-1.5 py-0.5 text-xs">DIRECT_URL</code>
          sont définies dans votre fichier <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">.env</code>,
          puis exécutez <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">npx prisma db push</code>.
        </p>
        <p className="mt-4 rounded-lg bg-slate-50 p-3 text-left text-xs text-slate-500">{message}</p>
      </div>
    </div>
  );
}
