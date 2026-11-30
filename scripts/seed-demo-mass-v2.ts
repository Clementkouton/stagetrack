/**
 * Seed MASSIF v2 — LE DOUBLE de seed-demo-mass.ts, bien enrichi.
 * ==============================================================
 * Nouveautés face à l'ancien jeu de démonstration :
 *  - VRAIS AVATARS : portraits photographiques (randomuser.me) téléchargés
 *    une fois dans public/avatars/ et servis localement pour TOUS les
 *    comptes (étudiants, RH, tuteurs, chefs, maîtres de mémoire…) ;
 *  - VRAIS LOGOS : logos d'entreprises et d'universités téléchargés
 *    (unavatar.io / favicon Google / DuckDuckGo) dans public/logos/ ;
 *    les entités sans logo public reçoivent un monogramme / blason SVG
 *    aux couleurs StageTrack — jamais d'image cassée ;
 *  - LE DOUBLE de la volumétrie : 8 universités, ~200 entreprises,
 *    ~156 étudiants, ~280 offres, ~220 candidatures, ~114 stagiaires
 *    complets (tâches, présences, journaux, conventions, évaluations,
 *    attestations, messagerie tripartite + canal privé) ;
 *  - ENRICHISSEMENT complet : circuit de soutenance (dépôts, MISSING_DOCS,
 *    jurys, notes Rapporteur, PV), versions de mémoire, séances
 *    d'encadrement, avenants (prolongation / changement de tuteur /
 *    missions), incidents + médiations, concertations pédagogiques
 *    confidentielles, requêtes étudiant ↔ Chef, transferts
 *    inter-départements, matricules pré-certifiés (import CSV),
 *    coffre-fort documentaire, notes de service, partenariats et
 *    notifications in-app pour les 6 espaces ;
 *  - COMPTES RÉELS : chaque espace s'ouvre avec le mot de passe de
 *    démonstration du README : StageTrack@2026!
 *
 * IDEMPOTENT & NON DESTRUCTIF : vérification d'existence avant chaque
 * création ; les données réelles de l'utilisateur ne sont jamais écrasées
 * (seuls les logos/avatars par défaut ou cassés sont mis à niveau).
 *
 * Run : npm run db:seed:demo-v2   (ou : npx tsx scripts/seed-demo-mass-v2.ts)
 */

import { PrismaClient, type DefenseStatus } from "@prisma/client";
import { hashPassword, verifyPassword } from "../src/lib/password";
import { attestationContent } from "../src/lib/entreprise-templates";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import {
  UNIVERSITIES, REAL_COMPANIES, buildDemoCompanies, templateForSector,
  GRATIFICATIONS, DURATIONS, SKILL_FAMILIES, FAMILY_BY_DEPT, PRO_SKILL_FAMILIES,
  THESIS_TOPICS, TASK_TITLES, JOURNAL_CONTENTS, TUTOR_FEEDBACKS,
  TRIPARTITE_MESSAGES, PRIVATE_MESSAGES, AI_SUMMARIES, AI_QUESTIONS,
  CV_SUMMARIES, COVER_LETTERS, EVALUATION_APPRECIATIONS, RECOMMENDATIONS,
  PEDAGOGICAL_NOTES, DEFENSE_ROOMS, ONBOARDING_LABELS, INCIDENTS, CHEF_NOTES,
  SUPERVISOR_NOTES, MIDTERM_NOTES, REQUESTS, DOCUMENT_TYPES, documentNameFor,
  ANNOUNCEMENTS, ALLOWED_LEVELS, CANONICAL_EMAILS, CANONICAL_GENDER,
  DEMO_PASSWORD, DEMO_MAIL, PRO_SCHOOL_LABEL, ACADEMIC_YEAR,
  personName, phoneOf, slugify, pick, rint, rnd, addDays, NOW,
} from "./seed-v2-data";
import {
  ensureCompanyLogo, ensureUniversityLogo, ensurePortraitPhoto,
  fallbackAvatar, mapPool, prepareAssetDirs, assetStats,
} from "./seed-v2-assets";

/* Chargement manuel de .env : le fichier ne prime que si la variable
   d'environnement courante est absente ou vide (compatible Neon local). */
{
  for (const p of [join(process.cwd(), ".env"), join(process.cwd(), "prisma", ".env")]) {
    if (existsSync(p)) {
      for (const line of readFileSync(p, "utf8").split("\n")) {
        const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?([^"\r\n]*)"?/);
        if (m && m[2].trim().length > 0) {
          const current = process.env[m[1]];
          if (current === undefined || current.trim().length === 0) process.env[m[1]] = m[2];
        }
      }
      break;
    }
  }
}
if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL introuvable — renseignez le fichier .env (voir README §2).");
  process.exit(1);
}

const db = new PrismaClient();
let passwordHash = "";

/* Notifications : types du modèle (cf. src/lib/notifications.ts). */
type NotifType =
  | "CANDIDATURE" | "ENTRETIEN" | "STAGE" | "CONVENTION" | "TACHE" | "JOURNAL"
  | "PRESENCE" | "MESSAGE" | "THESE" | "SOUTENANCE" | "EVALUATION" | "INCIDENT"
  | "TRANSFERT" | "DEMANDE" | "MEMBRE";

function isUpgradableImage(url: string | null): boolean {
  if (!url) return true;
  return url.startsWith("data:image/svg") || url.includes("google.com/s2/favicons") || url.includes("duckduckgo.com");
}

/* ------------------------------------------------------------------ */
/* Références en mémoire (comme l'ancien seed, pour tout relier)       */
/* ------------------------------------------------------------------ */
interface UniRefs {
  acronym: string;
  id: string;
  adminEmail: string;
  supervisorUsers: Array<{ memberId: string; userId: string; name: string }>;
}
interface CompanyRefs {
  seed: (typeof REAL_COMPANIES)[number] | ReturnType<typeof buildDemoCompanies>[number];
  slug: string;
  id: string;
  adminEmail: string;
  adminUserId: string;
  tuteurEmail: string;
  tuteurUserId: string;
  tuteurMemberId: string;
  tuteurName: string;
  tuteur2MemberId: string | null;
  tuteur2UserId: string | null;
}
interface StudentRefs {
  profileId: string;
  userId: string;
  fullName: string;
  gender: "m" | "f";
  email: string;
  phone: string;
  matricule: string;
  isPro: boolean;
  universityLabel: string;
  universityId: string | null;
  departmentId: string | null;
  level: string;
  specialty: string;
}
interface OfferRef { id: string; companyId: string; companyIdx: number; title: string; published: boolean }
interface CandRef { id: string; offerId: string; companyId: string; studentIdx: number }
interface InternPlan {
  student: StudentRefs;
  company: CompanyRefs;
  terminated: boolean;
  currentWeek: number;
  planIdx: number;
}
interface InternRowLite {
  id: string;
  studentUserId: string;
  studentName: string;
  matricule: string;
  position: string;
  status: string;
  departmentId: string | null;
  universityId: string | null;
  company: { id: string; name: string };
  tutorUserId: string | null;
  tutorName: string;
  supervisorUserId: string | null;
  supervisorName: string | null;
  week: number;
}

const uniRefs: UniRefs[] = [];
const companyRefs: CompanyRefs[] = [];
const studentRefs: StudentRefs[] = [];
const offerRefs: OfferRef[] = [];
const candRefs: CandRef[] = [];
const internRows: InternRowLite[] = [];
const candByStudentCompany = new Map<string, string>(); // `${profileId}|${companyId}` → candidatureId
const newHeadByDepartment = new Map<string, string>(); // departmentId → userId du chef
const logoBySlug = new Map<string, string>(); // slug entreprise → chemin local
const logoByUni = new Map<string, string>(); // acronym → chemin local
const usedActiveStudent = new Set<string>(); // un seul stage ACTIF par étudiant

/* ------------------------------------------------------------------ */
/* Avatars : portrait photo (cache local) sinon initiales de marque    */
/* ------------------------------------------------------------------ */
let avatarSeq = 0;
async function avatarOf(fullName: string, gender: "m" | "f", context: string): Promise<string> {
  /* Reste dans le pool préchauffé (60 photos par genre) → jamais de
     téléchargement bloquant en plein seed après l'étape 0. */
  const idx = (avatarSeq * 13 + (gender === "m" ? 3 : 31)) % 60;
  avatarSeq += 1;
  const photo = await ensurePortraitPhoto(gender, idx);
  return photo ?? fallbackAvatar(fullName, context);
}

/* ------------------------------------------------------------------ */
/* ÉTAPE 0 — Assets : VRAIS logos + portraits (cache public/)          */
/* ------------------------------------------------------------------ */
async function ensureAssets(): Promise<void> {
  console.log("0/10 · Téléchargement des VRAIS logos & portraits (cache public/)…");
  prepareAssetDirs();

  /* Portraits : préchauffage d'un pool de 120 photos (60 hommes, 60 femmes). */
  const pool: Array<{ gender: "m" | "f"; idx: number }> = [];
  for (let i = 0; i < 60; i++) pool.push({ gender: "m", idx: i });
  for (let i = 0; i < 60; i++) pool.push({ gender: "f", idx: 100 + i });
  await mapPool(pool, 10, async ({ gender, idx }) => {
    await ensurePortraitPhoto(gender, gender === "m" ? idx : idx);
  });
  console.log(`   ✓ Pool de portraits prêt (120 photos, cache public/avatars/)`);

  /* Logos des 8 universités. */
  await mapPool(UNIVERSITIES, 4, async (u) => {
    const path = await ensureUniversityLogo(u.acronym, u.name, u.city, [...u.logoDomains]);
    logoByUni.set(u.acronym, path);
  });
  /* Logos des ~200 entreprises (réelles + fictives). */
  const all: Array<(typeof REAL_COMPANIES)[number] | ReturnType<typeof buildDemoCompanies>[number]> =
    [...REAL_COMPANIES, ...buildDemoCompanies(166)];
  await mapPool(all, 10, async (c) => {
    const slug = slugify(c.name);
    const path = await ensureCompanyLogo(slug, c.name, c.sector, c.domain ?? null, c.altDomains ? [...c.altDomains] : []);
    logoBySlug.set(slug, path);
  });
  const reals = REAL_COMPANIES.filter((c) => (logoBySlug.get(slugify(c.name)) ?? "").endsWith(".png")).length;
  console.log(`   ✓ Logos universités : ${logoByUni.size} — entreprises avec logo PNG réel : ${reals}/${REAL_COMPANIES.length}`);
  console.log(`   · ${assetStats()}`);
}

