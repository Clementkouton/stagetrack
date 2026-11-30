/**
 * Backfill des codes de vérification QR (Convention & Attestation).
 * ---------------------------------------------------------------------------
 * Corrige les lignes historiques dont `verificationCode` est NULL en base
 * (données antérieures à l'introduction du champ). À exécuter UNE FOIS après
 * `npm run db:push` :
 *
 *   npx tsx scripts/backfill-verification-codes.ts
 *
 * Les PDF régénèrent aussi les codes manquants à la volée (auto-réparation
 * dans src/lib/verification.ts) — ce script accélère simplement la correction.
 */
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

async function backfillConventions(): Promise<number> {
  const rows = await db.convention.findMany({
    where: { verificationCode: null },
    select: { id: true },
  });
  for (const row of rows) {
    await db.convention.update({
      where: { id: row.id },
      data: { verificationCode: randomUUID() },
    });
  }
  return rows.length;
}

async function backfillAttestations(): Promise<number> {
  const rows = await db.attestation.findMany({
    where: { verificationCode: null },
    select: { id: true },
  });
  for (const row of rows) {
    await db.attestation.update({
      where: { id: row.id },
      data: { verificationCode: randomUUID() },
    });
  }
  return rows.length;
}

async function main(): Promise<void> {
  const conventions = await backfillConventions();
  const attestations = await backfillAttestations();
  console.log(
    `Backfill terminé : ${conventions} convention(s) et ${attestations} attestation(s) ont reçu un code de vérification.`,
  );
}

main()
  .catch((error: unknown) => {
    console.error("Backfill échoué :", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
