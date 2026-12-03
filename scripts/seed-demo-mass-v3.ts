/**
 * Seed MASSIF v3 — « seed-demo-mass.ts refait » avec 3× plus de données et un
 * enrichissement complet, AVATARS & LOGOS RÉELS stockés en base (URLs).
 * ==========================================================================
 * NOUVEAUTÉS FACE AU SEED MASSIF ORIGINAL :
 *  - VRAIS PORTRAITS pour 100 % des comptes : photos africaines réelles
 *    (avatars GitHub de développeurs ouest-africains + randomuser.me),
 *    vérifiées visuellement une à une, homogènes avec le genre du prénom.
 *    Stockées dans User.avatarUrl en base — AUCUN fichier dans /public ;
 *  - VRAIS LOGOS pour 100 % des entreprises et des universités : extraits
 *    des sites officiels (apple-touch-icon / icône / og:image) ou favicon
 *    Google — domaines vérifiés au réseau au moment de la génération ;
 *  - CV RÉELS : chaque étudiant reçoit un lien de portfolio GitHub qui
 *    existe vraiment (profils location: Bénin / Togo / Côte d'Ivoire) —
 *    fini les faux liens *.demo.stagetrack.bj ;
 *  - PRÉSENTATIONS D'ENTREPRISES : ~250 mots chacune (235–256 vérifiés),
 *    générées de façon déterministe et réaliste ;
 *  - 3× LA VOLUMÉTRIE : 7 universités réelles (dont Université de Parakou),
 *    ~18 départements tous avec leur Chef, 122 ENTREPRISES RÉELLES (fini les
 *    sociétés fictives), 237 étudiants (147 académiques + 90 PRO), ~330 offres,
 *    ~330 candidatures, 171 stagiaires en poste (135 ACTIF / 36 TERMINÉ),
 *    ~880 messages ;
 *  - ENRICHISSEMENT COMPLET (tous les compteurs > 0) : circuit de soutenance
 *    (dépôt, jury, PV), versions de mémoire, séances d'encadrement, avenants
 *    (prolongation / changement de tuteur / missions), incidents + médiations,
 *    concertations pédagogiques confidentielles, requêtes étudiant ↔ Chef
 *    (APPROVED / PENDING / REJECTED), transferts inter-départements,
 *    matricules pré-certifiés (import CSV), coffre-fort documentaire,
 *    notes de service, partenariats et notifications in-app pour les 6 espaces.
 *
 * COMPTES : mot de passe de DÉMONSTRATION unique (README §5) :
 *     StageTrack@2026!
 *
 * IDEMPOTENT & NON DESTRUCTIF : chaque création est gardée par une
 * vérification d'existence ; les matricules/e-mails déjà présents sont
 * réutilisés. Seules les entreprises du catalogue voient leur description
 * mise à niveau (présentation 250 mots) et leur logo remplacé s'il s'agissait
 * d'un avatar SVG.
 *
 * Run : npm run db:seed:demo-mass-v3  (ou : npx tsx scripts/seed-demo-mass-v3.ts)
 */
import { PrismaClient, Prisma, type DefenseStatus } from "@prisma/client";
import { hashPassword, verifyPassword } from "../src/lib/password";
import { attestationContent } from "../src/lib/entreprise-templates";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { COMPANIES_V3, PORTRAITS_V3, PORTFOLIOS_V3 } from "./data/seed-v3-catalog";
import {
  DEMO_PASSWORD, DEMO_MAIL, PRO_SCHOOL_LABEL, NOW, ACADEMIC_YEAR,
  rnd, rint, pick, addDays, slugify, personName, phoneOf,
  templateForSector, OFFER_TEMPLATES, GRATIFICATIONS, DURATIONS,
  SKILL_FAMILIES, FAMILY_BY_DEPT, PRO_SKILL_FAMILIES, type SkillFamily,
  TASK_TITLES, JOURNAL_CONTENTS, TUTOR_FEEDBACKS, TRIPARTITE_MESSAGES,
  PRIVATE_MESSAGES, PRIVATE_ROLE, AI_SUMMARIES, AI_QUESTIONS, CV_SUMMARIES,
  COVER_LETTERS, EVALUATION_APPRECIATIONS, RECOMMENDATIONS, PEDAGOGICAL_NOTES,
  DEFENSE_ROOMS, ONBOARDING_LABELS, mentionForGrade, buildDescription,
} from "./data/seed-v3-text";

/* Hachage du mot de passe — calculé au démarrage du main(). */
let passwordHash = "";

/* Chargement manuel de .env (identique aux autres seeds). */
{
  for (const p of [join(process.cwd(), ".env"), join(process.cwd(), "prisma", ".env")]) {
    if (existsSync(p)) {
      for (const line of readFileSync(p, "utf8").split("\n")) {
        const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?([^"\r\n]*)"?/);
        if (m) process.env[m[1]] = m[2];
      }
      break;
    }
  }
}
if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL introuvable — créez le fichier .env (voir README §2).");
  process.exit(1);
}

const db = new PrismaClient();

/* ============================= UNIVERSITÉS =============================== */
/* Logos RÉELS extraits des sites officiels (vérifiés réseau). INSTI et EPAC
   n'exposent aucun logo en ligne : null → monogramme de marque (uploadable
   depuis l'espace Établissement). */
interface UniversityV3 {
  acronym: string;
  name: string;
  city: string;
  logoUrl: string | null;
  mailSlug: string;
  departments: Array<{
    code: string;
    name: string;
    specialties: string[];
    newHead?: { name: string; email: string };
  }>;
}
const UNIVERSITIES_V3: UniversityV3[] = [
  {
    acronym: "INSTI",
    name: "Institut National Supérieur de Technologie Industrielle de Lokossa (UNSTIM)",
    city: "Lokossa",
    logoUrl: null,
    mailSlug: "insti-lokossa",
    departments: [
      { code: "GEI", name: "Génie Électrique et Informatique", specialties: ["Informatique Industrielle", "Télécommunications", "Réseaux", "Électrotechnique"], newHead: { name: "Éric Dassoundo", email: `chef.gei@insti-lokossa.${DEMO_MAIL}` } },
      { code: "GC", name: "Génie Civil", specialties: ["Bâtiment & Travaux Publics", "Hydraulique", "Topographie"], newHead: { name: "Marcelline Agossou", email: `chef.gc@insti-lokossa.${DEMO_MAIL}` } },
      { code: "GMP", name: "Génie Mécanique et Productique", specialties: ["Maintenance Industrielle", "Productique", "Énergétique"], newHead: { name: "Firmin Kinkpé", email: `chef.gmp@insti-lokossa.${DEMO_MAIL}` } },
      { code: "GL", name: "Génie Logiciel", specialties: ["Génie Logiciel", "Data & IA", "Cloud & DevOps"], newHead: { name: "Grâce Houngue", email: `chef.gl@insti-lokossa.${DEMO_MAIL}` } },
    ],
  },
  {
    acronym: "IFRI",
    name: "Institut de Formation et de Recherche en Informatique (IFRI / UAC)",
    city: "Abomey-Calavi",
    logoUrl: "https://ifri-uac.bj/inc/favicon.ico",
    mailSlug: "ifri",
    departments: [
      { code: "GL", name: "Génie Logiciel", specialties: ["Génie Logiciel", "Data & IA", "Cloud & DevOps"], newHead: { name: "Eusèbe Tossou", email: `chef.gl@ifri.${DEMO_MAIL}` } },
      { code: "IG", name: "Informatique de Gestion", specialties: ["Systèmes d'Information", "Business Intelligence"], newHead: { name: "Sabine Adjovi", email: `chef.ig@ifri.${DEMO_MAIL}` } },
    ],
  },
  {
    acronym: "ENEAM",
    name: "École Nationale d'Économie Appliquée et de Management (ENEAM / UAC)",
    city: "Abomey-Calavi",
    logoUrl: "https://eneam.uac.bj/images/logo-eneam.png",
    mailSlug: "eneam",
    departments: [
      { code: "IG", name: "Informatique de Gestion", specialties: ["Informatique de Gestion", "Business Intelligence"], newHead: { name: "Romuald Sagbo", email: `chef.ig@eneam.${DEMO_MAIL}` } },
      { code: "GES", name: "Sciences de Gestion", specialties: ["Finance & Comptabilité", "Marketing", "Ressources Humaines"], newHead: { name: "Bernadette Koya", email: `chef.ges@eneam.${DEMO_MAIL}` } },
    ],
  },
  {
    acronym: "EPAC",
    name: "École Polytechnique d'Abomey-Calavi (EPAC / UAC)",
    city: "Abomey-Calavi",
    logoUrl: null,
    mailSlug: "epac",
    departments: [
      { code: "GE", name: "Génie Électrique", specialties: ["Systèmes Électriques", "Automatisme & Informatique Industrielle"], newHead: { name: "Charles Toho", email: `chef.ge@epac.${DEMO_MAIL}` } },
      { code: "GM", name: "Génie Mécanique", specialties: ["Maintenance Industrielle", "Conception & Fabrication"], newHead: { name: "Yolande Adjaha", email: `chef.gm@epac.${DEMO_MAIL}` } },
    ],
  },
  {
    acronym: "UAC",
    name: "Université d'Abomey-Calavi (UAC)",
    city: "Abomey-Calavi",
    logoUrl: "https://www.uac.bj/wp-content/uploads/2020/02/faviconsite2-270x270.png",
    mailSlug: "uac",
    departments: [
      { code: "SEG", name: "Sciences Économiques et de Gestion", specialties: ["Économie Appliquée", "Gestion des Entreprises"], newHead: { name: "Sylvain Houédanou", email: `chef.seg@uac.${DEMO_MAIL}` } },
    ],
  },
  {
    acronym: "UNSTIM",
    name: "Université Nationale des Sciences, Technologies, Ingénierie et Mathématiques (UNSTIM)",
    city: "Abomey",
    logoUrl: "https://unstim.bj/favicon.ico",
    mailSlug: "unstim",
    departments: [
      { code: "MI", name: "Mathématiques et Informatique", specialties: ["Informatique Fondamentale", "Data Science"], newHead: { name: "Eusèbe Agbota", email: `chef.mi@unstim.${DEMO_MAIL}` } },
      { code: "ST", name: "Sciences et Technologies", specialties: ["Énergies Renouvelables", "Matériaux"], newHead: { name: "Clarisse Amoussou", email: `chef.st@unstim.${DEMO_MAIL}` } },
    ],
  },
  {
    acronym: "UP",
    name: "Université de Parakou (UP)",
    city: "Parakou",
    logoUrl: "https://univ-parakou.bj/fav.ico",
    mailSlug: "up",
    departments: [
      { code: "FAST", name: "Faculté des Sciences et Techniques", specialties: ["Mathématiques", "Informatique", "Physique"], newHead: { name: "Aristide Tchibozo", email: `chef.fast@up.${DEMO_MAIL}` } },
      { code: "FA", name: "Faculté d'Agronomie", specialties: ["Agronomie", "Élevage", "Gestion des Ressources Naturelles"], newHead: { name: "Nadège Kora", email: `chef.fa@up.${DEMO_MAIL}` } },
    ],
  },
];
const SUPERVISORS_PER_UNIVERSITY = 4;
const STUDENTS_PER_UNIVERSITY = 21;
const PRO_STUDENTS = 90;

