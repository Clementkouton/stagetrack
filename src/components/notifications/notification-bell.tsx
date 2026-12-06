"use client";

/**
 * Cloche de notifications internes StageTrack (partagée par les 6 espaces).
 * ---------------------------------------------------------------------------
 * - Badge doré (#B8A02E) avec le nombre de notifications non lues ;
 * - Popover listant les 20 dernières alertes (type, titre, détail, ancienneté) ;
 * - Mise à jour automatique légère : fetch GET /api/notifications au montage,
 *   à l'ouverture du popover et toutes les 30 secondes ;
 * - Clic sur une alerte : marquage lu (PATCH) + redirection vers le lien
 *   métier associé (window.location.assign) ;
 * - Bouton « Tout marquer comme lu ». Charte Vert Sapin #0B3B70 / Or #B8A02E.
 */
import {
  IconBell,
  IconBriefcase,
  IconCalendarEvent,
  IconCheck,
  IconClipboardCheck,
  IconEyeOff,
  IconFileCertificate,
  IconMessageCircle,
  IconSchool,
  IconSos,
  IconStar,
  IconTransfer,
  IconUserPlus,
  IconWriting,
} from "@tabler/icons-react";
import type { ComponentType } from "react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/* ------------------------------ Types (miroir API) ------------------------------ */

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  link: string | null;
  read: boolean;
  createdAtISO: string;
  agoLabel: string;
}

interface NotificationsPayload {
  ok?: boolean;
  notifications?: NotificationItem[];
  unreadCount?: number;
}

/* ------------------------------ Icônes par type ------------------------------ */

const TYPE_ICONS: Record<string, ComponentType<{ size?: number; className?: string }>> = {
  CANDIDATURE: IconBriefcase,
  ENTRETIEN: IconCalendarEvent,
  STAGE: IconSchool,
  CONVENTION: IconFileCertificate,
  TACHE: IconClipboardCheck,
  JOURNAL: IconWriting,
  PRESENCE: IconClipboardCheck,
  MESSAGE: IconMessageCircle,
  THESE: IconWriting,
  SOUTENANCE: IconStar,
  EVALUATION: IconStar,
  INCIDENT: IconSos,
  TRANSFERT: IconTransfer,
  DEMANDE: IconMessageCircle,
  MEMBRE: IconUserPlus,
};

const POLL_INTERVAL_MS = 30_000;

/* ------------------------------ Composant ------------------------------ */

export function NotificationBell() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  /** Récupère la liste + compteur (silent : ne casse jamais l'UI). */
  const refresh = useCallback(async (): Promise<void> => {
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as NotificationsPayload;
      setItems(data.notifications ?? []);
      setUnread(data.unreadCount ?? 0);
    } catch {
      // réseau indisponible : on garde l'état courant
    }
  }, []);

  // Poll léger toutes les 30 s + rafraîchissement au retour sur l'onglet.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
    const timer = window.setInterval(() => void refresh(), POLL_INTERVAL_MS);
    const onVisible = (): void => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

  // Fermeture au clic extérieur / Échap.
  useEffect(() => {
    if (!open) return;
    const onClick = (event: MouseEvent): void => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const toggleOpen = (): void => {
    const next = !open;
    setOpen(next);
    if (next) void refresh();
  };

  /** Clic sur une alerte : marquage lu puis redirection. */
  const openNotification = async (item: NotificationItem): Promise<void> => {
    setOpen(false);
    if (!item.read) {
      setItems((current) => current.map((n) => (n.id === item.id ? { ...n, read: true } : n)));
      setUnread((count) => Math.max(0, count - 1));
      try {
        await fetch("/api/notifications", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: item.id }),
        });
      } catch {
        // non bloquant
      }
    }
    if (item.link) window.location.assign(item.link);
  };

  const markAll = async (): Promise<void> => {
    setItems((current) => current.map((n) => ({ ...n, read: true })));
    setUnread(0);
    try {
      await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ all: true }),
      });
    } catch {
      // non bloquant
    }
  };

  const reloadAll = async (): Promise<void> => {
    setLoading(true);
    await refresh();
    setLoading(false);
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={toggleOpen}
        aria-label={
          unread > 0
            ? `Notifications — ${unread} non lue${unread > 1 ? "s" : ""}`
            : "Notifications"
        }
        aria-expanded={open}
        title="Notifications"
        className={cn(
          "relative inline-flex h-9 w-9 items-center justify-center rounded-xl border transition-colors",
          unread > 0
            ? "border-gold/40 bg-gold/10 text-brand hover:bg-gold/20"
            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-brand",
        )}
      >
        <IconBell size={17} stroke={2} />
        {unread > 0 && (
          <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#B8A02E] px-1 text-[12px] font-bold text-white shadow">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications récentes"
          className="absolute right-0 top-11 z-50 w-[min(19.5rem,calc(100vw-1.5rem))] overflow-hidden rounded-xl border border-slate-200/80 bg-white p-1.5 shadow-lg"
        >
          <p className="px-2 py-1 text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
            Notifications ({unread})
          </p>

          <div className="max-h-80 overflow-y-auto">
            {items.length === 0 ? (
              <p className="px-2 py-2.5 text-xs text-slate-500">
                Aucune notification pour l&apos;instant.
              </p>
            ) : (
              <ul className="space-y-0.5">
                {items.map((item) => {
                  const Icon = TYPE_ICONS[item.type] ?? IconBell;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => void openNotification(item)}
                        className={cn(
                          "flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-brand-50",
                          !item.read && "bg-gold/[0.06]",
                        )}
                      >
                        <span
                          className={cn(
                            "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md",
                            item.read
                              ? "bg-slate-100 text-slate-700"
                              : "bg-brand/10 text-brand",
                          )}
                        >
                          <Icon size={14} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center justify-between gap-2">
                            <span
                              className={cn(
                                "block truncate text-xs font-semibold leading-tight text-ink",
                                !item.read && "text-brand",
                              )}
                            >
                              {item.title}
                            </span>
                            <span className="shrink-0 text-[10px] text-slate-400">
                              {item.agoLabel}
                            </span>
                          </span>
                          <span className="mt-0.5 line-clamp-2 block text-[11px] leading-snug text-slate-600">
                            {item.message}
                          </span>
                        </span>
                        {!item.read && (
                          <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-gold" />
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="mt-1 flex items-center justify-between border-t border-slate-100 px-1.5 pt-1">
            <button
              type="button"
              onClick={() => void markAll()}
              disabled={unread === 0}
              className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-brand transition-colors hover:text-brand-dark disabled:cursor-not-allowed disabled:opacity-40"
            >
              <IconCheck size={13} />
              Tout marquer comme lu
            </button>
            <button
              type="button"
              onClick={() => void reloadAll()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700 transition-colors hover:text-brand disabled:opacity-40"
            >
              <IconEyeOff size={13} className={loading ? "animate-pulse" : undefined} />
              {loading ? "Actualisation…" : "Actualiser"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
