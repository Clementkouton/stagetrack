"use client";

/**
 * Navbar publique StageTrack — épurée, dynamique et consciente de la session.
 * -----------------------------------------------------------------------------
 * - 5 liens maximum (NAV_LINKS) avec indicateur de lien actif (usePathname,
 *   pilule dorée + aria-current="page") ;
 * - État authentifié reçu du serveur (prop `user` chargée par getSessionUser
 *   dans le wrapper `NavbarWithSession`) : « Mon Dashboard » pointe vers la
 *   route d'accueil du rôle exact, bouton icône de déconnexion (POST
 *   /api/auth/logout puis rechargement) ;
 * - État visiteur : « Se connecter » (/auth) et « Rejoindre gratuitement »
 *   (/auth?mode=inscription).
 */
import { AnimatePresence, motion } from "framer-motion";
import {
  IconArrowRight,
  IconDashboard,
  IconLogout,
  IconMenu,
  IconX,
} from "@tabler/icons-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { NAV_LINKS } from "@/lib/stagetrack-data";
import { dashboardRouteFor } from "@/lib/dashboard-route";
import type { SessionUser } from "@/lib/session-types";
import { cn } from "@/lib/utils";

/** Lien actif : égalité stricte pour « / », préfixe exact sinon. */
function isActiveLink(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function Navbar({ user }: { user: SessionUser | null }) {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  /** Déconnexion : POST /api/auth/logout puis rechargement complet de la page. */
  const handleLogout = async (): Promise<void> => {
    if (loggingOut) return;
    setLoggingOut(true);
    setMobileOpen(false);
    try {
      const res = await fetch("/api/auth/logout", { method: "POST" });
      const payload = (await res.json().catch(() => null)) as { redirect?: string } | null;
      window.location.assign(payload?.redirect ?? "/");
    } catch {
      window.location.assign("/");
    }
  };

  const authed = user !== null;

  return (
    <motion.header
      initial={{ y: -72, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
      className={cn(
        "fixed inset-x-0 top-0 z-50 transition-all duration-300",
        scrolled
          ? "border-b border-slate-200/80 bg-white/80 shadow-[0_8px_30px_-12px_rgba(11,57,60,0.15)] backdrop-blur-xl"
          : "border-b border-transparent bg-white/55 backdrop-blur-md",
      )}
    >
      <nav
        aria-label="Navigation principale"
        className="mx-auto flex h-16 w-full max-w-[1600px] items-center justify-between gap-4 px-4 sm:px-6 lg:h-[4.5rem] lg:px-8"
      >
        {/* Logo */}
        <Link href="/" aria-label="StageTrack — Accueil" className="flex shrink-0 items-center">
          <img
            src="/logo-full.png"
            alt="StageTrack"
            className="h-9 w-auto lg:h-11"
          />
        </Link>

        {/* Liens centraux (desktop) — 5 liens épurés avec état actif */}
        <ul className="hidden items-center gap-1 lg:flex">
          {NAV_LINKS.map((link) => {
            const active = isActiveLink(pathname, link.href);
            return (
              <li key={link.href}>
                <Link
                  href={link.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "inline-flex items-center rounded-lg px-3.5 py-2 text-[15px] transition-colors duration-200",
                    active
                      ? "bg-gold/15 font-bold text-brand"
                      : "font-medium text-slate-800 hover:bg-brand/5 hover:text-brand",
                  )}
                >
                  {link.label}
                </Link>
              </li>
            );
          })}
        </ul>

        {/* Actions (desktop) : dynamiques selon la session */}
        <div className="hidden items-center gap-2.5 lg:flex">
          {authed ? (
            <>
              <Link
                href={dashboardRouteFor(user)}
                className="group inline-flex items-center gap-2 rounded-xl bg-brand px-4.5 py-2.5 text-[15px] font-semibold text-white shadow-lg shadow-brand/25 transition-all duration-200 hover:bg-brand-dark hover:shadow-brand/35"
              >
                <IconDashboard size={16} stroke={2.2} />
                Mon Dashboard
                <IconArrowRight
                  size={16}
                  stroke={2.2}
                  className="transition-transform duration-200 group-hover:translate-x-0.5"
                />
              </Link>
              <button
                type="button"
                onClick={() => void handleLogout()}
                disabled={loggingOut}
                aria-label="Se déconnecter de StageTrack"
                title="Déconnexion"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200/80 bg-white text-slate-800 shadow-sm transition-all duration-200 hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:cursor-wait disabled:opacity-60"
              >
                <IconLogout size={18} />
              </button>
            </>
          ) : (
            <>
              <Link
                href="/auth"
                  className="rounded-lg px-4 py-2 text-[15px] font-semibold text-brand transition-colors duration-200 hover:bg-brand/5"
              >
                Se connecter
              </Link>
              <Link
                href="/auth?mode=inscription"
                  className="group inline-flex items-center gap-2 rounded-xl bg-brand px-4.5 py-2.5 text-[15px] font-semibold text-white shadow-lg shadow-brand/25 transition-all duration-200 hover:bg-brand-dark hover:shadow-brand/35"
              >
                Rejoindre gratuitement
                <IconArrowRight
                  size={16}
                  stroke={2.2}
                  className="transition-transform duration-200 group-hover:translate-x-0.5"
                />
              </Link>
            </>
          )}
        </div>

        {/* Burger (mobile) */}
        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          aria-expanded={mobileOpen}
          aria-label={mobileOpen ? "Fermer le menu" : "Ouvrir le menu"}
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200/80 bg-white text-brand shadow-sm transition-colors hover:bg-slate-50 lg:hidden"
        >
          {mobileOpen ? <IconX size={20} /> : <IconMenu size={20} />}
        </button>
      </nav>

      {/* Menu mobile */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 1 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden border-b border-slate-200/80 bg-white/95 backdrop-blur-xl lg:hidden"
          >
            <div className="space-y-1 px-4 pb-5 pt-2">
              {NAV_LINKS.map((link) => {
                const active = isActiveLink(pathname, link.href);
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      "flex items-center rounded-xl px-4 py-3 text-[15px] transition-colors",
                      active
                        ? "bg-gold/15 font-bold text-brand"
                        : "font-medium text-slate-700 hover:bg-brand/5 hover:text-brand",
                    )}
                  >
                    {link.label}
                  </Link>
                );
              })}
              <div className="grid gap-2.5 pt-3">
                {authed ? (
                  <>
                    <Link
                      href={dashboardRouteFor(user)}
                      onClick={() => setMobileOpen(false)}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 text-[15px] font-semibold text-white shadow-lg shadow-brand/25 transition-colors hover:bg-brand-dark"
                    >
                      <IconDashboard size={17} />
                      Mon Dashboard
                    </Link>
                    <button
                      type="button"
                      onClick={() => void handleLogout()}
                      disabled={loggingOut}
                      className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200/80 px-4 py-3 text-[15px] font-semibold text-slate-800 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:cursor-wait disabled:opacity-60"
                    >
                      <IconLogout size={17} />
                      Déconnexion
                    </button>
                  </>
                ) : (
                  <>
                    <Link
                      href="/auth"
                      onClick={() => setMobileOpen(false)}
                        className="inline-flex items-center justify-center rounded-xl border border-brand/20 px-4 py-3 text-[15px] font-semibold text-brand transition-colors hover:bg-brand/5"
                    >
                      Se connecter
                    </Link>
                    <Link
                      href="/auth?mode=inscription"
                      onClick={() => setMobileOpen(false)}
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 text-[15px] font-semibold text-white shadow-lg shadow-brand/25 transition-colors hover:bg-brand-dark"
                    >
                      Rejoindre gratuitement
                      <IconArrowRight size={16} />
                    </Link>
                  </>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.header>
  );
}
