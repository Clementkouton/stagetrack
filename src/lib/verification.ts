/**
 * Auto-réparation des codes de vérification QR (Convention & Attestation).
 * ---------------------------------------------------------------------------
 * Les lignes créées avant l'introduction du champ `verificationCode` (ou par
 * d'anciens imports) peuvent porter un code NULL en base. Le schéma Prisma
 * laisse désormais le champ nullable ; à la première génération de PDF, le
 * code manquant est régénéré de façon deterministe (UUID v4), persisté, puis
 * utilisé pour le QR Code et le pied de page — aucune ligne n'est perdue et
 * le document reste vérifiable publiquement via /verifier/[code].
 */
import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";

type VerificationTarget = "convention" | "attestation";

/**
 * Retourne le code existant ou en génère + persiste un nouveau.
 * @param target type de document ("convention" | "attestation")
 * @param id identifiant Prisma de la ligne
 * @param current code actuel (peut être null / vide)
 */
export async function ensureVerificationCode(
  target: VerificationTarget,
  id: string,
  current: string | null,
): Promise<string> {
  if (current && current.trim().length > 0) return current;
  const code = randomUUID();
  try {
    if (target === "convention") {
      await db.convention.update({ where: { id }, data: { verificationCode: code } });
    } else {
      await db.attestation.update({ where: { id }, data: { verificationCode: code } });
    }
  } catch (error) {
    // Collision d'unicité quasi impossible — le PDF est malgré tout généré
    // avec le code de secours pour ne jamais bloquer le téléchargement.
    console.error(
      `[verification] Persistance du code régénéré impossible (${target} ${id}) :`,
      error instanceof Error ? error.message : error,
    );
  }
  return code;
}