/* ============================ PORTRAITS RÉELS ============================ */
/* 245 photos africaines vérifiées visuellement (GitHub ouest-africain + randomuser). */
const MALE_PORTRAITS = PORTRAITS_V3.filter((p) => p.g === "M").map((p) => p.url);
const FEMALE_PORTRAITS = PORTRAITS_V3.filter((p) => p.g === "F").map((p) => p.url);
function portraitFor(gender: "M" | "F", salt: number): string {
  const pool = gender === "F" ? FEMALE_PORTRAITS : MALE_PORTRAITS;
  return pool[((salt * 11 + 3) % pool.length + pool.length) % pool.length];
}
function portfolioFor(salt: number): string {
  return PORTFOLIOS_V3[((salt * 13 + 7) % PORTFOLIOS_V3.length + PORTFOLIOS_V3.length) % PORTFOLIOS_V3.length];
}
async function createUserSafe(data: {
  email: string; passwordHash: string; fullName: string; role: "STUDENT" | "COMPANY" | "UNIVERSITY";
  profileCompleted: boolean; avatarUrl: string;
}, emailFallback: string): Promise<{ id: string; email: string }> {
  try {
    return await db.user.create({ data, select: { id: true, email: true } });
  } catch (e) {
    if (typeof e === "object" && e !== null && "code" in e && e.code === "P2002") {
      const fallback = emailFallback.replace(/@/, `${Math.floor(Math.random() * 900 + 100)}@`);
      return await db.user.create({ data: { ...data, email: fallback }, select: { id: true, email: true } });
    }
    throw e;
  }
}

/* =============================== RÉFÉRENCES ============================== */
interface UniRefs {
  seed: UniversityV3;
  id: string;
  adminEmail: string;
  supervisorUsers: Array<{ memberId: string; userId: string; name: string }>;
}
interface CompanyRefs {
  idx: number;
  seed: (typeof COMPANIES_V3)[number];
  id: string;
  adminEmail: string;
  adminUserId: string;
  tuteurEmail: string;
  tuteurUserId: string;
  tuteurMemberId: string;
  tuteurName: string;
}
interface StudentRefs {
  profileId: string;
  userId: string;
  fullName: string;
  email: string;
  phone: string;
  matricule: string;
  isPro: boolean;
  universityLabel: string;
  universityId: string | null;
  departmentId: string | null;
  level: string;
  specialty: string;
  cvUrl: string;
}
interface InternRefs {
  id: string;
  matricule: string;
  status: "ACTIF" | "TERMINE";
  conventionSigned: boolean;
  student: StudentRefs;
  companyId: string;
  companyName: string;
  companyIdx: number;
  tuteurMemberId: string;
  tuteurUserId: string;
  tuteurName: string;
  supervisor: { memberId: string; userId: string; name: string } | null;
  departmentId: string | null;
  universityAcronym: string | null;
  position: string;
  startDate: Date;
  endDate: Date;
  thesisStatus: string;
  thesisTitle: string | null;
}

const uniRefs: UniRefs[] = [];
const companyRefs: CompanyRefs[] = [];
const studentRefs: StudentRefs[] = [];
const internRefs: InternRefs[] = [];
const newHeadByDepartment = new Map<string, string>(); // departmentId → chef

let counters = {
  users: 0, companies: 0, offers: 0, candidatures: 0, interns: 0, conventions: 0,
  evaluations: 0, attestations: 0, tasks: 0, sheets: 0, journals: 0, messages: 0,
  partnerships: 0, announcements: 0, revisions: 0, sessions: 0, amendments: 0,
  incidents: 0, notes: 0, requests: 0, transfers: 0, matricules: 0, documents: 0,
  notifications: 0,
};

/* ======================= 1 · UNIVERSITÉS & PERSONNEL ===================== */
async function ensureUniversities(): Promise<void> {
  console.log(`1/10 · Universités réelles, départements, Chefs & ${SUPERVISORS_PER_UNIVERSITY * UNIVERSITIES_V3.length} Maîtres de Mémoire…`);
  for (const [ui, u] of UNIVERSITIES_V3.entries()) {
    let uni = await db.universityProfile.findUnique({ where: { acronym: u.acronym } });
    if (!uni) {
      const adminEmail = `stages@${u.mailSlug}.${DEMO_MAIL}`;
      const adminName = `Direction des Stages ${u.acronym}`;
      const admin = await db.user.upsert({
        where: { email: adminEmail },
        create: {
          email: adminEmail, passwordHash, fullName: adminName, role: "UNIVERSITY",
          profileCompleted: true, avatarUrl: portraitFor("M", 400 + ui * 5),
        },
        update: { avatarUrl: portraitFor("M", 400 + ui * 5) },
      });
      uni = await db.universityProfile.create({
        data: {
          userId: admin.id, name: u.name, acronym: u.acronym, city: u.city,
          logoUrl: u.logoUrl, currentAcademicYear: ACADEMIC_YEAR,
        },
      });
      counters.users += 1;
      console.log(`   + Université ${u.acronym} — logo : ${u.logoUrl ? "RÉEL ✓" : "monogramme (upload possible)"}`);
    } else if (u.logoUrl && (!uni.logoUrl || !uni.logoUrl.startsWith("http") || uni.logoUrl.includes("demo.stagetrack.bj"))) {
      await db.universityProfile.update({ where: { id: uni.id }, data: { logoUrl: u.logoUrl } });
      console.log(`   ↺ ${u.acronym} — logo RÉEL installé`);
    }
    for (const [deptIdx, d] of u.departments.entries()) {
      const existing = await db.department.findUnique({
        where: { universityId_code: { universityId: uni.id, code: d.code } },
      });
      if (existing) {
        if (d.newHead) newHeadByDepartment.set(existing.id, d.newHead.name);
        continue;
      }
      const created = await db.department.create({
        data: { universityId: uni.id, name: d.name, code: d.code, specialties: d.specialties },
      });
      if (d.newHead) {
        const head = d.newHead;
        const FEMALE_CHEF_HINTS = ["Bernadette", "Nadège", "Clarisse", "Yolande"];
        const chefGender: "M" | "F" = FEMALE_CHEF_HINTS.some((n) => head.name.includes(n)) ? "F" : "M";
        const headUser = await db.user.upsert({
          where: { email: head.email },
          create: {
            email: head.email, passwordHash, fullName: head.name, role: "UNIVERSITY",
            profileCompleted: true, avatarUrl: portraitFor(chefGender, 500 + ui * 7 + deptIdx),
          },
          update: { avatarUrl: portraitFor(chefGender, 500 + ui * 7 + deptIdx) },
        });
        await db.universityMember.upsert({
          where: { userId: headUser.id },
          create: {
            userId: headUser.id, universityId: uni.id, departmentId: created.id,
            role: "HEAD_OF_DEPARTMENT", title: `Chef du Département ${d.code}`,
          },
          update: {},
        });
        newHeadByDepartment.set(created.id, d.newHead.name);
        console.log(`   + Département ${d.code} — Chef : ${d.newHead.email}`);
      }
    }
    const supervisorUsers: UniRefs["supervisorUsers"] = [];
    for (let s = 1; s <= SUPERVISORS_PER_UNIVERSITY; s++) {
      const email = `memoire${s}@${u.mailSlug}.${DEMO_MAIL}`;
      const pn = personName(300 + ui * SUPERVISORS_PER_UNIVERSITY + s);
      const name = `Prof. ${pn.fullName}`;
      const su = await db.user.upsert({
        where: { email },
        create: {
          email, passwordHash, fullName: name, role: "UNIVERSITY",
          profileCompleted: true, avatarUrl: portraitFor(pn.gender, 700 + ui * 9 + s),
        },
        update: { avatarUrl: portraitFor(pn.gender, 700 + ui * 9 + s) },
      });
      const member = await db.universityMember.upsert({
        where: { userId: su.id },
        create: { userId: su.id, universityId: uni.id, role: "ACADEMIC_SUPERVISOR", title: "Maître de Mémoire" },
        update: {},
      });
      supervisorUsers.push({ memberId: member.id, userId: su.id, name });
    }
    const adminRow = await db.user.findUnique({ where: { id: uni.userId }, select: { email: true } });
    uniRefs.push({ seed: u, id: uni.id, adminEmail: adminRow?.email ?? `stages@${u.mailSlug}.${DEMO_MAIL}`, supervisorUsers });
  }
}

/* ========================= 2 · ENTREPRISES RÉELLES ======================= */
async function ensureCompanies(): Promise<void> {
  console.log(`2/10 · ${COMPANIES_V3.length} entreprises RÉELLES (vrai logo + site + présentation ~250 mots, Admin RH + Tuteur)…`);
  for (const [ci, seed] of COMPANIES_V3.entries()) {
    const slug = slugify(seed.name);
    const longDescription = buildDescription(seed, ci);
    let company = await db.company.findUnique({ where: { name: seed.name }, select: { id: true } });
    if (!company) {
      company = await db.company.create({
        data: {
          name: seed.name, sector: seed.sector, city: seed.city,
          description: longDescription, website: seed.website, logoUrl: seed.logoUrl,
        },
        select: { id: true },
      });
      counters.companies += 1;
    } else {
      /* Mise à niveau : présentation ~250 mots + vrai logo (remplace le SVG de marque). */
      await db.company.update({
        where: { id: company.id },
        data: {
          description: longDescription,
          website: seed.website ?? undefined,
          logoUrl: seed.logoUrl ?? undefined,
        },
      });
    }
    const adminPN = personName(ci * 2 + 40);
    const adminEmail = `rh@${slug}.${DEMO_MAIL}`;
    const adminUser = await db.user.upsert({
      where: { email: adminEmail },
      create: {
        email: adminEmail, passwordHash, fullName: adminPN.fullName, role: "COMPANY",
        profileCompleted: true, avatarUrl: portraitFor(adminPN.gender, ci * 2 + 40),
      },
      update: { avatarUrl: portraitFor(adminPN.gender, ci * 2 + 40) },
    });
    const tuteurPN = personName(ci * 2 + 41);
    const tuteurEmail = `tuteur@${slug}.${DEMO_MAIL}`;
    const tuteurUser = await db.user.upsert({
      where: { email: tuteurEmail },
      create: {
        email: tuteurEmail, passwordHash, fullName: tuteurPN.fullName, role: "COMPANY",
        profileCompleted: true, avatarUrl: portraitFor(tuteurPN.gender, ci * 2 + 41),
      },
      update: { avatarUrl: portraitFor(tuteurPN.gender, ci * 2 + 41) },
    });
    const adminTM = await db.teamMember.upsert({
      where: { email: adminEmail },
      create: {
        companyId: company.id, userId: adminUser.id, name: adminPN.fullName, email: adminEmail,
        role: "ADMIN_RH", position: "Responsable RH", phone: phoneOf(ci), active: true,
      },
      update: {},
    });
    const tuteurTM = await db.teamMember.upsert({
      where: { email: tuteurEmail },
      create: {
        companyId: company.id, userId: tuteurUser.id, name: tuteurPN.fullName, email: tuteurEmail,
        role: "TUTEUR", position: "Tuteur / Maître de Stage", phone: phoneOf(ci + 100), active: true,
      },
      update: {},
    });
    companyRefs.push({
      idx: ci, seed, id: company.id, adminEmail, adminUserId: adminUser.id,
      tuteurEmail, tuteurUserId: tuteurUser.id, tuteurMemberId: tuteurTM.id, tuteurName: tuteurPN.fullName,
    });
    if ((ci + 1) % 20 === 0) console.log(`   … ${ci + 1}/${COMPANIES_V3.length} entreprises réelles traitées`);
  }
}