/* ------------------------------------------------------------------ */
/* ÉTAPE 1 — Universités ×8 (Direction, départements, chefs, encadreur) */
/* ------------------------------------------------------------------ */
async function ensureUniversities(): Promise<void> {
  console.log("1/10 · Universités ×8 : Direction, départements, Chefs & Maîtres de Mémoire…");
  /* Socle canonique du README §5 (idempotent) : INSTI + 15 étudiants + Sènami. */
  const etab = await import("../src/lib/etablissement-seed");
  await etab.ensureUniversitySeedData();
  const etu = await import("../src/lib/etudiant-seed");
  await etu.ensureDemoStudent();
  console.log(`   ✓ Socle canonique INSTI Lokossa + vitrine IFRI-2026-042`);

  for (const [ui, u] of UNIVERSITIES.entries()) {
    const localLogo = logoByUni.get(u.acronym) ?? null;
    let uni = await db.universityProfile.findUnique({ where: { acronym: u.acronym } });
    if (!uni) {
      const adminEmail = `stages@${u.mailSlug}.${DEMO_MAIL}`;
      const admin = await db.user.upsert({
        where: { email: adminEmail },
        create: {
          email: adminEmail,
          passwordHash,
          fullName: `Direction des Stages ${u.acronym}`,
          role: "UNIVERSITY",
          profileCompleted: true,
          avatarUrl: fallbackAvatar(`Direction ${u.acronym}`, "Direction des Stages"),
        },
        update: {},
      });
      uni = await db.universityProfile.create({
        data: {
          userId: admin.id,
          name: u.name,
          acronym: u.acronym,
          city: u.city,
          logoUrl: localLogo,
          currentAcademicYear: ACADEMIC_YEAR,
        },
      });
      console.log(`   + Université ${u.acronym} (${adminEmail} · logo ${localLogo ?? "—"})`);
    } else if (isUpgradableImage(uni.logoUrl) && localLogo) {
      await db.universityProfile.update({ where: { id: uni.id }, data: { logoUrl: localLogo } });
      console.log(`   ↑ Logo ${u.acronym} mis à niveau → ${localLogo}`);
    }

    /* Départements (les existants, notamment canoniques, sont conservés). */
    const deptDefs = [...u.departments];
    for (const [di, d] of deptDefs.entries()) {
      const existing = await db.department.findUnique({
        where: { universityId_code: { universityId: uni.id, code: d.code } },
        select: { id: true },
      });
      if (existing) continue;
      const created = await db.department.create({
        data: { universityId: uni.id, name: d.name, code: d.code, specialties: [...d.specialties] },
        select: { id: true },
      });
      if (d.newHead) {
        const headName = personName(3000 + ui * 10 + di);
        const headUser = await db.user.upsert({
          where: { email: d.newHead.email },
          create: {
            email: d.newHead.email,
            passwordHash,
            fullName: d.newHead.name,
            role: "UNIVERSITY",
            profileCompleted: true,
            avatarUrl: await avatarOf(d.newHead.name, headName.gender, `Chef du Département ${d.code}`),
          },
          update: {},
        });
        await db.universityMember.upsert({
          where: { userId: headUser.id },
          create: {
            userId: headUser.id,
            universityId: uni.id,
            departmentId: created.id,
            role: "HEAD_OF_DEPARTMENT",
            title: `Chef du Département ${d.code}`,
          },
          update: {},
        });
        newHeadByDepartment.set(created.id, headUser.id);
      }
    }

    /* Indexer TOUS les chefs existants (canoniques inclus) pour les notifications. */
    const members = await db.universityMember.findMany({
      where: { universityId: uni.id, role: "HEAD_OF_DEPARTMENT", departmentId: { not: null } },
      select: { departmentId: true, userId: true },
    });
    for (const m of members) if (m.departmentId) newHeadByDepartment.set(m.departmentId, m.userId);

    /* 3 Maîtres de Mémoire par université. */
    const supervisorUsers: UniRefs["supervisorUsers"] = [];
    for (let s = 1; s <= 3; s++) {
      const email = `memoire${s}@${u.mailSlug}.${DEMO_MAIL}`;
      const name = `Prof. ${personName(900 + ui * 3 + s).full}`;
      const su = await db.user.upsert({
        where: { email },
        create: {
          email,
          passwordHash,
          fullName: name,
          role: "UNIVERSITY",
          profileCompleted: true,
          avatarUrl: await avatarOf(name, personName(900 + ui * 3 + s).gender, "Maître de Mémoire"),
        },
        update: {},
      });
      const member = await db.universityMember.upsert({
        where: { userId: su.id },
        create: { userId: su.id, universityId: uni.id, role: "ACADEMIC_SUPERVISOR", title: "Maître de Mémoire" },
        update: {},
      });
      supervisorUsers.push({ memberId: member.id, userId: su.id, name });
    }
    const adminRow = await db.user.findUnique({ where: { id: uni.userId }, select: { email: true } });
    uniRefs.push({
      acronym: u.acronym,
      id: uni.id,
      adminEmail: adminRow?.email ?? `stages@${u.mailSlug}.${DEMO_MAIL}`,
      supervisorUsers,
    });
  }
  console.log(`   ✓ ${uniRefs.length} universités opérationnelles`);
}

/* ------------------------------------------------------------------ */
/* ÉTAPE 2 — Entreprises ×200 (Admin RH + Tuteur + Tuteur2 adjoint)    */
/* ------------------------------------------------------------------ */
const TUTEUR_POSITIONS = ["Tuteur / Maître de Stage", "Tuteur technique", "Ingénieur référent stagiaires", "Chef d'équipe & Maître de Stage"] as const;

async function ensureCompanies(): Promise<void> {
  const all: Array<(typeof REAL_COMPANIES)[number] | ReturnType<typeof buildDemoCompanies>[number]> =
    [...REAL_COMPANIES, ...buildDemoCompanies(166)];
  console.log(`2/10 · Entreprises ×${all.length} (Admin RH + Tuteur, Tuteur2 1 fois sur 4)…`);
  for (const [ci, seed] of all.entries()) {
    const slug = slugify(seed.name);
    const localLogo = logoBySlug.get(slug) ?? null;
    let company = await db.company.findUnique({ where: { name: seed.name }, select: { id: true, logoUrl: true } });
    if (!company) {
      company = await db.company.create({
        data: {
          name: seed.name,
          sector: seed.sector,
          city: seed.city,
          description: seed.description,
          website: seed.domain ? `https://${seed.domain}` : null,
          logoUrl: localLogo ?? fallbackAvatar(seed.name, seed.sector),
        },
        select: { id: true, logoUrl: true },
      });
    } else if (isUpgradableImage(company.logoUrl) && localLogo) {
      await db.company.update({ where: { id: company.id }, data: { logoUrl: localLogo } });
    }

    const adminSeed = personName(ci * 3 + 40);
    const adminEmail = `rh@${slug}.${DEMO_MAIL}`;
    const adminUser = await db.user.upsert({
      where: { email: adminEmail },
      create: {
        email: adminEmail,
        passwordHash,
        fullName: adminSeed.full,
        role: "COMPANY",
        profileCompleted: true,
        avatarUrl: await avatarOf(adminSeed.full, adminSeed.gender, "Responsable RH"),
      },
      update: {},
    });
    const tutSeed = personName(ci * 3 + 41);
    const tuteurEmail = `tuteur@${slug}.${DEMO_MAIL}`;
    const tuteurUser = await db.user.upsert({
      where: { email: tuteurEmail },
      create: {
        email: tuteurEmail,
        passwordHash,
        fullName: tutSeed.full,
        role: "COMPANY",
        profileCompleted: true,
        avatarUrl: await avatarOf(tutSeed.full, tutSeed.gender, "Tuteur / Maître de Stage"),
      },
      update: {},
    });
    const adminTM = await db.teamMember.upsert({
      where: { email: adminEmail },
      create: {
        companyId: company.id,
        userId: adminUser.id,
        name: adminSeed.full,
        email: adminEmail,
        role: "ADMIN_RH",
        position: "Responsable RH",
        phone: phoneOf(ci),
        active: true,
      },
      update: {},
    });
    const tuteurTM = await db.teamMember.upsert({
      where: { email: tuteurEmail },
      create: {
        companyId: company.id,
        userId: tuteurUser.id,
        name: tutSeed.full,
        email: tuteurEmail,
        role: "TUTEUR",
        position: pick(TUTEUR_POSITIONS, ci),
        phone: phoneOf(ci + 100),
        active: true,
      },
      update: {},
    });

    /* Tuteur adjoint (cible des avenants « changement de tuteur »). */
    let tuteur2MemberId: string | null = null;
    let tuteur2UserId: string | null = null;
    if (ci % 4 === 0) {
      const t2Seed = personName(ci * 3 + 42);
      const t2Email = `tuteur2@${slug}.${DEMO_MAIL}`;
      const t2User = await db.user.upsert({
        where: { email: t2Email },
        create: {
          email: t2Email,
          passwordHash,
          fullName: t2Seed.full,
          role: "COMPANY",
          profileCompleted: true,
          avatarUrl: await avatarOf(t2Seed.full, t2Seed.gender, "Tuteur adjoint"),
        },
        update: {},
      });
      const t2TM = await db.teamMember.upsert({
        where: { email: t2Email },
        create: {
          companyId: company.id,
          userId: t2User.id,
          name: t2Seed.full,
          email: t2Email,
          role: "TUTEUR",
          position: "Tuteur technique (adjoint)",
          phone: phoneOf(ci + 200),
          active: true,
        },
        update: {},
      });
      tuteur2MemberId = t2TM.id;
      tuteur2UserId = t2User.id;
    }

    companyRefs.push({
      seed, slug, id: company.id,
      adminEmail, adminUserId: adminUser.id,
      tuteurEmail, tuteurUserId: tuteurUser.id,
      tuteurMemberId: tuteurTM.id, tuteurName: tutSeed.full,
      tuteur2MemberId, tuteur2UserId,
    });
    if ((ci + 1) % 50 === 0) console.log(`   … ${ci + 1}/${all.length} entreprises traitées`);
  }
  await ensureKkiaPayRh();
  console.log(`   ✓ ${companyRefs.length} entreprises (comptes RH + tuteurs + photos de profil)`);
}

/** Comptes RH canoniques KKiaPay du README §5 (mots de passe démo + photos). */
async function ensureKkiaPayRh(): Promise<void> {
  const kkia = await db.company.findUnique({ where: { name: "KKiaPay" }, select: { id: true } });
  if (!kkia) return;
  const team: Array<{ name: string; email: string; role: "ADMIN_RH" | "TUTEUR"; position: string; gender: "m" | "f"; idx: number }> = [
    { name: "Marcelle Ahouansou", email: "marcelle.ahouansou@kkiapay.me", role: "ADMIN_RH", position: "Responsable RH", gender: "f", idx: 0 },
    { name: "Aïcha Kponou", email: "aicha.kponou@kkiapay.me", role: "TUTEUR", position: "Tuteur / Maître de Stage", gender: "f", idx: 1 },
  ];
  for (const m of team) {
    const user = await db.user.upsert({
      where: { email: m.email },
      create: {
        email: m.email,
        passwordHash,
        fullName: m.name,
        role: "COMPANY",
        profileCompleted: true,
        avatarUrl: await avatarOf(m.name, m.gender, m.position),
      },
      update: { passwordHash, profileCompleted: true },
    });
    await db.teamMember.upsert({
      where: { email: m.email },
      create: {
        companyId: kkia.id,
        userId: user.id,
        name: m.name,
        email: m.email,
        role: m.role,
        position: m.position,
        phone: phoneOf(m.idx),
        active: true,
      },
      update: { userId: user.id, active: true },
    });
  }
  console.log("   ✓ Comptes KKiaPay canoniques : marcelle.ahouansou@kkiapay.me (Admin RH) + aicha.kponou@kkiapay.me (Tuteur)");
}

/* ------------------------------------------------------------------ */
/* ÉTAPE 3 — Étudiants : 96 académiques (12 × 8) + 60 professionnels   */
/* ------------------------------------------------------------------ */
const LEVELS = ["Licence 2", "Licence 3", "Master 1", "Master 2"] as const;

