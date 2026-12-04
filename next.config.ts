import type { NextConfig } from "next";

/**
 * Configuration Next.js StageTrack.
 * - Sortie standalone (déploiement Docker / Vercel).
 * - Server Actions : plafond du corps de requête relevé à 12 Mo — nécessaire
 *   car après un téléversement réussi via /api/upload (repli base64), la
 *   data URL (logo / photo) est enregistrée via une Server Action
 *   (ex. updateUniversitySettings). Le défaut de 1 Mo provoquait un échec
 *   silencieux de l'enregistrement. NB : cette limite ne concerne QUE les
 *   Server Actions ; les Route Handlers /api/* (dont /api/upload) ne sont
 *   pas soumis à bodySizeLimit.
 * - En-têtes HTTP de sécurité sur TOUTES les routes /(.*):
 *   X-Frame-Options: DENY (clickjacking), X-Content-Type-Options: nosniff
 *   (MIME-sniffing), Referrer-Policy, Permissions-Policy (caméra, micro,
 *   géolocalisation désactivées) et HSTS 2 ans (includeSubDomains + preload).
 */
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
];

const nextConfig: NextConfig = {
  output: "standalone",
  /* Server Actions : 12 Mo pour absorber une data URL base64 (~1,35 × le
     fichier source) issue du repli de /api/upload sans token Blob. */
  experimental: {
    serverActions: { bodySizeLimit: "12mb" },
  },
  typescript: {
    // Le build échoue sur la moindre erreur TypeScript (contrôle qualité strict).
    ignoreBuildErrors: false,
  },
  reactStrictMode: false,
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