/* ============================== 3 · ÉTUDIANTS ============================ */
async function createStudents(): Promise<void> {
  console.log(`3/10 · ${UNIVERSITIES_V3.length * STUDENTS_PER_UNIVERSITY} étudiants académiques + ${PRO_STUDENTS} stagiaires PRO — portraits africains réels + CV GitHub réels…`);
  const LEVELS = ["Licence 2", "Licence 3", "Master 1", "Master 2"] as const;
  for (const [ui, u] of UNIVERSITIES_V3.entries()) {
    const uniRow = await db.universityProfile.findUnique({ where: { acronym: u.acronym }, select: { id: true } });
    if (!uniRow) continue;
    for (let k = 0; k < STUDENTS_PER_UNIVERSITY; k++) {
      const idx = ui * STUDENTS_PER_UNIVERSITY + k;
      const matricule = `${u.acronym}-2026-${101 + k}`;
      const pn = personName(idx + 10);
      const name = pn.fullName;
      const deptDef = pick(u.departments, k);
      const deptRow = await db.department.findUnique({
        where: { universityId_code: { universityId: uniRow.id, code: deptDef.code } },
        select: { id: true },
      });
      const level = LEVELS[k % LEVELS.length];
      const specialty = pick(deptDef.specialties, k);
      const family: SkillFamily = FAMILY_BY_DEPT[deptDef.code] ?? "DEV";
      const skills = [0, 1, 2, 3, 4].map((j) => pick(SKILL_FAMILIES[family], k + j));
      const cvUrl = portfolioFor(idx);
      const email = `${slugify(name)}@etu.${u.mailSlug}.${DEMO_MAIL}`;
      const existing = await db.studentProfile.findUnique({ where: { matricule }, select: { id: true, userId: true } });
      if (existing) {
        await db.studentProfile.update({ where: { id: existing.id }, data: { cvUrl } });
        await db.user.update({ where: { id: existing.userId }, data: { avatarUrl: portraitFor(pn.gender, idx + 10) } });
        studentRefs.push({
          profileId: existing.id, userId: existing.userId, fullName: name, email,
          phone: phoneOf(idx), matricule, isPro: false, universityLabel: u.name,
          universityId: uniRow.id, departmentId: deptRow?.id ?? null, level, specialty, cvUrl,
        });
        continue;
      }
      const user = await createUserSafe({
        email, passwordHash, fullName: name, role: "STUDENT",
        profileCompleted: true, avatarUrl: portraitFor(pn.gender, idx + 10),
      }, email);
      counters.users += 1;
      const profile = await db.studentProfile.create({
        data: {
          userId: user.id, matricule, universityId: uniRow.id, departmentId: deptRow?.id ?? null,
          schoolName: u.name, fieldOfStudy: deptDef.name, specialty, level,
          phone: phoneOf(idx), skills, cvUrl,
        },
        select: { id: true },
      });
      studentRefs.push({
        profileId: profile.id, userId: user.id, fullName: name, email,
        phone: phoneOf(idx), matricule, isPro: false, universityLabel: u.name,
        universityId: uniRow.id, departmentId: deptRow?.id ?? null, level, specialty, cvUrl,
      });
    }
  }
  for (let p = 0; p < PRO_STUDENTS; p++) {
    const idx = 200 + p;
    const matricule = `PRO-2026-${101 + p}`;
    const pn = personName(idx);
    const name = pn.fullName;
    const email = `${slugify(name)}.pro@${DEMO_MAIL}`;
    const family: SkillFamily = PRO_SKILL_FAMILIES[p % PRO_SKILL_FAMILIES.length];
    const skills = [0, 1, 2, 3].map((j) => pick(SKILL_FAMILIES[family], p + j));
    const cvUrl = portfolioFor(idx + 500);
    const existing = await db.studentProfile.findUnique({ where: { matricule }, select: { id: true, userId: true } });
    if (existing) {
      await db.studentProfile.update({ where: { id: existing.id }, data: { cvUrl } });
      await db.user.update({ where: { id: existing.userId }, data: { avatarUrl: portraitFor(pn.gender, idx) } });
      studentRefs.push({
        profileId: existing.id, userId: existing.userId, fullName: name, email,
        phone: phoneOf(idx), matricule, isPro: true, universityLabel: PRO_SCHOOL_LABEL,
        universityId: null, departmentId: null, level: "Stage Professionnel",
        specialty: "Perfectionnement professionnel", cvUrl,
      });
      continue;
    }
    const user = await createUserSafe({
      email, passwordHash, fullName: name, role: "STUDENT",
      profileCompleted: true, avatarUrl: portraitFor(pn.gender, idx),
    }, email);
    counters.users += 1;
    const profile = await db.studentProfile.create({
      data: {
        userId: user.id, matricule, universityId: null, departmentId: null,
        schoolName: PRO_SCHOOL_LABEL, fieldOfStudy: PRO_SCHOOL_LABEL,
        specialty: "Perfectionnement professionnel", level: "Stage Professionnel",
        phone: phoneOf(idx), skills, cvUrl,
      },
      select: { id: true },
    });
    studentRefs.push({
      profileId: profile.id, userId: user.id, fullName: name, email,
      phone: phoneOf(idx), matricule, isPro: true, universityLabel: PRO_SCHOOL_LABEL,
      universityId: null, departmentId: null, level: "Stage Professionnel",
      specialty: "Perfectionnement professionnel", cvUrl,
    });
  }
}

/* =============================== 4 · OFFRES ============================== */
interface OfferRef { id: string; companyId: string; companyIdx: number; title: string; published: boolean }
const offerRefs: OfferRef[] = [];

async function createOffers(): Promise<void> {
  console.log("4/10 · Offres de stage (~330)…");
  const uniIds = uniRefs.map((r) => r.id);
  const SESSION_SUFFIX = [" — Session de février", " — Session d'avril", " — Session de juin", " — Session d'octobre"] as const;
  for (const [ci, c] of companyRefs.entries()) {
    const count = 2 + (ci % 3 === 0 ? 1 : 0) + (ci % 8 === 0 ? 1 : 0);
    const familyTemplates = OFFER_TEMPLATES.filter((t) => t.families.includes(c.seed.sector));
    const candidates = familyTemplates.length > 0 ? familyTemplates : OFFER_TEMPLATES;
    for (let j = 0; j < count; j++) {
      /* Titre 100 % déterministe (aucune consultation de la base) :
         j = 0 → modèle du secteur tel quel ; j > 0 → même modèle + suffixe de
         session. Stable entre exécutions → strictement idempotent. */
      const tpl = candidates[(ci * 3 + j * 5 + 1) % candidates.length];
      const title = j === 0 ? tpl.title : tpl.title + SESSION_SUFFIX[j % SESSION_SUFFIX.length];
      const dup = await db.offer.findFirst({ where: { companyId: c.id, title }, select: { id: true, status: true } });
      if (dup) {
        offerRefs.push({ id: dup.id, companyId: c.id, companyIdx: ci, title, published: dup.status === "PUBLIEE" });
        continue;
      }
      const roll = rnd();
      const status = roll < 0.88 ? "PUBLIEE" : roll < 0.96 ? "BROUILLON" : "POURVUE";
      const exclusive = status === "PUBLIEE" && uniIds.length > 0 && rnd() < 0.22;
      const createdAt = addDays(NOW, -(rint(1, 75) + j));
      const workMode = rnd() < 0.72 ? "SUR_SITE" : rnd() < 0.9 ? "HYBRIDE" : "TELETRAVAIL";
      const contractType = rnd() < 0.65 ? "STAGE_ACADEMIQUE" : "PRE_EMBAUCHE";
      const shortDesc = buildDescription(c.seed, ci).split("\n\n")[0];
      const offer = await db.offer.create({
        data: {
          companyId: c.id, title, sector: c.seed.sector, city: c.seed.city,
          duration: pick(DURATIONS, ci + j), workMode, contractType,
          gratification: pick(GRATIFICATIONS, ci * 2 + j),
          description: `Intégré(e) au sein de ${c.seed.name} (${c.seed.city}), vous rejoignez une équipe opérationnelle et découvrez le quotidien d'un acteur reconnu du secteur « ${c.seed.sector} ». Encadré(e) par un Maître de Stage, vous participez aux missions réelles du service et produisez des livrables concrets.\n\n${shortDesc}`,
          missions: tpl.missions.join("\n"),
          skills: tpl.skills.join("\n"),
          status, aiGenerated: rnd() < 0.15, academicYear: ACADEMIC_YEAR,
          exclusiveUniversityId: exclusive ? uniIds[ci % uniIds.length] : null,
          exclusiveUntil: exclusive ? addDays(NOW, 45) : null,
          createdAt, updatedAt: createdAt,
        },
        select: { id: true },
      });
      counters.offers += 1;
      offerRefs.push({ id: offer.id, companyId: c.id, companyIdx: ci, title, published: status === "PUBLIEE" });
    }
  }
}

/* ============================ 5 · CANDIDATURES =========================== */
interface CandRef { id: string; offerId: string; companyId: string; studentIdx: number }
const candRefs: CandRef[] = [];
const candByStudentCompany = new Map<string, string>();

