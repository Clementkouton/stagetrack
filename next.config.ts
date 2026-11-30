import type { NextConfig } from "next";

/**
 * Configuration Next.js StageTrack.
 * - Sortie standalone (déploiement Docker / Vercel).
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
  /* config options here */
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
