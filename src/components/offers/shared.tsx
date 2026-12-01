"use client";

/**
 * Briques partagées des cartes d'offre publiques (landing, /offres, /offres/[id]).
 * ---------------------------------------------------------------------------
 * - CompanyAvatar : logo réel avec repli initiales ;
 * - PostulerButton : Vert Sapin — étudiant connecté → /etudiant/offres?apply=…,
 *   visiteur → /auth (pré-remplissage étudiant + retour après connexion),
 *   offre externe → site source (nouvel onglet) ;
 * - DetailsButton : contour — page publique dédiée /offres/[id].
 * Les params utilisés (?role=etudiant&mode=connexion&next=…) sont ceux réellement
 * interprétés par la page /auth (pré-sélection profil + redirection post-login).
 */
import {
  IconArrowRight,
  IconCheck,
  IconExternalLink,
  IconListDetails,
} from "@tabler/icons-react";
import Link from "next/link";
import { useState } from "react";
import type { LandingOfferItem } from "@/lib/landing-data";
import { cn } from "@/lib/utils";

/* ------------------------------- Avatar ---------------------------------- */

export function CompanyAvatar({
  name,
  logoUrl,
  size = 48,
}: {
  name: string;
  logoUrl: string | null;
  size?: number;
}) {
  const [failed, setFailed] = useState(false);
  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]!.toUpperCase())
      .join("") || "ST";
  if (logoUrl && !failed) {
    return (
      <span
        className="flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-sm"
        style={{ width: size, height: size }}
      >
        <img
          src={logoUrl}
          alt={`Logo ${name}`}
          className="h-full w-full object-contain p-1"
          onError={() => setFailed(true)}
        />
      </span>
    );
  }
  return (
    <span
      aria-hidden
      className="flex shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand to-brand-dark text-[13px] font-extrabold text-white shadow-sm ring-1 ring-gold/40"
      style={{ width: size, height: size }}
    >
      {initials}
    </span>
  );
}

/* --------------------------- Cible « Postuler » ---------------------------- */

/** URL de postulation selon l'état de session et le type d'offre. */
export function applyTarget(offer: LandingOfferItem, studentAuthed: boolean): string {
  const applyPath = `/etudiant/offres?apply=${offer.id}`;
  return studentAuthed
    ? applyPath
    : `/auth?role=etudiant&mode=connexion&next=${encodeURIComponent(applyPath)}`;
}

/* ------------------------------ Boutons ----------------------------------- */

const postulerClasses =
  "inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand px-3 py-2.5 text-[13px] font-semibold text-white shadow-md shadow-brand/20 transition-all duration-200 hover:bg-brand-dark hover:shadow-lg hover:shadow-brand/30";

const detailsClasses =
  "inline-flex items-center justify-center gap-1.5 rounded-xl border-2 border-brand/25 bg-white px-3 py-2 text-[13px] font-semibold text-brand transition-all duration-200 hover:border-brand hover:bg-brand/5";

export function PostulerButton({
  offer,
  studentAuthed,
  label,
  className,
}: {
  offer: LandingOfferItem;
  studentAuthed: boolean;
  /** Libellé personnalisé (ex. « Postuler maintenant »). */
  label?: string;
  className?: string;
}) {
  if (offer.external) {
    return (
      <a
        href={offer.url ?? "#"}
        target="_blank"
        rel="noopener noreferrer"
        className={cn(postulerClasses, className)}
      >
        <IconExternalLink size={15} />
        {label ?? "Postuler (site source)"}
      </a>
    );
  }
  return (
    <Link href={applyTarget(offer, studentAuthed)} className={cn(postulerClasses, className)}>
      <IconCheck size={15} stroke={2.4} />
      {label ?? "Postuler"}
      <IconArrowRight size={14} />
    </Link>
  );
}

export function DetailsButton({
  offer,
  label,
  className,
}: {
  offer: LandingOfferItem;
  label?: string;
  className?: string;
}) {
  // Une offre externe n'a pas de fiche publique interne : seul le lien source
  // est proposé (le bouton Postuler ouvre déjà le site d'origine).
  if (offer.external) return null;
  return (
    <Link href={`/offres/${offer.id}`} className={cn(detailsClasses, className)}>
      <IconListDetails size={15} />
      {label ?? "Détails"}
    </Link>
  );
}
