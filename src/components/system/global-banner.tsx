import { IconSpeakerphone } from "@tabler/icons-react";

/**
 * Bannière institutionnelle globale, pilotée depuis la console d'administration
 * stagetrack-admin (SystemConfig.globalBannerActive + globalBannerText).
 * Affichée en haut de chaque page de la plateforme via le layout racine.
 */
export function GlobalBanner({ text }: { text: string }) {
  return (
    <div
      role="status"
      className="relative z-50 flex w-full items-center justify-center gap-2.5 bg-brand px-4 py-2.5 text-center text-sm font-medium text-white sm:gap-3"
    >
      <IconSpeakerphone className="h-4.5 w-4.5 shrink-0 text-white/90" aria-hidden />
      <span className="max-w-4xl leading-snug">{text}</span>
    </div>
  );
}
