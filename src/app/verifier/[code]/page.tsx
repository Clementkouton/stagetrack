/**
 * Page publique de vérification d'authenticité /verifier/[code].
 * ----------------------------------------------------------------
 * Accessible SANS connexion (QR Code imprimé sur les conventions et
 * attestations) : affiche l'authenticité du document scanné, ses
 * informations officielles et le circuit des signatures.
 */
import type { Metadata } from "next";
import Link from "next/link";
import {
  IconCircleCheck,
  IconCircleX,
  IconCertificate,
  IconFileDescription,
  IconScan,
  IconSignature,
  IconAlertTriangle,
} from "@tabler/icons-react";
import { db } from "@/lib/db";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Vérification d'authenticité — StageTrack",
  description:
    "Vérifiez en un scan l'authenticité d'une convention de stage ou d'une attestation délivrée via la plateforme StageTrack.",
};

function fmtDate(d: Date | null): string {
  return d
    ? new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "long", year: "numeric" }).format(d)
    : "—";
}

async function loadConvention(code: string) {
  return db.convention.findUnique({
    where: { verificationCode: code },
    select: {
      reference: true,
      studentName: true,
      university: true,
      position: true,
      signedStudent: true,
      signedCompany: true,
      pedagogicalApproved: true,
      signedUniversity: true,
      isRevoked: true,
      revokedReason: true,
      createdAt: true,
      company: { select: { name: true, city: true } },
      department: { select: { code: true, name: true } },
    },
  });
}

async function loadAttestation(code: string) {
  return db.attestation.findUnique({
    where: { verificationCode: code },
    select: {
      reference: true,
      content: true,
      generatedAt: true,
      isRevoked: true,
      revokedReason: true,
      intern: {
        select: {
          name: true,
          matricule: true,
          position: true,
          startDate: true,
          endDate: true,
          company: { select: { name: true, city: true } },
          universityRef: { select: { name: true, acronym: true } },
        },
      },
    },
  });
}