async function createStudents(): Promise<void> {
  console.log("3/10 · Étudiants ×96 académiques (12 par université) + ×60 professionnels…");
  for (const [ui, u] of UNIVERSITIES.entries()) {
    const uniRow = await db.universityProfile.findUnique({ where: { acronym: u.acronym }, select: { id: true } });
    if (!uniRow) continue;
    for (let k = 0; k < 12; k++) {
      const idx = ui * 12 + k;
      const matricule = `${u.acronym}-2026-${101 + k}`;
      const pn = personName(idx + 10);
      const deptDef = pick(u.departments, k);
      const deptRow = await db.department.findUnique({
        where: { universityId_code: { universityId: uniRow.id, code: deptDef.code } },
        select: { id: true },
      });
      const level = LEVELS[k % LEVELS.length];
      const specialty = pick(deptDef.specialties, k);
      const family = SKILL_FAMILIES[FAMILY_BY_DEPT[deptDef.code] ?? "DEV"];
      const skills = [0, 1, 2, 3, 4].map((j) => pick(family, k + j));
      const email = `${slugify(pn.full)}@etu.${u.mailSlug}.${DEMO_MAIL}`;
      const existing = await db.studentProfile.findUnique({ where: { matricule }, select: { id: true, userId: true } });
      if (existing) {
        studentRefs.push({
          profileId: existing.id, userId: existing.userId, fullName: pn.full, gender: pn.gender,
          email, phone: phoneOf(idx), matricule, isPro: false, universityLabel: u.name,
          universityId: uniRow.id, departmentId: deptRow?.id ?? null, level, specialty,
        });
        continue;
      }
      const user = await db.user.create({
        data: {
          email,
          passwordHash,
          fullName: pn.full,
          role: "STUDENT",
          profileCompleted: true,
          avatarUrl: await avatarOf(pn.full, pn.gender, level),
        },
        select: { id: true },
      });
      const profile = await db.studentProfile.create({
        data: {
          userId: user.id,
          matricule,
          universityId: uniRow.id,
          departmentId: deptRow?.id ?? null,
          schoolName: u.name,
          fieldOfStudy: deptDef.name,
          specialty,
          level,
          phone: phoneOf(idx),
          skills,
        },
        select: { id: true },
      });
      studentRefs.push({
        profileId: profile.id, userId: user.id, fullName: pn.full, gender: pn.gender,
        email, phone: phoneOf(idx), matricule, isPro: false, universityLabel: u.name,
        universityId: uniRow.id, departmentId: deptRow?.id ?? null, level, specialty,
      });
    }
  }
  for (let p = 0; p < 60; p++) {
    const idx = 200 + p;
    const matricule = `PRO-2026-${101 + p}`;
    const pn = personName(idx);
    const email = `${slugify(pn.full)}.pro@${DEMO_MAIL}`;
    const family = SKILL_FAMILIES[PRO_SKILL_FAMILIES[p % PRO_SKILL_FAMILIES.length]];
    const skills = [0, 1, 2, 3].map((j) => pick(family, p + j));
    const existing = await db.studentProfile.findUnique({ where: { matricule }, select: { id: true, userId: true } });
    if (existing) {
      studentRefs.push({
        profileId: existing.id, userId: existing.userId, fullName: pn.full, gender: pn.gender,
        email, phone: phoneOf(idx), matricule, isPro: true, universityLabel: PRO_SCHOOL_LABEL,
        universityId: null, departmentId: null, level: "Stage Professionnel", specialty: "Perfectionnement professionnel",
      });
      continue;
    }
    const user = await db.user.create({
      data: {
        email,
        passwordHash,
        fullName: pn.full,
        role: "STUDENT",
        profileCompleted: true,
        avatarUrl: await avatarOf(pn.full, pn.gender, "Stagiaire Professionnel"),
      },
      select: { id: true },
    });
    const profile = await db.studentProfile.create({
      data: {
        userId: user.id,
        matricule,
        universityId: null,
        departmentId: null,
        schoolName: PRO_SCHOOL_LABEL,
        fieldOfStudy: PRO_SCHOOL_LABEL,
        specialty: "Perfectionnement professionnel",
        level: "Stage Professionnel",
        phone: phoneOf(idx),
        skills,
      },
      select: { id: true },
    });
    studentRefs.push({
      profileId: profile.id, userId: user.id, fullName: pn.full, gender: pn.gender,
      email, phone: phoneOf(idx), matricule, isPro: true, universityLabel: PRO_SCHOOL_LABEL,
      universityId: null, departmentId: null, level: "Stage Professionnel", specialty: "Perfectionnement professionnel",
    });
  }
  console.log(`   ✓ ${studentRefs.length} profils étudiants disponibles (photos de profil incluses)`);
}

/* ------------------------------------------------------------------ */
/* ÉTAPE 4 — Offres de stage (~280 : PUBLIEE / BROUILLON / POURVUE)    */
/* ------------------------------------------------------------------ */
async function createOffers(): Promise<void> {
  console.log("4/10 · Offres de stage (~280) avec priorités exclusives universités…");
  const uniIds = uniRefs.map((r) => r.id);
  for (const [ci, c] of companyRefs.entries()) {
    const count = 1 + (ci % 4 === 0 ? 1 : 0) + (ci % 9 === 0 ? 1 : 0);
    for (let j = 0; j < count; j++) {
      const tpl = templateForSector(c.seed.sector, ci * 3 + j * 5 + 1);
      const dup = await db.offer.findFirst({ where: { companyId: c.id, title: tpl.title }, select: { id: true, status: true } });
      if (dup) {
        offerRefs.push({ id: dup.id, companyId: c.id, companyIdx: ci, title: tpl.title, published: dup.status === "PUBLIEE" });
        continue;
      }
      const roll = rnd();
      const status = roll < 0.88 ? "PUBLIEE" : roll < 0.95 ? "BROUILLON" : "POURVUE";
      const exclusive = status === "PUBLIEE" && uniIds.length > 0 && rnd() < 0.2;
      const createdAt = addDays(NOW, -(rint(1, 75) + j));
      const workMode = rnd() < 0.7 ? "SUR_SITE" : rnd() < 0.9 ? "HYBRIDE" : "TELETRAVAIL";
      const contractType = rnd() < 0.65 ? "STAGE_ACADEMIQUE" : "PRE_EMBAUCHE";
      const offer = await db.offer.create({
        data: {
          companyId: c.id,
          title: tpl.title,
          sector: c.seed.sector,
          city: c.seed.city,
          duration: pick(DURATIONS, ci + j),
          workMode,
          contractType,
          gratification: pick(GRATIFICATIONS, ci * 2 + j),
          description: `Intégré(e) au sein de ${c.seed.name} (${c.seed.city}), vous rejoignez une équipe opérationnelle et découvrez le quotidien d'un acteur reconnu du secteur « ${c.seed.sector} ». Encadré(e) par un maître de stage désigné, vous participez aux missions réelles du service et contribuez à des livrables mesurables. ${c.seed.description}`,
          missions: tpl.missions.join("\n"),
          skills: tpl.skills.join("\n"),
          status,
          aiGenerated: rnd() < 0.15,
          academicYear: ACADEMIC_YEAR,
          exclusiveUniversityId: exclusive ? uniIds[ci % uniIds.length] : null,
          exclusiveUntil: exclusive ? addDays(NOW, 45) : null,
          createdAt,
          updatedAt: createdAt,
        },
        select: { id: true },
      });
      offerRefs.push({ id: offer.id, companyId: c.id, companyIdx: ci, title: tpl.title, published: status === "PUBLIEE" });
    }
  }
  console.log(`   ✓ ${offerRefs.length} offres créées / confirmées`);
}

/* ------------------------------------------------------------------ */
/* ÉTAPE 5 — Candidatures (~220, pipeline ATS complet)                 */
/* ------------------------------------------------------------------ */
async function createCandidatures(): Promise<void> {
  console.log("5/10 · Candidatures (~220) : NOUVELLE → ACCEPTEE / REFUSEE…");
  if (studentRefs.length === 0) return;
  const publishedOffers = offerRefs.filter((o) => o.published);
  if (publishedOffers.length === 0) return;
  const used = new Set<string>();
  const STATUS_POOL = [
    "NOUVELLE", "NOUVELLE", "NOUVELLE", "PRESELECTIONNEE", "PRESELECTIONNEE",
    "ENTRETIEN_PLANIFIE", "ENTRETIEN_PLANIFIE", "OFFRE_ENVOYEE", "ACCEPTEE", "ACCEPTEE",
    "REFUSEE", "REFUSEE",
  ] as const;
  let i = 0;
  let guard = 0;
  while (i < 220 && guard < 8000) {
    guard += 1;
    const offer = pick(publishedOffers, i * 13 + 7);
    const st = studentRefs[(i * 29 + 5 + guard) % studentRefs.length];
    const key = `${offer.id}|${st.profileId}`;
    if (used.has(key)) continue;
    used.add(key);
    const existing = await db.candidature.findFirst({ where: { offerId: offer.id, studentId: st.profileId }, select: { id: true } });
    const status = STATUS_POOL[(i * 3 + guard) % STATUS_POOL.length];
    candByStudentCompany.set(`${st.profileId}|${offer.companyId}`, existing?.id ?? "");
    if (!existing) {
      const createdAt = addDays(NOW, -rint(1, 40));
      const interviewAt = status === "ENTRETIEN_PLANIFIE" ? addDays(NOW, rint(2, 12)) : null;
      const created = await db.candidature.create({
        data: {
          companyId: offer.companyId,
          offerId: offer.id,
          studentId: st.profileId,
          studentName: st.fullName,
          matricule: st.matricule,
          university: st.universityLabel,
          email: st.email,
          phone: st.phone,
          cvSummary: pick(CV_SUMMARIES, i),
          coverLetter: pick(COVER_LETTERS, i + guard),
          status,
          interviewAt,
          aiScore: rint(52, 96),
          aiSummary: pick(AI_SUMMARIES, i + guard),
          aiQuestions: [0, 1, 2].map((q) => pick(AI_QUESTIONS, i + q + guard)).join("\n"),
          createdAt,
          updatedAt: createdAt,
        },
        select: { id: true },
      });
      candByStudentCompany.set(`${st.profileId}|${offer.companyId}`, created.id);
      candRefs.push({ id: created.id, offerId: offer.id, companyId: offer.companyId, studentIdx: 0 });
    }
    i += 1;
    if (i % 80 === 0) console.log(`   … ${i}/220 candidatures`);
  }
  console.log(`   ✓ ${i} candidatures réparties sur tous les statuts du pipeline`);
}

/* ------------------------------------------------------------------ */
/* ÉTAPE 6 — Stagiaires ×114 : conventions, suivi, mémoires, jury      */
/* ------------------------------------------------------------------ */
let conventionSeq = 9000;
async function nextConventionRef(): Promise<string> {
  for (;;) {
    const ref = `CONV-2027-${String(conventionSeq).padStart(4, "0")}`;
    conventionSeq += 1;
    const taken = await db.convention.findUnique({ where: { reference: ref }, select: { id: true } });
    if (!taken) return ref;
  }
}
let attestationSeq = 8000;
async function nextAttestationRef(): Promise<string> {
  for (;;) {
    const ref = `ATTEST-2027-${String(attestationSeq).padStart(4, "0")}`;
    attestationSeq += 1;
    const taken = await db.attestation.findUnique({ where: { reference: ref }, select: { id: true } });
    if (!taken) return ref;
  }
}
function mentionForGrade(grade: number): string {
  if (grade >= 16) return "Très Bien";
  if (grade >= 14) return "Bien";
  if (grade >= 12) return "Assez Bien";
  return "Passable";
}

