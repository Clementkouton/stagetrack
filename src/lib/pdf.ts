/**
 * Génération des PDF officiels StageTrack (pdf-lib + qrcode).
 * ------------------------------------------------------------------
 * Documents A4 aux couleurs institutionnelles Bleu Royal #0845B4 /
 * Or Académique :
 *  - Convention de stage : en-tête avec logo dans une carte DÉDIÉE en haut
 *    à droite (zéro superposition avec le titre et le sous-titre), détails
 *    du stage, bloc des 4 signatures horodatées, QR Code de vérification
 *    publique ;
 *  - Attestation de fin de stage : certificat officiel, cachet numérique,
 *    QR Code de vérification publique.
 * Le QR Code pointe vers /verifier/[verificationCode] — page publique de
 * vérification de l'authenticité du document.
 *
 * Correctifs 2026 (audit UI/UX) :
 *  - drawWrappedText / wrapText : retour à la ligne automatique MESURÉ via
 *    font.widthOfTextAtSize() (remplace l'ancienne découpe brute à 170
 *    caractères de drawParagraph) et coordonnée y ajustée après chaque
 *    ligne — zéro superposition garantit sur les textes longs ;
 *  - drawBrandHeader : grille d'en-tête repensée — zone texte bornée à
 *    gauche, carte logo réservée en haut à droite ;
 *  - drawInfoGrid : les valeurs longues reviennent proprement à la ligne
 *    (plus de troncature .slice(0, 92)) ;
 *  - Rétablissement des accents français partout (WinAnsi supporte é, è,
 *    à, ç, ê, î, ô, û, É, È, À, Ç...) et normalisation œ → oe.
 */
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";

export const BRAND = rgb(0.031, 0.271, 0.706); // #0845B4 — Bleu Royal institutionnel
export const GOLD = rgb(0.722, 0.627, 0.18); // #B8A02E — Or académique
export const INK = rgb(0.1, 0.16, 0.22);
export const MUTED = rgb(0.42, 0.47, 0.55);
export const LIGHT = rgb(0.972, 0.98, 0.988); // #F8FAFC

export const FONT_BODY = "Helvetica";
export const FONT_BOLD = "Helvetica-Bold";

/** Marges horizontales standard du document A4. */
export const PAGE_MARGIN = 40;

/** Encodage WinAnsi : conserve les accents français (é, è, à, ç...),
 * normalise les caractères typographiques et retire le reste. */
export function fr(input: string): string {
  return input
    .replaceAll("\u2019", "'") // ’ → '
    .replaceAll("\u00AB ", '"') // « → "
    .replaceAll(" \u00BB", '"') // » → "
    .replaceAll("\u00AB", '"')
    .replaceAll("\u00BB", '"')
    .replaceAll("\u2014", "-") // — → -
    .replaceAll("\u2013", "-") // – → -
    .replaceAll("\u2026", "...") // … → ...
    .replaceAll("\u0153", "oe") // œ → oe
    .replaceAll("\u0152", "Oe") // Œ → Oe
    .replace(/[^\x00-\xFF]/g, "");
}

export interface PdfContext {
  doc: PDFDocument;
  page: PDFPage;
  bold: PDFFont;
  body: PDFFont;
}

/**
 * Découpe un texte en lignes MESURÉES tenant dans maxWidth.
 * - Respecte les retours à la ligne explicites (\n) ;
 * - Ne coupe jamais au milieu d'un mot (sauf mot plus large que maxWidth,
 *   alors hard-break caractère par caractère) ;
 * - Basé sur font.widthOfTextAtSize() — précis quelle que soit la police.
 */
