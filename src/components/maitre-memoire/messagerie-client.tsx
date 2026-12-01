"use client";

/**
 * <MessagerieChannels /> — Messagerie du Maître de Mémoire avec sélecteur
 * de canal en haut de chaque conversation :
 *  - 🔒 Discussion Privée Mémoire (Étudiant uniquement — canal
 *    ACADEMIC_PRIVATE, confidentiel, avec pièce jointe PDF) ;
 *  - 🤝 Messagerie Tripartite (+ Maître de Stage en entreprise — canal
 *    TRIPARTITE).
 */
import { useState } from "react";
import { IconLock, IconMessageCircle } from "@tabler/icons-react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TripartiteChat } from "@/components/espace-membre/tripartite-chat";
import { cn } from "@/lib/utils";

interface MessagerieChannelsProps {
  stages: { id: string; label: string }[];
}

export function MessagerieChannels({ stages }: MessagerieChannelsProps) {
  const [channel, setChannel] = useState<"ACADEMIC_PRIVATE" | "TRIPARTITE">("ACADEMIC_PRIVATE");
  const [stageId, setStageId] = useState(stages[0]?.id ?? "");

  if (stages.length === 0) return null;

  const stagesForChat = stages.filter((s) => s.id === stageId);

  return (
    <div className="space-y-4">
      {/* Sélecteur de canal */}
      <Tabs value={channel} onValueChange={(v) => setChannel(v as "ACADEMIC_PRIVATE" | "TRIPARTITE")}>
        <TabsList className="grid h-auto w-full grid-cols-2 gap-1 rounded-xl border border-slate-200/80 bg-white p-1.5 shadow-sm">
          <TabsTrigger
            value="ACADEMIC_PRIVATE"
            className="gap-1.5 rounded-lg py-2.5 text-xs font-semibold data-[state=active]:bg-gold data-[state=active]:text-white sm:text-[13px]"
          >
            <IconLock size={14} /> 🔒 Discussion Privée Mémoire (Étudiant uniquement)
          </TabsTrigger>
          <TabsTrigger
            value="TRIPARTITE"
            className="gap-1.5 rounded-lg py-2.5 text-xs font-semibold data-[state=active]:bg-brand data-[state=active]:text-white sm:text-[13px]"
          >
            <IconMessageCircle size={14} /> 🤝 Messagerie Tripartite (+ Maître de Stage)
          </TabsTrigger>
        </TabsList>
      </Tabs>

      <p
        className={cn(
          "rounded-xl border px-3.5 py-2.5 text-[13.5px] leading-relaxed",
          channel === "ACADEMIC_PRIVATE"
            ? "border-gold/40 bg-gold-50 text-gold-dark"
            : "border-brand/25 bg-brand-50 text-brand",
        )}
      >
        {channel === "ACADEMIC_PRIVATE"
          ? "Canal strictement confidentiel : problématique, corrections de chapitres, préparation de la soutenance. Le Tuteur / Maître de Stage en entreprise n'y a jamais accès (rejet serveur immédiat)."
          : "Canal partagé à trois : l'étudiant, vous et son Maître de Stage en entreprise échangez autour du stage et du mémoire."}
      </p>

      <TripartiteChat
        mode="selector"
        stages={stagesForChat.length > 0 ? stagesForChat : [stages[0]]}
        channel={channel}
        heightClass="h-[520px]"
      />

      {/* Sélecteur de mémorant en bas (le chat en mode selector expose aussi le sien) */}
      <div className="flex flex-wrap gap-2">
        {stages.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setStageId(s.id)}
            className={cn(
              "max-w-full truncate rounded-lg border px-3 py-1.5 text-[13.5px] font-semibold transition-colors",
              stageId === s.id
                ? "border-brand bg-brand text-white"
                : "border-slate-200 bg-white text-slate-700 hover:border-brand/40",
            )}
          >
            {s.label}
          </button>
        ))}
      </div>
    </div>
  );
}