const THESIS_PLAN = [
  "Chapitre 1 — Introduction générale",
  "Chapitre 2 — Revue de littérature",
  "Chapitre 3 — Méthodologie",
  "Chapitre 4 — Résultats & discussion",
  "Chapitre 5 — Conclusion & recommandations",
].join("\n");

const MISSING_DOCS_REMARKS: readonly string[] = [
  "Pièce manquante : attestation d'assurance responsabilité civile non à jour — déposez-la dans le coffre-fort.",
  "Correction demandée : la page de garde doit reprendre le thème validé par le Maître de Mémoire.",
  "Pièce manquante : attestation de fin de stage signée par l'entreprise (cachet original).",
];

/** Répartition déterministe du circuit de dépôt pour les actifs (académiques). */
function defenseStatusFor(planIdx: number): DefenseStatus {
  const slot = planIdx % 20;
  if (slot <= 8) return "NOT_DEPOSITED";
  if (slot <= 12) return "DEPOSITED";
  if (slot <= 14) return "MISSING_DOCS";
  if (slot <= 17) return "VALIDATED_FOR_JURY";
  return "SCHEDULED";
}

async function createInterns(): Promise<void> {
  console.log("6/10 · Stagiaires ×114 : conventions, tâches, présences, journaux, mémoires & jury…");
  const hosts = companyRefs.slice(0, Math.min(110, companyRefs.length));
  if (hosts.length === 0 || studentRefs.length === 0) {
    console.log("   (aucune entreprise ou étudiant disponible — étape ignorée)");
    return;
  }
  const academic = studentRefs.filter((s) => !s.isPro);
  const pros = studentRefs.filter((s) => s.isPro);
  const plans: InternPlan[] = [];

  /* 90 ACTIFS (66 académiques + 24 pro) — un seul stage actif par étudiant. */
  let taken = 0;
  for (let i = 0; i < academic.length && taken < 66; i++) {
    const st = academic[(i * 37 + 1) % academic.length];
    if (usedActiveStudent.has(st.profileId)) continue;
    usedActiveStudent.add(st.profileId);
    plans.push({ student: st, company: hosts[(taken * 5 + 2) % hosts.length], terminated: false, currentWeek: rint(3, 11), planIdx: plans.length });
    taken += 1;
  }
  taken = 0;
  for (let p = 0; p < pros.length && taken < 24; p++) {
    const st = pros[(p * 2 + 1) % pros.length];
    if (usedActiveStudent.has(st.profileId)) continue;
    usedActiveStudent.add(st.profileId);
    plans.push({ student: st, company: hosts[(taken * 7 + 3) % hosts.length], terminated: false, currentWeek: rint(2, 10), planIdx: plans.length });
    taken += 1;
  }
  /* 24 TERMINÉS (historique) — étudiants distincts des actifs. */
  taken = 0;
  for (let i = 0; i < academic.length && taken < 18; i++) {
    const st = academic[(i * 13 + 4) % academic.length];
    if (usedActiveStudent.has(st.profileId)) continue;
    usedActiveStudent.add(st.profileId);
    plans.push({ student: st, company: hosts[(taken * 3 + 6) % hosts.length], terminated: true, currentWeek: 12, planIdx: plans.length });
    taken += 1;
  }
  taken = 0;
  for (let p = 0; p < pros.length && taken < 6; p++) {
    const st = pros[(p * 9 + 7) % pros.length];
    if (usedActiveStudent.has(st.profileId)) continue;
    usedActiveStudent.add(st.profileId);
    plans.push({ student: st, company: hosts[(taken * 11 + 1) % hosts.length], terminated: true, currentWeek: 12, planIdx: plans.length });
    taken += 1;
  }

  for (const plan of plans) {
    const { student: st, company: c, terminated, currentWeek, planIdx } = plan;
    const already = await db.intern.findFirst({ where: { matricule: st.matricule, companyId: c.id }, select: { id: true } });
    if (already) continue;

    const totalWeeks = 12;
    const startDate = terminated ? addDays(NOW, -(rint(24, 40) * 7)) : addDays(NOW, -(currentWeek * 7 + rint(1, 4)));
    const endDate = addDays(startDate, totalWeeks * 7);
    const uniAc = st.isPro ? null : uniRefs.find((r) => r.id === st.universityId) ?? null;
    const supervisor = uniAc ? uniAc.supervisorUsers[planIdx % uniAc.supervisorUsers.length] : null;
    const companyOffer = offerRefs.find((o) => o.companyId === c.id);
    const tpl = templateForSector(c.seed.sector, planIdx + 2);
    const position = companyOffer?.title ?? tpl.title;
    const candidatureId = candByStudentCompany.get(`${st.profileId}|${c.id}`) || null;

    /* Mémoire & soutenance (académiques uniquement). */
    const hasThesis = !st.isPro;
    const thesisStatus = st.isPro ? "A_VALIDER" : terminated ? "READY_TO_DEFEND"
      : pick(["A_VALIDER", "TOPIC_APPROVED", "TOPIC_APPROVED", "READY_TO_DEFEND"] as const, planIdx);
    let defenseStatus: DefenseStatus = "NOT_DEPOSITED";
    let defenseDate: Date | null = null;
    let defenseRoom: string | null = null;
    let juryPresident: string | null = null;
    let juryExaminer: string | null = null;
    let finalDefenseGrade: number | null = null;
    let finalMention: string | null = null;
    let pvVisaStatus = "NONE";
    let pvVisaAt: Date | null = null;
    let depositedAt: Date | null = null;
    let departmentRemark: string | null = null;
    const finalReportUrl = hasThesis && (terminated || rnd() < 0.35)
      ? `https://rapports.${DEMO_MAIL}/demo/${slugify(st.matricule)}.pdf`
      : null;
    if (hasThesis && finalReportUrl && !terminated) {
      defenseStatus = defenseStatusFor(planIdx);
      depositedAt = addDays(NOW, -rint(2, 14));
      if (defenseStatus === "MISSING_DOCS") departmentRemark = pick(MISSING_DOCS_REMARKS, planIdx);
      if (defenseStatus === "SCHEDULED") {
        defenseDate = addDays(NOW, rint(10, 30));
        defenseRoom = pick(DEFENSE_ROOMS, planIdx);
        juryPresident = uniAc ? uniAc.supervisorUsers[(planIdx + 1) % uniAc.supervisorUsers.length].name : null;
        juryExaminer = supervisor?.name ?? null;
      }
    }
    if (hasThesis && terminated) {
      depositedAt = addDays(endDate, -3);
      const roll = rnd();
      if (roll < 0.55) {
        defenseStatus = "DEFENDED";
        finalDefenseGrade = rint(12, 18);
        finalMention = mentionForGrade(finalDefenseGrade);
        pvVisaStatus = roll < 0.35 ? "VISA_OK" : roll < 0.5 ? "SUBMITTED" : "NONE";
        if (pvVisaStatus !== "NONE") pvVisaAt = addDays(endDate, 5);
        juryPresident = uniAc ? uniAc.supervisorUsers[(planIdx + 1) % uniAc.supervisorUsers.length].name : null;
        juryExaminer = supervisor?.name ?? null;
      } else {
        defenseStatus = "DEPOSITED";
      }
    }
    const needsRapporteurScores = defenseStatus === "VALIDATED_FOR_JURY" || defenseStatus === "SCHEDULED" || defenseStatus === "DEFENDED";

    const intern = await db.intern.create({
      data: {
        companyId: c.id,
        candidatureId,
        studentId: st.profileId,
        universityId: st.universityId,
        departmentId: st.departmentId,
        name: st.fullName,
        matricule: st.matricule,
        university: st.universityLabel,
        email: st.email,
        position,
        tutorId: c.tuteurMemberId,
        thesisSupervisorId: supervisor?.memberId ?? null,
        thesisTitle: hasThesis ? tpl.thesisTitle : null,
        thesisTopic: hasThesis
          ? `${tpl.thesisTitle}. Problématique : comment l'organisation peut-elle tirer parti de cette approche dans son contexte opérationnel béninois ?`
          : null,
        thesisPlan: thesisStatus === "READY_TO_DEFEND" ? THESIS_PLAN : null,
        thesisFileUrl: thesisStatus === "READY_TO_DEFEND" ? `https://memoires.${DEMO_MAIL}/demo/${slugify(st.matricule)}.pdf` : null,
        thesisStatus,
        thesisMilestones: hasThesis
          ? thesisStatus === "READY_TO_DEFEND" ? ["1", "1", "1", "1", "1"] : thesisStatus === "TOPIC_APPROVED" ? ["1", "1", "0", "0", "0"] : ["1", "0", "0", "0", "0"]
          : undefined,
        isConfidentialThesis: rnd() < 0.08,
        scopingApprovedByTutor: thesisStatus !== "A_VALIDER",
        scopingApprovedBySupervisor: thesisStatus === "TOPIC_APPROVED" || thesisStatus === "READY_TO_DEFEND",
        midtermReviewNote: !terminated && currentWeek >= 6 && rnd() < 0.5 ? pick(MIDTERM_NOTES, planIdx) : null,
        tutorInvitedToJury: defenseStatus === "SCHEDULED" && rnd() < 0.7,
        rapporteurWritingScore: needsRapporteurScores ? rint(3, 5) : null,
        rapporteurMethodScore: needsRapporteurScores ? rint(3, 5) : null,
        rapporteurResultsScore: needsRapporteurScores ? rint(3, 5) : null,
        rapporteurReport: needsRapporteurScores
          ? `Rapport de lecture : document bien structuré, méthodologie explicitée et résultats présentés avec un regard critique. ${rint(2, 4)} corrections mineures recommandées avant la soutenance (figures, citations, unités).`
          : null,
        academicYear: ACADEMIC_YEAR,
        finalReportUrl,
        depositedAt,
        defenseStatus,
        departmentRemark,
        defenseDate,
        defenseRoom,
        juryPresident,
        juryExaminer,
        finalDefenseGrade,
        finalMention,
        pvVisaStatus,
        pvVisaAt,
        startDate,
        endDate,
        totalWeeks,
        status: terminated ? "TERMINE" : "ACTIF",
        vivierTag: terminated && rnd() < 0.3,
        onboarding: ONBOARDING_LABELS.map((label, oi) => `${oi + 1}|${label}|[${terminated || currentWeek >= oi + 2 ? "x" : " "}]`).join("\n"),
      },
      select: { id: true },
    });

    internRows.push({
      id: intern.id,
      studentUserId: st.userId,
      studentName: st.fullName,
      matricule: st.matricule,
      position,
      status: terminated ? "TERMINE" : "ACTIF",
      departmentId: st.departmentId,
      universityId: st.universityId,
      company: { id: c.id, name: c.seed.name },
      tutorUserId: c.tuteurUserId,
      tutorName: c.tuteurName,
      supervisorUserId: supervisor?.userId ?? null,
      supervisorName: supervisor?.name ?? null,
      week: currentWeek,
    });

    /* Convention (code QR auto-généré non nul). */
    const bipartite = st.isPro;
    const circuit = terminated ? "signee" : pick(["etu", "cie", "visa", "signee"] as const, planIdx);
    const signedStudent = bipartite ? planIdx % 2 === 0 || terminated : true;
    const signedCompany = bipartite ? true : circuit === "cie" || circuit === "visa" || circuit === "signee";
    const pedagogicalApproved = !bipartite && (circuit === "visa" || circuit === "signee");
    const signedUniversity = !bipartite && circuit === "signee";
    await db.convention.create({
      data: {
        companyId: c.id,
        internId: intern.id,
        reference: await nextConventionRef(),
        studentName: st.fullName,
        university: st.universityLabel,
        position,
        status: circuit === "signee" || (bipartite && signedStudent) ? "SIGNEE" : "EN_ATTENTE",
        signedCompany,
        signedStudent,
        signedUniversity,
        pedagogicalApproved,
        pedagogicalNote: pedagogicalApproved ? pick(PEDAGOGICAL_NOTES, planIdx) : null,
        departmentId: st.departmentId,
        startDate,
        endDate,
      },
    });

    if (terminated) {
      /* Évaluation finale + attestation officielle. */
      await db.evaluation.create({
        data: {
          internId: intern.id,
          technique: rint(3, 5),
          ponctualite: rint(4, 5),
          autonomie: rint(3, 5),
          espritEquipe: rint(3, 5),
          appreciation: pick(EVALUATION_APPRECIATIONS, planIdx),
          recommandation: pick(RECOMMENDATIONS, planIdx),
          finalized: true,
        },
      });
      await db.attestation.create({
        data: {
          internId: intern.id,
          reference: await nextAttestationRef(),
          content: attestationContent({
            companyName: c.seed.name,
            city: c.seed.city,
            studentName: st.fullName,
            matricule: st.matricule,
            university: st.universityLabel,
            position,
            startDate,
            endDate,
            tutorName: c.tuteurName,
          }),
        },
      });
    } else {
      /* Tâches hebdomadaires. */
      const taskCount = rint(5, 7);
      const taskData = Array.from({ length: taskCount }, (_, t) => {
        const week = Math.min(totalWeeks, 1 + t * 2);
        const taskStatus = week < currentWeek - 1 ? "DONE" : week <= currentWeek ? (t % 2 === 0 ? "IN_PROGRESS" : "IN_REVIEW") : "TODO";
        return { internId: intern.id, title: pick(TASK_TITLES, planIdx + t), week, status: taskStatus, aiSuggested: rnd() < 0.2 };
      });
      await db.internshipTask.createMany({ data: taskData });
      /* Feuilles de présence. */
      const sheetCount = Math.min(currentWeek - 1, 5);
      if (sheetCount > 0) {
        const sheets = Array.from({ length: sheetCount }, (_, w) => ({
          internId: intern.id,
          periodLabel: `Semaine ${w + 1}`,
          daysPresent: w === sheetCount - 1 ? rint(3, 4) : pick([4, 5] as const, w + planIdx),
          status: w === sheetCount - 1 ? "A_VALIDER" : "VALIDEE",
          submittedAt: addDays(startDate, (w + 1) * 7 - 1),
        }));
        await db.presenceSheet.createMany({ data: sheets });
      }
      /* Journaux hebdomadaires. */
      const journalCount = Math.min(currentWeek, 4);
      const journals = Array.from({ length: journalCount }, (_, jw) => {
        const week = Math.max(1, currentWeek - jw);
        const isLatest = jw === 0;
        return {
          internId: intern.id,
          week,
          content: pick(JOURNAL_CONTENTS, planIdx + week),
          tutorFeedback: isLatest ? null : pick(TUTOR_FEEDBACKS, planIdx + week),
          createdAt: addDays(startDate, week * 7 - 2),
        };
      });
      await db.weeklyJournal.createMany({ data: journals });
    }

    /* Messagerie tripartite + canal académique privé. */
    if (!terminated) {
      const senders: Array<{ userId: string; name: string; label: string }> = [
        { userId: st.userId, name: st.fullName, label: "Étudiant" },
        { userId: c.tuteurUserId, name: c.tuteurName, label: "Tuteur / Maître de Stage" },
      ];
      if (supervisor) senders.push({ userId: supervisor.userId, name: supervisor.name, label: "Maître de Mémoire" });
      const msgCount = rint(5, 7);
      const messages = Array.from({ length: msgCount }, (_, m) => {
        const sender = senders[m % senders.length];
        return {
          internshipId: intern.id,
          channel: "TRIPARTITE" as const,
          senderUserId: sender.userId,
          senderName: sender.name,
          senderRoleLabel: sender.label,
          content: pick(TRIPARTITE_MESSAGES, planIdx + m),
          createdAt: addDays(startDate, Math.min((m + 1) * 4, currentWeek * 6 + 1)),
        };
      });
      await db.stageMessage.createMany({ data: messages });
      if (supervisor) {
        const privates = [0, 1].map((pm) => {
          const isStudent = pm % 2 === 0;
          return {
            internshipId: intern.id,
            channel: "ACADEMIC_PRIVATE" as const,
            senderUserId: isStudent ? st.userId : supervisor.userId,
            senderName: isStudent ? st.fullName : supervisor.name,
            senderRoleLabel: isStudent ? "Étudiant" : "Maître de Mémoire",
            content: pick(PRIVATE_MESSAGES, planIdx + pm),
            createdAt: addDays(startDate, 10 + pm * 12),
          };
        });
        await db.stageMessage.createMany({ data: privates });
      }
    }

    /* Versions de mémoire (espace privé d'encadrement). */
    if (hasThesis && (thesisStatus === "TOPIC_APPROVED" || thesisStatus === "READY_TO_DEFEND")) {
      const versions: Array<{ label: string; note: string; sup: string }> = [
        { label: "v1 — Problématique & plan", note: "Première version soumise : problématique, hypothèses et plan provisoire en 5 chapitres.", sup: "Plan cohérent. Recentrez le chapitre 2 sur la littérature régionale (UEMOA) et citez vos sources normatives." },
        { label: "v2 — Chapitres 1 & 2", note: "Chapitres rédigés selon vos corrections : cadrage resserré, revue de littérature restructurée.", sup: "Bonne progression. Ajoutez un schéma de synthèse et vérifiez la numérotation des tableaux." },
      ];
      if (thesisStatus === "READY_TO_DEFEND") {
        versions.push({ label: "Version finale — dépôt jury", note: "Version intégrée finale avec annexes et remerciements, prête pour le dépôt officiel.", sup: "Document conforme : bon à soutenir du point de vue académique, sous réserve de la recevabilité administrative." });
      }
      const revData = versions.map((v, vi) => ({
        internshipId: intern.id,
        versionLabel: v.label,
        fileUrl: `https://memoires.${DEMO_MAIL}/demo/${slugify(st.matricule)}-v${vi + 1}.pdf`,
        studentNote: v.note,
        supervisorNote: v.sup,
        aiAnalysis: "Analyse IA : structure globale cohérente, sources à uniformiser (APA), argumentation solide sur la partie empirique.",
        createdAt: addDays(startDate, 15 + vi * 18),
      }));
      await db.thesisRevision.createMany({ data: revData });
    }

    /* Séances d'encadrement planifiées. */
    if (!terminated && supervisor && st.isPro === false) {
      const sessionCount = rint(2, 3);
      const sessions = Array.from({ length: sessionCount }, (_, sIdx) => {
        const completed = sIdx < sessionCount - 1;
        return {
          internshipId: intern.id,
          scheduledAt: completed ? addDays(startDate, 10 + sIdx * 16) : addDays(NOW, rint(3, 15)),
          mode: sIdx % 2 === 0 ? "PRESENTIEL" : "VISIO",
          locationOrUrl: sIdx % 2 === 0 ? `Bureau ${1 + (planIdx % 8)} — Département ${st.level ? "GEI" : "GL"}` : "https://visio.demo.stagetrack.bj/encadrement",
          agenda: "Ordre du jour : avancement du mémoire, obstacles techniques, prochaines échéances (chapitres, mesures, dépôt).",
          minutes: completed ? "Compte-rendu : objectifs de la quinzaine fixés, corrections méthodologiques rappelées, plan de mesures validé." : null,
          completed,
        };
      });
      await db.supervisionSession.createMany({ data: sessions });
    }

    if ((internRows.length) % 20 === 0) console.log(`   … ${internRows.length}/${plans.length} stagiaires installés`);
  }
  console.log(`   ✓ ${internRows.length} stagiaires (ACTIF + TERMINÉ) avec conventions & suivi complet`);
}