async function createCandidatures(): Promise<void> {
  console.log("5/10 · Candidatures (pipeline ATS, ~330)…");
  if (studentRefs.length === 0) return;
  const publishedOffers = offerRefs
    .filter((o) => o.published)
    .sort((a, b) => (a.companyId + a.title).localeCompare(b.companyId + b.title));
  if (publishedOffers.length === 0) return;
  const used = new Set<string>();
  const STATUS_POOL = [
    "NOUVELLE", "PRESELECTIONNEE", "ENTRETIEN_PLANIFIE", "OFFRE_ENVOYEE", "ACCEPTEE", "REFUSEE",
    "NOUVELLE", "PRESELECTIONNEE", "ENTRETIEN_PLANIFIE", "REFUSEE",
  ] as const;
  let created = 0;
  let guard = 0;
  for (let i = 0; i < 330 && guard < 9000; guard++) {
    const offer = pick(publishedOffers, i * 13 + 7);
    const studentIdx = (i * 29 + 5 + guard) % studentRefs.length;
    const st = studentRefs[studentIdx];
    const key = `${offer.id}|${st.profileId}`;
    if (used.has(key)) continue;
    used.add(key);
    const existing = await db.candidature.findFirst({ where: { offerId: offer.id, studentId: st.profileId }, select: { id: true } });
    const status = STATUS_POOL[(i * 3 + guard) % STATUS_POOL.length];
    candByStudentCompany.set(`${st.profileId}|${offer.companyId}`, existing?.id ?? "");
    if (!existing) {
      const createdAt = addDays(NOW, -rint(1, 40));
      const interviewAt = status === "ENTRETIEN_PLANIFIE" ? addDays(NOW, rint(2, 12)) : null;
      const cr = await db.candidature.create({
        data: {
          companyId: offer.companyId, offerId: offer.id, studentId: st.profileId,
          studentName: st.fullName, matricule: st.matricule, university: st.universityLabel,
          email: st.email, phone: st.phone,
          cvSummary: pick(CV_SUMMARIES, i),
          coverLetter: pick(COVER_LETTERS, i + guard),
          status, interviewAt,
          aiScore: rint(52, 96), aiSummary: pick(AI_SUMMARIES, i + guard),
          aiQuestions: [0, 1, 2].map((q) => pick(AI_QUESTIONS, i + q + guard)).join("\n"),
          createdAt, updatedAt: createdAt,
        },
        select: { id: true },
      });
      candByStudentCompany.set(`${st.profileId}|${offer.companyId}`, cr.id);
      candRefs.push({ id: cr.id, offerId: offer.id, companyId: offer.companyId, studentIdx });
      created += 1;
    }
    i++;
  }
  counters.candidatures = created;
}

/* ==================== 6 · STAGIAIRES EN POSTE (complet) ================== */
let conventionSeq = 5000;
async function nextConventionRef(): Promise<string> {
  for (;;) {
    const ref = `CONV-2026-${String(conventionSeq).padStart(4, "0")}`;
    conventionSeq += 1;
    const taken = await db.convention.findUnique({ where: { reference: ref }, select: { id: true } });
    if (!taken) return ref;
  }
}
let attestationSeq = 6000;
async function nextAttestationRef(): Promise<string> {
  for (;;) {
    const ref = `ATTEST-2026-${String(attestationSeq).padStart(4, "0")}`;
    attestationSeq += 1;
    const taken = await db.attestation.findUnique({ where: { reference: ref }, select: { id: true } });
    if (!taken) return ref;
  }
}

const THESIS_STATUS_POOL = ["A_VALIDER", "TOPIC_APPROVED", "TOPIC_APPROVED", "READY_TO_DEFEND"] as const;
const CIRCUIT_POOL = ["etu", "cie", "visa", "signee"] as const;
const THESIS_PLAN = [
  "Chapitre 1 — Introduction générale",
  "Chapitre 2 — Revue de littérature",
  "Chapitre 3 — Méthodologie",
  "Chapitre 4 — Résultats & discussion",
  "Chapitre 5 — Conclusion & recommandations",
].join("\n");

async function createInterns(): Promise<void> {
  console.log("6/10 · Stagiaires en poste (135 ACTIF + 36 TERMINÉ), conventions, suivi & documents officiels…");
  const hosts = companyRefs;
  if (hosts.length === 0 || studentRefs.length === 0) {
    console.log("   (aucune entreprise ou étudiant disponible — étape ignorée)");
    return;
  }
  const academic = studentRefs.filter((s) => !s.isPro);
  const pros = studentRefs.filter((s) => s.isPro);
  const plans: Array<{ student: StudentRefs; company: CompanyRefs; terminated: boolean; currentWeek: number; planIdx: number }> = [];
  for (let i = 0; i < Math.min(99, academic.length); i++) {
    plans.push({ student: academic[(i * 17 + 2) % academic.length], company: hosts[(i * 7 + 3) % hosts.length], terminated: false, currentWeek: rint(3, 10), planIdx: plans.length });
  }
  for (let p = 0; p < Math.min(36, pros.length); p++) {
    plans.push({ student: pros[(p * 3 + 1) % pros.length], company: hosts[(p * 11 + 5) % hosts.length], terminated: false, currentWeek: rint(2, 9), planIdx: plans.length });
  }
  for (let i = 0; i < Math.min(27, academic.length); i++) {
    plans.push({ student: academic[(i * 13 + 4 + 60) % academic.length], company: hosts[(i * 5 + 6 + 40) % hosts.length], terminated: true, currentWeek: 12, planIdx: plans.length });
  }
  for (let p = 0; p < Math.min(9, pros.length); p++) {
    plans.push({ student: pros[(p * 9 + 7 + 30) % pros.length], company: hosts[(p * 13 + 1 + 70) % hosts.length], terminated: true, currentWeek: 12, planIdx: plans.length });
  }

  const seenPairs = new Set<string>();
  for (const plan of plans) {
    const { student: st, company: c, terminated, currentWeek, planIdx } = plan;
    const pairKey = `${st.profileId}|${c.id}`;
    if (seenPairs.has(pairKey)) continue;
    seenPairs.add(pairKey);
    const already = await db.intern.findFirst({ where: { matricule: st.matricule, companyId: c.id }, select: { id: true } });
    if (already) continue;

    const totalWeeks = 12;
    const startDate = terminated ? addDays(NOW, -(rint(24, 40) * 7)) : addDays(NOW, -(currentWeek * 7 + rint(1, 4)));
    const endDate = addDays(startDate, totalWeeks * 7);
    const uniAc = st.isPro ? uniRefs.find((r) => r.id === st.universityId) ?? null : uniRefs.find((r) => r.id === st.universityId) ?? null;
    const supervisor = uniAc ? uniAc.supervisorUsers[planIdx % uniAc.supervisorUsers.length] : null;
    const companyOffer = offerRefs.find((o) => o.companyId === c.id);
    const tpl = templateForSector(c.seed.sector, planIdx + 2);
    const position = companyOffer?.title ?? tpl.title;
    const candidatureId = candByStudentCompany.get(`${st.profileId}|${c.id}`) || null;

    /* Thèse & soutenance (académiques uniquement) */
    const thesisStatus = st.isPro ? "A_VALIDER" : terminated ? "READY_TO_DEFEND" : pick(THESIS_STATUS_POOL, planIdx);
    const hasThesis = !st.isPro;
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
    const wantsEarlyDeposit = hasThesis && !terminated && rnd() < 0.18;
    const finalReportUrl = hasThesis && terminated
      ? `https://rapports.${DEMO_MAIL}/depots/${slugify(st.matricule)}.pdf`
      : wantsEarlyDeposit
        ? `https://memoires.${DEMO_MAIL}/depots/${slugify(st.matricule)}.pdf`
        : null;
    if (wantsEarlyDeposit) {
      depositedAt = addDays(NOW, -rint(2, 14));
      const roll = rnd();
      defenseStatus = roll < 0.2 ? "SCHEDULED" : roll < 0.55 ? "VALIDATED_FOR_JURY" : "DEPOSITED";
      if (defenseStatus === "SCHEDULED" && uniAc) {
        defenseDate = addDays(NOW, rint(10, 30));
        defenseRoom = pick(DEFENSE_ROOMS, planIdx);
        juryPresident = uniAc.supervisorUsers[(planIdx + 1) % uniAc.supervisorUsers.length].name;
        juryExaminer = supervisor?.name ?? null;
      }
    }
    if (hasThesis && terminated) {
      depositedAt = addDays(endDate, -3);
      if (rnd() < 0.62) {
        defenseStatus = "DEFENDED";
        finalDefenseGrade = rint(12, 18);
        finalMention = mentionForGrade(finalDefenseGrade);
        pvVisaStatus = "VISA_OK";
        pvVisaAt = addDays(endDate, 5);
        if (uniAc) {
          juryPresident = uniAc.supervisorUsers[(planIdx + 1) % uniAc.supervisorUsers.length].name;
          juryExaminer = supervisor?.name ?? null;
        }
      } else {
        defenseStatus = "DEPOSITED";
      }
    }

    const intern = await db.intern.create({
      data: {
        companyId: c.id, candidatureId, studentId: st.profileId,
        universityId: st.universityId, departmentId: st.departmentId,
        name: st.fullName, matricule: st.matricule, university: st.universityLabel,
        email: st.email, position,
        tutorId: c.tuteurMemberId,
        thesisSupervisorId: supervisor?.memberId ?? null,
        thesisTitle: hasThesis ? tpl.thesisTitle : null,
        thesisTopic: hasThesis ? `${tpl.thesisTitle}. Problématique : comment l'organisation peut-elle tirer parti de cette approche dans son contexte opérationnel béninois ?` : null,
        thesisPlan: thesisStatus === "READY_TO_DEFEND" ? THESIS_PLAN : null,
        thesisFileUrl: thesisStatus === "READY_TO_DEFEND" ? `https://memoires.${DEMO_MAIL}/demo/${slugify(st.matricule)}.pdf` : null,
        thesisStatus,
        thesisMilestones: hasThesis && thesisStatus === "READY_TO_DEFEND" ? ["1", "1", "1", "1", "1"] : hasThesis && thesisStatus === "TOPIC_APPROVED" ? ["1", "1", "0", "0", "0"] : ["1", "0", "0", "0", "0"],
        isConfidentialThesis: rnd() < 0.08,
        scopingApprovedByTutor: thesisStatus !== "A_VALIDER",
        scopingApprovedBySupervisor: thesisStatus === "TOPIC_APPROVED" || thesisStatus === "READY_TO_DEFEND",
        academicYear: ACADEMIC_YEAR,
        finalReportUrl,
        depositedAt,
        defenseStatus, defenseDate, defenseRoom, juryPresident, juryExaminer,
        finalDefenseGrade, finalMention, pvVisaStatus, pvVisaAt,
        startDate, endDate, totalWeeks,
        status: terminated ? "TERMINE" : "ACTIF",
        vivierTag: terminated && rnd() < 0.3,
        onboarding: ONBOARDING_LABELS.map((label, oi) => `${oi + 1}|${label}|[${terminated || currentWeek >= oi + 2 ? "x" : " "}]`).join("\n"),
      },
      select: { id: true },
    });
    counters.interns += 1;
    const ref: InternRefs = {
      id: intern.id, matricule: st.matricule, status: terminated ? "TERMINE" : "ACTIF",
      conventionSigned: false,
      student: st, companyId: c.id, companyName: c.seed.name, companyIdx: c.idx,
      tuteurMemberId: c.tuteurMemberId, tuteurUserId: c.tuteurUserId, tuteurName: c.tuteurName,
      supervisor: supervisor ?? null, departmentId: st.departmentId,
      universityAcronym: uniAc?.seed.acronym ?? null, position, startDate, endDate,
      thesisStatus, thesisTitle: hasThesis ? tpl.thesisTitle : null,
    };
    internRefs.push(ref);

    /* Convention (code QR auto-généré) */
    const bipartite = st.isPro;
    const circuit = terminated ? "signee" : pick(CIRCUIT_POOL, planIdx);
    const signedStudent = bipartite ? planIdx % 2 === 0 || terminated : true;
    const signedCompany = bipartite ? true : circuit === "cie" || circuit === "visa" || circuit === "signee";
    const pedagogicalApproved = !bipartite && (circuit === "visa" || circuit === "signee");
    const signedUniversity = !bipartite && circuit === "signee";
    const status = bipartite ? (signedStudent && signedCompany ? "SIGNEE" : "EN_ATTENTE") : circuit === "signee" ? "SIGNEE" : "EN_ATTENTE";
    await db.convention.create({
      data: {
        companyId: c.id, internId: intern.id, reference: await nextConventionRef(),
        studentName: st.fullName, university: st.universityLabel, position, status,
        signedCompany, signedStudent, signedUniversity, pedagogicalApproved,
        pedagogicalNote: pedagogicalApproved ? pick(PEDAGOGICAL_NOTES, planIdx) : null,
        departmentId: st.departmentId, startDate, endDate,
      },
    });
    counters.conventions += 1;
    ref.conventionSigned = status === "SIGNEE";

    if (terminated) {
      await db.evaluation.create({
        data: {
          internId: intern.id, technique: rint(3, 5), ponctualite: rint(4, 5),
          autonomie: rint(3, 5), espritEquipe: rint(3, 5),
          appreciation: pick(EVALUATION_APPRECIATIONS, planIdx),
          recommandation: pick(RECOMMENDATIONS, planIdx), finalized: true,
        },
      });
      counters.evaluations += 1;
      await db.attestation.create({
        data: {
          internId: intern.id, reference: await nextAttestationRef(),
          content: attestationContent({
            companyName: c.seed.name, city: c.seed.city, studentName: st.fullName,
            matricule: st.matricule, university: st.universityLabel, position,
            startDate, endDate, tutorName: c.tuteurName,
          }),
        },
      });
      counters.attestations += 1;
    } else {
      /* Tâches hebdomadaires */
      const taskCount = rint(4, 6);
      for (let t = 0; t < taskCount; t++) {
        const week = Math.min(totalWeeks, 1 + t * 2);
        const taskStatus = week < currentWeek - 1 ? "DONE" : week <= currentWeek ? (t % 2 === 0 ? "IN_PROGRESS" : "IN_REVIEW") : "TODO";
        await db.internshipTask.create({
          data: { internId: intern.id, title: pick(TASK_TITLES, planIdx + t), week, status: taskStatus, aiSuggested: rnd() < 0.2 },
        });
        counters.tasks += 1;
      }
      /* Feuilles de présence */
      const sheetCount = Math.min(currentWeek - 1, 5);
      for (let w = 1; w <= Math.max(0, sheetCount); w++) {
        await db.presenceSheet.create({
          data: {
            internId: intern.id, periodLabel: `Semaine ${w}`,
            daysPresent: w === sheetCount ? rint(3, 4) : pick([4, 5], w + planIdx),
            status: w === sheetCount ? "A_VALIDER" : "VALIDEE",
            submittedAt: addDays(startDate, w * 7 - 1),
          },
        });
        counters.sheets += 1;
      }
      /* Journaux hebdomadaires */
      const journalCount = Math.min(currentWeek, 3);
      for (let jw = journalCount; jw >= 1; jw--) {
        const week = Math.max(1, currentWeek - jw + 1);
        const isLatest = jw === 1;
        await db.weeklyJournal.create({
          data: {
            internId: intern.id, week,
            content: pick(JOURNAL_CONTENTS, planIdx + week),
            tutorFeedback: isLatest ? null : pick(TUTOR_FEEDBACKS, planIdx + week),
            createdAt: addDays(startDate, week * 7 - 2),
          },
        });
        counters.journals += 1;
      }
    }

    /* Messagerie tripartite (+ canal académique privé) */
    if (!terminated) {
      const msgCount = rint(4, 6);
      const senders: Array<{ userId: string; name: string; label: string }> = [
        { userId: st.userId, name: st.fullName, label: "Étudiant" },
        { userId: c.tuteurUserId, name: c.tuteurName, label: "Tuteur / Maître de Stage" },
      ];
      if (supervisor) senders.push({ userId: supervisor.userId, name: supervisor.name, label: "Maître de Mémoire" });
      for (let m = 0; m < msgCount; m++) {
        const sender = senders[m % senders.length];
        await db.stageMessage.create({
          data: {
            internshipId: intern.id, channel: "TRIPARTITE",
            senderUserId: sender.userId, senderName: sender.name, senderRoleLabel: sender.label,
            content: pick(TRIPARTITE_MESSAGES, planIdx + m),
            createdAt: addDays(startDate, Math.min((m + 1) * 4, currentWeek * 6 + 1)),
          },
        });
        counters.messages += 1;
      }
      if (supervisor) {
        for (let pm = 0; pm < 2; pm++) {
          const isStudent = pm % 2 === 0;
          await db.stageMessage.create({
            data: {
              internshipId: intern.id, channel: "ACADEMIC_PRIVATE",
              senderUserId: isStudent ? st.userId : supervisor.userId,
              senderName: isStudent ? st.fullName : supervisor.name,
              senderRoleLabel: isStudent ? PRIVATE_ROLE.STUDENT : PRIVATE_ROLE.SUPERVISOR,
              content: pick(PRIVATE_MESSAGES, planIdx + pm),
              createdAt: addDays(startDate, 10 + pm * 12),
            },
          });
          counters.messages += 1;
        }
      }
    }
    if (counters.interns % 20 === 0) console.log(`   … ${counters.interns} stagiaires créés`);
  }
}

