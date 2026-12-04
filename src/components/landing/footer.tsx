"use client";

/**
 * Footer public StageTrack — client component pour l'indicateur de lien actif
 * (usePathname) : le lien de la page courante (/, /offres, /partenaires,
 * /a-propos, /contact, /verifier) est mis en avant (gras Vert Sapin + pastille
 * dorée) avec aria-current="page". Signature académique officielle :
 * Clément Kouton & Dr. Abel Konnon — INSTI Lokossa (UNSTIM).
 */
import {
  IconBrandFacebook,
  IconBrandInstagram,
  IconBrandLinkedin,
  IconBrandX,
  IconBrandYoutube,
  IconCertificate,
  IconMail,
  IconMapPin,
  IconPhone,
  IconQrcode,
} from "@tabler/icons-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV_LINKS } from "@/lib/stagetrack-data";
import { cn } from "@/lib/utils";

/** Pages légales regroupées sur /mentions-legales (ancres internes). */
const LEGAL_LINKS = [
  { label: "Mentions légales", hash: "#mentions" },
  { label: "Politique de confidentialité", hash: "#confidentialite" },
  { label: "Conditions générales d'utilisation", hash: "#cgu" },
  { label: "Gestion des cookies", hash: "#cookies" },
];

/** Réseaux sociaux — liens sortants vers les plateformes officielles. */
const SOCIALS = [
  { icon: IconBrandLinkedin, label: "LinkedIn", href: "https://www.linkedin.com" },
  { icon: IconBrandFacebook, label: "Facebook", href: "https://www.facebook.com" },
  { icon: IconBrandInstagram, label: "Instagram", href: "https://www.instagram.com" },
  { icon: IconBrandX, label: "X (Twitter)", href: "https://x.com" },
  { icon: IconBrandYoutube, label: "YouTube", href: "https://www.youtube.com" },
];

