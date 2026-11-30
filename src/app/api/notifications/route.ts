/**
 * API des notifications internes StageTrack — GET /api/notifications
 * (20 dernières + compteur de non-lues) et PATCH (marquage lu : une
 * notification via { id } ou toutes via { all: true }).
 * Session obligatoire ; typage strict zéro `any`.
 */
import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import {
  getUserNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "@/lib/notifications";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(): Promise<NextResponse> {
  const sessionUser = await getSessionUser();
  if (!sessionUser) {
    return NextResponse.json({ ok: false, error: "Non authentifié." }, { status: 401 });
  }
  const data = await getUserNotifications(sessionUser.id);
  return NextResponse.json({ ok: true, ...data });
}

interface PatchPayload {
  id?: unknown;
  all?: unknown;
}

export async function PATCH(request: NextRequest): Promise<NextResponse> {
  const sessionUser = await getSessionUser();
  if (!sessionUser) {
    return NextResponse.json({ ok: false, error: "Non authentifié." }, { status: 401 });
  }

  let payload: PatchPayload = {};
  try {
    payload = (await request.json()) as PatchPayload;
  } catch {
    return NextResponse.json({ ok: false, error: "Corps JSON invalide." }, { status: 400 });
  }

  if (payload.all === true) {
    await markAllNotificationsRead(sessionUser.id);
  } else if (typeof payload.id === "string" && payload.id.length > 0) {
    await markNotificationRead(payload.id, sessionUser.id);
  } else {
    return NextResponse.json(
      { ok: false, error: "Fournir { id } ou { all: true }." },
      { status: 400 },
    );
  }

  // Le client reçoit le nouveau compteur pour mettre à jour le badge sans re-fetch.
  const data = await getUserNotifications(sessionUser.id);
  return NextResponse.json({ ok: true, unreadCount: data.unreadCount });
}