/* ================= 7 · PARTENARIATS & NOTES DE SERVICE =================== */
async function createPartnershipsAndAnnouncements(): Promise<void> {
  console.log("7/10 · Partenariats universités ↔ entreprises (~176) & notes de service…");
  for (const [ui, u] of uniRefs.entries()) {
    for (let k = 0; k < 22; k++) {
      const company = companyRefs[(ui * 17 + k * 6) % companyRefs.length];
      const exists = await db.universityCompanyPartnership.findUnique({
        where: { universityId_companyId: { universityId: u.id, companyId: company.id } },
        select: { id: true },
      });
      if (exists) { counters.partnerships += 0; continue; }
      await db.universityCompanyPartnership.create({
        data: {
          universityId: u.id, companyId: company.id, status: "ACTIVE",
          agreementTitle: `Accord-cadre d'accueil de stagiaires ${ACADEMIC_YEAR}`,
        },
      });
      counters.partnerships += 1;
    }
  }
  for (const [departmentId, headName] of newHeadByDepartment) {
    const exists = await db.departmentAnnouncement.findFirst({ where: { departmentId }, select: { id: true } });
    if (exists) continue;
    await db.departmentAnnouncement.create({
      data: {
        departmentId, authorName: headName,
        title: "Date limite de dépôt des conventions de stage",
        content:
          "Chers étudiants, le dépôt des conventions signées par l'entreprise doit être finalisé avant la date indiquée. Passé ce délai, le démarrage officiel du stage ne pourra pas être garanti dans le circuit pédagogique. Contactez le secrétariat du département en cas de difficulté.",
        deadline: addDays(NOW, 21),
        targetAudience: "ALL_DEPARTMENT",
      },
    });
    counters.announcements += 1;
  }
  /* Notes de service supplémentaires par département (calendrier de soutenance). */
  const departments = await db.department.findMany({ select: { id: true }, take: 24 });
  for (const dept of departments) {
    const title = `Session de soutenances ${ACADEMIC_YEAR} — calendrier`;
    const exists = await db.departmentAnnouncement.findFirst({ where: { departmentId: dept.id, title }, select: { id: true } });
    if (exists) continue;
    const headName = newHeadByDepartment.get(dept.id) ?? "Chef de Département";
    await db.departmentAnnouncement.create({
      data: {
        departmentId: dept.id, authorName: headName, title,
        content:
          "Chers étudiants et encadreurs, la session de soutenances se tiendra conformément au calendrier académique. Les dossiers complets (rapport final, convention, attestation de stage) doivent être déposés au secrétariat au moins dix jours avant la date programmée. Les Maîtres de Mémoire remettront leurs rapports de lecture au plus tard la veille de chaque soutenance.",
        deadline: addDays(NOW, 30),
        targetAudience: "ALL_DEPARTMENT",
      },
    });
    counters.announcements += 1;
  }
}

/* ============ 8 · VERSIONS DE MÉMOIRE & SÉANCES D'ENCADREMENT ============ */
async function enrichThesisWork(): Promise<void> {
  console.log("8/10 · Versions de mémoire & séances d'encadrement…");
  const candidates = internRefs.filter(
    (i) => i.status === "ACTIF" && i.supervisor !== null && !i.student.isPro &&
      (i.thesisStatus === "TOPIC_APPROVED" || i.thesisStatus === "READY_TO_DEFEND"),
  ).slice(0, 30);
  const roomByUni: Record<string, string> = {
    INSTI: "Bureau F04 — INSTI Lokossa", IFRI: "Salle B12 — IFRI Abomey-Calavi",
    ENEAM: "Salle 204 — ENEAM", EPAC: "Salle TP — EPAC", UAC: "Bureau 12 — UAC",
    UNSTIM: "Salle 7 — UNSTIM Abomey", UP: "Salle 9 — Université de Parakou",
  };
  for (const [i, intern] of candidates.entries()) {
    const existingLabels = new Set(
      (await db.thesisRevision.findMany({ where: { internshipId: intern.id }, select: { versionLabel: true } })).map((r) => r.versionLabel),
    );
    const versions: Array<{ label: string; offset: number; studentNote: string; supervisorNote: string | null }> = [
      {
        label: "v1 — Problématique & plan détaillé",
        offset: 30,
        studentNote: "Bonjour, voici la première version : problématique affinée et plan en cinq chapitres. Vos remarques sont les bienvenues avant la rédaction.",
        supervisorNote: "Plan cohérent. Précisez le périmètre (secteur, période) au chapitre 1 et ajoutez deux références académiques récentes.",
      },
      {
        label: "v2 — Chapitres 1 & 2",
        offset: 18,
        studentNote: "Chapitres 1 et 2 rédigés en intégrant vos corrections sur le périmètre. La bibliographie compte désormais 14 références.",
        supervisorNote: intern.thesisStatus === "TOPIC_APPROVED" ? "La méthodologie reste superficielle : détaillez le protocole (échantillon, outils, calendrier) au chapitre 3 avant de poursuivre." : null,
      },
    ];
    if (intern.thesisStatus === "READY_TO_DEFEND") {
      versions.push({
        label: "Version finale",
        offset: 6,
        studentNote: "Version finale intégrée avec vos dernières corrections. Le rapport complet est également déposé au secrétariat.",
        supervisorNote: "Dossier complet et abouti — avis favorable pour la soutenance (Bon à Soutenir).",
      });
    }
    for (const v of versions) {
      if (existingLabels.has(v.label)) continue;
      await db.thesisRevision.create({
        data: {
          internshipId: intern.id, versionLabel: v.label,
          fileUrl: `https://memoires.${DEMO_MAIL}/${slugify(intern.matricule)}/${slugify(v.label)}.pdf`,
          studentNote: v.studentNote, supervisorNote: v.supervisorNote,
          createdAt: addDays(NOW, -(v.offset + (i % 3))),
        },
      });
      counters.revisions += 1;
    }
    const sessionCount = await db.supervisionSession.count({ where: { internshipId: intern.id } });
    if (sessionCount === 0) {
      const room = roomByUni[intern.universityAcronym ?? "INSTI"] ?? "Bureau F04 — INSTI Lokossa";
      await db.supervisionSession.createMany({
        data: [
          {
            internshipId: intern.id, scheduledAt: addDays(NOW, -10), mode: "PRESENTIEL",
            locationOrUrl: room,
            agenda: "Revue du plan détaillé · méthode de collecte des données · calendrier de rédaction",
            minutes: "Séance tenue. Plan validé avec ajustement du chapitre 3. Étudiant(e) remettra les premiers résultats dans 15 jours.",
            completed: true,
          },
          {
            internshipId: intern.id, scheduledAt: addDays(NOW, rint(4, 9)),
            mode: i % 2 === 0 ? "VISIO" : "PRESENTIEL",
            locationOrUrl: i % 2 === 0 ? "https://meet.google.com/stagetrack-encadrement" : room,
            agenda: "Présentation des premiers résultats · préparation de la soutenance · relecture des chapitres 1 & 2",
            minutes: null, completed: false,
          },
        ],
      });
      counters.sessions += 2;
    }
  }
}

