/**
 * PDF de révocation — généré à la place du document officiel lorsque la
 * supervision admin (stagetrack-admin) a révoqué une convention ou une
 * attestation (isRevoked = true). Le téléchargement d'un document VALIDE
 * est donc impossible : ce PDF ne contient AUCUNE donnée métier, uniquement
 * le bandeau rouge « DOCUMENT RÉVOQUÉ PAR L'ADMINISTRATION », le motif
 * officiel de révocation et la référence du document invalidé.
 */
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { fr } from "@/lib/pdf";

export async function buildRevokedPdf(
  documentType: string,
  reference: string,
  revokedReason: string | null,
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595.28, 841.89]); // A4
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const body = await doc.embedFont(StandardFonts.Helvetica);
  const width = page.getWidth();
  const height = page.getHeight();

  // Fond rouge plein — aucun contenu métier ne doit rester lisible.
  page.drawRectangle({ x: 0, y: 0, width, height, color: rgb(0.8, 0.12, 0.12) });

  // Carte blanche centrale
  const cardX = 48;
  const cardY = height / 2 - 160;
  const cardW = width - 96;
  const cardH = 320;
  page.drawRectangle({
    x: cardX,
    y: cardY,
    width: cardW,
    height: cardH,
    color: rgb(1, 1, 1),
    borderColor: rgb(0.85, 0.1, 0.1),
    borderWidth: 3,
  });

  // Bandeau rouge interne
  page.drawRectangle({
    x: cardX + 20,
    y: cardY + cardH - 60,
    width: cardW - 40,
    height: 40,
    color: rgb(0.85, 0.1, 0.1),
  });
  const bannerTitle = fr("DOCUMENT RÉVOQUÉ PAR L'ADMINISTRATION");
  const bannerSize = bannerTitle.length > 42 ? 11 : 13;
  page.drawText(bannerTitle, {
    x: cardX + 24,
    y: cardY + cardH - 47,
    size: bannerSize,
    font: bold,
    color: rgb(1, 1, 1),
  });

  // Corps officiel de la révocation
  page.drawText(fr("Ce document officiel a été INVALIDÉ par la supervision StageTrack."), {
    x: cardX + 24,
    y: cardY + cardH - 95,
    size: 11,
    font: body,
    color: rgb(0.15, 0.15, 0.15),
  });
  page.drawText(fr(`Type de document : ${documentType}`), {
    x: cardX + 24,
    y: cardY + cardH - 125,
    size: 11,
    font: bold,
    color: rgb(0.15, 0.15, 0.15),
  });
  page.drawText(fr(`Référence : ${reference}`), {
    x: cardX + 24,
    y: cardY + cardH - 145,
    size: 11,
    font: body,
    color: rgb(0.15, 0.15, 0.15),
  });
  page.drawText(fr(`Motif officiel de la révocation : ${revokedReason ?? "Non précisé"}`), {
    x: cardX + 24,
    y: cardY + cardH - 175,
    size: 11,
    font: bold,
    color: rgb(0.7, 0.05, 0.05),
  });
  page.drawText(
    fr(
      "Ce document n'a plus aucune valeur officielle. Aucun tiers (employeur, université, administration) ne doit le considérer comme valide. Le QR Code d'origine redirige désormais vers la page de vérification qui affiche l'état révoqué.",
    ),
    {
      x: cardX + 24,
      y: cardY + cardH - 215,
      size: 9.5,
      font: body,
      color: rgb(0.3, 0.3, 0.3),
      maxWidth: cardW - 48,
      lineHeight: 14,
    },
  );
  page.drawText(fr("Révocation effectuée depuis la console d'administration StageTrack."), {
    x: cardX + 24,
    y: cardY + 26,
    size: 8.5,
    font: body,
    color: rgb(0.45, 0.45, 0.45),
  });

  return doc.save();
}
