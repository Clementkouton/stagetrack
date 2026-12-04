"use client";

import { IconLoader2, IconSettingsCog } from "@tabler/icons-react";
import { useState } from "react";

/**
 * Écran de maintenance pleine page, piloté depuis la console d'administration
 * stagetrack-admin (SystemConfig.maintenanceMode + maintenanceMessage).
 * Affiché à la place du contenu des espaces tant que la maintenance est active.
 * Le bouton « Vérifier le retour en ligne » recharge simplement la page :
 * dès que l'administration désactive le mode maintenance, l'utilisateur repart.
 */
export function MaintenanceScreen({ message }: { message: string }) {
  const [checking, setChecking] = useState(false);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-6 py-12 text-center">
      <div className="w-full max-w-lg">
        {/* Logo de marque */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/logo-full.png"
          alt="StageTrack"
          className="mx-auto mb-10 h-16 w-auto object-contain"
        />

        <div className="rounded-3xl border border-slate-200/80 bg-white p-10 shadow-xl shadow-slate-200/50">
          <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-brand/10">
            <IconSettingsCog className="h-8 w-8 text-brand" aria-hidden />
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            Maintenance Technique Programmée
          </h1>

          <p className="mt-4 text-base leading-relaxed text-body">{message}</p>

          <button
            type="button"
            onClick={() => {
              setChecking(true);
              window.location.reload();
            }}
            disabled={checking}
            className="mt-8 inline-flex items-center justify-center gap-2 rounded-xl bg-brand px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-brand-dark focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 disabled:cursor-not-allowed disabled:opacity-70"
          >
            {checking && <IconLoader2 className="h-4.5 w-4.5 animate-spin" aria-hidden />}
            Vérifier le retour en ligne
          </button>
        </div>

        <p className="mt-6 text-xs text-slate-400">
          StageTrack — Plateforme de gestion des stagiaires
        </p>
      </div>
    </div>
  );
}
