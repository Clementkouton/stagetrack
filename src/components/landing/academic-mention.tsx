import {
  IconAward,
  IconBook2,
  IconCertificate,
  IconMapPin,
  IconSchool,
  IconUserStar,
} from "@tabler/icons-react";
import { Reveal } from "./shared";

/**
 * Section « Origine Académique & Projet de Soutenance » — mention officielle
 * du projet de fin d'études à l'origine de StageTrack, aux couleurs Vert
 * Sapin #0B3B70 et Or Académique #B8A02E. Rendue avant le Footer.
 */
export function AcademicMention() {
  return (
    <section id="origine-academique" className="scroll-mt-24 bg-slate-50 pb-20 pt-4 sm:pb-24">
      <div className="mx-auto w-full max-w-screen-2xl px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="relative overflow-hidden rounded-[2rem] border border-brand/15 bg-brand px-6 py-12 shadow-2xl shadow-brand/25 sm:px-10 lg:px-14">
            {/* Décor doré */}
            <div aria-hidden className="pointer-events-none absolute inset-0">
              <div className="absolute -right-24 -top-24 h-64 w-64 rounded-full border-[22px] border-gold/12" />
              <div className="absolute -bottom-24 -left-16 h-56 w-56 rounded-full border-[26px] border-gold/10" />
              <div
                className="absolute inset-0 opacity-20"
                style={{
                  backgroundImage:
                    "radial-gradient(circle at 1px 1px, rgba(184,160,46,0.4) 1px, transparent 0)",
                  backgroundSize: "28px 28px",
                  maskImage: "linear-gradient(to bottom, black 0%, transparent 75%)",
                  WebkitMaskImage: "linear-gradient(to bottom, black 0%, transparent 75%)",
                }}
              />
            </div>

            <div className="relative">
              {/* Badge titre */}
              <div className="flex flex-col items-center text-center">
                <span className="inline-flex items-center gap-2 rounded-full border border-gold/40 bg-gold/15 px-4 py-2 text-xs font-bold uppercase tracking-wide text-gold sm:text-[13px]">
                  <IconCertificate size={15} />
                  Projet de Soutenance de Licence — INSTI Lokossa (UNSTIM)
                </span>
                <h2 className="mt-5 text-balance text-2xl font-extrabold leading-tight text-white sm:text-3xl lg:text-[2.1rem]">
                  Origine Académique &amp;{" "}
                  <span className="text-gold">Projet de Soutenance</span>
                </h2>
              </div>

              <div className="mt-10 grid gap-5 lg:grid-cols-3">
                {/* Auteur */}
                <article className="rounded-2xl border border-white/10 bg-white/5 p-6 backdrop-blur-sm">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gold text-brand shadow-md shadow-gold/30">
                    <IconAward size={20} />
                  </span>
                  <h3 className="mt-4 text-xs font-bold uppercase tracking-wider text-gold">
                    Auteur &amp; Développeur
                  </h3>
                  <p className="mt-2 text-lg font-bold text-white">Clément Kouton</p>
                  <p className="mt-2 text-pretty text-[13.5px] leading-relaxed text-white/75">
                    Diplômé de la Licence en Informatique et Télécommunications, avec la
                    mention <strong className="font-semibold text-gold">Très Bien</strong>.
                    Conception, design et développement intégral de la plateforme StageTrack.
                  </p>
                </article>

                {/* Supervision */}
                <article className="rounded-2xl border border-white/10 bg-white/5 p-6 backdrop-blur-sm">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gold text-brand shadow-md shadow-gold/30">
                    <IconUserStar size={20} />
                  </span>
                  <h3 className="mt-4 text-xs font-bold uppercase tracking-wider text-gold">
                    Supervision Académique
                  </h3>
                  <p className="mt-2 text-lg font-bold text-white">M. Abel Konnon</p>
                  <p className="mt-2 text-pretty text-[13.5px] leading-relaxed text-white/75">
                    Enseignant-chercheur (Ph.D.) en systèmes d&apos;information et technologies
                    web à l&apos;Institut National Supérieur de Technologie Industrielle (INSTI)
                    de l&apos;UNSTIM, basé à Lokossa, Bénin.
                  </p>
                </article>

                {/* Vocation */}
                <article className="rounded-2xl border border-white/10 bg-white/5 p-6 backdrop-blur-sm">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gold text-brand shadow-md shadow-gold/30">
                    <IconBook2 size={20} />
                  </span>
                  <h3 className="mt-4 text-xs font-bold uppercase tracking-wider text-gold">
                    Vocation de la plateforme
                  </h3>
                  <p className="mt-2 text-pretty text-[13.5px] leading-relaxed text-white/80">
                    Moderniser et digitaliser la recherche de stage, le suivi tripartite
                    (étudiant · entreprise · université) et la soutenance des mémoires au
                    Bénin et en Afrique de l&apos;Ouest — un circuit unique, vérifiable par
                    QR Code.
                  </p>
                </article>
              </div>

              {/* Pied : institution */}
              <div className="mt-8 flex flex-col items-center justify-center gap-2 rounded-2xl border border-gold/25 bg-white/5 px-5 py-4 text-center sm:flex-row sm:gap-3">
                <IconSchool size={18} className="shrink-0 text-gold" />
                <p className="text-[13px] font-medium leading-relaxed text-white/80">
                  Institut National Supérieur de Technologie Industrielle (INSTI) —{" "}
                  <span className="font-bold text-gold">Université Nationale des Sciences,
                  Technologies, Ingénierie et Mathématiques (UNSTIM)</span>, Lokossa, Bénin
                </p>
                <IconMapPin size={15} className="shrink-0 text-gold" />
              </div>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
