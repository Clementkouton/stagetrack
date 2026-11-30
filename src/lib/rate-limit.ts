/**
 * Rate limiting en mémoire StageTrack (anti brute-force & anti-abus IA).
 * ----------------------------------------------------------------------
 * Fenêtre fixe par clé (Map process-local) :
 *   - POST /api/auth/login  : 5 tentatives ÉCHOUÉES / 15 min / IP+identifiant,
 *     puis blocage temporaire avec message clair ;
 *   - POST /api/auth/register : 5 inscriptions / heure / IP ;
 *   - routes IA (les POST /api/{espace}/ai) : 20 requêtes / minute / utilisateur.
 *
 * Limites du stockage mémoire (documenté) : le compteur vit dans le process
 * Node courant — suffisant pour l'anti brute-force d'une instance ; un
 * déploiement multi-instances pourrait le remplacer par Upstash/Redis sans
 * changer l'API de ce module.
 * Zéro `any` : les structures sont typées strictement.
 */

interface Bucket {
  /** Horodatages (epoch ms) des évènements dans la fenêtre courante. */
  hits: number[];
  /** Échéance du blocage temporaire (epoch ms), sinon 0. */
  blockedUntil: number;
}

const buckets = new Map<string, Bucket>();

/** Purge périodique des seaux froids (évite toute croissance indéfinie). */
const SWEEP_INTERVAL_MS = 10 * 60 * 1000;
let lastSweep = Date.now();

function sweep(now: number): void {
  if (now - lastSweep < SWEEP_INTERVAL_MS) return;
  lastSweep = now;
  for (const [key, bucket] of buckets) {
    if (bucket.blockedUntil < now && (bucket.hits.length === 0 || now - bucket.hits[bucket.hits.length - 1]! > SWEEP_INTERVAL_MS)) {
      buckets.delete(key);
    }
  }
}

export interface RateLimitResult {
  /** Requête autorisée. */
  allowed: boolean;
  /** Secondes à attendre avant le prochain essai (si refusée). */
  retryAfterSec: number;
}

/**
 * Enregistre un évènement pour la clé et vérifie la limite.
 * @param key        clé de compartimentage (ex. « login:1.2.3.4:user@x.y »)
 * @param limit      nombre max d'évènements dans la fenêtre
 * @param windowMs   durée de la fenêtre (ms)
 * @param blockMs    durée du blocage une fois la limite atteinte (défaut = fenêtre)
 */
export function hitRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  blockMs: number = windowMs,
): RateLimitResult {
  const now = Date.now();
  sweep(now);

  let bucket = buckets.get(key);
  if (!bucket) {
    bucket = { hits: [], blockedUntil: 0 };
    buckets.set(key, bucket);
  }

  // Blocage temporaire en cours ?
  if (bucket.blockedUntil > now) {
    return { allowed: false, retryAfterSec: Math.ceil((bucket.blockedUntil - now) / 1000) };
  }

  // Purge des évènements hors fenêtre.
  bucket.hits = bucket.hits.filter((t) => now - t < windowMs);

  if (bucket.hits.length >= limit) {
    bucket.blockedUntil = now + blockMs;
    return { allowed: false, retryAfterSec: Math.ceil(blockMs / 1000) };
  }

  bucket.hits.push(now);
  return { allowed: true, retryAfterSec: 0 };
}

/** Réinitialise le compteur d'une clé (ex. connexion réussie → remise à zéro). */
export function resetRateLimit(key: string): void {
  buckets.delete(key);
}

/* ------------------------------ Clés normalisées ------------------------------ */

/** Masque une adresse IP pour la clé (IPv6 tronquée, pas d'espace mémoire illimité). */
function ipKeyOf(ip: string): string {
  return ip.replace(/[^0-9a-fA-F:.]/g, "").slice(0, 45) || "inconnue";
}

/**
 * Extrait la meilleure IP client depuis un objet Headers (en-têtes proxy
 * usuels x-forwarded-for / x-real-ip). Utilisé par les Route Handlers ET
 * les Server Actions (via next/headers).
 */
export function clientIpFromHeaders(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return ipKeyOf(first);
  }
  return ipKeyOf(headers.get("x-real-ip") ?? "local");
}

/** Extrait la meilleure IP client depuis les en-têtes proxy usuels. */
export function clientIpOf(request: Request): string {
  return clientIpFromHeaders(request.headers);
}

/**
 * Pré-filtre AVANT toute lecture de base : la clé login combine IP + identifiant
 * (un attaquant ne peut pas épuiser le quota global d'une IP en ciblant
 * plusieurs comptes, et une IP partagée ne bloque pas un seul compte).
 */
export function loginKey(ip: string, identifier: string): string {
  return `login:${ip}:${identifier.toLowerCase().slice(0, 64)}`;
}

/** Clé register : IP uniquement (5 inscriptions/heure/IP). */
export function registerKey(ip: string): string {
  return `register:${ip}`;
}

/** Clé IA : identifiant utilisateur (20 requêtes/minute/utilisateur). */
export function aiKey(userId: string): string {
  return `ai:${userId}`;
}

/** Clé contact public : IP uniquement (3 messages / 10 min / IP — anti-spam). */
export function contactKey(ip: string): string {
  return `contact:${ip}`;
}

/** Clé téléversement : identifiant utilisateur (30 fichiers / 10 min). */
export function uploadKey(userId: string): string {
  return `upload:${userId}`;
}

/* ------------------------------ Constantes ------------------------------ */

/** Limites applicatives officielles StageTrack. */
export const RATE_LIMITS = {
  /** Connexion : 5 tentatives échouées / 15 minutes. */
  LOGIN: { limit: 5, windowMs: 15 * 60 * 1000 },
  /** Inscription : 5 comptes / heure / IP. */
  REGISTER: { limit: 5, windowMs: 60 * 60 * 1000 },
  /** Endpoints IA : 20 requêtes / minute / utilisateur. */
  AI: { limit: 20, windowMs: 60 * 1000 },
  /** Formulaire de contact public : 3 messages / 10 minutes / IP. */
  CONTACT: { limit: 3, windowMs: 10 * 60 * 1000 },
  /** Téléversement de fichiers : 30 fichiers / 10 minutes / utilisateur. */
  UPLOAD: { limit: 30, windowMs: 10 * 60 * 1000 },
} as const;

/** Message utilisateur en cas de blocage du formulaire de contact. */
export const CONTACT_BLOCKED_MESSAGE =
  "Trop de messages envoyés depuis cette connexion. Réessayez dans quelques minutes.";

/** Message utilisateur en cas de blocage du login (exigence produit). */
export const LOGIN_BLOCKED_MESSAGE =
  "Trop de tentatives. Réessayez dans 15 minutes.";
