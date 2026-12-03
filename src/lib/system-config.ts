import { unstable_noStore } from "next/cache";
import { db } from "@/lib/db";

/**
 * Configuration système globale de StageTrack (singleton id = "global").
 * -----------------------------------------------------------------------
 * Pilotée depuis la console d'administration stagetrack-admin, partagée
 * via la même base PostgreSQL / Neon. Lectures TOUJOURS dynamiques :
 * `unstable_noStore()` désactive toute mise en cache statique (route
 * cache / full route cache / fetch cache) afin qu'un basculement
 * « maintenance » ou « bannière » dans la console admin soit visible
 * sur la plateforme en temps réel, sans redéploiement.
 *
 * Défauts sûrs si l'enregistrement "global" n'existe pas encore (ou si la
 * base est momentanément injoignable) : plateforme pleinement opérationnelle.
 */
export type SystemConfigValues = {
  maintenanceMode: boolean;
  maintenanceMessage: string;
  globalBannerText: string | null;
  globalBannerActive: boolean;
  defaultAcademicYear: string;
  aiEnabled: boolean;
  externalOffersEnabled: boolean;
};

const DEFAULT_SYSTEM_CONFIG: SystemConfigValues = {
  maintenanceMode: false,
  maintenanceMessage:
    "Maintenance technique programmée en cours. Merci de réessayer dans quelques minutes.",
  globalBannerText: null,
  globalBannerActive: false,
  defaultAcademicYear: "2026-2027",
  aiEnabled: true,
  externalOffersEnabled: true,
};

export async function getSystemConfig(): Promise<SystemConfigValues> {
  // Force le rendu dynamique : aucune page appelante ne doit être prerender
  // avec une configuration figée au build.
  unstable_noStore();
  try {
    const config = await db.systemConfig.findUnique({ where: { id: "global" } });
    if (!config) return DEFAULT_SYSTEM_CONFIG;
    return {
      maintenanceMode: config.maintenanceMode,
      maintenanceMessage:
        config.maintenanceMessage || DEFAULT_SYSTEM_CONFIG.maintenanceMessage,
      globalBannerText: config.globalBannerText ?? null,
      globalBannerActive: config.globalBannerActive,
      defaultAcademicYear: config.defaultAcademicYear || DEFAULT_SYSTEM_CONFIG.defaultAcademicYear,
      aiEnabled: config.aiEnabled,
      externalOffersEnabled: config.externalOffersEnabled,
    };
  } catch {
    // Base injoignable : on n'empêche jamais la plateforme de fonctionner.
    return DEFAULT_SYSTEM_CONFIG;
  }
}