/* ------------------------------------------------------------------ */
/* ÉTAPE 7 — Avenants, incidents & concertations pédagogiques          */
/* ------------------------------------------------------------------ */
async function enrichCoordination(): Promise<void> {
  console.log("7/10 · Avenants (prolongation / tuteur / missions), incidents & concertations…");
  const actifs = internRows.filter((r) => r.status === "ACTIF");
  let amendments = 0;
  let incidents = 0;
  let notes = 0;

  /* Avenants : prolongation. */
  for (const [i, row] of actifs.slice(0, 12).entries()) {
    const exists = await db.internshipAmendment.findFirst({ where: { internshipId: row.id, type: "PROLONGATION" }, select: { id: true } });
    if (exists) continue;
    const approved = i % 3 !== 2;
    await db.internshipAmendment.create({
      data: {
        internshipId: row.id,
        type: "PROLONGATION",
        details: `Prolongation de ${rint(3, 6)} semaines demandée par l'entreprise pour finaliser le livrable client et le dépôt du mémoire. Nouvelle date de fin fixée en accord avec le tuteur et le maître de mémoire.`,
        newEndDate: addDays(NOW, rint(20, 50)),
        departmentApproved: approved,
        universitySigned: i % 3 === 0,
      },
    });
    amendments += 1;
  }
  /* Avenants : changement de tuteur (vers Tuteur2 quand disponible). */
  const withT2 = actifs.filter((r) => {
    const c = companyRefs.find((cc) => cc.id === r.company.id);
    return c?.tuteur2MemberId != null;
  }).slice(0, 6);
  for (const [i, row] of withT2.entries()) {
    const c = companyRefs.find((cc) => cc.id === row.company.id);
    if (!c?.tuteur2MemberId) continue;
    const exists = await db.internshipAmendment.findFirst({ where: { internshipId: row.id, type: "TUTOR_CHANGE" }, select: { id: true } });
    if (exists) continue;
    await db.internshipAmendment.create({
      data: {
        internshipId: row.id,
        type: "TUTOR_CHANGE",
        details: `Changement de maître de stage : ${row.tutorName} quitte ses fonctions d'encadrement (mobilité interne). Le tuteur adjoint prend le relais avec une passation d'une semaine documentée.`,
        newTutorId: c.tuteur2MemberId,
        departmentApproved: i % 2 === 0,
        universitySigned: false,
      },
    });
    amendments += 1;
  }
  /* Avenants : mise à jour des missions. */
  for (const row of actifs.slice(12, 20)) {
    const exists = await db.internshipAmendment.findFirst({ where: { internshipId: row.id, type: "MISSIONS_UPDATE" }, select: { id: true } });
    if (exists) continue;
    await db.internshipAmendment.create({
      data: {
        internshipId: row.id,
        type: "MISSIONS_UPDATE",
        details: "Mise à jour du cahier des charges : périmètre recentré sur deux livrables prioritaires ; ajout d'une mission de documentation utilisateur et d'une restitution finale devant le comité métier.",
        departmentApproved: true,
        universitySigned: true,
      },
    });
    amendments += 1;
  }

  /* Incidents (5 en cours, 3 résolus par médiation). */
  const incidentTargets = actifs.slice(0, 8);
  for (const [i, row] of incidentTargets.entries()) {
    const def = INCIDENTS[i % INCIDENTS.length];
    const exists = await db.internshipIncident.findFirst({ where: { internshipId: row.id, description: def.description }, select: { id: true } });
    if (exists) continue;
    await db.internshipIncident.create({
      data: {
        internshipId: row.id,
        reportedByName: row.tutorName,
        severity: def.severity,
        description: def.description,
        resolved: def.resolved,
        universityResolution: def.universityResolution ?? null,
      },
    });
    incidents += 1;
  }

  /* Concertation pédagogique privée Chef ↔ Maître de Mémoire. */
  for (const row of actifs.slice(0, 5)) {
    const chefUserId = row.departmentId ? newHeadByDepartment.get(row.departmentId) : undefined;
    if (!chefUserId || !row.supervisorUserId) continue;
    const count = await db.internalPedagogicalNote.count({ where: { internshipId: row.id } });
    if (count >= 2) continue;
    const base = addDays(NOW, -rint(3, 20));
    await db.internalPedagogicalNote.createMany({
      data: [
        {
          internshipId: row.id,
          senderUserId: chefUserId,
          senderName: "Chef de Département",
          senderRoleLabel: "Chef de Département",
          content: pick(CHEF_NOTES, row.matricule.length + i2(row)),
          createdAt: base,
        },
        {
          internshipId: row.id,
          senderUserId: row.supervisorUserId,
          senderName: row.supervisorName ?? "Maître de Mémoire",
          senderRoleLabel: "Maître de Mémoire",
          content: pick(SUPERVISOR_NOTES, row.matricule.length + 1),
          createdAt: addDays(base, 1),
        },
      ],
    });
    notes += 2;
  }

  console.log(`   ✓ Avenants : ${amendments} · Incidents : ${incidents} · Notes pédagogiques privées : ${notes}`);
}

