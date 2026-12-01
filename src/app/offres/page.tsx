/**
 * Page publique /offres — catalogue intégral des offres de stage.
 * -----------------------------------------------------------------
 * Ouverte à tous (visiteurs comme utilisateurs connectés) : offres locales
 * publiées sur Neon + opportunités externes agrégées (badge « Offre externe »).
 * Recherche et filtres complets côté client, actions Postuler / Détails.
 */
import type { Metadata } from "next";
import { IconBriefcase } from "@tabler/icons-react";
import { getSessionUser } from "@/lib/session";
import { loadAllPublicOffers } from "@/lib/landing-data.server";
import { NavbarWithSession } from "@/components/landing/navbar-server";
import { Footer } from "@/components/landing/footer";
import { SectionBadge, SectionHeading } from "@/components/landing/shared";
import { OffersCatalog } from "@/components/offers/offers-catalog";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Offres de stage au Bénin — Catalogue complet | StageTrack",
  description:
    "Toutes les offres de stage vérifiées des entreprises partenaires StageTrack, et les meilleures opportunités externes. Filtrez par ville, secteur, durée et gratification, puis postulez gratuitement.",
};

export default async function OffresPage() {
  const [data, sessionUser] = await Promise.all([loadAllPublicOffers(), getSessionUser()]);
  const studentAuthed = sessionUser?.role === "STUDENT";

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <NavbarWithSession />
      <main className="flex-1 pb-20 pt-28 lg:pt-32">
        <div className="mx-auto w-full max-w-[1600px] px-4 sm:px-6 lg:px-8">
          <SectionHeading
            badge={
              <SectionBadge icon={<IconBriefcase size={14} />}>
                Catalogue complet — accès libre
              </SectionBadge>
            }
            title={
              <>
                Toutes les <span className="text-brand">offres de stage</span> vérifiées
              </>
            }
            subtitle="Offres des entreprises partenaires StageTrack et opportunités externes soigneusement agrégées. La connexion n'est requise qu'au moment de postuler."
          />

          {data.degraded && (
            <p className="mx-auto mt-6 max-w-2xl rounded-xl border border-gold/40 bg-gold/10 px-4 py-3 text-center text-[13px] font-semibold text-gold-dark">
              La base de données est momentanément indisponible : seules les opportunités
              externes peuvent être affichées. Revenez dans quelques instants.
            </p>
          )}

          <div className="mt-10">
            <OffersCatalog offers={data.offers} studentAuthed={studentAuthed} />
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
