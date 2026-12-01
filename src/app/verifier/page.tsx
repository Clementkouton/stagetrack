/**
 * Page publique /verifier — saisie manuelle d'un code de vérification.
 * --------------------------------------------------------------------
 * Chaque convention et chaque attestation StageTrack embarque un QR Code
 * pointant vers /verifier/[code]. Cette page d'accueil permet de saisir le
 * code à la main (QR illisible, vérification depuis un téléphone différent…)
 * puis de rediriger vers la page de résultat /verifier/[code].
 */
import type { Metadata } from "next";
import Link from "next/link";
import { NavbarWithSession } from "@/components/landing/navbar-server";
import { Footer } from "@/components/landing/footer";
import { VerifierForm } from "@/components/landing/verifier-form";
import {
  IconArrowRight,
  IconQrcode,
  IconShieldCheck,
} from "@tabler/icons-react";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Vérifier une attestation ou une convention — StageTrack",
  description:
    "Saisissez le code de vérification figurant sur une convention de stage ou une attestation StageTrack (ou scannez son QR Code) pour contrôler son authenticité en temps réel.",
};

export default function VerifierHomePage() {
  return (
    <div className="flex min-h-screen flex-col bg-white">
      <NavbarWithSession />
      <main className="flex-1">
        <section className="relative overflow-hidden bg-white pb-16 pt-28 sm:pt-32 lg:pb-24 lg:pt-40">
          {/* Décor */}
          <div aria-hidden className="pointer-events-none absolute inset-0">
            <div className="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-gold/10 blur-3xl" />
            <div className="absolute -left-32 top-56 h-96 w-96 rounded-full bg-brand/8 blur-3xl" />
            <div
              className="absolute inset-0 opacity-[0.35]"
              style={{
                backgroundImage:
                  "radial-gradient(circle at 1px 1px, rgba(11,57,60,0.08) 1px, transparent 0)",
                backgroundSize: "26px 26px",
                maskImage: "linear-gradient(to bottom, black 0%, transparent 65%)",
                WebkitMaskImage: "linear-gradient(to bottom, black 0%, transparent 65%)",
              }}
            />
          </div>

          <div className="relative mx-auto w-full max-w-3xl px-4 text-center sm:px-6 lg:px-8">
            <span className="inline-flex items-center gap-2 rounded-full border border-gold/30 bg-gold/10 px-4 py-2 text-xs font-semibold text-gold-dark sm:text-[13px]">
              <IconShieldCheck size={15} className="text-gold" />
              Vérification officielle par QR Code — gratuite et instantanée
            </span>

            <h1 className="mt-6 text-balance text-3xl font-extrabold leading-[1.15] tracking-tight text-ink sm:text-4xl lg:text-[2.9rem]">
              Vérifiez l&apos;authenticité d&apos;une{" "}
              <span className="text-brand">convention</span> ou d&apos;une{" "}
              <span className="text-gold">attestation</span>
            </h1>
            <p className="mx-auto mt-4 max-w-xl text-pretty text-base leading-relaxed text-body">
              Saisissez le code de vérification imprimé sous le QR Code du document
              (ou scannez le QR Code directement). Le résultat officiel — parties
              signataires, signatures horodatées, statut — s&apos;affiche immédiatement.
            </p>

            <div className="mt-9">
              <VerifierForm />
            </div>

            {/* Aide */}
            <div className="mx-auto mt-10 grid max-w-2xl gap-4 sm:grid-cols-2">
              <div className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-5 text-left">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand/10 text-brand">
                  <IconQrcode size={19} />
                </span>
                <h2 className="mt-3 text-[13px] font-bold text-ink">Où trouver le code ?</h2>
                <p className="mt-1.5 text-[13px] leading-relaxed text-body">
                  Le code (ex. <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[13px] text-brand">cuvx9f2…</code>)
                  figure sous le QR Code présent sur chaque convention signée et chaque
                  attestation finale délivrée sur StageTrack.
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-5 text-left">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gold/15 text-gold-dark">
                  <IconShieldCheck size={19} />
                </span>
                <h2 className="mt-3 text-[13px] font-bold text-ink">Que contrôle la vérification ?</h2>
                <p className="mt-1.5 text-[13px] leading-relaxed text-body">
                  L&apos;existence du document, l&apos;identité du stagiaire, l&apos;entreprise
                  d&apos;accueil, l&apos;établissement et le circuit complet des signatures
                  horodatées — sans jamais exposer de données personnelles sensibles.
                </p>
              </div>
            </div>

            <div className="mt-10">
              <Link
                href="/"
                className="group inline-flex items-center gap-2 rounded-xl border-2 border-brand/20 bg-white px-5 py-2.5 text-[13px] font-semibold text-brand transition-all duration-200 hover:border-brand hover:bg-brand/5"
              >
                Retour à l&apos;accueil
                <IconArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" />
              </Link>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