function i2(row: InternRowLite): number {
  let h = 0;
  for (let i = 0; i < row.matricule.length; i++) h = (h * 31 + row.matricule.charCodeAt(i)) >>> 0;
  return h;
}

/* ------------------------------------------------------------------ */
/* ÉTAPE 8 — Requêtes, transferts, matricules CSV, documents, annonces */
/* ------------------------------------------------------------------ */
async function enrichAdminData(): Promise<void> {
  console.log("8/10 · Requêtes, transferts, matricules CSV, coffre-fort & notes de service…");
  let requests = 0;
  let transfers = 0;
  let matricules = 0;
  let documents = 0;
  let announcements = 0;
  let partnerships = 0;

  /* Requêtes officielles étudiant ↔ Chef de Département. */
  const withDept = studentRefs.filter((s) => s.departmentId != null);
  const usedReq = new Set<string>();
  for (const [i, req] of REQUESTS.entries()) {
    const st = withDept[(i * 23 + 5) % withDept.length];
    const key = `${st.profileId}|${req.subject}`;
    if (usedReq.has(key)) continue;
    usedReq.add(key);
    const exists = await db.departmentRequest.findFirst({ where: { studentId: st.profileId, subject: req.subject }, select: { id: true } });
    if (exists) continue;
    await db.departmentRequest.create({
      data: {
        studentId: st.profileId,
        departmentId: st.departmentId ?? "",
        subject: req.subject,
        message: req.message,
        status: req.status,
        adminReply: req.reply ?? null,
        createdAt: addDays(NOW, -(rint(3, 30))),
      },
    });
    requests += 1;
  }

  /* Transferts inter-départements (arbitrés par la Direction). */
  for (const [i, st] of withDept.slice(0, 40).entries()) {
    if (transfers >= 5) break;
    if (i % 8 !== 0) continue;
    const uniId = st.universityId;
    if (!uniId) continue;
    const depts = await db.department.findMany({ where: { universityId: uniId }, select: { id: true } });
    const target = depts.find((d) => d.id !== st.departmentId);
    if (!target) continue;
    const statuses = ["PENDING", "APPROVED", "REJECTED", "APPROVED", "PENDING"] as const;
    const status = statuses[transfers % statuses.length];
    const exists = await db.departmentTransferRequest.findFirst({ where: { studentId: st.profileId }, select: { id: true } });
    if (exists) continue;
    await db.departmentTransferRequest.create({
      data: {
        studentId: st.profileId,
        fromDepartmentId: st.departmentId ?? "",
        toDepartmentId: target.id,
        reason: "Réorientation pédagogique : le parcours suivi correspond mieux aux spécialités du département cible (avis favorable de l'étudiant et du tuteur académique).",
        status,
      },
    });
    if (status === "APPROVED") {
      await db.studentProfile.update({ where: { id: st.profileId }, data: { departmentId: target.id } });
      st.departmentId = target.id;
    }
    transfers += 1;
  }

  /* Matricules pré-certifiés (import CSV d'une promotion). */
  for (const [ui, u] of UNIVERSITIES.entries()) {
    const uniRow = await db.universityProfile.findUnique({ where: { acronym: u.acronym }, select: { id: true } });
    if (!uniRow) continue;
    const deptRows = await db.department.findMany({ where: { universityId: uniRow.id }, select: { id: true } });
    for (let k = 0; k < 30; k++) {
      const mat = `${u.acronym}-2027-${500 + k}`;
      const exists = await db.allowedMatricule.findUnique({ where: { matricule: mat }, select: { id: true } });
      if (exists) continue;
      const pn = personName(4000 + ui * 30 + k);
      await db.allowedMatricule.create({
        data: {
          universityId: uniRow.id,
          departmentId: deptRows[k % Math.max(1, deptRows.length)]?.id ?? null,
          matricule: mat,
          fullName: pn.full,
          level: pick(ALLOWED_LEVELS, k),
          imported: k % 7 === 0,
        },
      });
      matricules += 1;
    }
  }

  /* Coffre-fort documentaire (CNI, assurance, CV, rapports…). */
  for (const [i, st] of studentRefs.entries()) {
    if (i % 3 !== 0) continue;
    const docCount = rint(1, 3);
    for (let d = 0; d < docCount; d++) {
      const type = pick(DOCUMENT_TYPES, i + d);
      const name = documentNameFor(type, i + d);
      const exists = await db.studentDocument.findFirst({ where: { studentId: st.profileId, name }, select: { id: true } });
      if (exists) continue;
      await db.studentDocument.create({
        data: {
          studentId: st.profileId,
          type,
          name,
          url: `https://docs.${DEMO_MAIL}/${slugify(st.matricule)}/${slugify(name)}.pdf`,
          uploadedAt: addDays(NOW, -rint(2, 60)),
        },
      });
      documents += 1;
    }
  }

  /* Notes de service par département (avec comptes à rebours). */
  const allDepts = await db.department.findMany({ select: { id: true, name: true } });
  for (const [di, dept] of allDepts.entries()) {
    for (const [ai, ann] of ANNOUNCEMENTS.entries()) {
      if ((di + ai) % 2 !== 0 && ai % 3 !== 0) continue;
      const exists = await db.departmentAnnouncement.findFirst({ where: { departmentId: dept.id, title: ann.title }, select: { id: true } });
      if (exists) continue;
      await db.departmentAnnouncement.create({
        data: {
          departmentId: dept.id,
          authorName: "Chef de Département",
          title: ann.title,
          content: ann.content,
          deadline: ann.deadlineDays != null ? addDays(NOW, ann.deadlineDays) : null,
          targetAudience: ann.audience,
          createdAt: addDays(NOW, -(rint(1, 10))),
        },
      });
      announcements += 1;
    }
  }

  /* Partenariats universités ↔ entreprises. */
  const realNames = REAL_COMPANIES.slice(0, 20).map((c) => c.name);
  for (const [ui, uni] of uniRefs.entries()) {
    for (let k = 0; k < 10; k++) {
      const cname = realNames[(ui * 3 + k) % realNames.length];
      const comp = await db.company.findUnique({ where: { name: cname }, select: { id: true } });
      if (!comp) continue;
      const exists = await db.universityCompanyPartnership.findUnique({
        where: { universityId_companyId: { universityId: uni.id, companyId: comp.id } },
        select: { id: true, status: true },
      });
      if (exists) continue;
      await db.universityCompanyPartnership.create({
        data: {
          universityId: uni.id,
          companyId: comp.id,
          status: k % 10 < 7 ? "ACTIVE" : "PENDING",
          agreementTitle: `Accord-cadre accueil de stagiaires ${ACADEMIC_YEAR} — ${uni.acronym} × ${cname}`,
        },
      });
      partnerships += 1;
    }
  }

  console.log(`   ✓ Requêtes : ${requests} · Transferts : ${transfers} · Matricules : ${matricules} · Documents : ${documents} · Notes de service : ${announcements} · Partenariats : ${partnerships}`);
}

