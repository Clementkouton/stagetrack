/**
 * POST /api/upload — Téléversement de fichiers StageTrack.
 * ---------------------------------------------------------
 * ROUTE PRÉCÉDEMMENT ABSENTE : les composants clients (photo de profil
 * étudiant, logo établissement, logo entreprise, PDF de mémoire, pièce
 * jointe du chat tripartite) appelaient déjà fetch("/api/upload") mais
 * aucun handler n'existait → Next.js renvoyait sa page HTML 404,
 * `res.json()` échouait côté client et le toast générique
 * « Téléversement impossible — Vérifiez votre connexion » s'affichait
 * à CHAQUE import. Cette route comble le trou : elle répond TOUJOURS
 * en JSON explicite.
 *
 * Contrat de réponse : { ok: boolean; url?: string; error?: string; storage?: "blob" | "base64" }
 *
 * Chaîne de traitement :
 *  1. Garde de session (JWT http-only `stagetrack_session`) — 401 JSON si
 *     absente/invalide, 503 JSON si la base de session est indisponible
 *     (Neon en cold start) — JAMAIS de réponse HTML ni silencieuse ;
 *  2. Liste blanche des usages (`kind`) + MIME + taille — 400 / 415 / 413 JSON ;
 *  3. Stockage principal : Vercel Blob (`@vercel/blob`, BLOB_READ_WRITE_TOKEN) ;
 *  4. Repli automatique base64 (data URL) lorsque le token Blob est absent
 *     ou que l'upload Blob échoue — plafonné à 4 Mo pour préserver la mémoire
 *     du serveur et la base PostgreSQL (colonnes `*Url String?` = TEXT) ;
 *  5. Erreur explicite 413 si le repli base64 est impossible.
 *
 * Limites : 10 Mo (images et PDF). Note plateforme : sur Vercel, le plafond
 * du corps de requête des fonctions serverless (~4,5 Mo) s'applique en amont ;
 * les fichiers plus lourds y sont rejetés par la plateforme elle-même — les
 * messages JSON ci-dessous restent explicites en local et en Node.js.
 */
import { NextResponse, type NextRequest } from "next/server";
import { randomUUID } from "crypto";
import { getSessionUser } from "@/lib/session";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Plafond serveur : 10 Mo (aligné sur les garde-fous des composants clients). */
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_PDF_BYTES = 10 * 1024 * 1024;
/** Plafond du repli base64 (sans Vercel Blob) : 4 Mo — mémoire + base PostgreSQL. */
const MAX_FALLBACK_BYTES = 4 * 1024 * 1024;

const MIME_LOGO = new Set(["image/png", "image/jpeg", "image/webp", "image/svg+xml"]);
const MIME_PHOTO = new Set(["image/png", "image/jpeg", "image/webp"]);
const MIME_PDF = new Set(["application/pdf"]);

const ALLOWED_KINDS: Record<string, { mimes: Set<string>; label: string }> = {
  "logo-etablissement": { mimes: MIME_LOGO, label: "logo d'établissement" },
  "logo-entreprise": { mimes: MIME_LOGO, label: "logo d'entreprise" },
  "photo-etudiant": { mimes: MIME_PHOTO, label: "photo de profil" },
  "memoire-pdf": { mimes: MIME_PDF, label: "document PDF" },
};

function jsonError(status: number, error: string): NextResponse {
  return NextResponse.json({ ok: false, error }, { status });
}

/** Nom de fichier sûr (conservé pour la lisibilité des URL Blob). */
function safeFileName(name: string): string {
  const cleaned = name.normalize("NFKD").replace(/[^\w.-]+/g, "_").replace(/_{2,}/g, "_");
  return cleaned.slice(-64) || "fichier";
}

export async function POST(request: NextRequest) {
  /* -------------------- 1. Garde de session (JSON, jamais HTML) -------------------- */
  let userId: string;
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser) {
      return jsonError(401, "Session expirée — reconnectez-vous puis réessayez.");
    }
    userId = sessionUser.id;
  } catch (error) {
    // Base de session indisponible (Neon en cold start, timeout...) :
    // réponse JSON explicite — l'utilisateur garde sa session côté navigateur.
    console.error("[api/upload] Session indisponible :", error);
    return jsonError(503, "Session momentanément indisponible — réessayez dans quelques secondes.");
  }

  /* -------------------- 2. Lecture du FormData -------------------- */
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return jsonError(413, "Requête trop volumineuse — réduisez la taille du fichier (10 Mo maximum).");
  }

  const file = formData.get("file");
  const kind = formData.get("kind");

  if (!(file instanceof File)) {
    return jsonError(400, "Aucun fichier reçu — sélectionnez un fichier avant de téléverser.");
  }
  if (typeof kind !== "string" || !ALLOWED_KINDS[kind]) {
    return jsonError(400, "Usage de téléversement inconnu — rechargez la page puis réessayez.");
  }
  const rule = ALLOWED_KINDS[kind];
  const mime = (file.type || "").toLowerCase();
  if (!rule.mimes.has(mime)) {
    return jsonError(
      415,
      `Format non supporté pour ${rule.label} — formats acceptés : ${[...rule.mimes]
        .map((m) => m.replace("image/", "").replace("application/", "").toUpperCase())
        .join(", ")}.`,
    );
  }
  const maxBytes = mime === "application/pdf" ? MAX_PDF_BYTES : MAX_IMAGE_BYTES;
  if (file.size > maxBytes) {
    return jsonError(
      413,
      `Fichier trop lourd (${(file.size / (1024 * 1024)).toFixed(1)} Mo) — ${rule.label} : 10 Mo maximum, compressez le fichier.`,
    );
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  const token = process.env.BLOB_READ_WRITE_TOKEN;

  /* -------------------- 3. Stockage principal : Vercel Blob -------------------- */
  if (token) {
    try {
      const { put } = await import("@vercel/blob");
      const pathname = `stagetrack/${kind}/${userId.slice(0, 8)}-${Date.now()}-${randomUUID().slice(0, 8)}-${safeFileName(file.name)}`;
      const blob = await put(pathname, bytes, {
        access: "public",
        contentType: mime,
        token,
      });
      return NextResponse.json({
        ok: true,
        url: blob.url,
        storage: "blob",
        fileName: file.name,
        size: bytes.length,
      });
    } catch (error) {
      // Blob indisponible (token invalide/expiré, incident Vercel) :
      // on TENTE le repli base64 ci-dessous au lieu d'échouer brutalement.
      console.error("[api/upload] Échec Vercel Blob — repli base64 :", error);
    }
  }

  /* -------------------- 4. Repli base64 (data URL) -------------------- */
  if (bytes.length > MAX_FALLBACK_BYTES) {
    return jsonError(
      413,
      `Fichier trop lourd pour le stockage de secours (${(bytes.length / (1024 * 1024)).toFixed(1)} Mo) — plafond du repli : 4 Mo. Configurez BLOB_READ_WRITE_TOKEN (Vercel Blob) ou compressez le fichier.`,
    );
  }

  const dataUrl = `data:${mime};base64,${bytes.toString("base64")}`;
  return NextResponse.json({
    ok: true,
    url: dataUrl,
    storage: "base64",
    fileName: file.name,
    size: bytes.length,
  });
}

/* -------------------- Méthodes non autorisées : JSON explicite -------------------- */
export async function GET() {
  return NextResponse.json(
    { ok: false, error: "Méthode non autorisée — utilisez POST (multipart/form-data)." },
    { status: 405 },
  );
}
