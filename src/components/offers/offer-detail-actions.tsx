"use client";

/**
 * Encadré d'action latéral (sticky) de la fiche offre /offres/[id] :
 * bouton « Postuler maintenant » (routage session-aware) + bouton de
 * partage du lien (Web Share API, repli copie presse-papiers + toast).
 */
import { useState } from "react";
import {
  IconCheck,
  IconCopy,
  IconLink,
  IconShare,
} from "@tabler/icons-react";
import Link from "next/link";
import { useToast } from "@/hooks/use-toast";
import type { LandingOfferItem } from "@/lib/landing-data";
import { applyTarget } from "@/components/offers/shared";

export function OfferDetailActions({
  offer,
  studentAuthed,
}: {
  offer: LandingOfferItem;
  studentAuthed: boolean;
}) {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);

  /** Partage natif si disponible, sinon copie du lien + confirmation. */
  const handleShare = async (): Promise<void> => {
    const url = typeof window !== "undefined" ? window.location.href : "";
    const shareData: ShareData = {
      title: `${offer.title} — ${offer.company.name} | StageTrack`,
      text: `Offre de stage : ${offer.title} chez ${offer.company.name} (${offer.city})`,
      url,
    };
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share(shareData);
        return;
      } catch {
        // Partage annulé par l'utilisateur : on ignore silencieusement.
        return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast({
        title: "Lien copié !",
        description: "Partagez cette offre de stage autour de vous.",
      });
      setTimeout(() => setCopied(false), 2500);
    } catch {
      toast({
        title: "Copie impossible",
        description: "Votre navigateur n'autorise pas l'accès au presse-papiers ici.",
        variant: "destructive",
      });
    }
  };

  return (
    <div className="space-y-3">
      {offer.external ? (
        <a
          href={offer.url ?? "#"}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-5 py-3.5 text-[13px] font-semibold text-white shadow-lg shadow-brand/25 transition-colors hover:bg-brand-dark"
        >
          Postuler sur le site source
        </a>
      ) : (
        <Link
          href={applyTarget(offer, studentAuthed)}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-5 py-3.5 text-[13px] font-semibold text-white shadow-lg shadow-brand/25 transition-all duration-200 hover:bg-brand-dark hover:shadow-brand/40"
        >
          <IconCheck size={16} stroke={2.4} />
          Postuler maintenant
        </Link>
      )}
      <button
        type="button"
        onClick={() => void handleShare()}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl border-2 border-brand/25 bg-white px-5 py-3 text-[13px] font-semibold text-brand transition-all duration-200 hover:border-brand hover:bg-brand/5"
        aria-label="Partager cette offre de stage"
      >
        {copied ? <IconCheck size={16} className="text-brand" /> : <IconShare size={16} />}
        {copied ? "Lien copié !" : "Partager cette offre"}
        {!copied && <IconLink size={14} className="opacity-60" />}
      </button>
      <p className="flex items-center justify-center gap-1.5 text-center text-[13.5px] text-slate-400">
        <IconCopy size={12} />
        Candidature gratuite — réponse de l&apos;entreprise directement dans votre espace
      </p>
    </div>
  );
}