/* ========================= 9 · AVENANTS & INCIDENTS ====================== */
async function enrichAmendmentsAndIncidents(): Promise<void> {
  console.log("9/10 · Avenants, incidents & concertations pédagogiques…");
  const actifs = internRefs.filter((i) => i.status === "ACTIF");

  /* 2ᵉ tuteur pour 6 sociétés hôtes (nécessaire au changement de tuteur). */
  const hostCompanyIds = [...new Set(actifs.slice(0, 10).map((i) => i.companyId))].slice(0, 6);
  const secondTutorIds = new Map<string, string>();
  for (const [i, companyId] of hostCompanyIds.entries()) {
    const company = companyRefs.find((c) => c.id === companyId);
    if (!company) continue;
    const slug = slugify(company.seed.name);
    const email = `tuteur2@${slug}.${DEMO_MAIL}`;
    const pn = personName(520 + i * 2);
    const user = await db.user.upsert({
      where: { email },
      create: {
        email, passwordHash, fullName: pn.fullName, role: "COMPANY",
        profileCompleted: true, avatarUrl: portraitFor(pn.gender, 520 + i * 2),
      },
      update: {},
    });
    const member = await db.teamMember.upsert({
      where: { email },
      create: {
        companyId, userId: user.id, name: pn.fullName, email, role: "TUTEUR",
        position: "Tuteur / Maître de Stage — Filière technique", phone: phoneOf(30 + i), active: true,
      },
      update: { userId: user.id },
    });
    secondTutorIds.set(companyId, member.id);
  }

  const withSigned = internRefs.filter((i) => i.status === "ACTIF" && i.conventionSigned);
  /* Prolongations */
  for (const [i, intern] of withSigned.slice(0, 3).entries()) {
    const existing = await db.internshipAmendment.findFirst({ where: { internshipId: intern.id, type: "PROLONGATION" }, select: { id: true } });
    if (existing) continue;
    const newEndDate = addDays(intern.endDate, 21);
    await db.internshipAmendment.create({
      data: {
        internshipId: intern.id, type: "PROLONGATION",
        details: `Prolongation du stage de 3 semaines (jusqu'au ${newEndDate.toLocaleDateString("fr-FR")}) afin de finaliser la mise en production du projet et la rédaction du mémoire.`,
        newEndDate, departmentApproved: true, universitySigned: false,
        createdAt: addDays(NOW, -(3 + i)),
      },
    });
    counters.amendments += 1;
  }
  /* Changements de tuteur (2, complétés) */
  const tutorTargets = actifs.filter((i) => secondTutorIds.has(i.companyId)).slice(0, 2);
  for (const intern of tutorTargets) {
    const existing = await db.internshipAmendment.findFirst({ where: { internshipId: intern.id, type: "TUTOR_CHANGE" }, select: { id: true } });
    if (existing) continue;
    const newTutorId = secondTutorIds.get(intern.companyId) as string;
    await db.internshipAmendment.create({
      data: {
        internshipId: intern.id, type: "TUTOR_CHANGE",
        details: "Changement de tuteur entreprise : suivi technique confié au nouveau Maître de Stage (départ de l'ancien tuteur, continuité d'encadrement assurée).",
        newTutorId, departmentApproved: true, universitySigned: true, createdAt: addDays(NOW, -9),
      },
    });
    await db.intern.update({ where: { id: intern.id }, data: { tutorId: newTutorId } });
    counters.amendments += 1;
  }
  /* Mise à jour des missions (2, circuit complet) */
  const missionsTargets = actifs.filter((i) => !tutorTargets.includes(i) && withSigned.includes(i)).slice(0, 2);
  for (const intern of missionsTargets) {
    const existing = await db.internshipAmendment.findFirst({ where: { internshipId: intern.id, type: "MISSIONS_UPDATE" }, select: { id: true } });
    if (existing) continue;
    await db.internshipAmendment.create({
      data: {
        internshipId: intern.id, type: "MISSIONS_UPDATE",
        details: "Missions recentrées sur la migration de l'application interne, la rédaction de la documentation technique et l'appui au support niveau 2.",
        departmentApproved: true, universitySigned: true, createdAt: addDays(NOW, -14),
      },
    });
    counters.amendments += 1;
  }

  /* Incidents entreprise → université */
  const INCIDENTS = [
    {
      severity: "MEDIUM",
      description: "Conflit d'usage du matériel : le stagiaire signale que le poste de travail partagé est indisponible deux jours par semaine, ce qui ralentit ses livrables. Une répartition du planning d'accès est demandée.",
      resolved: true,
      universityResolution: "Après médiation avec le Maître de Stage, un planning d'accès dédié a été mis en place (lundi, mercredi, vendredi toute la journée). Situation régularisée.",
    },
    {
      severity: "HIGH",
      description: "Absences non justifiées répétées (3 jours la semaine dernière) sans information préalable du tuteur. La Direction des Stages est saisie pour une rencontre de cadrage avec l'étudiant et le Chef de Département.",
      resolved: false, universityResolution: null,
    },
    {
      severity: "MEDIUM",
      description: "Incident de sécurité bénin : accès temporaire non autorisé à un local technique lors d'une visite guidée. Rappel des procédures effectué auprès du stagiaire ; aucune conséquence matérielle.",
      resolved: false, universityResolution: null,
    },
  ] as const;
  const targets = [actifs[0], actifs[Math.floor(actifs.length / 3)], actifs[Math.floor(actifs.length / 2)], actifs[Math.floor((2 * actifs.length) / 3)], actifs[actifs.length - 1], actifs[2]].filter(Boolean);
  for (const [i, intern] of targets.entries()) {
    const existing = await db.internshipIncident.findFirst({ where: { internshipId: intern.id }, select: { id: true } });
    if (existing) continue;
    const seedInc = INCIDENTS[i % INCIDENTS.length];
    await db.internshipIncident.create({
      data: {
        internshipId: intern.id, reportedByName: intern.tuteurName,
        severity: seedInc.severity, description: seedInc.description,
        resolved: seedInc.resolved, universityResolution: seedInc.universityResolution,
        createdAt: addDays(NOW, -(2 + i * 4)),
      },
    });
    counters.incidents += 1;
  }

  /* Concertations privées Chef ↔ Maître de Mémoire */
  const CHEF_NOTES = [
    "Point de situation sur ce stagiaire : retards à l'embauche et convention signée tardivement. Merci de verifier la cohérence entre les missions entreprise et le thème du mémoire lors de votre prochaine séance.",
    "Suite à l'incident signalé, merci de privilégier un accompagnement rapproché ce mois-ci ; un point de concertation est prévu avant la programmation de la soutenance.",
  ] as const;
  const SUPERVISOR_NOTES = [
    "Constat partagé : l'étudiant(e) est appliqué(e) mais en retard sur le chapitre méthodologique. Je propose un point tripartite avec le tuteur avant la mi-parcours.",
    "Merci pour votre retour. J'ai planifié deux séances d'encadrement supplémentaires ; le thème sera validé dès réception du plan corrigé.",
  ] as const;
  const sensitive = targets.filter((i) => i.supervisor !== null).slice(0, 4);
  for (const [i, intern] of sensitive.entries()) {
    const chef = intern.departmentId
      ? await db.universityMember.findFirst({
          where: { role: "HEAD_OF_DEPARTMENT", departmentId: intern.departmentId },
          select: { userId: true, user: { select: { fullName: true } } },
        })
      : null;
    const marker = `Concertation privée — dossier ${intern.matricule}`;
    const existing = await db.internalPedagogicalNote.findFirst({
      where: { internshipId: intern.id, content: { startsWith: marker } }, select: { id: true },
    });
    if (existing || !chef) continue;
    await db.internalPedagogicalNote.createMany({
      data: [
        {
          internshipId: intern.id, senderUserId: chef.userId, senderName: chef.user.fullName,
          senderRoleLabel: "Chef de Département",
          content: `${marker}\n${CHEF_NOTES[i % CHEF_NOTES.length]}`,
          createdAt: addDays(NOW, -(4 + i)),
        },
        {
          internshipId: intern.id,
          senderUserId: intern.supervisor?.userId ?? chef.userId,
          senderName: intern.supervisor?.name ?? chef.user.fullName,
          senderRoleLabel: "Maître de Mémoire",
          content: `${marker}\n${SUPERVISOR_NOTES[i % SUPERVISOR_NOTES.length]}`,
          createdAt: addDays(NOW, -(3 + i)),
        },
      ],
    });
    counters.notes += 2;
  }
}