/** Lien actif : égalité stricte pour « / », préfixe exact sinon. */
function isActiveLink(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function Footer() {
  const pathname = usePathname();

  return (
    <footer className="mt-auto border-t border-slate-200/80 bg-slate-50">
      <div className="mx-auto w-full max-w-[1600px] px-4 pb-8 pt-14 sm:px-6 lg:px-8">
        {/* Bandeau académique officiel */}
        <div className="mb-12 rounded-2xl border border-brand/15 bg-brand px-6 py-5 shadow-lg shadow-brand/15">
          <div className="flex flex-col items-center gap-3 text-center sm:flex-row sm:justify-center sm:gap-4 sm:text-left">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gold text-white shadow-md shadow-gold/30">
              <IconCertificate size={22} />
            </span>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-gold">
                Projet de Soutenance de Licence — INSTI Lokossa (UNSTIM)
              </p>
              <p className="mt-1 text-pretty text-[13px] leading-relaxed text-white/80">
                Développé par <strong className="font-semibold text-white">Clément Kouton</strong>{" "}
                (Licence Informatique &amp; Télécommunications, mention Très Bien), sous la
                direction de{" "}
                <strong className="font-semibold text-white">M. Abel Konnon</strong>,
                Enseignant-chercheur (Ph.D.) en systèmes d&apos;information et technologies web,
                INSTI — UNSTIM, Lokossa, Bénin.
              </p>
            </div>
          </div>
        </div>

        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-4 lg:gap-8">
          {/* Colonne 1 : logo + description + réseaux sociaux */}
          <div className="space-y-5">
            <Link href="/" aria-label="StageTrack — Accueil">
              <img src="/logo-full.png" alt="StageTrack" className="h-11 w-auto shrink-0 object-contain" />
            </Link>
            <p className="text-pretty text-[13px] leading-relaxed text-body">
              La plateforme 100 % gratuite qui connecte étudiants, entreprises
              recruteuses et écoles pour rechercher, suivre et gérer chaque stage,
              de la candidature à l&apos;attestation finale.
            </p>
            <div className="flex gap-2.5">
              {SOCIALS.map((social) => (
                <a
                  key={social.label}
                  href={social.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`StageTrack sur ${social.label}`}
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200/80 bg-white text-slate-700 transition-all duration-200 hover:-translate-y-0.5 hover:border-brand/30 hover:bg-brand hover:text-white"
                >
                  <social.icon size={16} />
                </a>
              ))}
            </div>
          </div>

          {/* Colonne 2 : liens rapides (avec état actif) */}
          <nav aria-label="Liens rapides" className="space-y-5">
            <h3 className="text-[13px] font-bold uppercase tracking-wider text-ink">
              Liens rapides
            </h3>
            <ul className="space-y-2.5">
              {NAV_LINKS.map((link) => {
                const active = isActiveLink(pathname, link.href);
                return (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "inline-flex items-center gap-2 text-[13px] transition-colors",
                        active
                          ? "font-bold text-brand"
                          : "text-body hover:text-brand",
                      )}
                    >
                      {active && <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-gold" />}
                      {link.label}
                    </Link>
                  </li>
                );
              })}
              <li>
                <Link
                  href="/verifier"
                  aria-current={isActiveLink(pathname, "/verifier") ? "page" : undefined}
                  className={cn(
                    "inline-flex items-center gap-1.5 text-[13px] font-semibold transition-colors",
                    isActiveLink(pathname, "/verifier")
                      ? "text-brand"
                      : "text-brand/90 hover:text-brand-dark",
                  )}
                >
                  <IconQrcode size={15} />
                  Vérifier une attestation / convention
                </Link>
              </li>
            </ul>
          </nav>

          {/* Colonne 3 : mentions légales */}
          <nav aria-label="Mentions légales" className="space-y-5">
            <h3 className="text-[13px] font-bold uppercase tracking-wider text-ink">
              Mentions légales
            </h3>
            <ul className="space-y-2.5">
              {LEGAL_LINKS.map((link) => (
                <li key={link.hash}>
                  <Link
                    href={`/mentions-legales${link.hash}`}
                    className="text-[13px] text-body transition-colors hover:text-brand"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          {/* Colonne 4 : contact */}
          <div className="space-y-5">
            <h3 className="text-[13px] font-bold uppercase tracking-wider text-ink">Contact</h3>
            <ul className="space-y-3.5 text-[13px] text-body">
              <li className="flex items-start gap-2.5">
                <IconMail size={16} className="mt-0.5 shrink-0 text-brand" />
                <a href="mailto:stagetrack.insti@gmail.com" className="transition-colors hover:text-brand">
                  stagetrack.insti@gmail.com
                </a>
              </li>
              <li className="flex items-start gap-2.5">
                <IconPhone size={16} className="mt-0.5 shrink-0 text-brand" />
                <a href="tel:+2290197000000" className="transition-colors hover:text-brand">
                  +229 01 69 40 51 98
                </a>
              </li>
              <li className="flex items-start gap-2.5">
                <IconMapPin size={16} className="mt-0.5 shrink-0 text-brand" />
                <span>Lokossa / Cotonou, République du Bénin</span>
              </li>
            </ul>
            <Link
              href="/contact"
              className="inline-flex items-center gap-2 rounded-xl border border-gold/30 bg-gold/10 px-3.5 py-2 text-xs font-semibold text-gold-dark transition-colors hover:bg-gold/20"
            >
              Une question ? Écrivez-nous
            </Link>
          </div>
        </div>

        {/* Barre inférieure */}
        <div className="mt-12 flex flex-col items-center justify-between gap-3 border-t border-slate-200/80 pt-6 sm:flex-row">
          <p className="text-xs text-slate-400">
            © {new Date().getFullYear()} StageTrack. Tous droits réservés.
          </p>
          <p className="text-center text-xs text-slate-400 sm:text-right">
            Conçu et développé par <strong className="font-semibold text-brand">Clément Kouton</strong>{" "}
            &amp; <strong className="font-semibold text-brand">Dr. Abel Konnon</strong> — INSTI
            Lokossa (UNSTIM)
          </p>
        </div>
      </div>
    </footer>
  );
}
