/**
 * GET /api/pdf/convention/[id] — PDF officiel de la convention de stage.
 * --------------------------------------------------------------------
 * A4 avec en-tête de marque (logo officiel de l'établissement dans une carte
 * dédiée — zéro superposition), détails du stage, circuit des 4 signatures
 * horodatées (Étudiant → Entreprise → Visa pédagogique Chef de Département →
 * Signature Direction des Stages) et QR Code pointant vers
 * /verifier/[verificationCode].
 * Accès réservé aux acteurs du stage (étudiant, entreprise, université).
 */
import { NextResponse, type NextRequest } from "next/server";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import {
  BRAND, GOLD, INK, MUTED, LIGHT,
  drawBrandHeader, drawInfoGrid, drawSectionTitle, drawParagraph, drawFooter,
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
  const convention = await db.convention.findUnique({
    where: { id },
    include: {
      company: { select: { name: true, city: true, sector: true } },
      intern: {
        select: {
          studentId: true,
          universityId: true,
          position: true,
          startDate: true,
          endDate: true,
          totalWeeks: true,
        },
      },
      department: { include: { university: { select: { logoUrl: true, name: true, acronym: true } } } },
    },
  });
  if (!convention) {
    return NextResponse.json({ ok: false, error: "Convention introuvable." }, { status: 404 });
  }

  /* -------------- Autorisation : acteurs du stage uniquement -------------- */
  const role = sessionUser.role;
  let allowed = false;
  if (role === "STUDENT") allowed = convention.intern?.studentId === sessionUser.studentProfile?.id;
  else if (role === "COMPANY" && sessionUser.teamMember) {
    allowed = sessionUser.teamMember.companyId === convention.companyId;
  } else if (role === "UNIVERSITY" && sessionUser.universityMember) {
    allowed = sessionUser.universityMember.universityId === convention.intern?.universityId;
  }
  if (!allowed) {
    return NextResponse.json({ ok: false, error: "Accès refusé à ce document." }, { status: 403 });
  }

  /* -------- Gouvernance : convention révoquée par la supervision admin -------
   * Le téléchargement d'un PDF VALIDE est impossible : on renvoie uniquement
   * le PDF de révocation (bandeau rouge + motif officiel), sans donnée métier. */
  if (convention.isRevoked) {
    const revokedBytes = await buildRevokedPdf(
      "Convention de stage",
      convention.reference,
      convention.revokedReason,
    );
    return new NextResponse(Buffer.from(revokedBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="convention-${convention.reference}-REVOQUE.pdf"`,
        "Cache-Control": "no-store",
        "X-Document-Revoked": "1",
      },
    });
  }

  /* Auto-réparation : régénère le code s'il est absent en base (anciennes lignes). */
  const verificationCode = await ensureVerificationCode(
    "convention",
    convention.id,
    convention.verificationCode,
  );

  /* --------------------------- Génération PDF --------------------------- */
  const doc = await PDFDocument.create();
  const page = doc.addPage([595.28, 841.89]); // A4
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const body = await doc.embedFont(StandardFonts.Helvetica);
  const ctx: PdfContext = { doc, page, bold, body };

  /** Stagiaire recruté hors université : circuit bipartite à 2 signatures. */
  const bipartite = convention.intern?.universityId == null;

  const logoPng = convention.department?.university?.logoUrl?.startsWith("data:image/png")
    ? Buffer.from(convention.department.university.logoUrl.replace(/^data:image\/png;base64,/, ""), "base64")
    : null;

  await drawBrandHeader(
    ctx,
    bipartite ? "CONVENTION DE STAGE BIPARTITE" : "CONVENTION DE STAGE",
    bipartite
      ? `${convention.studentName} × ${convention.company.name}`
      : `${convention.department?.university?.name ?? "Université"} × ${convention.company.name}`,
    bipartite ? null : logoPng,
  );

  let y = page.getHeight() - 140;

  // Cartouche référence
  page.drawRectangle({ x: 40, y: y - 12, width: page.getWidth() - 80, height: 30, color: LIGHT });
  page.drawText(fr(`Référence : ${convention.reference}`), {
    x: 52, y: y - 2, size: 10.5, font: bold, color: BRAND,
  });
  page.drawText(fr(`Code de vérification : ${verificationCode}`), {
    x: page.getWidth() - 250, y: y - 2, size: 8.5, font: body, color: MUTED,
  });
  y -= 44;

  y = drawSectionTitle(ctx, y, "1. Les parties");
  y = drawInfoGrid(ctx, y, bipartite
    ? [
        ["Le stagiaire", convention.studentName],
        ["Statut du stagiaire", convention.university || "Stage professionnel (Hors université)"],
        ["Entreprise d'accueil", `${convention.company.name} - ${convention.company.city}`],
        ["Secteur", convention.company.sector],
      ]
    : [
        ["Le stagiaire", convention.studentName],
        ["Établissement", `${convention.department?.university?.name ?? convention.university} (${convention.department?.code ?? "-"})`],
        ["Entreprise d'accueil", `${convention.company.name} - ${convention.company.city}`],
        ["Secteur", convention.company.sector],
      ]);
  y -= 12;

  y = drawSectionTitle(ctx, y, "2. Le stage");
  y = drawInfoGrid(ctx, y, [
    ["Sujet du stage", convention.position],
    ["Début", fmtDate(convention.startDate)],
    ["Fin", fmtDate(convention.endDate)],
    ["Durée", `${convention.intern?.totalWeeks ?? "-"} semaines`],
  ]);
  y -= 12;

  y = drawSectionTitle(
    ctx,
    y,
    bipartite ? "3. Signatures horodatées (circuit bipartite)" : "3. Circuit des signatures (4 étapes)",
  );
  const steps: Array<[string, string, boolean]> = bipartite
    ? [
        ["1. L'Entreprise d'accueil", "Représentant légal de la société", convention.signedCompany],
        ["2. Le Stagiaire", "Reconnaissance des engagements", convention.signedStudent],
      ]
    : [
        ["1. Signature de l'étudiant", "Étudiant / Représentant légal", convention.signedStudent],
        ["2. Signature de l'entreprise", "Responsable RH", convention.signedCompany],
        ["3. Visa pédagogique", "Chef de Département", convention.pedagogicalApproved],
        ["4. Signature administrative finale", "Direction des Stages", convention.signedUniversity],
      ];
  for (const [label, roleLabel, done] of steps) {
    const boxTop = y + 2;
    page.drawRectangle({
      x: 40, y: boxTop - 18, width: page.getWidth() - 80, height: 24,
      color: done ? rgb(0.94, 0.97, 0.95) : LIGHT,
      borderColor: done ? GOLD : rgb(0.85, 0.89, 0.93), borderWidth: 1,
    });
    page.drawRectangle({
      x: 50, y: boxTop - 12, width: 12, height: 12,
      color: done ? GOLD : rgb(1, 1, 1),
      borderColor: done ? GOLD : MUTED, borderWidth: 1,
    });
    if (done) {
      page.drawText("X", { x: 52.5, y: boxTop - 11.5, size: 9, font: bold, color: BRAND });
    }
    page.drawText(fr(`${label} — ${roleLabel}`), {
      x: 72, y: boxTop - 9, size: 9.5, font: body, color: done ? INK : MUTED,
    });
    page.drawText(fr(done ? "Signature apposée" : "En attente"), {
      x: page.getWidth() - 160, y: boxTop - 9, size: 8.5, font: bold,
      color: done ? GOLD : MUTED,
    });
    y -= 30;
  }
  if (!bipartite && convention.pedagogicalNote) {
    y = drawParagraph(ctx, y - 4, `Note du Chef de Département : ${convention.pedagogicalNote}`);
  }
  if (bipartite) {
    y = drawParagraph(
      ctx,
      y - 4,
      "Stage professionnel hors cursus universitaire : cette convention bipartite est définitive dès la signature des deux parties (Entreprise et Stagiaire) — aucun visa académique n'est requis.",
    );
  }

  /* QR Code de vérification publique */
  const qr = await buildQrPng(baseUrlOf(request.nextUrl.origin), verificationCode);
  await drawQrBlock(ctx, qr, page.getWidth() - 150, 200);

  page.drawText(fr("Ce document est authentifié par un QR Code unique."), {
    x: 40, y: 132, size: 9, font: bold, color: BRAND,
  });
  drawFooter(ctx, verificationCode, fmtDateTime(new Date()));

  const bytes = await doc.save();
  return new NextResponse(Buffer.from(bytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="convention-${convention.reference}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