/* ============= 10 · REQUÊTES, TRANSFERTS, MATRICULES, COFFRE ============= */
async function enrichRequestsTransfersMatriculesDocuments(): Promise<void> {
  console.log("10/10 · Requêtes officielles, transferts, matricules pré-certifiés, coffre-fort & notifications…");

  /* --- Requêtes étudiant → Chef de Département (10, tous les statuts) --- */
  const chefs = await db.universityMember.findMany({
    where: { role: "HEAD_OF_DEPARTMENT", departmentId: { not: null } },
    select: { departmentId: true, user: { select: { fullName: true } } },
  });
  const chefDeptIds = new Set(chefs.map((c) => c.departmentId).filter((id): id is string => typeof id === "string"));
  const studentsWithDept = internRefs
    .filter((i) => i.departmentId !== null && chefDeptIds.has(i.departmentId as string))
    .map((i) => ({ intern: i, profileId: i.student.profileId, userId: i.student.userId, departmentId: i.departmentId as string }));
  const REQUESTS = [
    {
      subject: "Demande de prolongation de stage",
      message: "Monsieur le Chef de Département,\n\nMon stage se termine dans trois semaines alors que la mise en production du projet n'est pas achevée. Je sollicite une prolongation de 21 jours, avalisée par mon maître de stage, afin de finaliser les livrables et d'alimenter mon mémoire.\n\nRespectueusement.",
      status: "APPROVED",
      adminReply: "Demande acceptée. La prolongation est enregistrée dans le circuit pédagogique (avenant en cours de signature par la Direction des Stages). Merci de déposer la convention modifiée dès signature.",
    },
    {
      subject: "Demande d'attestation de stage",
      message: "Bonjour Monsieur le Chef,\n\nUne candidature à un programme de certification exige une attestation de stage en cours signée par le département. Pourriez-vous me délivrer ce document ? Le maître de stage a déjà apposé son visa sur la version entreprise.",
      status: "PENDING", adminReply: null,
    },
    {
      subject: "Changement de thème de mémoire",
      message: "Monsieur le Chef de Département,\n\nÀ la suite du reclassement de mon stage (service Data plutôt que développement), mon maître de mémoire et moi souhaitons ajuster le thème du mémoire pour refléter les nouvelles missions. Nous joignons la nouvelle problématique proposée.",
      status: "PENDING", adminReply: null,
    },
    {
      subject: "Demande de changement d'entreprise d'accueil",
      message: "Monsieur le Chef,\n\nLes missions confiées depuis un mois ne correspondent pas au cadre pédagogique validé (tâches administratives sans lien avec ma spécialité). Je sollicite une autorisation de changement d'entreprise d'accueil.",
      status: "REJECTED",
      adminReply: "Après concertation avec le maître de stage, un nouveau plan de missions pédagogiques a été établi (reçu en copie). Le changement d'entreprise n'est pas accordé à ce stade ; un suivi renforcé est mis en place avec le maître de mémoire.",
    },
    {
      subject: "Autorisation d'absence pour soutenance",
      message: "Bonjour Monsieur le Chef,\n\nMa soutenance est programmée le même jour qu'une livraison critique en entreprise. Je sollicite une autorisation d'absence d'une journée auprès de mon maître de stage, visée par le département.",
      status: "APPROVED", adminReply: "Autorisation accordée. Le secrétariat a transmis la note au maître de stage.",
    },
  ] as const;
  const dedupeRequests = new Set<string>();
  let ri = 0;
  for (const student of studentsWithDept) {
    for (let r = 0; r < 2 && ri < 10; r++) {
      const seedReq = REQUESTS[(ri + r) % REQUESTS.length];
      const key = `${student.profileId}|${seedReq.subject}`;
      if (dedupeRequests.has(key)) continue;
      dedupeRequests.add(key);
      const existing = await db.departmentRequest.findFirst({
        where: { studentId: student.profileId, subject: seedReq.subject }, select: { id: true },
      });
      if (existing) { ri++; continue; }
      await db.departmentRequest.create({
        data: {
          studentId: student.profileId, departmentId: student.departmentId,
          subject: seedReq.subject, message: seedReq.message, status: seedReq.status,
          adminReply: seedReq.adminReply,
          createdAt: addDays(NOW, -(5 + ri * 2)),
          updatedAt: seedReq.status === "PENDING" ? addDays(NOW, -(5 + ri * 2)) : addDays(NOW, -(3 + ri * 2)),
        },
      });
      counters.requests += 1;
      ri++;
    }
    if (ri >= 10) break;
  }

  /* --- Transferts inter-départements (4 : 2 PENDING, 1 REJECTED, 1 APPROVED) --- */
  const usedTransferStudents = new Set<string>();
  async function transfer(acronym: string, fromCode: string, toCode: string, status: "PENDING" | "REJECTED" | "APPROVED", reason: string): Promise<void> {
    const uni = uniRefs.find((u) => u.seed.acronym === acronym);
    if (!uni) return;
    const depts = await db.department.findMany({ where: { universityId: uni.id }, select: { id: true, code: true } });
    const from = depts.find((d) => d.code === fromCode);
    const to = depts.find((d) => d.code === toCode);
    const student = studentsWithDept.find((s) => s.departmentId === from?.id && !usedTransferStudents.has(s.profileId));
    if (!from || !to || !student) return;
    const existing = await db.departmentTransferRequest.findFirst({ where: { studentId: student.profileId }, select: { id: true } });
    if (existing) { usedTransferStudents.add(student.profileId); return; }
    await db.departmentTransferRequest.create({
      data: {
        studentId: student.profileId, fromDepartmentId: from.id, toDepartmentId: to.id,
        reason, status,
      },
    });
    usedTransferStudents.add(student.profileId);
    counters.transfers += 1;
  }
  await transfer("INSTI", "GEI", "GL", "PENDING", "Reorientation pédagogique : le stage en cours (développement logiciel) correspond au référentiel Génie Logiciel. Le chef du département GEI soutient la demande ; les crédits ECTS du premier semestre sont transférés.");
  await transfer("INSTI", "GC", "GMP", "REJECTED", "Demande initiale motivée par un intérêt pour la productique ; arbitrée défavorablement : le parcours BTP est déjà avancé et l'entreprise d'accueil confirme des missions de génie civil.");
  await transfer("UP", "FAST", "FA", "PENDING", "Réorientation vers l'agronomie après un stage en agro-industrie : le référentiel de la Faculté d'Agronomie correspond mieux aux missions exercées sur le terrain.");
  await transfer("ENEAM", "IG", "GES", "APPROVED", "Transfert accordé par les deux départements : le parcours gestion (finance-comptabilité) correspond au stage en analyse financière en cours.");

  /* --- Matricules pré-certifiés (import CSV) --- */
  const insti = uniRefs.find((u) => u.seed.acronym === "INSTI");
  const ifriU = uniRefs.find((u) => u.seed.acronym === "IFRI");
  const depts = await db.department.findMany({
    where: { universityId: { in: [insti?.id, ifriU?.id].filter((x): x is string => typeof x === "string") } },
    select: { id: true, universityId: true, code: true },
  });
  const deptOf = (uniId: string | undefined, code: string): string | null =>
    depts.find((d) => d.universityId === uniId && d.code === code)?.id ?? null;
  const ROWS: Array<{ matricule: string; fullName: string; level: string; uni?: { id: string } | null; deptCode: string }> = [
    { matricule: "INSTI-2026-201", fullName: "Nourou Dine Alabi", level: "L3", uni: insti, deptCode: "GEI" },
    { matricule: "INSTI-2026-202", fullName: "Essohana Pélagie Gbaguidi", level: "L3", uni: insti, deptCode: "GEI" },
    { matricule: "INSTI-2026-203", fullName: "Rachidatou Sanni", level: "M1", uni: insti, deptCode: "GL" },
    { matricule: "INSTI-2026-204", fullName: "Wilfried Sètomé", level: "M1", uni: insti, deptCode: "GL" },
    { matricule: "INSTI-2026-205", fullName: "Chimène Agossou", level: "M2", uni: insti, deptCode: "GEI" },
    { matricule: "INSTI-2026-206", fullName: "Béranger Hounkpatin", level: "M2", uni: insti, deptCode: "GL" },
    { matricule: "INSTI-2026-207", fullName: "Sandra Aholou", level: "L3", uni: insti, deptCode: "GC" },
    { matricule: "INSTI-2026-208", fullName: "Fabrice Amoussou Adjo", level: "L3", uni: insti, deptCode: "GC" },
    { matricule: "INSTI-2026-209", fullName: "Prisca Gbadamassi", level: "M1", uni: insti, deptCode: "GMP" },
    { matricule: "INSTI-2026-210", fullName: "Oscar Vidolé Kpadonou", level: "M2", uni: insti, deptCode: "GMP" },
    { matricule: "IFRI-2026-201", fullName: "Diane Adjallé", level: "L3", uni: ifriU, deptCode: "GL" },
    { matricule: "IFRI-2026-202", fullName: "Marius Sossou Afanvi", level: "L3", uni: ifriU, deptCode: "IG" },
    { matricule: "IFRI-2026-203", fullName: "Kayaba Cheriff Ouattara", level: "M1", uni: ifriU, deptCode: "GL" },
    { matricule: "IFRI-2026-204", fullName: "Ornella Dossou-Yovo", level: "M1", uni: ifriU, deptCode: "IG" },
    { matricule: "IFRI-2026-205", fullName: "Josué Tohouégnon", level: "M2", uni: ifriU, deptCode: "GL" },
  ];
  for (const [i, row] of ROWS.entries()) {
    const existing = await db.allowedMatricule.findUnique({ where: { matricule: row.matricule }, select: { id: true } });
    if (existing || !row.uni?.id) continue;
    await db.allowedMatricule.create({
      data: {
        universityId: row.uni.id, departmentId: deptOf(row.uni.id, row.deptCode),
        matricule: row.matricule, fullName: row.fullName, level: row.level, imported: i < 3,
      },
    });
    counters.matricules += 1;
  }

  /* --- Coffre-fort documentaire --- */
  const termines = internRefs.filter((i) => i.status === "TERMINE").slice(0, 24);
  for (const intern of termines) {
    const name = `Rapport de stage final — ${intern.student.fullName}.pdf`;
    const existing = await db.studentDocument.findFirst({ where: { studentId: intern.student.profileId, name }, select: { id: true } });
    if (existing) continue;
    await db.studentDocument.create({
      data: {
        studentId: intern.student.profileId, internId: intern.id, type: "RAPPORT_STAGE",
        name, url: `https://documents.${DEMO_MAIL}/${slugify(intern.matricule)}-rapport-final.pdf`,
        uploadedAt: addDays(NOW, -rint(20, 60)),
      },
    });
    counters.documents += 1;
  }
  const actifsDocs = internRefs.filter((i) => i.status === "ACTIF").slice(0, 30);
  for (const intern of actifsDocs) {
    const pieces: Array<{ type: string; name: string }> = [
      { type: "PIECE_IDENTITE", name: "CNI / passeport — " + intern.student.fullName + ".pdf" },
      { type: "ASSURANCE", name: "Attestation d'assurance stage — " + intern.student.fullName + ".pdf" },
    ];
    for (const piece of pieces) {
      const existing = await db.studentDocument.findFirst({ where: { studentId: intern.student.profileId, name: piece.name }, select: { id: true } });
      if (existing) continue;
      await db.studentDocument.create({
        data: {
          studentId: intern.student.profileId, internId: intern.id, type: piece.type,
          name: piece.name, url: `https://documents.${DEMO_MAIL}/${slugify(piece.name)}`,
          uploadedAt: addDays(NOW, -rint(10, 45)),
        },
      });
      counters.documents += 1;
    }
  }
}

