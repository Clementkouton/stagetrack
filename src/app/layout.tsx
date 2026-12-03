import type { Metadata } from "next";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import { GlobalBanner } from "@/components/system/global-banner";
import { getSystemConfig } from "@/lib/system-config";
import type { Viewport } from "next";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  metadataBase: new URL("https://stagetrack.bj"),
  title: "StageTrack — La plateforme 100 % gratuite pour rechercher et gérer vos stages",
  description:
    "StageTrack connecte étudiants, entreprises recruteuses et écoles : trouvez un stage vérifié, publiez vos offres, suivez vos candidatures en temps réel et pilotez vos stagiaires en poste. 100 % gratuit, sans frais cachés.",
  manifest: "/manifest.json",
  applicationName: "StageTrack",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "StageTrack",
  },
  keywords: [
    "StageTrack",
    "stage",
    "stages Bénin",
    "offres de stage",
    "candidature stage",
    "convention de stage",
    "étudiants",
    "entreprises",
    "écoles",
    "gratuit",
  ],
  authors: [{ name: "StageTrack" }],
  icons: {
    icon: "/logo-icon.png",
    apple: "/logo-icon.png",
  },
  openGraph: {
    title: "StageTrack — La plateforme 100 % gratuite pour les stages",
    description:
      "De la recherche de stage jusqu'au suivi en entreprise, tout est centralisé. Gratuit pour les étudiants, les entreprises et les écoles.",
    url: "https://stagetrack.bj",
    siteName: "StageTrack",
    images: [{ url: "/logo-full.png", width: 1200, height: 630 }],
    locale: "fr_FR",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "StageTrack — La plateforme 100 % gratuite pour les stages",
    description:
      "De la recherche de stage jusqu'au suivi en entreprise, tout est centralisé.",
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Bannière institutionnelle pilotée en temps réel depuis la console admin
  // stagetrack-admin (lecture dynamique : jamais figée au build).
  const systemConfig = await getSystemConfig();
  const bannerText =
    systemConfig.globalBannerActive && systemConfig.globalBannerText
      ? systemConfig.globalBannerText
      : null;

  return (
    <html lang="fr" className="h-full scroll-smooth antialiased" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        {/* Police de marque chargée en CDN : si le réseau est indisponible,
            la pile système définie dans --font-jakarta prend le relais. */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@300;400;500;600;700;800&display=swap"/>
        {/* PWA — thème Vert Sapin StageTrack */}
        <meta name="theme-color" content="#0B3B70" />
        <meta name="mobile-web-app-capable" content="yes" />
      </head>
      <body className="min-h-full bg-white font-sans text-ink antialiased">
        {bannerText && <GlobalBanner text={bannerText} />}
        {children}
        <Toaster />
      </body>
    </html>
  );
}