/* ------------------------------------------------------------------ */
/* ÉTAPE 9 — Notifications in-app (cloche des 6 espaces)               */
/* ------------------------------------------------------------------ */
async function enrichNotifications(): Promise<void> {
  console.log("9/10 · Notifications in-app (cloche des 6 espaces)…");
  const existing = await db.notification.findMany({ select: { userId: true, title: true } });
  const seen = new Set(existing.map((n) => `${n.userId}|${n.title}`));
  const perUser = new Map<string, number>();
  let created = 0;

  async function push(userId: string | null | undefined, type: NotifType, title: string, message: string, link: string, ageDays: number): Promise<void> {
    if (!userId) return;
    const key = `${userId}|${title}`;
    if (seen.has(key)) return;
    const count = perUser.get(userId) ?? 0;
    if (count >= 9) return;
    seen.add(key);
    perUser.set(userId, count + 1);
    await db.notification.create({
      data: {
        userId,
        type,
        title: title.slice(0, 120),
        message: message.slice(0, 600),
        link,
        read: ageDays > 3,
        createdAt: addDays(NOW, -ageDays),
      },
    });
    created += 1;
  }

  const actifs = internRows.filter((r) => r.status === "ACTIF");

  /* Étudiants. */
  const sampled = actifs.filter((_, idx) => idx % Math.max(1, Math.floor(actifs.length / 14)) === 0).slice(0, 14);
  for (const [i, row] of sampled.entries()) {
    const week = row.week;
    await push(row.studentUserId, "TACHE", `Nouvelle tâche hebdomadaire — semaine ${week}`,
      `${row.company.name} vous a assigné la mission de la semaine ${week} : « ${row.position} ». Consultez votre espace Mon Stage pour la détailler.`,
      "/etudiant/mon-stage", 1 + (i % 6));
    await push(row.studentUserId, "MESSAGE", `Message de ${row.tutorName}`,
      "Votre maître de stage vous a écrit dans la messagerie du stage : « Merci pour le compte-rendu, voyons les corrections jeudi… »",
      "/etudiant/mon-stage", 1 + (i % 4));
    await push(row.studentUserId, "PRESENCE", `Feuille de présence — semaine ${week}`,
      "Votre feuille de présence de la semaine a été transmise à votre maître de stage pour validation (4/5 jours).",
      "/etudiant/mon-stage", 2 + (i % 5));
  }

  /* Tuteurs. */
  const tutors = new Map<string, string>();
  for (const row of actifs) if (row.tutorUserId) tutors.set(row.tutorUserId, row.tutorName);
  let ti = 0;
  for (const [tutorUserId, tutorName] of tutors.entries()) {
    const mine = actifs.filter((r) => r.tutorUserId === tutorUserId).slice(0, 3);
    for (const [j, row] of mine.entries()) {
      await push(tutorUserId, "JOURNAL", `Journal de bord à consulter — ${row.studentName}`,
        `L'étudiant(e) a soumis le journal de la semaine ${row.week} (« ${row.position} »). Un retour écrit accélère la rédaction de son mémoire.`,
        "/tuteur/suivi", 1 + ((ti + j) % 5));
      await push(tutorUserId, "PRESENCE", `Feuille de présence à valider — ${row.studentName}`,
        `La feuille de présence de la semaine ${row.week} attend votre validation (4 jours présents sur 5).`,
        "/tuteur/suivi", 2 + ((ti + j) % 6));
    }
    await push(tutorUserId, "MESSAGE", "Nouveau message dans la messagerie du stage",
      "Un échange tripartite vous attend : l'étudiant(e) partage l'avancement de la semaine et une question technique.",
      "/tuteur/messagerie", 1 + (ti % 4));
    ti += 1;
    if (ti >= 24) break;
  }

  /* Maîtres de Mémoire. */
  const supervisors = new Map<string, string>();
  for (const row of actifs) if (row.supervisorUserId) supervisors.set(row.supervisorUserId, row.supervisorName ?? "Maître de Mémoire");
  let si = 0;
  for (const [supUserId, supName] of supervisors.entries()) {
    const mine = actifs.filter((r) => r.supervisorUserId === supUserId).slice(0, 3);
    for (const [j, row] of mine.entries()) {
      await push(supUserId, "THESE", `Version du mémoire soumise — ${row.studentName}`,
        "Une nouvelle version du mémoire est déposée dans votre espace Encadrement, avec les notes de l'étudiant(e).",
        "/maitre-memoire/memorants", 1 + ((si + j) % 6));
      await push(supUserId, "MESSAGE", `Message privé de ${row.studentName}`,
        "Dans le canal confidentiel Étudiant ↔ Maître de Mémoire : question sur la méthodologie du chapitre 3.",
        "/maitre-memoire/messagerie", 2 + ((si + j) % 5));
    }
    await push(supUserId, "EVALUATION", "Rappel — rapport de lecture",
      "La grille du Rapporteur (rédaction, méthodologie, résultats) est disponible pour les soutenances programmées de vos mémoires.",
      "/maitre-memoire/evaluations", 4 + (si % 5));
    si += 1;
    if (si >= 16) break;
  }

  /* Chefs de Département. */
  const pendingVisa = await db.convention.findMany({
    where: { status: "EN_ATTENTE", pedagogicalApproved: false, departmentId: { not: null } },
    select: { reference: true, studentName: true, departmentId: true },
    orderBy: { createdAt: "desc" },
    take: 12,
  });
  let vi = 0;
  for (const conv of pendingVisa) {
    const chefUserId = conv.departmentId ? newHeadByDepartment.get(conv.departmentId) : undefined;
    if (!chefUserId) continue;
    await push(chefUserId, "CONVENTION", `Visa pédagogique demandé — ${conv.studentName}`,
      `La convention ${conv.reference} (${conv.studentName}) est signée par l'étudiant et l'entreprise. Votre visa pédagogique débloque la signature officielle de la Direction.`,
      "/chef-departement/conventions", 1 + (vi % 6));
    vi += 1;
    if (vi >= 8) break;
  }
  const pendingRequests = await db.departmentRequest.findMany({
    where: { status: "PENDING" },
    select: { subject: true, departmentId: true, student: { select: { user: { select: { fullName: true } } } } },
    take: 6,
  });
  for (const req of pendingRequests) {
    const chefUserId = newHeadByDepartment.get(req.departmentId);
    if (!chefUserId) continue;
    await push(chefUserId, "DEMANDE", `Nouvelle demande : ${req.subject}`,
      `${req.student.user.fullName} a déposé une requête officielle. Une réponse écrite est attendue dans l'espace Chef de Département.`,
      "/chef-departement/etudiants", 2);
  }
  const deposited = actifs.filter((r) => r.departmentId != null).slice(0, 5);
  for (const [i, row] of deposited.entries()) {
    const chefUserId = row.departmentId ? newHeadByDepartment.get(row.departmentId) : undefined;
    if (!chefUserId) continue;
    await push(chefUserId, "SOUTENANCE", `Dépôt final — dossier de ${row.studentName}`,
      "Le rapport final est déposé. Vérifiez la recevabilité du dossier et programmez la soutenance.",
      "/chef-departement/soutenances", 3 + (i % 4));
  }

  /* Direction des Stages (admins école). */
  const schoolAdmins = new Map<string, string>();
  const adminRows = await db.universityMember.findMany({ where: { role: "ADMIN_SCHOOL" }, select: { universityId: true, userId: true } });
  for (const a of adminRows) schoolAdmins.set(a.universityId, a.userId);
  const uniByDept = new Map<string, string>();
  const deptRows = await db.department.findMany({ select: { id: true, universityId: true } });
  for (const d of deptRows) uniByDept.set(d.id, d.universityId);
  const readyToSign = await db.convention.findMany({
    where: { pedagogicalApproved: true, signedUniversity: false, departmentId: { not: null } },
    select: { reference: true, studentName: true, departmentId: true },
    take: 10,
  });
  let gi = 0;
  for (const conv of readyToSign) {
    const uniId = conv.departmentId ? uniByDept.get(conv.departmentId) : undefined;
    const admin = uniId ? schoolAdmins.get(uniId) : undefined;
    if (!admin) continue;
    await push(admin, "CONVENTION", `Signature officielle attendue — ${conv.studentName}`,
      `Visa pédagogique accordé pour la convention de ${conv.studentName} (${conv.reference}). La signature de la Direction des Stages finalise le circuit.`,
      "/etablissement/conventions", 1 + (gi % 5));
    gi += 1;
    if (gi >= 6) break;
  }
  const pendingTransfers = await db.departmentTransferRequest.findMany({
    where: { status: "PENDING" },
    select: { student: { select: { user: { select: { fullName: true } } } }, fromDepartmentId: true },
    take: 3,
  });
  for (const tr of pendingTransfers) {
    const uniId = uniByDept.get(tr.fromDepartmentId);
    const admin = uniId ? schoolAdmins.get(uniId) : undefined;
    if (!admin) continue;
    await push(admin, "TRANSFERT", "Transfert inter-départements à arbitrer",
      `Demande déposée pour ${tr.student.user.fullName}. Votre décision réassigne automatiquement le profil étudiant.`,
      "/etablissement/dashboard", 2);
  }
  const openIncidents = await db.internshipIncident.findMany({ where: { resolved: false }, select: { severity: true, internshipId: true }, take: 4 });
  for (const incident of openIncidents) {
    const row = internRows.find((r) => r.id === incident.internshipId);
    if (!row) continue;
    const admin = row.universityId ? schoolAdmins.get(row.universityId) : undefined;
    const chefUserId = row.departmentId ? newHeadByDepartment.get(row.departmentId) : undefined;
    await push(admin, "INCIDENT", `Incident ${incident.severity} — médiation requise`,
      `${row.company.name} signale un incident sur le stage de ${row.studentName}. Saisissez la médiation depuis l'espace Établissement.`,
      "/etablissement/suivi", 2);
    await push(chefUserId, "INCIDENT", `Incident ${incident.severity} — ${row.studentName}`,
      `${row.company.name} a signalé un incident sur le stage. Une médiation avec la Direction des Stages est en cours.`,
      "/chef-departement/suivi", 2);
  }

  /* Admins RH. */
  const rhByCompany = new Map<string, string>();
  const rhRows = await db.teamMember.findMany({ where: { role: "ADMIN_RH", active: true, userId: { not: null } }, select: { companyId: true, userId: true } });
  for (const rh of rhRows) if (rh.userId) rhByCompany.set(rh.companyId, rh.userId);
  const freshCandidatures = await db.candidature.findMany({
    where: { status: "NOUVELLE" },
    select: { studentName: true, companyId: true, offer: { select: { title: true } } },
    orderBy: { createdAt: "asc" },
    take: 14,
  });
  let ci = 0;
  for (const cand of freshCandidatures) {
    const rh = rhByCompany.get(cand.companyId);
    if (!rh) continue;
    await push(rh, "CANDIDATURE", `Nouvelle candidature — ${cand.studentName}`,
      `Postule à « ${cand.offer?.title ?? "offre de stage"} ». L'analyse IA (score + questions d'entretien) est prête dans le pipeline.`,
      "/entreprise/candidatures", 1 + (ci % 7));
    ci += 1;
    if (ci >= 10) break;
  }
  const signedRecent = await db.convention.findMany({
    where: { status: "SIGNEE", internId: { not: null } },
    select: { reference: true, companyId: true, intern: { select: { name: true } } },
    orderBy: { updatedAt: "desc" },
    take: 8,
  });
  let fi = 0;
  for (const conv of signedRecent) {
    const rh = rhByCompany.get(conv.companyId);
    if (!rh || !conv.intern) continue;
    await push(rh, "CONVENTION", `Convention ${conv.reference} entièrement signée`,
      `Le circuit complet (étudiant, entreprise, chef de département, Direction) est bouclé pour ${conv.intern.name}. PDF officiel disponible.`,
      "/entreprise/documents", 3 + (fi % 5));
    fi += 1;
    if (fi >= 5) break;
  }

  /* Comptes canoniques : garantir les notifications clés des 6 espaces. */
  const kkia = await db.company.findUnique({ where: { name: "KKiaPay" }, select: { id: true } });
  if (kkia) {
    const marcelle = await db.user.findUnique({ where: { email: "marcelle.ahouansou@kkiapay.me" }, select: { id: true } });
    const accepted = await db.candidature.findFirst({ where: { companyId: kkia.id, status: "ACCEPTEE" }, select: { studentName: true } });
    if (marcelle && accepted) {
      await push(marcelle.id, "STAGE", "Conversion en stagiaire à finaliser",
        `La candidature de ${accepted.studentName} est ACCEPTEE — ouvrez le pipeline et cliquez « Convertir en stagiaire » pour créer le stage.`,
        "/entreprise/candidatures", 1);
    }
  }
  const chefGei = await db.user.findUnique({ where: { email: "chef.gei@insti-lokossa.bj" }, select: { id: true } });
  const kkiaVisa = kkia ? await db.convention.findFirst({ where: { companyId: kkia.id, status: "EN_ATTENTE", pedagogicalApproved: false }, select: { studentName: true, reference: true } }) : null;
  if (chefGei && kkiaVisa) {
    await push(chefGei.id, "CONVENTION", `Visa pédagogique demandé — ${kkiaVisa.studentName}`,
      `Convention ${kkiaVisa.reference} (KKiaPay) en attente de votre visa pédagogique dans l'espace Chef de Département.`,
      "/chef-departement/conventions", 1);
  }
  const memoire = await db.user.findUnique({ where: { email: "memoire.gei@insti-lokossa.bj" }, select: { id: true } });
  if (memoire) {
    await push(memoire.id, "THESE", "Encadrement : séances à planifier ce mois",
      "Vos memorants INSTI ont déposé de nouvelles versions. Vérifiez l'agenda d'encadrement et validez le prochain créneau.",
      "/maitre-memoire/memorants", 1);
  }
  const serge = await db.user.findUnique({ where: { email: "serge.dossou@kkiapay.me" }, select: { id: true } });
  if (serge) {
    await push(serge.id, "JOURNAL", "Journaux de bord en attente d'un retour",
      "Vos stagiaires KKiaPay ont soumis leurs journaux hebdomadaires. Un retour rapide nourrit leurs mémoires.",
      "/tuteur/suivi", 1);
    await push(serge.id, "PRESENCE", "Feuille de présence à valider",
      "La feuille de présence de la semaine en cours attend votre validation (espace Tuteur → Suivi).",
      "/tuteur/suivi", 2);
  }
  const stagesInsti = await db.user.findUnique({ where: { email: "stages@insti-lokossa.bj" }, select: { id: true } });
  if (stagesInsti) {
    await push(stagesInsti.id, "CONVENTION", "Conventions prêtes pour la signature officielle",
      "Plusieurs conventions portent le visa pédagogique du Chef de Département et attendent la signature de la Direction des Stages.",
      "/etablissement/conventions", 1);
    await push(stagesInsti.id, "STAGE", "Nouvelle promotion d'étudiants rattachée",
      "Le jeu de démonstration a ajouté étudiants, stages et conventions. Consultez le tableau de bord Établissement.",
      "/etablissement/dashboard", 3);
  }
  const senami = await db.user.findUnique({ where: { email: "senami.djogbenou@ifri.uac.bj" }, select: { id: true } });
  if (senami) {
    await push(senami.id, "CANDIDATURE", "Nouvelles offres compatibles publiées",
      "Des offres correspondent à votre profil cette semaine (score de compatibilité IA ≥ 80). Postulez en un clic.",
      "/etudiant/offres", 1);
    await push(senami.id, "MESSAGE", "Votre coach carrière a analysé votre CV",
      "L'espace Studio IA a généré des suggestions d'optimisation pour votre CV — idéal avant la prochaine candidature.",
      "/etudiant/studio-ia", 2);
  }

  console.log(`   ✓ ${created} notifications créées (récentes non-lues + anciennes lues, plafond 9 / utilisateur)`);
}

