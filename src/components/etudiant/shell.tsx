"use client";

/**
 * Shell du Dashboard Étudiant — sidebar SaaS moderne rétractable (mode icônes
 * avec tooltips sur desktop, tiroir Sheet sur mobile), identité étudiant,
 * recherche globale, notifications et Coach Carrière IA (Groq) accessible
 * depuis tout le dashboard.
 *
 * Mode « Espace Stagiaire Entreprise » (stagiaire professionnel recruté
 * hors cursus universitaire — studentProfile.universityId === null) :
 * la sidebar affiche l'entreprise d'accueil et se limite aux 5 entrées
 * pertinentes (dashboard, stage, documents, historique, profil) — les
 * menus académiques / recherche (offres, candidatures, Studio IA, Coach
 * Carrière) sont masqués.
 */
import { useEffect, useMemo, useState, type ComponentType, type FormEvent } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  IconBell,
  IconBriefcase,
  IconCalendarCheck,
  IconClipboardList,
  IconFiles,
  IconHistory,
  IconLayoutDashboard,
  IconSearch,
  IconSparkles,
  IconLogout,
  IconSchool,
  IconUserCircle,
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
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { CoachCarriereSheet } from "./coach-ia";
import { colorFor, initialsOf } from "@/lib/entreprise-format";
import type { StudentAlert } from "@/lib/etudiant-data";
import { cn } from "@/lib/utils";
import { NotificationBell } from "@/components/notifications/notification-bell";

export interface ShellStudent {
  fullName: string;
  matricule: string;
  schoolName: string;
  fieldOfStudy: string;
  level: string;
  email: string;
}

/** Entreprise d'accueil d'un stagiaire professionnel (mode hors université). */
export interface ProfessionalHost {
  companyName: string;
  companyLogoUrl: string | null;
}

interface NavItem {
  href: string;
  label: string;
  icon: ComponentType<{ size?: number | string; className?: string; stroke?: number }>;
}

const NAV_RECHERCHE: NavItem[] = [
  { href: "/etudiant/dashboard", label: "Tableau de bord", icon: IconLayoutDashboard },
  { href: "/etudiant/offres", label: "Offres de stage", icon: IconBriefcase },
  { href: "/etudiant/candidatures", label: "Mes candidatures", icon: IconClipboardList },
];

const NAV_CARRIERE: NavItem[] = [
  { href: "/etudiant/studio-ia", label: "Studio Carrière IA", icon: IconSparkles },
];

const NAV_STAGE: NavItem[] = [
  { href: "/etudiant/mon-stage", label: "Mon stage actif", icon: IconCalendarCheck },
  { href: "/etudiant/documents", label: "Documents & Conventions", icon: IconFiles },
  { href: "/etudiant/historique", label: "Historique & Archives", icon: IconHistory },
];

const NAV_COMPTE: NavItem[] = [
  { href: "/etudiant/profil", label: "Mon profil académique", icon: IconSchool },
];

/**
 * Navigation dédiée au Stagiaire Professionnel (entreprise d'accueil) :
 * 5 entrées uniquement — tous les menus académiques / recherche sont retirés.
 */
const NAV_PROFESSIONAL: NavItem[] = [
  { href: "/etudiant/dashboard", label: "Tableau de bord", icon: IconLayoutDashboard },
  { href: "/etudiant/mon-stage", label: "Mon Stage", icon: IconCalendarCheck },
  { href: "/etudiant/documents", label: "Documents & Convention", icon: IconFiles },
  { href: "/etudiant/historique", label: "Historique & Archives", icon: IconHistory },
  { href: "/etudiant/profil", label: "Mon Profil", icon: IconSchool },
];

