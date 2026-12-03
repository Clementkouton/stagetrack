/**
 * Vérification des comptes de démonstration — diagnostic « Connexion impossible ».
 * =============================================================================
 * Liste, pour la base pointée par DATABASE_URL, les comptes de démonstration
 * réellement présents (jeu canonique + jeu massif v3), leurs matricules
 * étudiants, les domaines e-mail rencontrés et l'état des comptes sondés
 * (suspendu / corbeille / onboarding).
 *
 * Utilisation :
 *   npx tsx scripts/check-demo-accounts.ts
 *     → utilise le .env du répertoire courant ;
 *
 *   DATABASE_URL="postgresql://…-pooler…neon.tech/stagetrackdb?sslmode=require" \
 *     npx tsx scripts/check-demo-accounts.ts
 *     → interroge la base de PRODUCTION (copiez la chaîne depuis Vercel
 *       → Settings → Environment Variables → DATABASE_URL).
 *
 * Le script n'affiche JAMAIS d'identifiants de connexion : seul l'hôte et le
 * nom de la base sont imprimés, le mot de passe est masqué.
 */
import { PrismaClient } from "@prisma/client";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

/* Chargement manuel de .env (identique aux autres seeds). */
for (const p of [join(process.cwd(), ".env"), join(process.cwd(), "prisma", ".env")]) {
  if (existsSync(p)) {
    for (const line of readFileSync(p, "utf8").split("\n")) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?([^"\r\n]*)"?/);
      if (m) process.env[m[1]] = m[2];
    }
    break;
  }
}

function describeTarget(url: string): string {
  try {
    const u = new URL(url);
    return `${u.hostname}/${u.pathname.replace(/^\//, "")}`;
  } catch {
    return "(chaîne illisible)";
  }
}

interface UserFlags {
  email: string;
  fullName: string;
  role: string;
  isSuspended: boolean;
  deletedAt: Date | null;
  profileCompleted: boolean;
}

interface ProfileFlags {
  matricule: string;
  isPro: boolean;
}

const EMAIL_PROBES: Array<{ family: string; email: string }> = [
  { family: "Canonique (auto-seed établissement)", email: "stages@insti-lokossa.bj" },
  { family: "Canonique (auto-seed établissement)", email: "chef.gei@insti-lokossa.bj" },
  { family: "Canonique (auto-seed établissement)", email: "memoire.gei@insti-lokossa.bj" },
  { family: "Canonique (seed entreprise KKiaPay)", email: "marcelle.ahouansou@kkiapay.me" },
  { family: "Massif v3 — seed-demo-mass-v3.ts", email: "stages@insti-lokossa.demo.stagetrack.bj" },
  { family: "Massif v3 — seed-demo-mass-v3.ts", email: "chef.gei@insti-lokossa.demo.stagetrack.bj" },
  { family: "Massif v3 — seed-demo-mass-v3.ts", email: "memoire1@insti-lokossa.demo.stagetrack.bj" },
  { family: "Massif v3 — seed-demo-mass-v3.ts", email: "rh@kkiapay.demo.stagetrack.bj" },
  { family: "Massif v3 — seed-demo-mass-v3.ts", email: "tuteur@kkiapay.demo.stagetrack.bj" },
];

const MATRICULE_PROBES = ["INSTI-2026-001", "IFRI-2026-042", "INSTI-2026-101", "PRO-2026-101"];

const db = new PrismaClient();