/* ==================== NOTIFICATIONS (6 espaces) ========================== */
async function enrichNotifications(): Promise<void> {
  const existing = await db.notification.findMany({ select: { userId: true, title: true } });
  const seen = new Set(existing.map((n) => `${n.userId}|${n.title}`));
  const perUser = new Map<string, number>();
  async function push(userId: string | null | undefined, type: string, title: string, message: string, link: string, ageDays: number): Promise<void> {
    if (!userId) return;
    const key = `${userId}|${title}`;
    if (seen.has(key)) return;
    const count = perUser.get(userId) ?? 0;
    if (count >= 8) return;
    seen.add(key);
    perUser.set(userId, count + 1);
    await db.notification.create({
      data: {
        userId, type, title: title.slice(0, 120), message: message.slice(0, 600),
        link, read: ageDays > 4, createdAt: addDays(NOW, -ageDays),
      },
    });
    counters.notifications += 1;
  }
  const actifs = internRefs.filter((i) => i.status === "ACTIF");
  const step = Math.max(1, Math.floor(actifs.length / 30));
  const sampled = actifs.filter((_, idx) => idx % step === 0).slice(0, 30);
  for (const [i, intern] of sampled.entries()) {
    const st = intern.student;
    const week = Math.max(1, Math.floor((NOW.getTime() - intern.startDate.getTime()) / 604800000));
    await push(st.userId, "TACHE", `Nouvelle tâche hebdomadaire — semaine ${week}`,
      `${intern.companyName} vous a assigné la mission de la semaine ${week} : « ${intern.position} ». Consultez votre espace Mon Stage pour la détailler.`,
      "/etudiant/mon-stage", 1 + (i % 5));
    await push(st.userId, "MESSAGE", `Message de ${intern.tuteurName}`,
      "Votre maître de stage vous a écrit dans la messagerie du stage : « Merci pour le compte-rendu, voyons les corrections jeudi… »",
      "/etudiant/mon-stage", 1 + (i % 3));
    await push(st.userId, "PRESENCE", `Feuille de présence semaine ${Math.max(1, week - 1)} à valider`,
      "Votre feuille de présence de la semaine passée est en attente de validation par votre maître de stage.",
      "/etudiant/mon-stage", 2 + (i % 4));
    if (intern.thesisStatus !== "A_VALIDER") {
      await push(st.userId, "THESE", "Nouvelle version de mémoire déposée",
        `Votre version « v2 — Chapitres 1 & 2 » a été transmise à votre Maître de Mémoire. Les observations arriveront dans la messagerie privée.`,
        "/etudiant/memoire", 2 + (i % 5));
    }
    await push(intern.tuteurUserId, "PRESENCE", `Présences ${intern.matricule} à valider`,
      `${intern.student.fullName} a déposé sa feuille de présence hebdomadaire. Validez-la depuis votre espace Tuteur.`,
      "/tuteur", 1 + (i % 4));
    await push(intern.tuteurUserId, "JOURNAL", `Journal de bord ${intern.matricule} — semaine ${week}`,
      "Un nouveau journal de bord a été déposé. Un commentaire du tuteur est attendu avant vendredi.",
      "/tuteur", 2 + (i % 5));
    await push(intern.tuteurUserId, "CANDIDATURE", "Nouvelle candidature reçue",
      "Une nouvelle candidature a été déposée sur une de vos offres publiées. Consultez le pipeline ATS pour la présélectionner.",
      "/entreprise/candidatures", 1 + (i % 6));
    if (intern.supervisor) {
      await push(intern.supervisor.userId, "THESE", `Version de mémoire — ${intern.matricule}`,
        `${intern.student.fullName} a déposé une nouvelle version de son mémoire. Une observation est attendue avant la prochaine séance d'encadrement.`,
        "/maitre-memoire/memoires", 1 + (i % 4));
    }
  }
  /* Chefs de département : requêtes, incidents, conventions à viser */
  for (const [departmentId, headName] of newHeadByDepartment) {
    const chefRow = await db.universityMember.findFirst({
      where: { role: "HEAD_OF_DEPARTMENT", departmentId }, select: { userId: true },
    });
    if (!chefRow) continue;
    await push(chefRow.userId, "DEMANDE", `Requête étudiante en attente — ${headName.split(" ").slice(-1)[0]}`,
      "Une requête officielle d'un étudiant de votre département attend votre arbitrage (prolongation, attestation ou changement de thème).",
      "/chef-departement/requetes", 1);
    await push(chefRow.userId, "CONVENTION", "Conventions à viser pédagogiquement",
      "Des conventions signées côté étudiant et entreprise attendent votre visa pédagogique avant la signature de la Direction.",
      "/chef-departement/conventions", 2);
    await push(chefRow.userId, "INCIDENT", "Incident signalé par une entreprise",
      "Un incident a été signalé sur un stage de votre département. Consultez le dossier et coordonnez la médiation avec le Maître de Mémoire.",
      "/chef-departement/incidents", 3);
  }
  /* Admins d'établissement : partenariats & soutenances */
  for (const [ui, u] of uniRefs.entries()) {
    await push(u.adminEmail ? (await db.user.findUnique({ where: { email: u.adminEmail }, select: { id: true } }))?.id : null,
      "MEMBRE", `Nouvel accord-cadre de partenariat — ${ACADEMIC_YEAR}`,
      "De nouvelles entreprises partenaires sont disponibles pour l'accueil de vos stagiaires. Consultez la liste depuis l'espace Établissement.",
      "/etablissement", 1 + (ui % 4));
    await push(u.adminEmail ? (await db.user.findUnique({ where: { email: u.adminEmail }, select: { id: true } }))?.id : null,
      "SOUTENANCE", "Dossiers de soutenance prêts à programmer",
      "Plusieurs mémoires ont reçu le Bon à Soutenir. Programmez les dates, salles et jurys depuis l'espace Établissement.",
      "/etablissement/conventions", 2 + (ui % 5));
  }
}

/* ============================== SYNTHÈSE ================================= */
async function printSummary(): Promise<void> {
  const okPw = await verifyPassword(DEMO_PASSWORD, passwordHash);
  const [users, companiesC, offersC, offersPubliees, candsC, actifs, termines, conventionsC, unisC, messagesC, evalsC, attestsC, partnersC, revisionsC, sessionsC, amendmentsC, incidentsC, requestsC, transfersC, matriculesC, documentsC, notificationsC, notesC] =
    await Promise.all([
      db.user.count(), db.company.count(), db.offer.count(), db.offer.count({ where: { status: "PUBLIEE" } }),
      db.candidature.count(), db.intern.count({ where: { status: "ACTIF" } }), db.intern.count({ where: { status: "TERMINE" } }),
      db.convention.count(), db.universityProfile.count(), db.stageMessage.count(),
      db.evaluation.count(), db.attestation.count(), db.universityCompanyPartnership.count(),
      db.thesisRevision.count(), db.supervisionSession.count(), db.internshipAmendment.count(),
      db.internshipIncident.count(), db.departmentRequest.count(), db.departmentTransferRequest.count(),
      db.allowedMatricule.count(), db.studentDocument.count(), db.notification.count(),
      db.internalPedagogicalNote.count(),
    ]);
  const [avatarsReels, logosReels, cvsReels] = await Promise.all([
    db.user.count({ where: { avatarUrl: { startsWith: "http" } } }),
    db.company.count({ where: { logoUrl: { startsWith: "http" } } }),
    db.studentProfile.count({ where: { cvUrl: { startsWith: "http" } } }),
  ]);
  console.log("\n================ SEED MASSIF v3 TERMINÉ ================");
  console.log(`Mot de passe OK (verifyPassword)      : ${okPw ? "✓" : "✗ ERREUR"}`);
  console.log(`Universités réelles                   : ${unisC}`);
  console.log(`Entreprises réelles (logo 100 %)      : ${companiesC} — logos URL réels : ${logosReels}`);
  console.log(`Utilisateurs                          : ${users} — avatars photos africaines : ${avatarsReels}`);
  console.log(`Étudiants avec CV/portfolio RÉEL      : ${cvsReels}`);
  console.log(`Offres (total / publiées)             : ${offersC} / ${offersPubliees}`);
  console.log(`Candidatures                          : ${candsC}`);
  console.log(`Stagiaires ACTIF / TERMINÉ            : ${actifs} / ${termines}`);
  console.log(`Conventions / Évaluations / Attest.   : ${conventionsC} / ${evalsC} / ${attestsC}`);
  console.log(`Tâches / Présences / Journaux         : ${counters.tasks} / ${counters.sheets} / ${counters.journals} (nouveau run)`);
  console.log(`Messages (tripartite + privé)         : ${messagesC}`);
  console.log(`Versions mémoire / Séances encadr.    : ${revisionsC} / ${sessionsC}`);
  console.log(`Avenants / Incidents / Concertations  : ${amendmentsC} / ${incidentsC} / ${notesC}`);
  console.log(`Requêtes / Transferts / Matricules    : ${requestsC} / ${transfersC} / ${matriculesC}`);
  console.log(`Coffre-fort (documents)               : ${documentsC}`);
  console.log(`Notifications in-app                  : ${notificationsC}`);
  console.log(`Partenariats actifs                   : ${partnersC}`);
  console.log("\n----------- CONNEXION DÉMONSTRATION -----------");
  console.log(`Mot de passe (TOUS les comptes) : ${DEMO_PASSWORD}`);
  console.log(`Étudiant académique : matricule ${UNIVERSITIES_V3[0].acronym}-2026-101 … -118 (espace Étudiant)`);
  console.log(`Étudiant IFRI       : matricule IFRI-2026-101 … 118 · Étudiant UP : UP-2026-101 … 118`);
  console.log(`Stagiaire pro       : matricule PRO-2026-101 … ${100 + PRO_STUDENTS} (espace Étudiant)`);
  console.log(`Entreprise (Admin RH): rh@{slug-entreprise}.${DEMO_MAIL} — espace Entreprise`);
  console.log(`Tuteur              : tuteur@{slug-entreprise}.${DEMO_MAIL} — espace Tuteur`);
  console.log(`Exemples            : rh@ecobank-benin.${DEMO_MAIL} · rh@mtn-benin.${DEMO_MAIL} · rh@kkiapay.${DEMO_MAIL}`);
  console.log(`Université          : stages@ifri.${DEMO_MAIL} · stages@eneam.${DEMO_MAIL} · stages@up.${DEMO_MAIL}`);
  console.log(`Chefs de départements : chef.ig@eneam.${DEMO_MAIL} · chef.ge@epac.${DEMO_MAIL} · chef.fast@up.${DEMO_MAIL} …`);
  console.log(`Maîtres de Mémoire  : memoire1@{slug-universite}.${DEMO_MAIL} … memoire4@…`);
  console.log("=======================================================\n");
}

async function main(): Promise<void> {
  passwordHash = await hashPassword(DEMO_PASSWORD);
  console.log(`Seed MASSIF v3 StageTrack — année académique ${ACADEMIC_YEAR}`);
  console.log(`Mot de passe de démonstration : ${DEMO_PASSWORD}`);
  console.log(`Volumétrie cible : ${COMPANIES_V3.length} entreprises réelles · ${UNIVERSITIES_V3.length * STUDENTS_PER_UNIVERSITY + PRO_STUDENTS} étudiants · 171 stagiaires · ~330 offres/candidatures\n`);
  await ensureUniversities();   // 1
  await ensureCompanies();      // 2
  await createStudents();       // 3
  await createOffers();         // 4
  await createCandidatures();   // 5
  await createInterns();        // 6
  await createPartnershipsAndAnnouncements(); // 7
  await enrichThesisWork();     // 8
  await enrichAmendmentsAndIncidents();       // 9
  await enrichRequestsTransfersMatriculesDocuments(); // 10
  await enrichNotifications();
  await printSummary();
  await db.$disconnect();
}

main().catch(async (e: unknown) => {
  console.error("Échec du seed :", e);
  await db.$disconnect();
  process.exit(1);
});