function AlertsMenu({ alerts }: { alerts: StudentAlert[] }) {
  const urgentCount = alerts.filter((a) => a.severity === "urgent").length;
  /** Ferme le tiroir mobile à la navigation depuis une alerte. */
  const { setOpenMobile } = useSidebar();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Notifications (${alerts.length})`}
          className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-ink transition-colors hover:bg-slate-100"
        >
          <IconBell size={20} />
          {alerts.length > 0 ? (
            <span
              className={cn(
                "absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] font-bold text-white",
                urgentCount > 0 ? "bg-red-500" : "bg-gold",
              )}
            >
              {alerts.length}
            </span>
          ) : null}
        </button>
      </DropdownMenuTrigger>
      {/* Dropdown des alertes : compact, largeur bornée sur mobile (19.5rem max) */}
      <DropdownMenuContent
        align="end"
        sideOffset={8}
        className="w-[min(19.5rem,calc(100vw-1.5rem))] rounded-xl border-slate-200/80 p-1.5 shadow-lg"
      >
        <p className="px-2 py-1 text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
          Notifications ({alerts.length})
        </p>
        {alerts.length === 0 ? (
          <p className="px-2 py-2.5 text-xs text-slate-500">Aucune alerte : tout est à jour, bravo !</p>
        ) : (
          <div className="max-h-80 space-y-0.5 overflow-y-auto">
            {alerts.map((alert) => (
              <Link
                key={alert.id}
                href={alert.href}
                onClick={() => setOpenMobile(false)}
                className="flex items-start gap-2 rounded-lg px-2 py-1.5 transition-colors hover:bg-brand-50"
              >
                <span
                  className={cn(
                    "mt-1 h-1.5 w-1.5 shrink-0 rounded-full",
                    alert.severity === "urgent" ? "bg-red-500" : "bg-gold",
                  )}
                />
                <span className="min-w-0">
                  <span className="block truncate text-xs font-semibold leading-tight text-ink">{alert.label}</span>
                  <span className="mt-0.5 line-clamp-2 block text-[11px] leading-snug text-slate-600">{alert.description}</span>
                </span>
              </Link>
            ))}
          </div>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function GlobalSearch() {
  const [query, setQuery] = useState("");
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    window.location.assign(query.trim() ? `/etudiant/offres?q=${encodeURIComponent(query.trim())}` : "/etudiant/offres");
  };
  return (
    <form onSubmit={onSubmit} className="relative hidden min-w-0 flex-1 max-w-md md:block" role="search">
      <IconSearch size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Rechercher une offre, une entreprise, une ville…"
        aria-label="Recherche globale d'offres"
        className="h-10 w-full rounded-xl border border-slate-200/80 bg-slate-50 pl-9 pr-3 text-sm text-ink outline-none transition-colors placeholder:text-slate-400 focus:border-brand/40 focus:bg-white"
      />
    </form>
  );
}

export function EtudiantShell({
  student,
  alerts,
  professional = null,
  children,
}: {
  student: ShellStudent;
  alerts: StudentAlert[];
  /** Stagiaire professionnel (recruté hors université) : entreprise d'accueil. */
  professional?: ProfessionalHost | null;
  children: React.ReactNode;
}) {
  const [coachOpen, setCoachOpen] = useState(false);
  return (
    <SidebarProvider>
      <EtudiantShellInner student={student} alerts={alerts} professional={professional} setCoachOpen={setCoachOpen}>
        {children}
      </EtudiantShellInner>
      {/* Coach Carrière IA : réservé au parcours académique (masqué en mode entreprise). */}
      {!professional ? <CoachCarriereSheet open={coachOpen} onOpenChange={setCoachOpen} /> : null}
    </SidebarProvider>
  );
}

function EtudiantShellInner({
  student,
  alerts,
  professional,
  setCoachOpen,
  children,
}: {
  student: ShellStudent;
  alerts: StudentAlert[];
  professional: ProfessionalHost | null;
  setCoachOpen: (open: boolean) => void;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  /** Ferme le tiroir mobile au clic sur un lien (double sécurité avec la fermeture automatique par route). */
  const { setOpenMobile } = useSidebar();
  /** Mode « Espace Stagiaire Entreprise » (stage hors cursus universitaire). */
  const proMode = professional !== null;

  /** Fermeture immédiate du tiroir mobile : navigation + clic sur un lien. */
  const closeMobile = () => setOpenMobile(false);

  // Ceinture de sécurité additionnelle : même si le clic n'a pas déclenché la
  // fermeture (navigation programmatique, retour arrière), le tiroir se ferme
  // dès que l'URL change.
  useEffect(() => {
    setOpenMobile(false);
  }, [pathname, setOpenMobile]);

  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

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
                onClick={closeMobile}
                className={cn(
                  "group/menu-item",
                  active
                    ? "!bg-white/[0.14] !text-sage font-semibold"
                    : "text-white/80 hover:!bg-white/10 hover:!text-white",
                )}
              >
                <item.icon size={16} className="shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        );
      })}
    </SidebarMenu>
  );

  const initials = useMemo(() => initialsOf(student.fullName), [student.fullName]);

  return (
    <>
      <Sidebar
        collapsible="icon"
        className="border-none [&_[data-slot=sidebar-inner]]:border-none [&_[data-slot=sidebar-inner]]:bg-brand [&_[data-slot=sidebar-inner]]:text-white"
      >
        {/* En-tête de marque (masqué en mode icônes) + bouton fermer (mobile) */}
        <SidebarHeader className="border-b border-white/10 px-3 py-3">
          <div className="flex items-center justify-between gap-2">
            <Link
              href="/"
              className="flex min-w-0 items-center gap-2.5 px-1"
              aria-label="StageTrack — retour à l'accueil"
              onClick={closeMobile}
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white p-1 shadow-sm ring-1 ring-white/20">
                {proMode && professional.companyLogoUrl ? (
                  <img
                    src={professional.companyLogoUrl}
                    alt={`Logo ${professional.companyName}`}
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <img src="/logo-icon.png" alt="Logo StageTrack" className="h-5 w-5 shrink-0 object-contain" />
                )}
              </span>
              <span className="flex min-w-0 flex-col group-data-[collapsible=icon]:hidden">
                <span className="truncate text-sm font-bold leading-none text-white">StageTrack</span>
                {proMode ? (
                  <span
                    className="mt-1 truncate text-[11.5px] font-medium text-white/70"
                    title={`Espace Stagiaire — ${professional.companyName}`}
                  >
                    Espace Stagiaire — {professional.companyName}
                  </span>
                ) : (
                  <span className="mt-1 truncate text-[11.5px] font-medium text-white/70">Espace étudiant</span>
                )}
              </span>
            </Link>
            <SidebarTrigger
              className="!h-7 !w-7 shrink-0 !rounded-lg !text-white/80 hover:!bg-white/10 hover:!text-white md:hidden"
              aria-label="Fermer le menu"
            />
          </div>
        </SidebarHeader>

        {/* SidebarContent : flex-1 + overflow-y-auto garantissent le défilement de TOUTES
            les entrées du menu sur mobile (Sheet), au-dessus du SidebarFooter. */}
        <SidebarContent className="flex-1 overflow-y-auto gap-0 px-2 py-3">
          {proMode ? (
            <SidebarGroup className="p-0">
              <SidebarGroupLabel className="h-6 px-2 text-[10.5px] font-bold uppercase tracking-wider text-white/50 group-data-[collapsible=icon]:hidden">
                Mon espace
              </SidebarGroupLabel>
              <SidebarGroupContent>{renderMenu(NAV_PROFESSIONAL)}</SidebarGroupContent>
            </SidebarGroup>
          ) : (
            <>
              <SidebarGroup className="p-0">
                <SidebarGroupLabel className="h-6 px-2 text-[10.5px] font-bold uppercase tracking-wider text-white/50 group-data-[collapsible=icon]:hidden">
                  Recherche
                </SidebarGroupLabel>
                <SidebarGroupContent>{renderMenu(NAV_RECHERCHE)}</SidebarGroupContent>
              </SidebarGroup>
              <SidebarGroup className="mt-2 p-0">
                <SidebarGroupLabel className="h-6 px-2 text-[10.5px] font-bold uppercase tracking-wider text-white/50 group-data-[collapsible=icon]:hidden">
                  Carrière
                </SidebarGroupLabel>
                <SidebarGroupContent>{renderMenu(NAV_CARRIERE)}</SidebarGroupContent>
              </SidebarGroup>
              <SidebarGroup className="mt-2 p-0">
                <SidebarGroupLabel className="h-6 px-2 text-[10.5px] font-bold uppercase tracking-wider text-white/50 group-data-[collapsible=icon]:hidden">
                  Mon stage
                </SidebarGroupLabel>
                <SidebarGroupContent>{renderMenu(NAV_STAGE)}</SidebarGroupContent>
              </SidebarGroup>
              <SidebarGroup className="mt-2 p-0">
                <SidebarGroupLabel className="h-6 px-2 text-[10.5px] font-bold uppercase tracking-wider text-white/50 group-data-[collapsible=icon]:hidden">
                  Compte
                </SidebarGroupLabel>
                <SidebarGroupContent>{renderMenu(NAV_COMPTE)}</SidebarGroupContent>
              </SidebarGroup>
            </>
          )}
        </SidebarContent>

        <SidebarFooter className="gap-1.5 border-t border-white/10 p-2">
          <div className="flex items-center gap-2 rounded-xl bg-white/[0.06] p-1.5 ring-1 ring-white/10">
            <span
              className={cn(
                "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white",
                colorFor(student.fullName),
              )}
            >
              {initials}
            </span>
            <span className="min-w-0 flex-1 flex-col group-data-[collapsible=icon]:hidden">
              <span className="block truncate text-xs font-semibold text-white">{student.fullName}</span>
              <span className="block truncate text-[11px] text-white/65">{student.matricule}</span>
              <span className="block truncate text-[11px] text-white/65">
                {proMode ? professional.companyName : student.schoolName}
              </span>
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Se déconnecter"
              onClick={() => {
                closeMobile();
                void (async () => {
                  try {
                    await fetch("/api/auth/logout", { method: "POST" });
                  } finally {
                    window.location.assign("/auth");
                  }
                })();
              }}
              className="!h-7 !w-7 shrink-0 !rounded-lg !text-white/70 hover:!bg-red-500/20 hover:!text-red-300 group-data-[collapsible=icon]:hidden"
            >
              <IconLogout size={14} />
            </Button>
          </div>
          {!proMode ? (
            <button
              type="button"
              onClick={() => {
                closeMobile();
                setCoachOpen(true);
              }}
              title="Coach Carrière IA"
              className="group flex w-full items-center gap-2 rounded-xl border border-sage/25 bg-white/[0.06] px-2 py-1.5 text-left transition-colors hover:bg-white/[0.12]"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-sage/20">
                <IconSparkles size={14} className="text-sage" />
              </span>
              <span className="min-w-0 flex-1 flex-col group-data-[collapsible=icon]:hidden">
                <span className="block truncate text-xs font-semibold text-gold">Coach Carrière IA</span>
                <span className="block truncate text-[11px] text-white/60">Groq · CV, lettre, entretien</span>
              </span>
            </button>
          ) : null}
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
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-slate-200/80 bg-white/95 px-3 backdrop-blur sm:h-16 sm:gap-3 sm:px-6">
          {/* Bloc gauche : tiroir mobile + logo compact (mobile uniquement) */}
          <div className="flex shrink-0 items-center gap-2">
            <SidebarTrigger className="!h-9 !w-9 shrink-0 !text-ink md:hidden" aria-label="Ouvrir ou replier le menu" />
            <img src="/logo-full.png" alt="StageTrack" className="h-4 w-auto shrink-0 md:hidden" />
          </div>
          {/* Bloc central : recherche d'offres (desktop, parcours académique) */}
          {!proMode ? <GlobalSearch /> : <span className="hidden min-w-0 flex-1 md:block" aria-hidden />}
          {/* Bloc droit : notifications et IA toujours collées à droite */}
          <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
            <Badge variant="outline" className="hidden shrink-0 border-brand/20 bg-brand-50 text-sm text-brand lg:inline-flex">
              {proMode ? "Stage Professionnel" : `${student.level} — ${student.fieldOfStudy}`}
            </Badge>
            {/* Notifications internes (cloche in-app) : masquée sur mobile pour éviter la
                double cloche — les alertes restent accessibles via <AlertsMenu /> ci-dessous. */}
            <div className="hidden shrink-0 sm:block">
              <NotificationBell />
            </div>
            {/* Déconnexion — session réelle (masquée sur mobile : déjà accessible
                via le bouton déconnexion du SidebarFooter) */}
            <Button
              type="button"
              onClick={() => {
                void (async () => {
                  try {
                    await fetch("/api/auth/logout", { method: "POST" });
                  } finally {
                    window.location.assign("/auth");
                  }
                })();
              }}
              variant="outline"
              className="hidden h-10 shrink-0 gap-1.5 rounded-xl border-slate-200/80 bg-white px-2.5 text-sm font-semibold text-slate-800 hover:bg-red-50 hover:text-red-600 md:inline-flex"
            >
              <IconLogout size={16} />
              <span className="hidden md:inline">Déconnexion</span>
            </Button>
            <AlertsMenu alerts={alerts} />
            {!proMode ? (
              <Button
                type="button"
                onClick={() => setCoachOpen(true)}
                className="h-10 shrink-0 gap-1.5 rounded-xl bg-brand px-3 text-sm font-semibold text-white shadow-sm hover:bg-brand-dark sm:px-4"
              >
                <IconSparkles size={17} className="text-gold" />
                <span className="hidden sm:inline">Coach Carrière IA</span>
                <span className="sm:hidden">IA</span>
              </Button>
            ) : null}
          </div>
        </header>

        {/* Contenu : min-w-0 pour ne jamais recouvrir la sidebar ni déborder */}
        <main className="min-h-[calc(100vh-4rem)] min-w-0 px-4 py-6 sm:px-6 lg:px-8">{children}</main>

        {!proMode ? (
          <button
            type="button"
            onClick={() => setCoachOpen(true)}
            aria-label="Ouvrir le Coach Carrière IA"
            className="fixed bottom-5 right-5 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-brand text-white shadow-xl shadow-brand/30 transition-transform hover:scale-105 hover:bg-brand-dark"
          >
            <IconSparkles size={24} className="text-gold" />
            <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-gold text-[11px] font-bold text-brand">
              IA
            </span>
          </button>
        ) : null}
      </SidebarInset>
    </>
  );
}

/** Bandeau d'erreur de connexion mobile-friendly (utilisé par les modules si besoin). */
export function DbErrorInline({ message }: { message: string }) {
  return (
    <div className="mx-auto max-w-lg rounded-2xl border border-red-200 bg-red-50 p-6 text-center">
      <IconUserCircle size={28} className="mx-auto text-red-500" />
      <p className="mt-2 text-sm font-semibold leading-snug text-red-700">Impossible de charger les données</p>
      <p className="mt-1 text-xs leading-relaxed text-red-600 sm:text-[13px]">{message}</p>
    </div>
  );
}
