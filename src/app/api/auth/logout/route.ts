/**
 * GET & POST /api/auth/logout — Déconnexion StageTrack : efface le JWT de session
 * et redirige proprement vers /auth (évite toute boucle de redirection si le
 * cookie contient un userId supprimé ou réinitialisé en base).
 *
 * GARDE-FOU ANTI-PRÉFETCH (Next.js App Router) :
 * ----------------------------------------------
 * Une déconnexion est une action DESTRUCTIVE (effacement du cookie de session).
 * Elle ne doit être déclenchée que par une intention explicite de l'utilisateur :
 *  - navigation document réelle (barre d'adresse, window.location.assign,
 *    lien <a> cliqué) → `Sec-Fetch-Mode: navigate` → déconnexion honnorée ;
 *  - requête RSC du routeur Next.js (préchargement d'un <Link>, navigation
 *    client, rafraîchissement RSC) → en-têtes `RSC: 1` / `Next-Router-Prefetch: 1`
 *    ou `Sec-Fetch-Mode: cors` → déconnexion REFUSÉE (409), cookie préservé.
 * Ainsi, même si un jour un composant linkait vers /api/auth/logout, le
 * préchargement automatique de Next.js ne déconnecterait plus personne.
 * Les boutons de déconnexion officiels utilisent POST (ci-dessous) et ne
 * sont jamais préchargés.
 */
import { NextResponse, type NextRequest } from "next/server";
import { clearSessionCookie } from "@/lib/session";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  // 1. Requêtes du routeur Next.js (RSC / prefetch / navigation client) : refus.
  const isRouterRequest =
    request.headers.get("rsc") === "1" ||
    request.headers.get("next-router-prefetch") === "1" ||
    request.headers.get("next-router-state-tree") !== null;
  // 2. Requêtes fetch()/XHR non naviguées : refus. Les anciens navigateurs qui
  //    n'envoient pas Sec-Fetch-* sont considérés comme des navigations réelles.
  const secFetchMode = request.headers.get("sec-fetch-mode");
  const isDocumentNavigation = secFetchMode === null || secFetchMode === "navigate";

  if (isRouterRequest || !isDocumentNavigation) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Déconnexion ignorée : cette URL ne peut être déclenchée que par une navigation directe (utilisez le bouton « Déconnexion »).",
      },
      { status: 409 },
    );
  }

  await clearSessionCookie();
  const url = request.nextUrl.clone();
  url.pathname = "/auth";
  url.search = "";
  return NextResponse.redirect(url);
}

export async function POST() {
  await clearSessionCookie();
  return NextResponse.json({ ok: true, redirect: "/auth" });
}