export function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const rawLine of text.split("\n")) {
    const words = rawLine.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push("");
      continue;
    }
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
        current = candidate;
        continue;
      }
      // Le mot ne tient plus : on pousse la ligne courante...
      if (current) lines.push(current);
      if (font.widthOfTextAtSize(word, size) <= maxWidth) {
        // ...et on démarre une nouvelle ligne avec ce mot.
        current = word;
      } else {
        // Mot plus large que la ligne : découpe dure par caractères.
        let chunk = "";
        for (const ch of word) {
          if (font.widthOfTextAtSize(chunk + ch, size) <= maxWidth) {
            chunk += ch;
          } else {
            lines.push(chunk);
            chunk = ch;
          }
        }
        current = chunk;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

export interface DrawWrappedTextOptions {
  x?: number;
  /** Baseline de la première ligne. */
  y: number;
  maxWidth?: number;
  size?: number;
  /** Police : "body" (Helvetica) ou "bold" (Helvetica-Bold). */
  font?: "body" | "bold";
  color?: ReturnType<typeof rgb>;
  /** Hauteur d'une ligne (défaut : size * 1.5). */
  lineHeight?: number;
  /** Nombre maximum de lignes dessinées (défaut : illimité). */
  maxLines?: number;
}

/**
 * Dessine un texte multi-lignes avec retour à la ligne automatique mesuré.
 * Retourne la coordonnée y (baseline) prête pour l'élément suivant —
 * chaque ligne dessinée décale le curseur de `lineHeight`, ce qui garantit
 * zéro superposition entre blocs successifs.
 */
export function drawWrappedText(
  ctx: PdfContext,
  text: string,
  options: DrawWrappedTextOptions,
): number {
  const { page } = ctx;
  const x = options.x ?? PAGE_MARGIN;
  const size = options.size ?? 9.5;
  const font = options.font === "bold" ? ctx.bold : ctx.body;
  const color = options.color ?? INK;
  const maxWidth = options.maxWidth ?? page.getWidth() - x - PAGE_MARGIN;
  const lineHeight = options.lineHeight ?? size * 1.5;
  let cursor = options.y;

  const lines = wrapText(fr(text), font, size, maxWidth);
  const shown = lines.slice(0, options.maxLines ?? lines.length);
  for (const line of shown) {
    ctx.page.drawText(line, { x, y: cursor, size, font, color });
    cursor -= lineHeight;
  }
  return cursor;
}

/** Bandeau d'en-tête de marque : zone texte à gauche + carte logo DÉDIÉE en
 * haut à droite. Le titre et le sous-titre sont bornés à une largeur maximale
 * qui s'arrête AVANT la carte — le logo ne chevauche jamais les textes. */
export async function drawBrandHeader(
  ctx: PdfContext,
  title: string,
  subtitle: string,
  logoPng: Buffer | null,
): Promise<void> {
  const { page, bold, body } = ctx;
  const { width, height } = page.getSize();
  const HEADER_HEIGHT = 118;
  const LOGO_CARD_W = 118;
  const LOGO_CARD_H = 62;

  // Bandeau bleu royal + filet doré.
  page.drawRectangle({ x: 0, y: height - HEADER_HEIGHT, width, height: HEADER_HEIGHT, color: BRAND });
  page.drawRectangle({
    x: 0, y: height - HEADER_HEIGHT - 3, width, height: 3, color: GOLD,
  });

  // Carte logo DÉDIÉE — en haut à droite, centrée verticalement dans le bandeau.
  const cardX = width - PAGE_MARGIN - LOGO_CARD_W;
  const cardY = height - HEADER_HEIGHT + (HEADER_HEIGHT - LOGO_CARD_H) / 2;

  let logoDrawn = false;
  if (logoPng) {
    try {
      const img = await ctx.doc.embedPng(logoPng);
      // Cartouche blanc : les logos d'établissement (fond blanc) restent lisibles.
      page.drawRectangle({
        x: cardX, y: cardY, width: LOGO_CARD_W, height: LOGO_CARD_H,
        color: rgb(1, 1, 1), borderColor: rgb(0.85, 0.89, 0.93), borderWidth: 0.75,
      });
      const pad = 10;
      const maxW = LOGO_CARD_W - pad * 2;
      const maxH = LOGO_CARD_H - pad * 2;
      const scale = Math.min(maxW / img.width, maxH / img.height, 1);
      const w = img.width * scale;
      const h = img.height * scale;
      page.drawImage(img, {
        x: cardX + (LOGO_CARD_W - w) / 2,
        y: cardY + (LOGO_CARD_H - h) / 2,
        width: w,
        height: h,
      });
      logoDrawn = true;
    } catch {
      logoDrawn = false;
    }
  }
  if (!logoDrawn) {
    // Sans logo officiel : cartouche StageTrack dans la MÊME zone réservée.
    page.drawText(fr("StageTrack"), {
      x: cardX, y: cardY + LOGO_CARD_H / 2 - 6, size: 16, font: bold, color: rgb(1, 1, 1),
    });
    page.drawText(fr("Plateforme de gestion des stages"), {
      x: cardX, y: cardY + LOGO_CARD_H / 2 - 19, size: 7.5, font: body, color: rgb(0.85, 0.88, 0.9),
    });
  }

  // Zone texte : bornée pour S'ARRÊTER avant la carte logo (marge 18px).
  const textMaxWidth = cardX - PAGE_MARGIN - 18;

  // Titre du document (gras, retour à la ligne mesuré, 2 lignes max).
  const titleSize = 17;
  const titleLines = wrapText(fr(title), bold, titleSize, textMaxWidth).slice(0, 2);
  const titleLineHeight = titleSize * 1.2;
  let y = height - 46;
  for (const line of titleLines) {
    page.drawText(line, { x: PAGE_MARGIN, y, size: titleSize, font: bold, color: rgb(1, 1, 1) });
    y -= titleLineHeight;
  }

  // Sous-titre (établissement × entreprise, 3 lignes max, mesuré).
  const subtitleLines = wrapText(fr(subtitle), body, 9.5, textMaxWidth).slice(0, 3);
  let sy = y - (titleLines.length > 1 ? 2 : 6);
  for (const line of subtitleLines) {
    page.drawText(line, { x: PAGE_MARGIN, y: sy, size: 9.5, font: body, color: rgb(0.85, 0.88, 0.9) });
    sy -= 13;
  }
}

/** Bloc « informations » à deux colonnes (étiquette : valeur).
 * Les valeurs longues reviennent proprement à la ligne (wrapText mesuré) ;
 * le curseur y est décalé après CHAQUE ligne — zéro superposition. */
export function drawInfoGrid(
  ctx: PdfContext,
  startY: number,
  rows: Array<[string, string]>,
  options?: { columnX?: number; labelWidth?: number; gap?: number; valueMaxWidth?: number },
): number {
  const { page, bold, body } = ctx;
  const x = options?.columnX ?? PAGE_MARGIN;
  const labelWidth = options?.labelWidth ?? 150;
  const gap = options?.gap ?? 21;
  const valueMaxWidth = options?.valueMaxWidth ?? page.getWidth() - x - labelWidth - PAGE_MARGIN;
  let y = startY;

  for (const [label, value] of rows) {
    page.drawText(fr(label), { x, y, size: 9.5, font: bold, color: BRAND });
    const lines = wrapText(fr(value), body, 9.5, valueMaxWidth);
    for (const line of lines) {
      page.drawText(line, { x: x + labelWidth, y, size: 9.5, font: body, color: INK });
      y -= 13.5; // interligne des valeurs multi-lignes
    }
    y -= gap; // respiration entre les lignes d'information
  }
  return y;
}

/** Titre de section avec filet doré. */
export function drawSectionTitle(ctx: PdfContext, y: number, text: string): number {
  const { page, bold } = ctx;
  page.drawText(fr(text.toUpperCase()), { x: PAGE_MARGIN, y, size: 10.5, font: bold, color: GOLD });
  page.drawLine({
    start: { x: PAGE_MARGIN, y: y - 6 }, end: { x: page.getWidth() - PAGE_MARGIN, y: y - 6 },
    thickness: 1, color: GOLD,
  });
  return y - 20;
}

/** Paragraphe multi-lignes : désormais basé sur drawWrappedText (mesure
 * réelle via widthOfTextAtSize — fin de l'ancienne découpe à 170 caractères). */
export function drawParagraph(
  ctx: PdfContext,
  y: number,
  text: string,
  options?: { size?: number; x?: number; maxWidth?: number; lineHeight?: number },
): number {
  const size = options?.size ?? 9.5;
  return drawWrappedText(ctx, text, {
    x: options?.x ?? PAGE_MARGIN,
    y,
    maxWidth: options?.maxWidth ?? ctx.page.getWidth() - 2 * PAGE_MARGIN,
    size,
    lineHeight: options?.lineHeight ?? size * 1.5,
    color: INK,
    font: "body",
  });
}

/** Pied de page : code de vérification + génération (accents rétablis). */
export function drawFooter(ctx: PdfContext, verificationCode: string, generatedLabel: string): void {
  const { page, body } = ctx;
  page.drawText(fr(`Document généré par StageTrack le ${generatedLabel}`), {
    x: PAGE_MARGIN, y: 34, size: 7.5, font: body, color: MUTED,
  });
  page.drawText(fr(`Code de vérification : ${verificationCode}`), {
    x: PAGE_MARGIN, y: 22, size: 7.5, font: body, color: MUTED,
  });
  page.drawText(fr("Vérifiable sur /verifier/[code] - QR Code de vérification au bas de la page"), {
    x: PAGE_MARGIN, y: 10, size: 7.5, font: body, color: MUTED,
  });
}

/** Génère un QR Code PNG (Buffer) pointant vers la page publique de vérification. */
export async function buildQrPng(baseUrl: string, code: string): Promise<Buffer | null> {
  try {
    const QRCode = (await import("qrcode")).default;
    const dataUrl = await QRCode.toDataURL(`${baseUrl}/verifier/${code}`, {
      width: 240,
      margin: 1,
      color: { dark: "#0845b4", light: "#FFFFFF" },
    });
    return Buffer.from(dataUrl.replace(/^data:image\/png;base64,/, ""), "base64");
  } catch {
    return null;
  }
}

/** Dessine le bloc QR Code avec sa légende (accents rétablis). */
export async function drawQrBlock(
  ctx: PdfContext,
  qrPng: Buffer | null,
  x: number,
  y: number,
  caption = "Scannez pour vérifier l'authenticité du document",
): Promise<void> {
  const { page, bold } = ctx;
  const size = 92;
  if (qrPng) {
    try {
      const img = await ctx.doc.embedPng(qrPng);
      page.drawRectangle({
        x: x - 8, y: y - size - 8, width: size + 16, height: size + 16,
        color: LIGHT, borderColor: GOLD, borderWidth: 1.5,
      });
      page.drawImage(img, { x, y: y - size, width: size, height: size });
    } catch {
      /* QR indisponible : la légende seule reste affichée */
    }
  }
  page.drawText(fr("VÉRIFICATION"), { x, y: y + 14, size: 8.5, font: bold, color: GOLD });
  // Légende multi-lignes : bornée au bord droit de la page (jamais de débordement).
  drawWrappedText(ctx, caption, {
    x,
    y: y - size - 22,
    maxWidth: page.getWidth() - x - 20,
    size: 7.5,
    lineHeight: 10.5,
    color: MUTED,
  });
}

/** URL publique de l'application (pour le QR Code). */
export function baseUrlOf(requestOrigin: string): string {
  const explicit = process.env.NEXT_PUBLIC_APP_URL;
  if (explicit) return explicit.replace(/\/$/, "");
  return requestOrigin.replace(/\/$/, "");
}
