/**
 * GET /api/pdf/attestation/[id] — Attestation officielle de fin de stage.
 * -----------------------------------------------------------------------
 * Certificat A4 : en-tête de marque (logo de l'établissement dans une carte
 * dédiée — zéro superposition), cadre doré, corps récapitulatif du stage
 * avec retour à la ligne mesuré, cachet numérique StageTrack et QR Code de
 * vérification publique (/verifier/[verificationCode]).
 */
import { NextResponse, type NextRequest } from "next/server";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import {
  BRAND, GOLD, INK, MUTED, LIGHT,
  drawBrandHeader, drawInfoGrid, drawSectionTitle, drawWrappedText, drawFooter,
  buildQrPng, drawQrBlock, baseUrlOf, fr,
  type PdfContext,
} from "@/lib/pdf";
import { ensureVerificationCode } from "@/lib/verification";
import { buildRevokedPdf } from "@/lib/pdf-revoked";

export const runtime = "nodejs";

function fmtDate(d: Date | null): string {
  return d
    ? new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "long", year: "numeric" }).format(d)
    : "—";
}
function fmtDateTime(d: Date): string {
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
  }).format(d);
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const sessionUser = await getSessionUser();
  if (!sessionUser) {
    return NextResponse.json({ ok: false, error: "Non authentifié." }, { status: 401 });
  }

  const { id } = await params;
  const attestation = await db.attestation.findUnique({
    where: { id },
    include: {
      intern: {
        select: {
          studentId: true,
          universityId: true,
          companyId: true,
          name: true,
          matricule: true,
          position: true,
          startDate: true,
          endDate: true,
          company: { select: { name: true, city: true } },
          department: { select: { code: true, name: true } },
          universityRef: { select: { name: true, acronym: true } },
        },
      },
    },
  });
  if (!attestation) {
    return NextResponse.json({ ok: false, error: "Attestation introuvable." }, { status: 404 });
  }

  /* -------------- Autorisation : acteurs du stage uniquement -------------- */
  const role = sessionUser.role;
  let allowed = false;
  if (role === "STUDENT") allowed = attestation.intern.studentId === sessionUser.studentProfile?.id;
  else if (role === "COMPANY" && sessionUser.teamMember) {
    allowed = sessionUser.teamMember.companyId === attestation.intern.companyId;
  } else if (role === "UNIVERSITY" && sessionUser.universityMember) {
    allowed = sessionUser.universityMember.universityId === attestation.intern.universityId;
  }
  if (!allowed) {
    return NextResponse.json({ ok: false, error: "Accès refusé à ce document." }, { status: 403 });
  }

  /* -------- Gouvernance : attestation révoquée par la supervision admin -------
   * Le téléchargement d'un PDF VALIDE est impossible : on renvoie uniquement
   * le PDF de révocation (bandeau rouge + motif officiel), sans donnée métier. */
  if (attestation.isRevoked) {
    const revokedBytes = await buildRevokedPdf(
      "Attestation de fin de stage",
      attestation.reference,
      attestation.revokedReason,
    );
    return new NextResponse(Buffer.from(revokedBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="attestation-${attestation.reference}-REVOQUE.pdf"`,
        "Cache-Control": "no-store",
        "X-Document-Revoked": "1",
      },
    });
  }

  /* Auto-réparation : régénère le code s'il est absent en base (anciennes lignes). */
  const verificationCode = await ensureVerificationCode(
    "attestation",
    attestation.id,
    attestation.verificationCode,
  );

  const intern = attestation.intern;

  /* --------------------------- Génération PDF --------------------------- */
  const doc = await PDFDocument.create();
  const page = doc.addPage([595.28, 841.89]); // A4
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const body = await doc.embedFont(StandardFonts.Helvetica);
  const ctx: PdfContext = { doc, page, bold, body };

  // Logo : on recharge l'université pour récupérer le logo officiel.
  let universityLogoPng: Buffer | null = null;
  if (intern.universityId) {
    const uni = await db.universityProfile.findFirst({
      where: { id: intern.universityId, deletedAt: null },
      select: { logoUrl: true, name: true, acronym: true },
    });
    if (uni?.logoUrl?.startsWith("data:image/png")) {
      universityLogoPng = Buffer.from(uni.logoUrl.replace(/^data:image\/png;base64,/, ""), "base64");
    }
  }

  await drawBrandHeader(ctx, "ATTESTATION DE FIN DE STAGE", `${intern.universityRef?.name ?? "Université"} × ${intern.company.name}`, universityLogoPng);

  let y = page.getHeight() - 150;

  // Cadre doré du certificat
  page.drawRectangle({
    x: 32, y: 118, width: page.getWidth() - 64, height: y - 130,
    borderColor: GOLD, borderWidth: 2, color: rgb(1, 1, 1),
  });
  page.drawRectangle({
    x: 38, y: 124, width: page.getWidth() - 76, height: y - 142,
    borderColor: GOLD, borderWidth: 0.8,
  });

  page.drawText(fr("CERTIFICAT OFFICIEL"), {
    x: page.getWidth() / 2 - 82, y: y - 26, size: 15, font: bold, color: BRAND,
  });
  page.drawText(fr(`Référence : ${attestation.reference}`), {
    x: page.getWidth() / 2 - 78, y: y - 44, size: 9, font: body, color: MUTED,
  });
  y -= 70;

  y = drawInfoGrid(
    ctx,
    y,
    [
      ["Atteste de", `${intern.name} (matricule ${intern.matricule})`],
      ["Établissement", `${intern.universityRef?.name ?? "-"}${intern.department ? ` - ${intern.department.name} (${intern.department.code})` : ""}`],
      ["Entreprise d'accueil", `${intern.company.name} - ${intern.company.city}`],
      ["Sujet du stage", intern.position],
      ["Période", `${fmtDate(intern.startDate)} au ${fmtDate(intern.endDate)}`],
    ],
    { columnX: 70, labelWidth: 140 },
  );
  y -= 10;

  page.drawText(fr("L'entreprise confirme la fin du stage et la qualité du travail fourni."), {
    x: 70, y: y - 8, size: 9.5, font: body, color: INK,
  });
  y -= 30;

  y = drawSectionTitle(ctx, y, "Appréciation officielle");
  // Contenu textuel de l'attestation (généré à la clôture du stage) :
  // retour à la ligne MESURÉ via drawWrappedText — plus de troncature
  // arbitraire à 110 caractères ni de débordement de la ligne.
  const contentLines = attestation.content.split("\n").slice(0, 12);
  for (const line of contentLines) {
    y = drawWrappedText(ctx, line, {
      x: 70, y, size: 9.5,
      maxWidth: page.getWidth() - 70 - 70,
      lineHeight: 15,
      color: INK,
    });
  }

  /* Cachet numérique + QR Code */
  page.drawRectangle({ x: 70, y: 150, width: 168, height: 56, color: LIGHT, borderColor: GOLD, borderWidth: 1.2 });
  page.drawText(fr("CACHET NUMÉRIQUE"), { x: 80, y: 188, size: 8.5, font: bold, color: GOLD });
  page.drawText(fr("StageTrack - Plateforme officielle"), { x: 80, y: 174, size: 7.5, font: body, color: BRAND });
  page.drawText(fr(`Délivré le ${fmtDate(attestation.generatedAt)}`), { x: 80, y: 160, size: 7.5, font: body, color: BRAND });

  const qr = await buildQrPng(baseUrlOf(request.nextUrl.origin), verificationCode);
  await drawQrBlock(ctx, qr, page.getWidth() - 160, 200);

  drawFooter(ctx, verificationCode, fmtDateTime(new Date()));

  const bytes = await doc.save();
  return new NextResponse(Buffer.from(bytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="attestation-${attestation.reference}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
