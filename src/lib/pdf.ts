/**
 * Génération des PDF officiels StageTrack (pdf-lib + qrcode).
 * ------------------------------------------------------------------
 * Documents A4 aux couleurs Vert Sapin / Or Académique :
 *  - Convention de stage : en-tête avec logo, détails du stage, bloc des 4
 *    signatures horodatées, QR Code de vérification publique ;
 *  - Attestation de fin de stage : certificat officiel, cachet numérique,
 *    QR Code de vérification publique.
 * Le QR Code pointe vers /verifier/[verificationCode] — page publique de
 * vérification de l'authenticité du document.
 */
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";

export const BRAND = rgb(0.043, 0.224, 0.235); // #0B3B70
export const GOLD = rgb(0.722, 0.627, 0.18); // #B8A02E
export const INK = rgb(0.1, 0.16, 0.22);
export const MUTED = rgb(0.42, 0.47, 0.55);
export const LIGHT = rgb(0.972, 0.98, 0.988); // #F8FAFC

export const FONT_BODY = "Helvetica";
export const FONT_BOLD = "Helvetica-Bold";

/** Encodage WinAnsi : remplace les caractères non supportés. */
export function fr(input: string): string {
  return input
    .replaceAll("’", "'")
    .replaceAll("«", '"')
    .replaceAll("»", '"')
    .replaceAll("—", "-")
    .replaceAll("–", "-")
    .replaceAll("…", "...")
    .replace(/[^\x00-\xFF]/g, "");
}

export interface PdfContext {
  doc: PDFDocument;
  page: PDFPage;
  bold: PDFFont;
  body: PDFFont;
}

/** Bandeau d'en-tête de marque avec le titre du document. */
export async function drawBrandHeader(
  ctx: PdfContext,
  title: string,
  subtitle: string,
  logoPng: Buffer | null,
): Promise<void> {
  const { page, bold, body } = ctx;
  const { width } = page.getSize();
  const headerHeight = 108;

  page.drawRectangle({ x: 0, y: page.getHeight() - headerHeight, width, height: headerHeight, color: BRAND });
  page.drawRectangle({
    x: 0, y: page.getHeight() - headerHeight - 3, width, height: 3, color: GOLD,
  });

  // Logo (blanc par transparence du fond) ou cartouche StageTrack.
  if (logoPng) {
    try {
      const img = await ctx.doc.embedPng(logoPng);
      const maxH = 58;
      const scale = Math.min(maxH / img.height, 140 / img.width);
      page.drawImage(img, {
        x: 40,
        y: page.getHeight() - headerHeight + 25,
        width: img.width * scale,
        height: img.height * scale,
      });
    } catch {
      drawWordmark(ctx);
    }
  } else {
    drawWordmark(ctx);
  }

  page.drawText(fr("StageTrack"), {
    x: width - 170, y: page.getHeight() - 42, size: 18, font: bold, color: rgb(1, 1, 1),
  });
  page.drawText(fr("Plateforme de gestion des stages"), {
    x: width - 170, y: page.getHeight() - 56, size: 8, font: body, color: rgb(0.85, 0.88, 0.9),
  });

  page.drawText(fr(title), {
    x: 40, y: page.getHeight() - 92, size: 17, font: bold, color: rgb(1, 1, 1),
  });
  page.drawText(fr(subtitle), {
    x: 40, y: page.getHeight() - 70, size: 9, font: body, color: rgb(0.85, 0.88, 0.9),
  });
}

/** Cartouche du logo StageTrack (utilisateur sans logo officiel). */
function drawWordmark(ctx: PdfContext): void {
  const { page, bold } = ctx;
  page.drawRectangle({
    x: 40, y: page.getHeight() - 78, width: 118, height: 30, color: rgb(1, 1, 1),
  });
  page.drawText(fr("StageTrack"), { x: 52, y: page.getHeight() - 69, size: 14, font: bold, color: BRAND });
}

