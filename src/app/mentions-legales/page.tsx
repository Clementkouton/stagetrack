/**
 * Page publique /mentions-legales — mentions légales, confidentialité,
 * CGU et cookies de la plateforme StageTrack. Liens du Footer.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { NavbarWithSession } from "@/components/landing/navbar-server";
import { Footer } from "@/components/landing/footer";
import {
  IconArrowLeft,
  IconCookie,
  IconFileText,
  IconShieldLock,
} from "@tabler/icons-react";

export const metadata: Metadata = {
  title: "Mentions légales — StageTrack",
  description:
    "Mentions légales, politique de confidentialité, conditions générales d'utilisation et gestion des cookies de la plateforme StageTrack.",
};

function Section({
  id,
  icon: Icon,
  title,
  children,
}: {
  id: string;
  icon: React.ElementType;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-28 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm sm:p-8">
      <h2 className="flex items-center gap-2.5 text-lg font-bold text-ink">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand/10 text-brand">
          <Icon size={18} />
        </span>
        {title}
      </h2>
      <div className="mt-4 space-y-3 text-[14px] leading-relaxed text-body">{children}</div>
    </section>
  );
}

export default function MentionsLegalesPage() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <NavbarWithSession />
      <main className="flex-1 pb-16 pt-28 sm:pt-32">
        <div className="mx-auto w-full max-w-3xl px-4 sm:px-6 lg:px-8">
          <Link
            href="/"
            className="group inline-flex items-center gap-2 text-[13px] font-semibold text-brand transition-colors hover:text-brand-dark"
          >
            <IconArrowLeft size={16} className="transition-transform group-hover:-translate-x-0.5" />
            Retour à l&apos;accueil
          </Link>
          <h1 className="mt-4 text-balance text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
            Mentions légales &amp; politiques
          </h1>
          <p className="mt-3 text-pretty text-[15px] leading-relaxed text-body">
            StageTrack — plateforme béninoise de gestion des stages (recherche, suivi
            tripartite et soutenance), éditée dans le cadre d&apos;un projet de
            soutenance de Licence à l&apos;INSTI Lokossa (UNSTIM).
          </p>

          <div className="mt-8 space-y-5">
            <Section id="mentions" icon={IconFileText} title="1. Mentions légales">
              <p>
                <strong>Éditeur :</strong> StageTrack — projet académique de fin
                d&apos;études. Auteur &amp; développeur : Clément Kouton, diplômé de la
                Licence en Informatique et Télécommunications (mention Très Bien).
              </p>
              <p>
                <strong>Supervision académique :</strong> M. Abel Konnon,
                Enseignant-chercheur (Ph.D.) en systèmes d&apos;information et technologies
                web, Institut National Supérieur de Technologie Industrielle (INSTI) —
                UNSTIM, Lokossa, République du Bénin.
              </p>
              <p>
                <strong>Contact :</strong>{" "}
                <a href="mailto:stagetrack.insti@gmail.com" className="font-semibold text-brand hover:underline">
                  stagetrack.insti@gmail.com
                </a>{" "}
                — Cotonou, République du Bénin.
              </p>
              <p>
                <strong>Hébergement :</strong> infrastructure cloud (Vercel — application
                ; Neon — base de données PostgreSQL ; Vercel Blob — documents).
              </p>
            </Section>

            <Section id="confidentialite" icon={IconShieldLock} title="2. Politique de confidentialité">
              <p>
                StageTrack collecte uniquement les données nécessaires au suivi des
                stages : identité, email, numéro matricule, établissement et entreprise
                de rattachement, documents de stage (CV, conventions, mémoires,
                attestations) et journaux de suivi.
              </p>
              <p>
                Ces données sont utilisées exclusivement pour le fonctionnement de la
                plateforme (circuit des signatures, notifications e-mail, vérification
                par QR Code, PV de jury) et ne sont jamais cédées à des tiers à des fins
                commerciales.
              </p>
              <p>
                Chaque utilisateur peut demander la rectification ou la suppression de
                son compte et de ses documents depuis son espace personnel ou par email
                à stagetrack.insti@gmail.com.
              </p>
            </Section>

            <Section id="cgu" icon={IconFileText} title="3. Conditions générales d'utilisation">
              <p>
                Le service est <strong>100 % gratuit</strong> pour les étudiants, les
                entreprises et les établissements : aucune carte bancaire, aucun frais
                caché, aucun engagement.
              </p>
              <p>
                L&apos;utilisateur s&apos;engage à fournir des informations exactes, à ne pas
                déposer de contenus illicites et à respecter la vocation pédagogique de
                la plateforme. Les documents officiels (conventions, attestations) sont
                générés par StageTrack et vérifiables publiquement par QR Code.
              </p>
              <p>
                StageTrack est un outil d&apos;accompagnement : la valeur juridique des
                conventions et attestations reste soumise aux règles des établissements
                et à la législation béninoise en vigueur.
              </p>
            </Section>

            <Section id="cookies" icon={IconCookie} title="4. Gestion des cookies">
              <p>
                StageTrack utilise un unique cookie strictement nécessaire :{" "}
                <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[12.5px] text-brand">
                  stagetrack_session
                </code>{" "}
                (authentification, httpOnly). Aucun cookie publicitaire ni traceur
                tiers n&apos;est déposé.
              </p>
              <p>
                Vous pouvez supprimer ce cookie à tout moment via les réglages de votre
                navigateur ; la déconnexion est alors immédiate.
              </p>
            </Section>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
