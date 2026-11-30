/**
 * Assets du seed v2 — VRAIS logos & VRAIS avatars, stockés localement.
 * ------------------------------------------------------------------
 * Le seed v2 doit afficher des avatars photographiques et de vrais logos
 * d'entreprises / d'universités dans les 6 espaces. Pour garantir un
 * affichage fiable (dev local, Vercel, hors-ligne), chaque image est
 * TÉLÉCHARGÉE UNE FOIS dans `public/logos/` et `public/avatars/`, puis
 * référencée par son chemin local (`/logos/…`, `/avatars/…`).
 *
 * Sources (dans l'ordre de préférence) :
 *  - Logo entreprise : unavatar.io (agrégateur : vrais logos) →
 *    favicon Google 128px → blason SVG de marque généré localement.
 *  - Logo université : mêmes sources sur plusieurs domaines candidats →
 *    blason académique SVG (vert #0B393C / or #B8A02E) en dernier recours.
 *  - Avatar humain   : portraits photographiques randomuser.me
 *    (hommes/femmes) → avatar d'initiales SVG en dernier recours.
 *
 * Idempotent : un fichier déjà présent n'est jamais re-téléchargé.
 */

import { existsSync, mkdirSync, writeFileSync, statSync, unlinkSync } from "node:fs";
import { join } from "node:path";

const PUBLIC_DIR = join(process.cwd(), "public");
const LOGOS_DIR = join(PUBLIC_DIR, "logos");
const AVATARS_DIR = join(PUBLIC_DIR, "avatars");

/* Timeout court : un CDN injoignable ne doit pas bloquer le seed. */
const FETCH_TIMEOUT_MS = 9_000;
const PARALLEL_DOWNLOADS = 10;
/* En dessous de cette taille, unavatar/Google renvoient un « globe par
   défaut » générique — on préfère alors le blason SVG de marque. */
const MIN_LOGO_BYTES = 2_200;

let assetsReady = false;
let downloadedLogos = 0;
let generatedLogos = 0;
let downloadedAvatars = 0;

export function assetStats(): string {
  return `logos téléchargés: ${downloadedLogos}, blasons/gabarits générés: ${generatedLogos}, avatars photo: ${downloadedAvatars}`;
}

async function downloadTo(targetPath: string, urls: string[]): Promise<boolean> {
  for (const url of urls) {
    try {
      const res = await fetch(url, {
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        redirect: "follow",
      });
      if (!res.ok) continue;
      const buf = Buffer.from(await res.arrayBuffer());
      /* Une réponse vide ou une page HTML d'erreur ne doit jamais être écrite. */
      const type = res.headers.get("content-type") ?? "";
      if (buf.length < 500 || type.includes("text/html")) continue;
      writeFileSync(targetPath, buf);
      return true;
    } catch {
      /* source suivante */
    }
  }
  return false;
}

function escapeXml(value: string): string {
  return value.replace(/[<>&'"]/g, (c) => {
    switch (c) {
      case "<": return "&lt;";
      case ">": return "&gt;";
      case "&": return "&amp;";
      case "'": return "&apos;";
      default: return "&quot;";
    }
  });
}

/* Palette sectorielle déterministe pour les monogrammes d'entreprises. */
const LOGO_COLORS: Array<{ bg: string; fg: string }> = [
  { bg: "#0B393C", fg: "#B8A02E" },
  { bg: "#134E4A", fg: "#F3D57A" },
  { bg: "#1D5A50", fg: "#FFFFFF" },
  { bg: "#173F45", fg: "#E3C85A" },
  { bg: "#0E2A33", fg: "#B8A02E" },
  { bg: "#20504B", fg: "#FFFFFF" },
];

function hashString(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i++) hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
  return hash;
}

function monogramOf(name: string): string {
  const words = name.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w));
  const letters = words.slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("");
  return letters || "ST";
}

function initialsOfName(fullName: string): string {
  return (
    fullName
      .split(/\s+/)
      .filter(Boolean)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .slice(0, 2)
      .join("") || "ST"
  );
}

/** Logo monogramme carré (entreprises fictives) écrit dans public/logos. */
function writeCompanySvg(slug: string, name: string, sector: string): string {
  const palette = LOGO_COLORS[hashString(sector + name) % LOGO_COLORS.length];
  const mono = monogramOf(name);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256"><rect x="8" y="8" width="240" height="240" rx="48" fill="${palette.bg}"/><rect x="8" y="8" width="240" height="240" rx="48" fill="none" stroke="${palette.fg}" stroke-width="6" opacity="0.55"/><text x="128" y="152" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="92" font-weight="700" fill="${palette.fg}" letter-spacing="4">${escapeXml(mono)}</text><rect x="88" y="184" width="80" height="8" rx="4" fill="${palette.fg}" opacity="0.8"/></svg>`;
  const path = join(LOGOS_DIR, `${slug}.svg`);
  writeFileSync(path, svg, "utf8");
  generatedLogos += 1;
  return `/logos/${slug}.svg`;
}

