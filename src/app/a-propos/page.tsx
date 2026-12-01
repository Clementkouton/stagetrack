/**
 * Page publique /a-propos — mission, fonctionnement et origine académique.
 * -------------------------------------------------------------------------
 * - Mission : digitaliser et sécuriser la gestion des stages au Bénin et en
 *   Afrique de l'Ouest (Étudiants · Entreprises · Universités) ;
 * - Fonctionnement tripartite et infalsifiabilité des conventions /
 *   attestations par QR Code (/verifier/[code]) ;
 * - Origine académique officielle : Clément Kouton sous la supervision de
 *   M. Abel Konnon (INSTI Lokossa — UNSTIM, Bénin).
 */
import type { Metadata } from "next";
import {
  IconBuildingSkyscraper,
  IconCertificate,
  IconEyeCheck,
  IconQrcode,
  IconSchool,
  IconSignature,
  IconTarget,
  IconUsers,
} from "@tabler/icons-react";
import Link from "next/link";
import { NavbarWithSession } from "@/components/landing/navbar-server";
import { Footer } from "@/components/landing/footer";
import { AcademicMention } from "@/components/landing/academic-mention";
import { SectionBadge, SectionHeading } from "@/components/landing/shared";
import { Reveal } from "@/components/landing/shared";

export const metadata: Metadata = {
  title: "À propos — La mission StageTrack | StageTrack",
  description:
    "StageTrack digitalise et sécurise la gestion des stages au Bénin et en Afrique de l'Ouest : étudiants, entreprises et universités réunis sur une plateforme unique, avec des conventions et attestations vérifiables par QR Code. Projet académique INSTI Lokossa (UNSTIM).",
};

/** Les trois piliers de la mission. */
const PILLARS = [
  {
    icon: IconUsers,
    title: "Pour les Étudiants",
    text: "Trouver un stage vérifié, candidater en un clic, suivre chaque étape — de l'entretien à l'attestation finale — et constituer un historique professionnel valorisable.",
  },
  {
    icon: IconBuildingSkyscraper,
    title: "Pour les Entreprises",
    text: "Publier des offres, trier les candidatures avec l'aide de l'IA, générer les conventions, suivre les stagiaires en poste (tâches, présences, évaluations) sans aucune paperasse.",
  },
  {
    icon: IconSchool,
    title: "Pour les Universités",
    text: "Valider les conventions, suivre les cohortes en temps réel, encadrer les mémoires et sécuriser l'authenticité de chaque document délivré à leurs étudiants.",
  },
];

/** Les étapes du circuit tripartite signé et vérifiable. */
const CIRCUIT = [
  {
    icon: IconSignature,
    title: "1 · Une convention unique et signée",
    text: "Chaque stage part d'une convention officielle générée par la plateforme et signée électroniquement par les trois parties : l'étudiant, l'entreprise et l'établissement.",
  },
  {
    icon: IconEyeCheck,
    title: "2 · Un suivi partagé en temps réel",
    text: "Tâches hebdomadaires, feuilles de présence, journal de stage, évaluations et messagerie tripartite : chacun voit la même vérité, au même moment, depuis son espace.",
  },
  {
    icon: IconQrcode,
    title: "3 · Des documents infalsifiables",
    text: "Conventions et attestations portent un QR Code unique qui renvoie vers la page publique de vérification : quiconque scanne le document en confirme l'origine et l'authenticité.",
  },
];

export default function AProposPage() {
  return (
    <div className="flex min-h-screen flex-col bg-white">
      <NavbarWithSession />
      <main className="flex-1 pb-20 pt-28 lg:pt-32">
        <div className="mx-auto w-full max-w-[1600px] px-4 sm:px-6 lg:px-8">
          <SectionHeading
            badge={
              <SectionBadge icon={<IconTarget size={14} />}>Notre mission</SectionBadge>
            }
            title={
              <>
                Digitaliser et sécuriser la gestion des stages,{" "}
                <span className="text-brand">au Bénin et en Afrique de l&apos;Ouest</span>
              </>
            }
            subtitle="StageTrack réunit sur une seule plateforme les trois acteurs du stage — étudiants, entreprises et universités — pour remplacer les échanges de papiers, les relances par WhatsApp et les documents difficiles à vérifier par un circuit numérique unique, traçable et 100 % gratuit."
          />

          {/* Les trois publics */}
          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {PILLARS.map((pillar) => (
              <Reveal key={pillar.title}>
                <article className="h-full rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-brand/25 hover:shadow-[0_16px_40px_-16px_rgba(11,57,60,0.25)]">
                  <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand text-white shadow-md shadow-brand/25">
                    <pillar.icon size={22} />
                  </span>
                  <h2 className="mt-4 text-base font-bold text-ink">{pillar.title}</h2>
                  <p className="mt-2 text-pretty text-[14px] leading-relaxed text-body">
                    {pillar.text}
                  </p>
                </article>
              </Reveal>
            ))}
          </div>

          {/* Fonctionnement tripartite + infalsifiabilité */}
          <section className="mt-16" aria-labelledby="fonctionnement-titre">
            <div className="mx-auto max-w-3xl text-center">
              <h2 id="fonctionnement-titre" className="text-xl font-extrabold text-ink sm:text-2xl">
                Un circuit <span className="text-brand">tripartite</span>, des documents{" "}
                <span className="text-gold-dark">infalsifiables</span>
              </h2>
              <p className="mt-3 text-pretty text-[15px] leading-relaxed text-body">
                Le stage réussit quand les trois acteurs avancent ensemble. StageTrack encadre
                donc chaque étape d&apos;un circuit unique — puis scelle chaque document d&apos;un
                QR Code de vérification publique.
              </p>
            </div>
            <div className="mt-8 grid gap-5 md:grid-cols-3">
              {CIRCUIT.map((step) => (
                <Reveal key={step.title}>
                  <article className="h-full rounded-2xl border border-brand/15 bg-gradient-to-b from-brand-50 to-white p-6">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gold text-white shadow-md shadow-gold/30">
                      <step.icon size={20} />
                    </span>
                    <h3 className="mt-4 text-[15px] font-bold text-ink">{step.title}</h3>
                    <p className="mt-2 text-pretty text-[13.5px] leading-relaxed text-body">
                      {step.text}
                    </p>
                  </article>
                </Reveal>
              ))}
            </div>
            <div className="mt-6 flex justify-center">
              <Link
                href="/verifier"
                className="group inline-flex items-center gap-2 rounded-xl border-2 border-brand/20 bg-white px-6 py-3 text-[13px] font-semibold text-brand transition-all duration-200 hover:border-brand hover:bg-brand/5"
              >
                <IconQrcode size={17} />
                Vérifier l&apos;authenticité d&apos;un document
                <IconCertificate
                  size={15}
                  className="text-gold transition-transform duration-200 group-hover:scale-110"
                />
              </Link>
            </div>
          </section>
        </div>

        {/* Origine académique officielle */}
        <div className="mt-16">
          <AcademicMention />
        </div>
      </main>
      <Footer />
    </div>
  );
}
