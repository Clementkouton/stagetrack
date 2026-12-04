/**
 * Landing Page StageTrack — Server Component 100 % dynamique.
 * ------------------------------------------------------------
 * Interroge PostgreSQL / Neon via Prisma à chaque requête
 * (force-dynamic) : KPIs réels, dernières offres publiées (complétées par
 * les opportunités externes agrégées), entreprises inscrites avec leurs
 * fiches publiques cliquables et universités partenaires.
 * La section « Origine Académique & Projet de Soutenance » (INSTI Lokossa /
 * UNSTIM) est rendue avant le Footer.
 */
import { getSessionUser } from "@/lib/session";
import { loadLandingData } from "@/lib/landing-data.server";
import { NavbarWithSession } from "@/components/landing/navbar-server";
import { Hero } from "@/components/landing/hero";
import { OffersSection } from "@/components/landing/offers-section";
import { SocialProof } from "@/components/landing/social-proof";
import { PartnersSection } from "@/components/landing/partners-section";
import { FeaturesBento } from "@/components/landing/features-bento";
import { HowItWorksStudent, HowItWorksCompany } from "@/components/landing/how-it-works";
import { AudienceTabs } from "@/components/landing/audience-tabs";
import { Testimonials, Faq } from "@/components/landing/testimonials-faq";
import { FinalCta } from "@/components/landing/final-cta";
import { AcademicMention } from "@/components/landing/academic-mention";
import { Footer } from "@/components/landing/footer";

export const dynamic = "force-dynamic";

export default async function Home() {
  const [data, sessionUser] = await Promise.all([loadLandingData(), getSessionUser()]);
  const studentAuthed = sessionUser?.role === "STUDENT";

  return (
    <div className="flex min-h-screen flex-col overflow-x-hidden bg-white">
      <NavbarWithSession />
      <main className="flex-1">
        <Hero stats={data.stats} />
        <OffersSection
          offers={data.offers}
          totalOffers={data.stats.offers}
          studentAuthed={studentAuthed}
          stats={data.stats}
        />
        <SocialProof stats={data.stats} />
        <PartnersSection companies={data.companies} universities={data.universities} />
        <FeaturesBento />
        <HowItWorksStudent />
        <HowItWorksCompany />
        <AudienceTabs />
        <Testimonials />
        <Faq />
        <FinalCta />
        <AcademicMention />
      </main>
      <Footer />
    </div>
  );
}