async function main(): Promise<void> {
  const url = process.env.DATABASE_URL ?? "";
  console.log("═".repeat(74));
  console.log(" STAGETRACK — VÉRIFICATION DES COMPTES DE DÉMONSTRATION");
  console.log(` Base interrogée : ${url ? describeTarget(url) : "DATABASE_URL manquante"}`);
  console.log("═".repeat(74));

  if (!url) {
    console.error("\nDATABASE_URL introuvable — renseignez .env ou exportez la variable.");
    process.exit(1);
  }

  try {
    /* 1 · Volumétrie par rôle ------------------------------------------------ */
    const byRole = await db.user.groupBy({ by: ["role"], _count: { _all: true } });
    console.log("\n1 · Comptes User par rôle");
    for (const r of byRole) console.log(`   ${r.role.padEnd(12)} ${r._count._all}`);
    const totalStudents = await db.studentProfile.count();
    const totalInterns = await db.intern.count();
    const totalOffers = await db.offer.count();
    console.log(`   StudentProfile : ${totalStudents} · Intern : ${totalInterns} · Offer : ${totalOffers}`);

    /* 2 · Sondes e-mail ------------------------------------------------------ */
    console.log("\n2 · Comptes e-mail de démonstration (sonde)");
    for (const probe of EMAIL_PROBES) {
      const u: UserFlags | null = await db.user.findUnique({
        where: { email: probe.email },
        select: {
          email: true, fullName: true, role: true,
          isSuspended: true, deletedAt: true, profileCompleted: true,
        },
      });
      if (!u) {
        console.log(`   ✗ ABSENT   ${probe.email}   [${probe.family}]`);
      } else {
        const flags: string[] = [];
        if (u.deletedAt) flags.push("CORBEILLE (deletedAt)");
        if (u.isSuspended) flags.push("SUSPENDU");
        if (!u.profileCompleted) flags.push("onboarding en attente");
        console.log(
          `   ✓ PRÉSENT  ${probe.email} — ${u.fullName} (${u.role})` +
            (flags.length ? ` ⚠ ${flags.join(", ")}` : ""),
        );
      }
    }

    /* 3 · Sondes matricules -------------------------------------------------- */
    console.log("\n3 · Matricules étudiants (sonde — espace Étudiant)");
    for (const matricule of MATRICULE_PROBES) {
      const p: ProfileFlags | null = await db.studentProfile
        .findUnique({ where: { matricule }, select: { matricule: true } })
        .then((r) => (r ? { matricule: r.matricule, isPro: r.matricule.startsWith("PRO-") } : null));
      console.log(p ? `   ✓ PRÉSENT  ${matricule}${p.isPro ? " (PRO)" : ""}` : `   ✗ ABSENT   ${matricule}`);
    }

    /* 4 · Familles de matricules réellement en base -------------------------- */
    const profiles = await db.studentProfile.findMany({ select: { matricule: true }, take: 2000 });
    const families = new Map<string, { count: number; min: string; max: string }>();
    for (const { matricule } of profiles) {
      const prefix = matricule.replace(/-\d+$/, "");
      const f = families.get(prefix) ?? { count: 0, min: matricule, max: matricule };
      f.count += 1;
      if (matricule < f.min) f.min = matricule;
      if (matricule > f.max) f.max = matricule;
      families.set(prefix, f);
    }
    console.log("\n4 · Familles de matricules présentes (préfixe · nombre · plage)");
    for (const [prefix, f] of [...families.entries()].sort())
      console.log(`   ${prefix.padEnd(14)} ${String(f.count).padStart(4)}   ${f.min} → ${f.max}`);

    /* 5 · Domaines e-mail rencontrés ----------------------------------------- */
    const users = await db.user.findMany({ select: { email: true }, take: 2000 });
    const domains = new Map<string, number>();
    for (const { email } of users) {
      const d = email.split("@")[1] ?? "?";
      domains.set(d, (domains.get(d) ?? 0) + 1);
    }
    console.log("\n5 · Domaines e-mail rencontrés (top 12)");
    for (const [d, n] of [...domains.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12))
      console.log(`   ${d.padEnd(34)} ${n}`);

    /* 6 · Conclusion ---------------------------------------------------------- */
    console.log("\n".concat("─".repeat(74)));
    console.log("CONSEILS DE LECTURE");
    console.log("─".repeat(74));
    console.log("• Sonde v3 PRÉSENTE  → connectez-vous avec les identifiants *.demo.stagetrack.bj");
    console.log("  (ex. stages@insti-lokossa.demo.stagetrack.bj, matricule INSTI-2026-101…).");
    console.log("• Sonde v3 ABSENTE   → le seed massif n'a pas tourné sur CETTE base : lancez");
    console.log('  DATABASE_URL="<chaîne Vercel>" npx tsx scripts/seed-demo-mass-v3.ts');
    console.log("• Base ≠ base attendue → comparez l'hôte imprimé ci-dessus avec celui de la");
    console.log("  variable DATABASE_URL de Vercel (branche Neon production vs main).");
    console.log("• Compte en CORBEILLE → restaurez-le depuis la corbeille de stagetrack-admin.");
    console.log("═".repeat(74));
  } catch (error) {
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? String((error as { code: unknown }).code)
        : "";
    const message = error instanceof Error ? error.message : String(error);
    if (
      code === "P1001" ||
      code === "P1000" ||
      message.includes("Can't reach database server") ||
      message.includes("authentication failed")
    ) {
      console.error(
        "\n✗ Base injoignable ou refus — vérifiez DATABASE_URL (chaîne POOLER), la",
        "branche Neon ciblée (production vs main) et sslmode=require.",
      );
    } else if (code === "P2021" || code === "P2022" || message.includes("does not exist")) {
      console.error(
        "\n✗ Table/colonne absente — lancez d'abord `npx prisma db push` sur cette base",
        "pour synchroniser le schéma avant de vérifier les comptes.",
      );
    } else {
      console.error("\n✗ Échec de vérification :", message.split("\n")[0]);
    }
    process.exit(1);
  } finally {
    await db.$disconnect();
  }
}

void main();
