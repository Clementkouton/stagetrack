/**
 * Assainissement des entrées texte StageTrack.
 * ---------------------------------------------
 * Toute chaîne provenant d'un utilisateur (emails, noms, descriptions,
 * messages, lettres, missions…) est validée en longueur et nettoyée des
 * fragments HTML dangereux (<script>, <iframe>, onerror=, javascript:…)
 * avant insertion en base Neon — les interfaces rendent déjà le texte en
 * échappement automatique React, mais on neutralise aussi les clients API.
 * Zéro `any` : helpers stricts et purs (aucune dépendance).
 */

/** Supprime les balises et attributs HTML dangereux d'un texte libre. */
export function stripDangerousHtml(input: string): string {
  return input
    // Blocs de script / style / iframe / object / embed / form complets.
    .replace(/<\s*(script|style|iframe|object|embed|form|link|meta)\b[\s\S]*?(<\/\s*\1\s*>|>)/gi, " ")
    // Tout autre balisage HTML (le texte brut est conservé).
    .replace(/<[^>]*>/g, " ")
    // Attributs d'évènement inline résiduels (onerror=, onload=…).
    .replace(/\bon[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, " ")
    // URLs à protocole javascript:/data: (hors images légitimes déjà validées).
    .replace(/(href|src)\s*=\s*("|')?\s*(javascript|vbscript|data)\s*:[^"'\s]*/gi, " ")
    .replace(/javascript\s*:/gi, "")
    .replace(/\u0000/g, "")
    .trim();
}

/**
 * Nettoie et borne un champ texte libre.
 * @param input  valeur brute (undefined → null)
 * @param max    longueur maximale autorisée (défaut 2000)
 */
export function sanitizeText(input: string | null | undefined, max = 2000): string {
  const cleaned = stripDangerousHtml((input ?? "").toString());
  return cleaned.slice(0, max).trim();
}

/** Variante nullable : chaîne vide → null (colonnes Prisma optionnelles). */
export function sanitizeTextOrNull(input: string | null | undefined, max = 2000): string | null {
  const cleaned = sanitizeText(input, max);
  return cleaned.length > 0 ? cleaned : null;
}

/** Email : normalisation simple + borne (64 caractères locaux + domaine). */
export function sanitizeEmail(input: string | null | undefined, max = 180): string {
  return sanitizeText(input, max).toLowerCase();
}