/** Bloc « informations » à deux colonnes (étiquette : valeur). */
export function drawInfoGrid(
  ctx: PdfContext,
  startY: number,
  rows: Array<[string, string]>,
  options?: { columnX?: number; labelWidth?: number; gap?: number },
): number {
  const { page, bold, body } = ctx;
  const x = options?.columnX ?? 40;
  const labelWidth = options?.labelWidth ?? 150;
  const gap = options?.gap ?? 21;
  let y = startY;

  for (const [label, value] of rows) {
    page.drawText(fr(label), { x, y, size: 9.5, font: bold, color: BRAND });
    page.drawText(fr(value.slice(0, 92)), {
      x: x + labelWidth, y, size: 9.5, font: body, color: INK,
    });
    y -= gap;
  }
  return y;
}

/** Titre de section avec filet doré. */
export function drawSectionTitle(ctx: PdfContext, y: number, text: string): number {
  const { page, bold } = ctx;
  page.drawText(fr(text.toUpperCase()), { x: 40, y, size: 10.5, font: bold, color: GOLD });
  page.drawLine({
    start: { x: 40, y: y - 6 }, end: { x: page.getWidth() - 40, y: y - 6 },
    thickness: 1, color: GOLD,
  });
  return y - 20;
}

/** Paragraphe multi-lignes simple (retours à la ligne respectés). */
export function drawParagraph(
  ctx: PdfContext,
  y: number,
  text: string,
  options?: { size?: number; x?: number; maxWidth?: number; lineHeight?: number },
): number {
  const { page, body } = ctx;
  const size = options?.size ?? 9.5;
  const x = options?.x ?? 40;
  const maxWidth = options?.maxWidth ?? page.getWidth() - 80;
  const lineHeight = options?.lineHeight ?? size * 1.5;
  let cursor = y;
  for (const rawLine of text.split("\n")) {
    const line = fr(rawLine);
    // Découpe approximative à ~170 caractères A4 (police 9.5).
    for (let i = 0; i < line.length; i += 170) {
      page.drawText(line.slice(i, i + 170), { x, y: cursor, size, font: body, color: INK });
      cursor -= lineHeight;
    }
  }
  return cursor;
}

/** Pied de page : code de vérification + génération. */
export function drawFooter(ctx: PdfContext, verificationCode: string, generatedLabel: string): void {
  const { page, body } = ctx;
  page.drawText(fr(`Document généré par StageTrack le ${generatedLabel}`), {
    x: 40, y: 34, size: 7.5, font: body, color: MUTED,
  });
  page.drawText(fr(`Code de vérification : ${verificationCode}`), {
    x: 40, y: 22, size: 7.5, font: body, color: MUTED,
  });
  page.drawText(fr("Verifiable sur /verifier/[code] - QR code au dos de chaque page"), {
    x: 40, y: 10, size: 7.5, font: body, color: MUTED,
  });
}

/** Génère un QR Code PNG (Buffer) pointant vers la page publique de vérification. */
export async function buildQrPng(baseUrl: string, code: string): Promise<Buffer | null> {
  try {
    const QRCode = (await import("qrcode")).default;
    const dataUrl = await QRCode.toDataURL(`${baseUrl}/verifier/${code}`, {
      width: 240,
      margin: 1,
      color: { dark: "#0B3B70", light: "#FFFFFF" },
    });
    return Buffer.from(dataUrl.replace(/^data:image\/png;base64,/, ""), "base64");
  } catch {
    return null;
  }
}

/** Dessine le bloc QR Code avec sa légende. */
export async function drawQrBlock(
  ctx: PdfContext,
  qrPng: Buffer | null,
  x: number,
  y: number,
  caption = "Scannez pour verifier l'authenticite",
): Promise<void> {
  const { page, body, bold } = ctx;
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
  page.drawText(fr("VERIFICATION"), { x, y: y + 14, size: 8.5, font: bold, color: GOLD });
  page.drawText(fr(caption), {
    x, y: y - size - 22, size: 7.5, font: body, color: MUTED,
  });
}

/** URL publique de l'application (pour le QR Code). */
export function baseUrlOf(requestOrigin: string): string {
  const explicit = process.env.NEXT_PUBLIC_APP_URL;
  if (explicit) return explicit.replace(/\/$/, "");
  return requestOrigin.replace(/\/$/, "");
}