export default async function VerifierPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;

  /** Page publique scannée par des tiers : résiliente aux pannes de base. */
  let convention: Awaited<ReturnType<typeof loadConvention>> = null;
  let attestation: Awaited<ReturnType<typeof loadAttestation>> = null;
  let dbError = false;
  try {
    convention = await loadConvention(code);
    attestation = convention ? null : await loadAttestation(code);
  } catch {
    dbError = true;
    convention = null;
    attestation = null;
  }

  const signatureSteps = convention
    ? [
        { label: "Signature de l'étudiant", done: convention.signedStudent },
        { label: "Signature de l'entreprise", done: convention.signedCompany },
        { label: "Visa pédagogique (Chef de Département)", done: convention.pedagogicalApproved },
        { label: "Signature administrative finale (Direction)", done: convention.signedUniversity },
      ]
    : [];

  return (
    <div className="flex min-h-screen flex-col items-center bg-[#F8FAFC] px-4 py-10">
      {/* En-tête de marque */}
      <Link href="/" className="flex items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand">
          <IconScan size={22} className="text-gold" />
        </span>
        <span className="text-lg font-extrabold tracking-tight text-ink">StageTrack</span>
      </Link>
      <h1 className="mt-6 text-center text-xl font-extrabold tracking-tight text-ink sm:text-2xl">
        Vérification d&apos;authenticité
      </h1>
      <p className="mt-1 max-w-md text-center text-[13px] text-body">
        Résultat du scan du QR Code imprimé sur le document officiel.
      </p>

      <div className="mt-8 w-full max-w-xl">
        {convention ? (
          <Card className={`border-slate-200/80 shadow-xl shadow-slate-200/50 ${convention.isRevoked ? "border-2 border-red-500" : ""}`}>
            <CardContent className="space-y-4 p-6">
              {convention.isRevoked && (
                <RevokedBanner reason={convention.revokedReason} />
              )}
              <div className={`flex items-center gap-3 rounded-xl border p-3.5 ${convention.isRevoked ? "border-red-200 bg-red-50" : "border-emerald-200 bg-emerald-50"}`}>
                {convention.isRevoked ? (
                  <IconCircleX size={26} className="shrink-0 text-red-600" />
                ) : (
                  <IconCircleCheck size={26} className="shrink-0 text-emerald-600" />
                )}
                <div>
                  <p className={`text-[13px] font-bold ${convention.isRevoked ? "text-red-800" : "text-emerald-800"}`}>
                    {convention.isRevoked ? "Document révoqué — non authentique" : "Document authentique"}
                  </p>
                  <p className={`text-xs ${convention.isRevoked ? "text-red-700" : "text-emerald-700"}`}>
                    {convention.isRevoked
                      ? "Cette convention a été officiellement invalidée par l\'administration StageTrack."
                      : "Convention de stage enregistrée dans la base officielle StageTrack."}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 text-[13px]">
                <Row label="Type de document" value="Convention de stage" />
                <Row label="Référence" value={convention.reference} mono />
                <Row label="Stagiaire" value={convention.studentName} />
                <Row label="Établissement" value={convention.university} />
                <Row label="Département" value={convention.department ? `${convention.department.name} (${convention.department.code})` : "—"} />
                <Row label="Entreprise d'accueil" value={`${convention.company.name} — ${convention.company.city}`} />
                <Row label="Sujet du stage" value={convention.position} />
                <Row label="Enregistrée le" value={fmtDate(convention.createdAt)} />
              </div>

              <div className="border-t border-slate-100 pt-3">
                <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-400">
                  <IconSignature size={13} />
                  Circuit des signatures
                </p>
                <ul className="mt-2 space-y-1.5">
                  {signatureSteps.map((step) => (
                    <li key={step.label} className="flex items-center gap-2 text-xs">
                      {step.done ? (
                        <IconCircleCheck size={15} className="shrink-0 text-emerald-600" />
                      ) : (
                        <IconCircleX size={15} className="shrink-0 text-slate-300" />
                      )}
                      <span className={step.done ? "font-semibold text-ink" : "text-body"}>{step.label}</span>
                      <Badge variant="outline" className={`ml-auto shrink-0 text-[12px] ${step.done ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-slate-200 bg-slate-50 text-slate-400"}`}>
                        {step.done ? "Signé" : "En attente"}
                      </Badge>
                    </li>
                  ))}
                </ul>
              </div>
            </CardContent>
          </Card>
        ) : attestation ? (
          <Card className={`border-slate-200/80 shadow-xl shadow-slate-200/50 ${attestation.isRevoked ? "border-2 border-red-500" : ""}`}>
            <CardContent className="space-y-4 p-6">
              {attestation.isRevoked && (
                <RevokedBanner reason={attestation.revokedReason} />
              )}
              <div className={`flex items-center gap-3 rounded-xl border p-3.5 ${attestation.isRevoked ? "border-red-200 bg-red-50" : "border-emerald-200 bg-emerald-50"}`}>
                {attestation.isRevoked ? (
                  <IconCircleX size={26} className="shrink-0 text-red-600" />
                ) : (
                  <IconCircleCheck size={26} className="shrink-0 text-emerald-600" />
                )}
                <div>
                    <p className={`text-[13px] font-bold ${attestation.isRevoked ? "text-red-800" : "text-emerald-800"}`}>
                      {attestation.isRevoked ? "Document révoqué — non authentique" : "Document authentique"}
                    </p>
                  <p className={`text-xs ${attestation.isRevoked ? "text-red-700" : "text-emerald-700"}`}>
                    {attestation.isRevoked
                      ? "Cette attestation a été officiellement invalidée par l\'administration StageTrack."
                      : "Attestation de fin de stage délivrée via StageTrack."}
                  </p>
                </div>
              </div>

                <div className="grid grid-cols-1 gap-2 text-[13px]">
                <Row label="Type de document" value="Attestation de fin de stage" />
                <Row label="Référence" value={attestation.reference} mono />
                <Row label="Stagiaire" value={`${attestation.intern.name} (${attestation.intern.matricule})`} />
                <Row label="Établissement" value={attestation.intern.universityRef?.name ?? "—"} />
                <Row label="Entreprise d'accueil" value={`${attestation.intern.company.name} — ${attestation.intern.company.city}`} />
                <Row label="Stage" value={attestation.intern.position} />
                <Row
                  label="Période"
                  value={`${fmtDate(attestation.intern.startDate)} au ${fmtDate(attestation.intern.endDate)}`}
                />
                <Row label="Délivrée le" value={fmtDate(attestation.generatedAt)} />
              </div>

              <div className="border-t border-slate-100 pt-3">
                <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-400">
                  <IconCertificate size={13} />
                  Extrait de l&apos;appréciation officielle
                </p>
                <p className="mt-2 whitespace-pre-line rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-body">
                  {attestation.content.split("\n").slice(0, 6).join("\n")}
                </p>
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card className="border-slate-200/80 shadow-xl shadow-slate-200/50">
            <CardContent className="p-6 text-center">
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50">
                <IconCircleX size={28} className="text-red-500" />
              </span>
              <h2 className="mt-4 text-lg font-bold text-ink">
                {dbError ? "Vérification momentanément indisponible" : "Document introuvable"}
              </h2>
                  <p className="mt-2 text-[13px] leading-relaxed text-body">
                {dbError ? (
                  <>
                    Le service de vérification n&apos;est pas joignable pour le moment. Réessayez dans quelques
                    instants — les documents officiels StageTrack restent vérifiables par ce QR Code.
                  </>
                ) : (
                  <>
                    Aucune convention ni attestation StageTrack ne correspond au code
                    <code className="mx-1 rounded bg-slate-100 px-1.5 py-0.5 text-xs font-bold">{code}</code>
                    . Le QR Code a peut-être été altéré — contactez l&apos;établissement ou l&apos;entreprise émettrice.
                  </>
                )}
              </p>
              <p className="mt-4 flex items-center justify-center gap-1.5 text-[13.5px] text-slate-400">
                <IconFileDescription size={13} />
                Seuls les documents générés par StageTrack possèdent un code de vérification valide.
              </p>
            </CardContent>
          </Card>
        )}

        <p className="mt-6 text-center text-xs text-slate-400">
          <Link href="/" className="font-semibold text-brand hover:underline">
            ← Retour à l&apos;accueil StageTrack
          </Link>
        </p>
      </div>
    </div>
  );
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2">
      <span className="shrink-0 text-xs font-semibold text-slate-700">{label}</span>
      <span className={`min-w-0 text-right text-xs font-bold text-ink ${mono ? "font-mono" : ""}`}>{value}</span>
    </div>
  );
}

/** Bandeau rouge officiel affiché lorsqu'un document a été révoqué par la supervision admin (stagetrack-admin). */
function RevokedBanner({ reason }: { reason: string | null }) {
  return (
    <div className="rounded-xl border-2 border-red-500 bg-red-600 p-4 text-center text-white shadow-lg shadow-red-200">
      <div className="flex items-center justify-center gap-2">
        <IconAlertTriangle size={20} className="shrink-0" aria-hidden />
        <p className="text-sm font-extrabold uppercase tracking-wide">
          Document révoqué par l&apos;administration
        </p>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-white/90">
        {reason
          ? `Motif officiel : ${reason}`
          : "Ce document n\'a plus aucune valeur officielle — il ne doit être considéré comme valide par aucun tiers."}
      </p>
    </div>
  );
}
