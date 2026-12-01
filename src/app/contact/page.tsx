/**
 * Page publique /contact — coordonnées officielles + formulaire opérationnel.
 * -----------------------------------------------------------------------------
 * Le formulaire (Nom complet, E-mail, Profil, Sujet, Message) déclenche une
 * Server Action qui envoie réellement un e-mail via nodemailer (Gmail SMTP,
 * boîte GMAIL_USER) et affiche une confirmation visuelle immédiate.
 */
import type { Metadata } from "next";
import {
  IconClockHour4,
  IconMail,
  IconMapPin,
  IconPhone,
  IconQrcode,
} from "@tabler/icons-react";
import Link from "next/link";
import { NavbarWithSession } from "@/components/landing/navbar-server";
import { Footer } from "@/components/landing/footer";
import { SectionBadge, SectionHeading } from "@/components/landing/shared";
import { ContactForm } from "@/components/contact/contact-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Contact — Équipe StageTrack | StageTrack",
  description:
    "Contactez l'équipe StageTrack : Lokossa / Cotonou (Bénin), support par e-mail avec réponse sous 48 h ouvrées. Étudiants, entreprises et universités, nous sommes à votre écoute.",
};

const COORDINATES = [
  {
    icon: IconMapPin,
    label: "Adresses",
    value: "INSTI Lokossa / Cotonou — République du Bénin",
    detail: "Bureaux de soutien opérationnel dans les deux villes.",
  },
  {
    icon: IconMail,
    label: "E-mail support",
    value: "stagetrack.insti@gmail.com",
    detail: "Réponse sous 48 h ouvrées, du lundi au vendredi.",
    href: "mailto:stagetrack.insti@gmail.com",
  },
  {
    icon: IconPhone,
    label: "Téléphone / WhatsApp",
    value: "+229 01 69 40 51 98",
    detail: "Support en français, appel ou message écrit.",
    href: "tel:+2290197000000",
  },
  {
    icon: IconClockHour4,
    label: "Horaires du support",
    value: "Lundi – Vendredi · 8 h 30 – 17 h 30 (GMT+1)",
    detail: "Les demandes hors horaires sont traitées le jour ouvré suivant.",
  },
];

export default function ContactPage() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <NavbarWithSession />
      <main className="flex-1 pb-20 pt-28 lg:pt-32">
        <div className="mx-auto w-full max-w-screen-2xl px-4 sm:px-6 lg:px-8">
          <SectionHeading
            badge={<SectionBadge icon={<IconMail size={14} />}>Nous écrire</SectionBadge>}
            title={
              <>
                Une question ? <span className="text-brand">Contactez-nous</span>
              </>
            }
            subtitle="Étudiant, entreprise ou université : l'équipe StageTrack vous répond personnellement. Utilisez le formulaire ci-dessous ou nos coordonnées directes."
          />

          <div className="mt-10 grid gap-8 lg:grid-cols-[380px_1fr]">
            {/* Coordonnées officielles */}
            <div className="space-y-4">
              {COORDINATES.map((item) => {
                const content = (
                  <article
                    className={item.href ? "" : "cursor-default"}
                    key={item.label}
                  >
                    <div className="flex h-full items-start gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition-all duration-200 hover:border-brand/25 hover:shadow-md">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand text-white shadow-md shadow-brand/20">
                        <item.icon size={20} />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                          {item.label}
                        </p>
                        <p className="mt-0.5 break-words text-[14.5px] font-bold text-ink">
                          {item.value}
                        </p>
                        <p className="mt-1 text-[12.5px] leading-relaxed text-body">
                          {item.detail}
                        </p>
                      </div>
                    </div>
                  </article>
                );
                return item.href ? (
                  <Link key={item.label} href={item.href} className="block">
                    {content}
                  </Link>
                ) : (
                  content
                );
              })}

              {/* Encadré vérification */}
              <Link
                href="/verifier"
                className="flex items-start gap-4 rounded-2xl border border-gold/30 bg-gold/10 p-5 transition-colors hover:bg-gold/20"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gold text-brand shadow-md shadow-gold/30">
                  <IconQrcode size={20} />
                </span>
                <div>
                  <p className="text-[14.5px] font-bold text-ink">
                    Vérifier une convention ou une attestation
                  </p>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-body">
                    Scannez le QR Code du document ou saisissez son code sur la page
                    publique de vérification — réponse immédiate, sans compte.
                  </p>
                </div>
              </Link>
            </div>

            {/* Formulaire opérationnel */}
            <ContactForm />
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