/* ------------------------------------------------------------------ */
/* ÉTAPE 10 — Mots de passe unifiés, avatars canoniques, vérification  */
/* ------------------------------------------------------------------ */
async function finalizeAccounts(): Promise<void> {
  console.log("10/10 · Mots de passe « StageTrack@2026! », avatars des comptes canoniques, contrôles…");
  let unified = 0;
  for (const email of CANONICAL_EMAILS) {
    const res = await db.user.updateMany({ where: { email }, data: { passwordHash, profileCompleted: true } });
    unified += res.count;
  }
  const demoRes = await db.user.updateMany({
    where: { email: { endsWith: `@${DEMO_MAIL}` } },
    data: { passwordHash, profileCompleted: true },
  });
  unified += demoRes.count;
  console.log(`   ✓ Mot de passe démo appliqué à ${unified} comptes (onboarding désactivé)`);

  /* Avatars photo pour les comptes canoniques encore en initiales SVG. */
  let upgraded = 0;
  const canonicalUsers = await db.user.findMany({
    where: { email: { in: [...CANONICAL_EMAILS] } },
    select: { id: true, email: true, fullName: true, avatarUrl: true },
  });
  for (const u of canonicalUsers) {
    if (u.fullName.includes("Direction")) {
      if (!u.avatarUrl) {
        await db.user.update({ where: { id: u.id }, data: { avatarUrl: fallbackAvatar(u.fullName, "Direction des Stages") } });
      }
      continue;
    }
    if (u.avatarUrl && !isUpgradableImage(u.avatarUrl)) continue;
    const gender = CANONICAL_GENDER[u.email] ?? "m";
    const photo = await ensurePortraitPhoto(gender, u.email.length);
    if (photo) {
      await db.user.update({ where: { id: u.id }, data: { avatarUrl: photo } });
      upgraded += 1;
    }
  }
  console.log(`   ✓ ${upgraded} comptes canoniques passés en portrait photo`);
}

async function sanityCheckPasswords(): Promise<boolean> {
  const toCheck = [
    "stages@insti-lokossa.bj", "chef.gei@insti-lokossa.bj", "memoire.gei@insti-lokossa.bj",
    "serge.dossou@kkiapay.me", "marcelle.ahouansou@kkiapay.me", "aicha.kponou@kkiapay.me",
    "senami.djogbenou@ifri.uac.bj", "rachelle.agboton@insti-lokossa.bj",
    "rh@orange-benin.demo.stagetrack.bj", "rh@kkiapay.demo.stagetrack.bj",
  ];
  let ok = 0;
  for (const email of toCheck) {
    const u = await db.user.findUnique({ where: { email }, select: { passwordHash: true } });
    if (u && await verifyPassword(DEMO_PASSWORD, u.passwordHash)) ok += 1;
  }
  console.log(`   ✓ Vérification connexion : ${ok}/${toCheck.length} comptes testés acceptent « ${DEMO_PASSWORD} »`);
  return ok === toCheck.length;
}

async function printSummary(): Promise<void> {
  const [users, companiesC, offersC, publiees, candsC, actifs, termines, conventionsC, unisC, messagesC, evalsC, attestsC, partnersC, notifsC, docsC, reqsC, transfersC, amendmentsC, incidentsC, revisionsC, sessionsC, annC, allowedC] =
    await Promise.all([
      db.user.count(),
      db.company.count(),
      db.offer.count(),
      db.offer.count({ where: { status: "PUBLIEE" } }),
      db.candidature.count(),
      db.intern.count({ where: { status: "ACTIF" } }),
      db.intern.count({ where: { status: "TERMINE" } }),
      db.convention.count(),
      db.universityProfile.count(),
      db.stageMessage.count(),
      db.evaluation.count(),
      db.attestation.count(),
      db.universityCompanyPartnership.count(),
      db.notification.count(),
      db.studentDocument.count(),
      db.departmentRequest.count(),
      db.departmentTransferRequest.count(),
      db.internshipAmendment.count(),
      db.internshipIncident.count(),
      db.thesisRevision.count(),
      db.supervisionSession.count(),
      db.departmentAnnouncement.count(),
      db.allowedMatricule.count(),
    ]);
  console.log("\n================ SEED MASSIF V2 TERMINÉ ================");
  console.log(`Universités                 : ${unisC}`);
  console.log(`Entreprises (VRAIS logos)   : ${companiesC}`);
  console.log(`Comptes utilisateurs        : ${users}`);
  console.log(`Offres (total / publiées)   : ${offersC} / ${publiees}`);
  console.log(`Candidatures (ATS + IA)     : ${candsC}`);
  console.log(`Stagiaires ACTIF / TERMINÉ  : ${actifs} / ${termines}`);
  console.log(`Conventions (codes QR)      : ${conventionsC}`);
  console.log(`Évaluations / Attestations  : ${evalsC} / ${attestsC}`);
  console.log(`Versions de mémoire         : ${revisionsC}`);
  console.log(`Séances d'encadrement       : ${sessionsC}`);
  console.log(`Avenants / Incidents        : ${amendmentsC} / ${incidentsC}`);
  console.log(`Requêtes / Transferts       : ${reqsC} / ${transfersC}`);
  console.log(`Matricules pré-certifiés    : ${allowedC}`);
  console.log(`Documents étudiants         : ${docsC}`);
  console.log(`Notes de service            : ${annC}`);
  console.log(`Partenariats actifs         : ${partnersC}`);
  console.log(`Messages (tripartite+privé) : ${messagesC}`);
  console.log(`Notifications in-app        : ${notifsC}`);
  console.log(`${assetStats()}`);

  console.log("\n----------- COMPTES DE TEST (mot de passe unique) -----------");
  console.log(`Mot de passe de TOUS les comptes : ${DEMO_PASSWORD}`);
  console.log(`ÉTUDIANT (/etudiant — identifiant = matricule)`);
  console.log(`  Vitrine complet        : IFRI-2026-042 (Sènami Djogbenou) · INSTI-2026-001 (Rodrigue)`);
  console.log(`  Scénario bug auto-fix  : INSTI-2026-015 (Rachelle Agboton)`);
  console.log(`  Masse académique       : INSTI-2026-101 … UP-2026-112 (8 universités × 12)`);
  console.log(`  Masse professionnelle  : PRO-2026-101 … PRO-2026-160`);
  console.log(`ENTREPRISE (/entreprise) & TUTEUR (/tuteur)`);
  console.log(`  KKiaPay Admin RH       : marcelle.ahouansou@kkiapay.me`);
  console.log(`  KKiaPay Tuteurs        : serge.dossou@kkiapay.me · aicha.kponou@kkiapay.me`);
  console.log(`  Vraies entreprises     : rh@orange-benin.demo.stagetrack.bj, rh@mtn-benin.demo.stagetrack.bj, rh@wave-mobile-money.demo.stagetrack.bj…`);
  console.log(`  Masse (200 sociétés)   : rh@{slug}.demo.stagetrack.bj · tuteur@{slug}… · tuteur2@{slug}…`);
  console.log(`UNIVERSITÉ (/etablissement) · CHEF (/chef-departement) · MÉMOIRE (/maitre-memoire)`);
  console.log(`  Direction des Stages   : stages@insti-lokossa.bj (canonique)`);
  console.log(`  Chefs canoniques       : chef.gei@insti-lokossa.bj, chef.gc@…, chef.gmp@…, chef.gl@…, chef.gl@ifri.uac.bj, chef.ig@ifri.uac.bj`);
  console.log(`  Maître de Mémoire      : memoire.gei@insti-lokossa.bj`);
  console.log(`  Autres directions      : stages@{ifri|eneam|epac|uac|unstim|parakou|iai}.demo.stagetrack.bj`);
  console.log(`  Autres chefs           : chef.ig@eneam…, chef.ges@eneam…, chef.ge@epac…, chef.stic@parakou…`);
  console.log("=============================================================\n");
}

async function main(): Promise<void> {
  passwordHash = await hashPassword(DEMO_PASSWORD);
  console.log(`Seed MASSIF V2 StageTrack — année académique ${ACADEMIC_YEAR}`);
  console.log(`Mot de passe de démonstration unifié : ${DEMO_PASSWORD}\n`);
  const t0 = Date.now();
  await ensureAssets();            // 0 — logos & portraits réels
  await ensureUniversities();      // 1
  await ensureCompanies();         // 2
  await createStudents();          // 3
  await createOffers();            // 4
  await createCandidatures();      // 5
  await createInterns();           // 6
  await enrichCoordination();      // 7
  await enrichAdminData();         // 8
  await enrichNotifications();     // 9
  await finalizeAccounts();        // 10
  await sanityCheckPasswords();
  await printSummary();
  console.log(`Durée totale : ${Math.round((Date.now() - t0) / 1000)} s`);
  await db.$disconnect();
}

main().catch(async (e: unknown) => {
  console.error("Échec du seed :", e);
  await db.$disconnect();
  process.exit(1);
});