/** Blason académique (universités sans logo public trouvé). */
function writeUniversityCrest(acronym: string, city: string): string {
  const label = acronym.length <= 6 ? acronym : acronym.slice(0, 6);
  const fontSize = label.length <= 4 ? 64 : label.length === 5 ? 54 : 46;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0B393C"/><stop offset="1" stop-color="#1D5A50"/></linearGradient></defs><path d="M128 10 L236 46 V134 C236 198 188 234 128 250 C68 234 20 198 20 134 V46 Z" fill="url(#g)" stroke="#B8A02E" stroke-width="7"/><path d="M128 26 L222 56 V132 C222 188 180 220 128 236 C76 220 34 188 34 132 V56 Z" fill="none" stroke="#D9C46A" stroke-width="2" opacity="0.6"/><text x="128" y="128" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="${fontSize}" font-weight="700" fill="#FFFFFF" letter-spacing="2">${escapeXml(label)}</text><text x="128" y="164" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="17" fill="#D9C46A" letter-spacing="1">${escapeXml(city.slice(0, 18))}</text><path d="M84 190 L172 190" stroke="#B8A02E" stroke-width="4"/><circle cx="128" cy="204" r="6" fill="#B8A02E"/></svg>`;
  const path = join(LOGOS_DIR, `uni-${acronym.toLowerCase()}.svg`);
  writeFileSync(path, svg, "utf8");
  generatedLogos += 1;
  return `/logos/uni-${acronym.toLowerCase()}.svg`;
}

/** Avatar d'initiales (recours si randomuser est injoignable). */
export function fallbackAvatar(fullName: string, context: string): string {
  const palette = LOGO_COLORS[hashString(fullName + context) % LOGO_COLORS.length];
  const initials = initialsOfName(fullName);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240"><rect width="240" height="240" rx="120" fill="${palette.bg}"/><circle cx="120" cy="104" r="76" fill="none" stroke="${palette.fg}" stroke-width="4" opacity="0.85"/><text x="120" y="126" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="72" font-weight="700" fill="#FFFFFF" letter-spacing="2">${escapeXml(initials)}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/** Vrai logo d'entreprise (domaine réel) — chemin local `/logos/…`. */
export async function ensureCompanyLogo(slug: string, name: string, sector: string, domain: string | null, altDomains: string[] = []): Promise<string> {
  mkdirSync(LOGOS_DIR, { recursive: true });
  const domains = [domain, ...altDomains].filter((d): d is string => typeof d === "string" && d.length > 0);
  if (domains.length > 0) {
    const pngPath = join(LOGOS_DIR, `${slug}.png`);
    if (existsSync(pngPath)) return `/logos/${slug}.png`;
    const urls = domains.flatMap((d) => [
      `https://unavatar.io/${d}?fallback=false`,
      `https://www.google.com/s2/favicons?domain=${d}&sz=128`,
      `https://icons.duckduckgo.com/ip3/${d}.ico`,
    ]);
    const ok = await downloadTo(pngPath, urls);
    if (ok) {
      const size = existsSync(pngPath) ? readSize(pngPath) : 0;
      if (size >= MIN_LOGO_BYTES) {
        downloadedLogos += 1;
        return `/logos/${slug}.png`;
      }
      /* Favicon générique trop petit → on nettoie le cache inutile. */
      try { unlinkSync(pngPath); } catch { /* déjà parti */ }
    }
  }
  return writeCompanySvg(slug, name, sector);
}

/** Logo d'université — essaie plusieurs domaines officiels, sinon blason SVG. */
export async function ensureUniversityLogo(acronym: string, name: string, city: string, domains: string[]): Promise<string> {
  mkdirSync(LOGOS_DIR, { recursive: true });
  const pngPath = join(LOGOS_DIR, `uni-${acronym.toLowerCase()}.png`);
  if (existsSync(pngPath)) return `/logos/uni-${acronym.toLowerCase()}.png`;
  for (const domain of domains) {
    const ok = await downloadTo(pngPath, [
      `https://unavatar.io/${domain}?fallback=false`,
      `https://www.google.com/s2/favicons?domain=${domain}&sz=128`,
    ]);
    if (ok) {
      const size = existsSync(pngPath) ? readSize(pngPath) : 0;
      if (size >= MIN_LOGO_BYTES) {
        downloadedLogos += 1;
        return `/logos/uni-${acronym.toLowerCase()}.png`;
      }
    }
  }
  return writeUniversityCrest(acronym, city);
}

function readSize(path: string): number {
  try {
    return statSync(path).size;
  } catch {
    return 0;
  }
}

/**
 * Portrait photographique (randomuser.me) pour un utilisateur donné.
 * `poolIdx` est déterministe : chaque compte reçoit toujours la même photo.
 * Retourne un chemin local `/avatars/…`, ou null si le CDN est injoignable
 * (l'appelant retombe alors sur un avatar d'initiales).
 */
export async function ensurePortraitPhoto(gender: "m" | "f", poolIdx: number): Promise<string | null> {
  mkdirSync(AVATARS_DIR, { recursive: true });
  const fileNo = ((poolIdx % 100) + 100) % 100;
  const fileName = `${gender === "m" ? "homme" : "femme"}-${String(fileNo).padStart(2, "0")}.jpg`;
  const target = join(AVATARS_DIR, fileName);
  if (existsSync(target)) return `/avatars/${fileName}`;
  const url = `https://randomuser.me/api/portraits/${gender === "m" ? "men" : "women"}/${fileNo}.jpg`;
  const ok = await downloadTo(target, [url]);
  if (!ok) return null;
  downloadedAvatars += 1;
  return `/avatars/${fileName}`;
}

/** Petit pool d'exécution parallèle borné (téléchargements groupés). */
export async function mapPool<T, R>(items: readonly T[], size: number, worker: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;
  const runners = Array.from({ length: Math.min(size, items.length) }, async () => {
    for (;;) {
      const idx = cursor;
      cursor += 1;
      if (idx >= items.length) return;
      results[idx] = await worker(items[idx], idx);
    }
  });
  await Promise.all(runners);
  return results;
}

/** Préchauffe les dossiers publics avant l'écriture en base. */
export function prepareAssetDirs(): void {
  if (assetsReady) return;
  mkdirSync(LOGOS_DIR, { recursive: true });
  mkdirSync(AVATARS_DIR, { recursive: true });
  assetsReady = true;
}
