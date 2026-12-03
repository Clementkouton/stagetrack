/**
 * GET & POST /api/auth/logout — Déconnexion StageTrack : efface le JWT de session
 * et redirige proprement vers /auth (évite toute boucle de redirection si le
 * cookie contient un userId supprimé ou réinitialisé en base).
 */
import { NextResponse, type NextRequest } from "next/server";
import { clearSessionCookie } from "@/lib/session";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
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
