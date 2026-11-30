/**
 * Seed D'ENRICHISSEMENT StageTrack (couche « profonde ») — à exécuter APRÈS
 * le seed massif.
 * ----------------------------------------------------------------------------
 *   npm run db:seed:demo-mass     (largeur : 103 entreprises, 6 universités,
 *                                  78 étudiants, 108 offres, 57 stagiaires…)
 *   npm run db:seed:demo-enrich   (CE SCRIPT — profondeur)
 *
 * Ce que la couche d'enrichissement ajoute :
 *   1. Socle canonique du README §5 : INSTI Lokossa (Direction, 4 Chefs de
 *      Département, Maître de Mémoire), 15 étudiants INSTI-2026-001…015 avec
 *      stages réels (KKiaPay, GéoBénin, Atelier Lokossa), étudiant vitrine
 *      IFRI-2026-042, comptes KKiaPay (Admin RH + Tuteurs) ;
 *   2. MOT DE PASSE UNIFIÉ `StageTrack@2026!` pour TOUS les comptes de démo
 *      (les anciens « demo1234 » sont réalignés) — connexion immédiate sans
 *      onboarding (profileCompleted = true) ;
 *   3. Circuit de soutenance complet : dossiers DEPOSITED / MISSING_DOCS /
 *      VALIDATED_FOR_JURY / SCHEDULED (jury, salle, date), notes Rapporteur,
 *      PV de jury en attente de visa (SUBMITTED), relances « thème non validé » ;
 *   4. Encadrement académique : versions de mémoire (v1, v2, finale),
 *      séances d'encadrement (présentiel & visio, comptes-rendus) ;
 *   5. Vie de l'entreprise : avenants (prolongation, changement de tuteur
 *      avec un 2ᵉ tuteur créé, missions), incidents (résolus & ouverts),
 *      notes pédagogiques confidentielles Chef ↔ Maître de Mémoire ;
 *   6. Administration pédagogique : requêtes étudiant ↔ Chef (prolongation,
 *      attestation, changement de thème…), transferts inter-départements,
 *      notes de service supplémentaires, matricules pré-certifiés (CSV) ;
 *   7. Coffre-fort documentaire étudiant (CNI, assurance, CV + cvUrl,
 *      rapports de stage rattachés au stage) ;
 *   8. NOTIFICATIONS in-app (~150) : la cloche de CHAQUE espace (Étudiant,
 *      Admin RH, Tuteur, Direction, Chef de Département, Maître de Mémoire)
 *      est remplie dès la première connexion, non-lues récentes + lues anciennes ;
 *   9. Scénario pédagogique « bug production » : candidature ACCEPTEE sans
 *      stage pour Rachelle Agboton (INSTI-2026-015) — la réparation
 *      automatique (repairAcceptedStudentInternships) se déclenche à
 *      l'ouverture de /etudiant/mon-stage — + 3 candidatures NOUVELLE chez
 *      KKiaPay pour tester manuellement acceptation → conversion en stagiaire.
 *
 * IDEMPOTENT & NON DESTRUCTIF : chaque création vérifie l'existence avant
 * insertion ; ré-exécuter la commande ne crée aucun doublon.
 */
import { PrismaClient, Prisma } from "@prisma/client";
import { hashPassword, verifyPassword } from "../src/lib/password";
import { avatarSvgDataUrl } from "../src/lib/avatar";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

/* Chargement manuel de .env : les valeurs du fichier priment sur
   l'environnement courant (identique à scripts/seed-demo-mass.ts). */
{
  for (const p of [join(process.cwd(), ".env"), join(process.cwd(), "prisma", ".env")]) {
    if (existsSync(p)) {
      for (const line of readFileSync(p, "utf8").split("\n")) {
        const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?([^"\r\n]*)"?/);
        if (m && m[2]) process.env[m[1]] = m[2];
      }
      break;
    }
  }
  if (!process.env.DATABASE_URL || !process.env.DATABASE_URL.startsWith("postgres")) {
    console.error("DATABASE_URL PostgreSQL introuvable — vérifiez le fichier .env (README §2).");
    process.exit(1);
  }
  /* Repli : si DIRECT_URL est absente du .env (le schéma la déclare), la
     chaîne poolée Neon fonctionne aussi pour un usage PrismaClient. */
  if (!process.env.DIRECT_URL) process.env.DIRECT_URL = process.env.DATABASE_URL;
}

const db = new PrismaClient();

/* Mot de passe de démonstration UNIQUE (README §5). */
const DEMO_PASSWORD = "StageTrack@2026!";
let passwordHash = "";

const DEMO_MAIL = "demo.stagetrack.bj";
const NOW = new Date();
const ACADEMIC_YEAR = (() => {
  const m = NOW.getMonth();
  const start = m >= 8 ? NOW.getFullYear() : NOW.getFullYear() - 1;
  return `${start}-${start + 1}`;
})();

/* ------------------------- Aléatoire déterministe ------------------------ */
let seedState = 20261130;
const rnd = (): number => {
  seedState = (seedState * 1664525 + 1013904223) % 4294967296;
  return seedState / 4294967296;
};
const rint = (min: number, max: number): number => min + Math.floor(rnd() * (max - min + 1));
const pick = <T,>(arr: readonly T[], i: number): T => arr[((i % arr.length) + arr.length) % arr.length];
const addDays = (d: Date, n: number): Date => new Date(d.getTime() + n * 86400000);
const daysAgo = (n: number): Date => addDays(NOW, -n);

/** Slug ASCII sans accents. */
function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

const NAME_POOL = [
  "Hervé Capo-Chichi", "Marlène Agbodjan", "Kossi Amouzou", "Bernadette Lokossou",
  "Franck Houngbé", "Aline Tchibozo", "Valère Adjovi", "Solange Quenum",
  "Théophile Dansou", "Rita Akakpo", "Bénédicte Kiki", "Aristide Ahouandjito",
  "Chantal Agbota", "Séverin Gonçalves", "Yvette Akoha", "Léonard Zinsou",
] as const;

function personName(i: number): string {
  return pick(NAME_POOL, i);
}

function phoneOf(i: number): string {
  const prefixes = ["+229 97", "+229 96", "+229 95", "+229 66", "+229 62", "+229 61"];
  return `${pick(prefixes, i)} ${String(rint(10, 99))} ${String(rint(10, 99))} ${String(rint(10, 99))}`;
}

/* Comptes canoniques du README §5 (mot de passe unifié). */
const CANONICAL_EMAILS = [
  "stages@insti-lokossa.bj",
  "chef.gei@insti-lokossa.bj",
  "chef.gc@insti-lokossa.bj",
  "chef.gmp@insti-lokossa.bj",
  "chef.gl@insti-lokossa.bj",
  "chef.gl@ifri.uac.bj",
  "chef.ig@ifri.uac.bj",
  "memoire.gei@insti-lokossa.bj",
  "serge.dossou@kkiapay.me",
  "serge.dossou.demo@kkiapay.me",
  "marcelle.ahouansou@kkiapay.me",
  "aicha.kponou@kkiapay.me",
  "senami.djogbenou@ifri.uac.bj",
  "rodrigue.ahouandjinou@insti-lokossa.bj",
  "grace.hounkpe@insti-lokossa.bj",
  "sylvain.adjonou@insti-lokossa.bj",
  "marius.amoussou@insti-lokossa.bj",
  "christelle.ayele@insti-lokossa.bj",
  "ulrich.zinsou@insti-lokossa.bj",
  "josiane.agbodjan@insti-lokossa.bj",
  "eric.tossou@insti-lokossa.bj",
  "pelagie.dohou@insti-lokossa.bj",
  "aristide.kpassou@insti-lokossa.bj",
  "sabine.lokonon@insti-lokossa.bj",
  "herve.koudjodji@insti-lokossa.bj",
  "ines.tossavi@insti-lokossa.bj",
  "blaise.sagbo@insti-lokossa.bj",
  "rachelle.agboton@insti-lokossa.bj",
] as const;

/* Notifications : types du modèle (cf. src/lib/notifications.ts). */
type NotifType =
  | "CANDIDATURE" | "ENTRETIEN" | "STAGE" | "CONVENTION" | "TACHE" | "JOURNAL"
  | "PRESENCE" | "MESSAGE" | "THESE" | "SOUTENANCE" | "EVALUATION" | "INCIDENT"
  | "TRANSFERT" | "DEMANDE" | "MEMBRE";

interface InternRow {
  id: string;
  name: string;
  matricule: string;
  email: string;
  position: string;
  status: string;
  thesisStatus: string;
  thesisTitle: string | null;
  thesisTopic: string | null;
  defenseStatus: string;
  finalReportUrl: string | null;
  finalDefenseGrade: number | null;
  pvVisaStatus: string;
  departmentId: string | null;
  universityId: string | null;
  startDate: Date;
  endDate: Date;
  createdAt: Date;
  student: { id: string; userId: string; matricule: string; level: string | null; user: { email: string } } | null;
  tutor: { id: string; userId: string | null; name: string } | null;
  thesisSupervisor: { userId: string; name: string } | null;
  company: { id: string; name: string };
  department: { id: string; code: string; universityId: string } | null;
}

async function loadInterns(): Promise<InternRow[]> {
  const rows = await db.intern.findMany({
    where: { studentId: { not: null } },
    orderBy: [{ status: "asc" }, { createdAt: "asc" }],
    select: {
      id: true, name: true, matricule: true, email: true, position: true, status: true,
      thesisStatus: true, thesisTitle: true, thesisTopic: true, defenseStatus: true,
      finalReportUrl: true, finalDefenseGrade: true, pvVisaStatus: true,
      departmentId: true, universityId: true, startDate: true, endDate: true, createdAt: true,
      student: { select: { id: true, userId: true, matricule: true, level: true, user: { select: { email: true } } } },
      tutor: { select: { id: true, userId: true, name: true } },
      thesisSupervisor: { select: { userId: true, user: { select: { fullName: true } } } },
      company: { select: { id: true, name: true } },
      department: { select: { id: true, code: true, universityId: true } },
    },
  });
  return rows.map((r) => ({
    ...r,
    thesisSupervisor: r.thesisSupervisor
      ? { userId: r.thesisSupervisor.userId, name: r.thesisSupervisor.user.fullName }
      : null,
  }));
}

function weeksElapsedOf(intern: InternRow): number {
  const weeks = Math.floor((NOW.getTime() - intern.startDate.getTime()) / (7 * 86400000));
  return Math.min(12, Math.max(1, weeks));
}

/* ======================================================================== */
/* ÉTAPE 1 — Socle canonique du README §5 (INSTI, KKiaPay, IFRI-2026-042)   */
/* ======================================================================== */
async function step1Socle(): Promise<void> {
  console.log("1/9 · Socle canonique (INSTI Lokossa, KKiaPay, IFRI-2026-042)…");
  const etab = await import("../src/lib/etablissement-seed");
  await etab.ensureUniversitySeedData();
  const etu = await import("../src/lib/etudiant-seed");
  await etu.ensureDemoStudent();
  console.log("   ✓ Université INSTI (Direction, 4 Chefs, Maître de Mémoire, 15 étudiants, stages)");
  console.log("   ✓ Étudiant vitrine IFRI-2026-042 (Sènami Djogbenou) + sa chaîne complète");
}

/** Unifie le mot de passe démo + désactive l'onboarding pour tous les comptes canoniques. */
async function unifyPasswords(): Promise<number> {
  let n = 0;
  for (const email of CANONICAL_EMAILS) {
    const res = await db.user.updateMany({
      where: { email },
      data: { passwordHash, profileCompleted: true },
    });
    n += res.count;
  }
  console.log(`2/9 · Mot de passe unifié « ${DEMO_PASSWORD} » sur ${n} comptes canoniques (+ onboarding désactivé)`);
  return n;
}

/** Comptes RH KKiaPay canoniques du seed-entreprise (Admin RH + 2ᵉ Tuteur). */
async function ensureKkiaPayRh(): Promise<void> {
  const kkia = await db.company.findUnique({ where: { name: "KKiaPay" }, select: { id: true } });
  if (!kkia) return;
  const team: Array<{ name: string; email: string; role: "ADMIN_RH" | "TUTEUR"; position: string; i: number }> = [
    { name: "Marcelle Ahouansou", email: "marcelle.ahouansou@kkiapay.me", role: "ADMIN_RH", position: "Responsable RH", i: 0 },
    { name: "Aïcha Kponou", email: "aicha.kponou@kkiapay.me", role: "TUTEUR", position: "Tuteur / Maître de Stage", i: 1 },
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
        avatarUrl: avatarSvgDataUrl(m.name, m.position),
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
        phone: phoneOf(m.i),
        active: true,
      },
      update: { userId: user.id, active: true },
    });
  }
  console.log("   ✓ Comptes KKiaPay : marcelle.ahouansou@kkiapay.me (Admin RH) + aicha.kponou@kkiapay.me (Tuteur)");
}

/* ======================================================================== */
/* ÉTAPE 2 — Combler les lacunes du socle canonique (messagerie, Rachelle)  */
/* ======================================================================== */

const TRIPARTITE_FILL = [
  "Bonjour, pourriez-vous me rappeler les consignes de sécurité pour l'accès à la production demain ?",
  "Merci pour le compte-rendu de la réunion de lundi. Je mets à jour le plan de travail en conséquence.",
  "J'ai poussé la correction sur la branche principale, pouvez-vous relire avant la revue de jeudi ?",
  "La semaine prochaine, priorité au livrable client — bloquez mercredi après-midi pour la répétition de la démo.",
  "Le rapport d'avancement du mois est déposé dans le coffre-fort documentaire, vos remarques sont bienvenues.",
  "Parfait pour l'ordre du jour de la séance d'encadrement. J'apporte les premiers résultats chiffrés.",
] as const;

/** Ajoute la messagerie tripartite manquante sur les stages canoniques (créés sans messages). */
async function fillMissingMessages(interns: InternRow[]): Promise<number> {
  let created = 0;
  for (const [i, intern] of interns.entries()) {
    if (intern.status !== "ACTIF") continue;
    const existing = await db.stageMessage.count({ where: { internshipId: intern.id } });
    if (existing >= 3) continue;
    const week = weeksElapsedOf(intern);
    const senders: Array<{ userId: string; name: string; label: string }> = [];
    if (intern.student) senders.push({ userId: intern.student.userId, name: intern.name, label: "Étudiant" });
    if (intern.tutor?.userId) senders.push({ userId: intern.tutor.userId, name: intern.tutor.name, label: "Tuteur / Maître de Stage" });
    if (intern.thesisSupervisor?.userId) senders.push({ userId: intern.thesisSupervisor.userId, name: intern.thesisSupervisor.name, label: "Maître de Mémoire" });
    if (senders.length === 0) continue;
    for (let m = 0; m < 4; m++) {
      const sender = senders[m % senders.length];
      await db.stageMessage.create({
        data: {
          internshipId: intern.id,
          channel: "TRIPARTITE",
          senderUserId: sender.userId,
          senderName: sender.name,
          senderRoleLabel: sender.label,
          content: pick(TRIPARTITE_FILL, i + m),
          createdAt: addDays(intern.startDate, Math.min((m + 2) * 5, week * 6 + 2)),
        },
      });
      created += 1;
    }
  }
  if (created > 0) console.log(`   ✓ Messagerie tripartite complétée : ${created} messages`);
  return created;
}

/**
 * Scénario pédagogique « bug production » :
 *  - Rachelle Agboton (INSTI-2026-015) : candidature ACCEPTEE chez KKiaPay SANS
 *    stage → la réparation automatique se déclenche à l'ouverture de son espace ;
 *  - 3 candidatures NOUVELLE chez KKiaPay (étudiants sans stage) pour tester
 *    manuellement le circuit acceptation → « Convertir en stagiaire ».
 */
async function seedBugScenario(): Promise<void> {
  const kkia = await db.company.findUnique({ where: { name: "KKiaPay" }, select: { id: true } });
  if (!kkia) return;
  const rachelle = await db.studentProfile.findUnique({
    where: { matricule: "INSTI-2026-015" },
    select: { id: true, userId: true, departmentId: true, universityId: true, user: { select: { email: true } } },
  });
  if (rachelle) {
    const hasIntern = await db.intern.count({ where: { studentId: rachelle.id } });
    const hasAccepted = await db.candidature.findFirst({
      where: { studentId: rachelle.id, companyId: kkia.id, status: "ACCEPTEE" },
      select: { id: true },
    });
    if (hasIntern === 0 && !hasAccepted) {
      await db.candidature.create({
        data: {
          companyId: kkia.id,
          offerId: null,
          studentId: rachelle.id,
          studentName: "Rachelle Agboton",
          matricule: "INSTI-2026-015",
          university: "INSTI Lokossa",
          email: "rachelle.agboton@insti-lokossa.bj",
          phone: "+229 97 46 91 83",
          cvSummary:
            "Élève ingénieure en Génie Électrique et Informatique (Master 2, INSTI Lokossa) — automatisme, supervision SCADA, PLC Siemens. Deux projets industriels en équipe.",
          coverLetter:
            "Madame, Monsieur,\n\nActuellement en Master 2 Génie Électrique et Informatique à l'INSTI Lokossa, je souhaite rejoindre KKiaPay pour un stage de fin d'études axé sur la supervision et la fiabilisation des infrastructures de paiement.\n\nRigoureuse et autonome, je saurai contribuer à vos missions de production tout en préparant mon mémoire sur la résilience des systèmes critiques.\n\nVeuillez agréer mes salutations distinguées.",
          status: "ACCEPTEE",
          aiScore: 91,
          aiSummary:
            "Profil technique solide et aligné : automatisme industriel + SCADA transférables à la supervision d'infrastructures de paiement. Recommandée pour un entretien technique.",
          aiQuestions:
            "Comment superviseriez-vous une file de transactions qui s'engorge ?\nDécrivez une panne industrielle que vous avez diagnostiquée.\nQu'attendez-vous d'un tuteur en entreprise ?",
          createdAt: daysAgo(12),
          updatedAt: daysAgo(4),
        },
      });
      console.log("   ✓ Scénario bug : candidature ACCEPTEE sans stage — Rachelle Agboton (INSTI-2026-015, réparation auto à la 1ʳᵉ connexion)");
    }
  }
  /* 3 candidatures NOUVELLE pour le test manuel RH → conversion en stagiaire */
  const candidates = [
    { matricule: "INSTI-2026-009", name: "Pélagie Dohou", email: "pelagie.dohou@insti-lokossa.bj", position: "Stagiaire Développeur Frontend React (Next.js)", score: 84 },
    { matricule: "INSTI-2026-010", name: "Aristide Kpassou", email: "aristide.kpassou@insti-lokossa.bj", position: "Stagiaire DevOps & Sécurité Cloud", score: 78 },
    { matricule: "INSTI-2026-011", name: "Sabine Lokonon", email: "sabine.lokonon@insti-lokossa.bj", position: "Stagiaire Data Analyst (Power BI & SQL)", score: 88 },
  ];
  for (const [i, c] of candidates.entries()) {
    const profile = await db.studentProfile.findUnique({
      where: { matricule: c.matricule },
      select: { id: true, departmentId: true },
    });
    if (!profile) continue;
    const existing = await db.candidature.findFirst({
      where: { studentId: profile.id, companyId: kkia.id },
      select: { id: true },
    });
    if (existing) continue;
    await db.candidature.create({
      data: {
        companyId: kkia.id,
        offerId: null,
        studentId: profile.id,
        studentName: c.name,
        matricule: c.matricule,
        university: "INSTI Lokossa",
        email: c.email,
        phone: phoneOf(i + 3),
        cvSummary: `Étudiant(e) INSTI Lokossa — candidature spontanée pour un stage académique ${ACADEMIC_YEAR}. Base solide, projet universitaire en équipe et disponibilité immédiate.`,
        coverLetter:
          "Madame, Monsieur,\n\nÉtudiant(e) à l'INSTI Lokossa, je souhaite effectuer mon stage académique au sein de KKiaPay afin de mettre en pratique mes acquis sur des produits réels à fort trafic.\n\nJe reste disponible pour un entretien à votre convenance.\n\nCordialement.",
        status: "NOUVELLE",
        aiScore: c.score,
        aiSummary: "Candidature motivée, profil cohérent avec le poste. À présélectionner pour un entretien de mise en situation.",
        aiQuestions: "Présentez un projet technique personnel.\nComment gérez-vous les délais serrés ?\nQuelles technologies maîtrisez-vous le mieux ?",
        createdAt: daysAgo(1 + i),
        updatedAt: daysAgo(1 + i),
      },
    });
  }
  console.log("   ✓ 3 candidatures NOUVELLE chez KKiaPay (test RH : acceptation → « Convertir en stagiaire »)");
}

/* ======================================================================== */
/* ÉTAPE 3 — Circuit de soutenance, notes Rapporteur, PV, relances          */
/* ======================================================================== */
async function enrichDefenses(interns: InternRow[]): Promise<void> {
  console.log("3/9 · Circuit de soutenance (dépôts, jurys, Rapporteur, PV)…");
  const actifs = interns.filter(
    (i) => i.status === "ACTIF" && i.thesisStatus === "TOPIC_APPROVED" &&
      i.defenseStatus === "NOT_DEPOSITED" && !i.finalReportUrl && i.departmentId !== null,
  );
  const FLOW = ["DEPOSITED", "MISSING_DOCS", "VALIDATED_FOR_JURY", "SCHEDULED"] as const;
  for (const [i, intern] of actifs.slice(0, 4).entries()) {
    const flow = FLOW[i % FLOW.length];
    const data: Prisma.InternUpdateInput = {
      finalReportUrl: `https://memoires.${DEMO_MAIL}/${slugify(intern.matricule)}-rapport-final.pdf`,
      depositedAt: daysAgo(rint(4, 12)),
      defenseStatus: flow,
    };
    if (flow === "MISSING_DOCS") {
      data.departmentRemark = "Pièce manquante : attestation de prise en charge signée par l'entreprise. Compléter le dossier au secrétariat du département sous 8 jours.";
    }
    if (flow === "VALIDATED_FOR_JURY") {
      data.departmentRemark = null;
    }
    if (flow === "SCHEDULED") {
      data.defenseDate = addDays(NOW, rint(10, 24));
      data.defenseRoom = pick(["Amphi A — INSTI Lokossa", "Salle F04 — INSTI Lokossa", "Salle des actes — IFRI", "Amphi 2 — UAC"], i);
      const juryPool = await db.universityMember.findMany({
        where: { universityId: intern.universityId ?? undefined, role: "ACADEMIC_SUPERVISOR" },
        select: { user: { select: { fullName: true } } },
        take: 3,
      });
      const names = juryPool.map((m) => m.user.fullName);
      if (names.length >= 2) {
        data.juryPresident = names[(i + 1) % names.length];
        data.juryExaminer = intern.thesisSupervisor?.name ?? names[i % names.length];
      }
    }
    await db.intern.update({ where: { id: intern.id }, data });
    console.log(`   + ${intern.matricule} → dépôt final (${flow})`);
  }

  /* Notes Rapporteur sur les soutenances déjà effectuées */
  const defended = interns.filter(
    (i) => i.status === "TERMINE" && i.defenseStatus === "DEFENDED" && i.finalDefenseGrade !== null,
  );
  for (const [i, intern] of defended.slice(0, 4).entries()) {
    if (await db.intern.findFirst({ where: { id: intern.id, rapporteurWritingScore: { not: null } }, select: { id: true } })) continue;
    await db.intern.update({
      where: { id: intern.id },
      data: {
        rapporteurWritingScore: pick([4, 3, 5], i),
        rapporteurMethodScore: pick([4, 5, 3], i + 1),
        rapporteurResultsScore: pick([4, 4, 3], i + 2),
        rapporteurReport:
          `Rapport de lecture — mémoire de ${intern.name}.\n` +
          "Le document est structuré et la problématique clairement posée. La revue de littérature couvre les travaux pertinents ; " +
          "la méthodologie est justifiée et les résultats sont présentés avec des indicateurs adaptés au contexte béninois.\n" +
          "Points d'amélioration : renforcer la discussion des limites et détailler le protocole de collecte des données en annexe.",
        tutorInvitedToJury: i % 2 === 0,
      },
    });
    console.log(`   + Notes Rapporteur — ${intern.matricule}`);
  }

  /* PV de jury en attente de visa institutionnel (déterministe via la note /5) */
  const submitted = interns.filter(
    (i) => i.status === "TERMINE" && i.defenseStatus === "DEFENDED" &&
      i.finalDefenseGrade !== null && i.finalDefenseGrade % 5 === 0 && i.pvVisaStatus === "VISA_OK",
  );
  for (const intern of submitted.slice(0, 3)) {
    await db.intern.update({
      where: { id: intern.id },
      data: { pvVisaStatus: "SUBMITTED", pvVisaAt: null },
    });
    console.log(`   + PV de jury en attente de visa — ${intern.matricule}`);
  }

  /* Relances « thème non validé » */
  const aValider = interns.filter(
    (i) => i.status === "ACTIF" && i.thesisStatus === "A_VALIDER" && i.thesisSupervisor !== null,
  );
  for (const intern of aValider.slice(0, 2)) {
    await db.intern.update({
      where: { id: intern.id },
      data: { lastReminderSentAt: daysAgo(rint(2, 5)) },
    });
  }
  if (aValider.length > 0) console.log(`   ✓ Relances « thème non validé » envoyées : ${Math.min(2, aValider.length)}`);
}

/* ======================================================================== */
/* ÉTAPE 4 — Encadrement académique : versions de mémoire + séances         */
/* ======================================================================== */
async function enrichThesisWork(interns: InternRow[]): Promise<void> {
  console.log("4/9 · Versions de mémoire & séances d'encadrement…");
  const candidates = interns.filter(
    (i) => i.status === "ACTIF" && i.thesisSupervisor !== null && i.student !== null &&
      (i.thesisStatus === "TOPIC_APPROVED" || i.thesisStatus === "REVISION_REQUESTED" || i.thesisStatus === "READY_TO_DEFEND"),
  );
  let revisions = 0;
  let sessions = 0;
  for (const [i, intern] of candidates.slice(0, 10).entries()) {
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
        supervisorNote: intern.thesisStatus === "REVISION_REQUESTED"
          ? "La méthodologie reste superficielle : détaillez le protocole (échantillon, outils, calendrier) au chapitre 3 avant de poursuivre."
          : null,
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
          internshipId: intern.id,
          versionLabel: v.label,
          fileUrl: `https://memoires.${DEMO_MAIL}/${slugify(intern.matricule)}/${slugify(v.label)}.pdf`,
          studentNote: v.studentNote,
          supervisorNote: v.supervisorNote,
          createdAt: daysAgo(v.offset + (i % 3)),
        },
      });
      revisions += 1;
    }
    /* Séances d'encadrement (une passée + une à venir) */
    const sessionCount = await db.supervisionSession.count({ where: { internshipId: intern.id } });
    if (sessionCount === 0) {
      await db.supervisionSession.createMany({
        data: [
          {
            internshipId: intern.id,
            scheduledAt: daysAgo(10),
            mode: "PRESENTIEL",
            locationOrUrl: "Bureau F04 — INSTI Lokossa",
            agenda: "Revue du plan détaillé · méthode de collecte des données · calendrier de rédaction",
            minutes: "Séance tenue. Plan validé avec ajustement du chapitre 3. Étudiant(e) remettra les premiers résultats dans 15 jours.",
            completed: true,
          },
          {
            internshipId: intern.id,
            scheduledAt: addDays(NOW, rint(4, 9)),
            mode: i % 2 === 0 ? "VISIO" : "PRESENTIEL",
            locationOrUrl: i % 2 === 0 ? "https://meet.google.com/stagetrack-encadrement" : "Salle F04 — INSTI Lokossa",
            agenda: "Présentation des premiers résultats · préparation de la soutenance · relecture des chapitres 1 & 2",
            minutes: null,
            completed: false,
          },
        ],
      });
      sessions += 2;
    }
  }
  console.log(`   ✓ ${revisions} versions de mémoire déposées, ${sessions} séances d'encadrement planifiées`);
}

/* ======================================================================== */
/* ÉTAPE 5 — Avenants (prolongation, changement de tuteur, missions)        */
/* ======================================================================== */
async function enrichAmendments(interns: InternRow[]): Promise<void> {
  console.log("5/9 · Avenants de stage (prolongation, changement de tuteur, missions)…");
  const actifs = interns.filter((i) => i.status === "ACTIF");

  /* 2ᵉ tuteur pour les 3 premières sociétés hôtes (nécessaire au changement de tuteur) */
  const hostCompanyIds = [...new Set(actifs.slice(0, 6).map((i) => i.company.id))].slice(0, 3);
  const secondTutorIds = new Map<string, string>(); // companyId → TeamMember.id
  for (const [i, companyId] of hostCompanyIds.entries()) {
    const company = await db.company.findUnique({ where: { id: companyId }, select: { name: true } });
    if (!company) continue;
    const slug = slugify(company.name);
    const email = `tuteur2@${slug}.${DEMO_MAIL}`;
    const name = personName(20 + i * 2);
    const user = await db.user.upsert({
      where: { email },
      create: {
        email,
        passwordHash,
        fullName: name,
        role: "COMPANY",
        profileCompleted: true,
        avatarUrl: avatarSvgDataUrl(name, "Tuteur / Maître de Stage"),
      },
      update: {},
    });
    const member = await db.teamMember.upsert({
      where: { email },
      create: {
        companyId,
        userId: user.id,
        name,
        email,
        role: "TUTEUR",
        position: "Tuteur / Maître de Stage — Filière technique",
        phone: phoneOf(30 + i),
        active: true,
      },
      update: { userId: user.id },
    });
    secondTutorIds.set(companyId, member.id);
  }
  if (hostCompanyIds.length > 0) console.log(`   ✓ 2ᵉ tuteur créé pour ${hostCompanyIds.length} entreprises (tuteur2@{slug}.${DEMO_MAIL})`);

  let amendments = 0;
  const withSignedConvention: InternRow[] = [];
  for (const intern of actifs) {
    const signed = await db.convention.findFirst({
      where: { internId: intern.id, status: "SIGNEE" },
      select: { id: true },
    });
    if (signed) withSignedConvention.push(intern);
  }

  /* Prolongations en attente de signature université */
  for (const [i, intern] of withSignedConvention.slice(0, 2).entries()) {
    const existing = await db.internshipAmendment.findFirst({ where: { internshipId: intern.id, type: "PROLONGATION" }, select: { id: true } });
    if (existing) continue;
    const newEndDate = addDays(intern.endDate, 21);
    await db.internshipAmendment.create({
      data: {
        internshipId: intern.id,
        type: "PROLONGATION",
        details: `Prolongation du stage de 3 semaines (jusqu'au ${newEndDate.toLocaleDateString("fr-FR")}) afin de finaliser la mise en production du projet et la rédaction du mémoire.`,
        newEndDate,
        departmentApproved: true,
        universitySigned: false,
        createdAt: daysAgo(3 + i),
      },
    });
    amendments += 1;
    console.log(`   + Avenant PROLONGATION — ${intern.matricule} (visa département ✓, signature université en attente)`);
  }

  /* Changement de tuteur (complété : stage réassigné) */
  const tutorChange = actifs.find((i) => secondTutorIds.has(i.company.id));
  if (tutorChange) {
    const existing = await db.internshipAmendment.findFirst({ where: { internshipId: tutorChange.id, type: "TUTOR_CHANGE" }, select: { id: true } });
    if (!existing) {
      const newTutorId = secondTutorIds.get(tutorChange.company.id) as string;
      await db.internshipAmendment.create({
        data: {
          internshipId: tutorChange.id,
          type: "TUTOR_CHANGE",
          details: "Changement de tuteur entreprise : suivi technique confié au nouveau Maître de Stage (départ de l'ancien tuteur, continuité d'encadrement assurée).",
          newTutorId,
          departmentApproved: true,
          universitySigned: true,
          createdAt: daysAgo(9),
        },
      });
      await db.intern.update({ where: { id: tutorChange.id }, data: { tutorId: newTutorId } });
      amendments += 1;
      console.log(`   + Avenant TUTOR_CHANGE complété — ${tutorChange.matricule}`);
    }
  }

  /* Mise à jour des missions (circuit complet) */
  const missionsTarget = actifs.find((i) => i.id !== tutorChange?.id && withSignedConvention.includes(i));
  if (missionsTarget) {
    const existing = await db.internshipAmendment.findFirst({ where: { internshipId: missionsTarget.id, type: "MISSIONS_UPDATE" }, select: { id: true } });
    if (!existing) {
      await db.internshipAmendment.create({
        data: {
          internshipId: missionsTarget.id,
          type: "MISSIONS_UPDATE",
          details: "Missions recentrées sur la migration de l'API de paiement, la rédaction de la documentation technique et l'appui au support niveau 2.",
          departmentApproved: true,
          universitySigned: true,
          createdAt: daysAgo(14),
        },
      });
      amendments += 1;
      console.log(`   + Avenant MISSIONS_UPDATE complété — ${missionsTarget.matricule}`);
    }
  }
  if (amendments === 0) console.log("   (avenants déjà en place)");
}

/* ======================================================================== */
/* ÉTAPE 6 — Incidents entreprise → université & notes pédagogiques privées */
/* ======================================================================== */
async function enrichIncidents(interns: InternRow[]): Promise<void> {
  console.log("6/9 · Incidents & concertation pédagogique privée…");
  const actifs = interns.filter((i) => i.status === "ACTIF" && i.student !== null);
  if (actifs.length < 3) return;
  const targets = [actifs[0], actifs[Math.floor(actifs.length / 2)], actifs[actifs.length - 1]];
  const INCIDENTS = [
    {
      severity: "MEDIUM",
      description:
        "Conflit d'usage du matériel : le stagiaire signale que le poste de travail partagé est indisponible deux jours par semaine, ce qui ralentit ses livrables. Une répartition du planning d'accès est demandée.",
      resolved: true,
      universityResolution:
        "Après médiation avec le Maître de Stage, un planning d'accès dédié a été mis en place (lundi, mercredi, vendredi toute la journée). Situation régularisée.",
    },
    {
      severity: "HIGH",
      description:
        "Absences non justifiées répétées (3 jours la semaine dernière) sans information préalable du tuteur. La Direction des Stages est saisie pour une rencontre de cadrage avec l'étudiant et le Chef de Département.",
      resolved: false,
      universityResolution: null,
    },
    {
      severity: "MEDIUM",
      description:
        "Incident de sécurité bénin : accès temporaire non autorisé à un local technique lors d'une visite guidée. Rappel des procédures effectué auprès du stagiaire ; aucune conséquence matérielle.",
      resolved: false,
      universityResolution: null,
    },
  ];
  let created = 0;
  for (const [i, intern] of targets.entries()) {
    const existing = await db.internshipIncident.findFirst({ where: { internshipId: intern.id }, select: { id: true } });
    if (existing) continue;
    const seed = INCIDENTS[i % INCIDENTS.length];
    await db.internshipIncident.create({
      data: {
        internshipId: intern.id,
        reportedByName: intern.tutor?.name ?? "Responsable RH",
        severity: seed.severity,
        description: seed.description,
        resolved: seed.resolved,
        universityResolution: seed.universityResolution,
        createdAt: daysAgo(2 + i * 4),
      },
    });
    created += 1;
  }
  if (created > 0) console.log(`   ✓ ${created} incidents signalés (1 résolu par médiation, 2 en cours)`);

  /* Concertation privée Chef ↔ Maître de Mémoire sur les cas sensibles */
  const sensitive = [
    targets[1],
    actifs.find((i) => i.thesisStatus === "A_VALIDER" && i.thesisSupervisor !== null) ?? targets[0],
  ];
  const CHEF_NOTES = [
    "Point de situation sur ce stagiaire : retards à l'embauche et convention signée tardivement. Merci de verifier la cohérence entre les missions entreprise et le thème du mémoire lors de votre prochaine séance.",
    "Suite à l'incident signalé, merci de privilégier un accompagnement rapproché ce mois-ci ; un point de concertation est prévu avant la programmation de la soutenance.",
  ] as const;
  const SUPERVISOR_NOTES = [
    "Constat partagé : l'étudiant(e) est appliqué(e) mais en retard sur le chapitre méthodologique. Je propose un point tripartite avec le tuteur avant la mi-parcours.",
    "Merci pour votre retour. J'ai planifié deux séances d'encadrement supplémentaires ; le thème sera validé dès réception du plan corrigé.",
  ] as const;
  let notes = 0;
  for (const [i, intern] of sensitive.entries()) {
    const chef = intern.departmentId
      ? await db.universityMember.findFirst({
          where: { role: "HEAD_OF_DEPARTMENT", departmentId: intern.departmentId },
          select: { userId: true, user: { select: { fullName: true } } },
        })
      : null;
    const marker = `Concertation privée — dossier ${intern.matricule}`;
    const existing = await db.internalPedagogicalNote.findFirst({
      where: { internshipId: intern.id, content: { startsWith: marker } },
      select: { id: true },
    });
    if (existing || !chef) continue;
    await db.internalPedagogicalNote.createMany({
      data: [
        {
          internshipId: intern.id,
          senderUserId: chef.userId,
          senderName: chef.user.fullName,
          senderRoleLabel: "Chef de Département",
          content: `${marker}\n${CHEF_NOTES[i % CHEF_NOTES.length]}`,
          createdAt: daysAgo(4 + i),
        },
        {
          internshipId: intern.id,
          senderUserId: intern.thesisSupervisor?.userId ?? chef.userId,
          senderName: intern.thesisSupervisor?.name ?? chef.user.fullName,
          senderRoleLabel: "Maître de Mémoire",
          content: `${marker}\n${SUPERVISOR_NOTES[i % SUPERVISOR_NOTES.length]}`,
          createdAt: daysAgo(3 + i),
        },
      ],
    });
    notes += 2;
  }
  if (notes > 0) console.log(`   ✓ ${notes} notes pédagogiques confidentielles (Chef ↔ Maître de Mémoire)`);
}

/* ======================================================================== */
/* ÉTAPE 7 — Requêtes au Chef de Département & transferts inter-départements */
/* ======================================================================== */
async function enrichRequestsAndTransfers(interns: InternRow[]): Promise<void> {
  console.log("7/9 · Requêtes étudiant ↔ Chef de Département & transferts…");
  const chefs = await db.universityMember.findMany({
    where: { role: "HEAD_OF_DEPARTMENT", departmentId: { not: null } },
    select: { departmentId: true, user: { select: { fullName: true } } },
  });
  const chefDeptIds = new Set(
    chefs.map((c) => c.departmentId).filter((id): id is string => typeof id === "string"),
  );
  const students = interns
    .filter((i) => i.student !== null && i.departmentId !== null && chefDeptIds.has(i.departmentId))
    .map((i) => ({
      intern: i,
      profileId: (i.student as NonNullable<InternRow["student"]>).id,
      departmentId: i.departmentId as string,
    }));
  const REQUESTS = [
    {
      subject: "Demande de prolongation de stage",
      message:
        "Monsieur le Chef de Département,\n\nMon stage se termine dans trois semaines alors que la mise en production du projet n'est pas achevée. Je sollicite une prolongation de 21 jours, avalisée par mon maître de stage, afin de finaliser les livrables et d'alimenter mon mémoire.\n\nRespectueusement.",
      status: "APPROVED",
      adminReply:
        "Demande acceptée. La prolongation est enregistrée dans le circuit pédagogique (avenant en cours de signature par la Direction des Stages). Merci de déposer la convention modifiée dès signature.",
    },
    {
      subject: "Demande d'attestation de stage",
      message:
        "Bonjour Monsieur le Chef,\n\nUne candidature à un programme de certification exige une attestation de stage en cours signée par le département. Pourriez-vous me délivrer ce document ? Le maître de stage a déjà apposé son visa sur la version entreprise.",
      status: "PENDING",
      adminReply: null,
    },
    {
      subject: "Changement de thème de mémoire",
      message:
        "Monsieur le Chef de Département,\n\nÀ la suite du reclassement de mon stage (service Data plutôt que développement), mon maître de mémoire et moi souhaitons ajuster le thème du mémoire pour refléter les nouvelles missions. Nous joignons la nouvelle problématique proposée.",
      status: "PENDING",
      adminReply: null,
    },
    {
      subject: "Demande de changement d'entreprise d'accueil",
      message:
        "Monsieur le Chef,\n\nLes missions confiées depuis un mois ne correspondent pas au cadre pédagogique validé (tâches administratives sans lien avec ma spécialité). Je sollicite une autorisation de changement d'entreprise d'accueil.",
      status: "REJECTED",
      adminReply:
        "Après concertation avec le maître de stage, un nouveau plan de missions pédagogiques a été établi (reçu en copie). Le changement d'entreprise n'est pas accordé à ce stade ; un suivi renforcé est mis en place avec le maître de mémoire.",
    },
    {
      subject: "Autorisation d'absence pour soutenance",
      message:
        "Bonjour Monsieur le Chef,\n\nMa soutenance est programmée le même jour qu'une livraison critique en entreprise. Je sollicite une autorisation d'absence d'une journée auprès de mon maître de stage, visée par le département.",
      status: "APPROVED",
      adminReply: "Autorisation accordée. Le secrétariat a transmis la note au maître de stage.",
    },
  ];
  let requests = 0;
  for (const [i, student] of students.slice(0, 5).entries()) {
    const seed = REQUESTS[i % REQUESTS.length];
    const existing = await db.departmentRequest.findFirst({
      where: { studentId: student.profileId, subject: seed.subject },
      select: { id: true },
    });
    if (existing) continue;
    await db.departmentRequest.create({
      data: {
        studentId: student.profileId,
        departmentId: student.departmentId,
        subject: seed.subject,
        message: seed.message,
        status: seed.status,
        adminReply: seed.adminReply,
        createdAt: daysAgo(5 + i * 2),
        updatedAt: seed.status === "PENDING" ? daysAgo(5 + i * 2) : daysAgo(3 + i * 2),
      },
    });
    requests += 1;
  }
  console.log(`   ✓ ${requests} requêtes officielles (APPROVED / PENDING / REJECTED)`);

  /* Transferts inter-départements (INSTI : GEI → GL en attente, GC → GMP rejeté) */
  const instiDepts = await db.department.findMany({
    where: { university: { acronym: "INSTI" } },
    select: { id: true, code: true },
  });
  const byCode = new Map(instiDepts.map((d) => [d.code, d.id]));
  const gei = byCode.get("GEI");
  const gl = byCode.get("GL");
  const gc = byCode.get("GC");
  const gmp = byCode.get("GMP");
  const instiStudents = students.filter((s) => s.intern.department?.code === "GEI" || s.intern.department?.code === "GC");
  let transfers = 0;
  if (gei && gl && instiStudents.length > 0) {
    const target = instiStudents.find((s) => s.intern.department?.code === "GEI");
    if (target) {
      const existing = await db.departmentTransferRequest.findFirst({ where: { studentId: target.profileId }, select: { id: true } });
      if (!existing) {
        await db.departmentTransferRequest.create({
          data: {
            studentId: target.profileId,
            fromDepartmentId: gei,
            toDepartmentId: gl,
            reason:
              "Reorientation pédagogique : le stage en cours (développement logiciel) correspond au référentiel Génie Logiciel. Le chef du département GEI soutient la demande ; les crédits ECTS du premier semestre sont transférés.",
            status: "PENDING",
          },
        });
        transfers += 1;
      }
    }
  }
  if (gc && gmp && instiStudents.length > 1) {
    const first = instiStudents[0]?.profileId;
    const target = instiStudents.find((s) => s.intern.department?.code === "GC" && s.profileId !== first);
    if (target) {
      const existing = await db.departmentTransferRequest.findFirst({ where: { studentId: target.profileId }, select: { id: true } });
      if (!existing) {
        await db.departmentTransferRequest.create({
          data: {
            studentId: target.profileId,
            fromDepartmentId: gc,
            toDepartmentId: gmp,
            reason:
              "Demande initiale motivée par un intérêt pour la productique ; arbitrée défavorablement : le parcours BTP est déjà avancé et l'entreprise d'accueil confirme des missions de génie civil.",
            status: "REJECTED",
          },
        });
        transfers += 1;
      }
    }
  }
  console.log(`   ✓ ${transfers} transferts inter-départements (1 en attente d'arbitrage, 1 rejeté)`);
}

/* ======================================================================== */
/* ÉTAPE 8 — Matricules pré-certifiés, documents étudiants, notes de service */
/* ======================================================================== */
async function enrichMatricules(): Promise<number> {
  const insti = await db.universityProfile.findUnique({ where: { acronym: "INSTI" }, select: { id: true } });
  const ifri = await db.universityProfile.findUnique({ where: { acronym: "IFRI" }, select: { id: true } });
  const depts = await db.department.findMany({
    where: { universityId: { in: [insti?.id, ifri?.id].filter((x): x is string => typeof x === "string") } },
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
    { matricule: "IFRI-2026-201", fullName: "Diane Adjallé", level: "L3", uni: ifri, deptCode: "GL" },
    { matricule: "IFRI-2026-202", fullName: "Marius Sossou Afanvi", level: "L3", uni: ifri, deptCode: "IG" },
    { matricule: "IFRI-2026-203", fullName: "Kayaba Cheriff Ouattara", level: "M1", uni: ifri, deptCode: "GL" },
    { matricule: "IFRI-2026-204", fullName: "Ornella Dossou-Yovo", level: "M1", uni: ifri, deptCode: "IG" },
    { matricule: "IFRI-2026-205", fullName: "Josué Tohouégnon", level: "M2", uni: ifri, deptCode: "GL" },
  ];
  let created = 0;
  for (const [i, row] of ROWS.entries()) {
    const existing = await db.allowedMatricule.findUnique({ where: { matricule: row.matricule }, select: { id: true } });
    if (existing || !row.uni?.id) continue;
    await db.allowedMatricule.create({
      data: {
        universityId: row.uni.id,
        departmentId: deptOf(row.uni.id, row.deptCode),
        matricule: row.matricule,
        fullName: row.fullName,
        level: row.level,
        imported: i < 3,
      },
    });
    created += 1;
  }
  console.log(`   ✓ ${created} matricules pré-certifiés (import CSV — 3 revendiqués, 12 en attente)`);
  return created;
}

async function enrichDocuments(interns: InternRow[]): Promise<void> {
  console.log("8/9 · Coffre-fort documentaire des étudiants…");
  let created = 0;
  /* Rapports de stage rattachés aux stages terminés */
  const termines = interns.filter((i) => i.status === "TERMINE" && i.student !== null).slice(0, 8);
  for (const intern of termines) {
    const studentId = intern.student?.userId
      ? (await db.studentProfile.findUnique({ where: { userId: intern.student.userId }, select: { id: true } }))?.id
      : undefined;
    if (!studentId) continue;
    const name = `Rapport de stage final — ${intern.name}.pdf`;
    const existing = await db.studentDocument.findFirst({ where: { studentId, name }, select: { id: true } });
    if (existing) continue;
    await db.studentDocument.create({
      data: {
        studentId,
        internId: intern.id,
        type: "RAPPORT_STAGE",
        name,
        url: `https://documents.${DEMO_MAIL}/${slugify(intern.matricule)}-rapport-final.pdf`,
        uploadedAt: daysAgo(rint(20, 60)),
      },
    });
    created += 1;
  }
  /* Pièces administratives pour les étudiants en stage actif */
  const actifs = interns.filter((i) => i.status === "ACTIF" && i.student !== null).slice(0, 10);
  for (const intern of actifs) {
    const profile = intern.student?.userId
      ? await db.studentProfile.findUnique({ where: { userId: intern.student.userId }, select: { id: true, cvUrl: true } })
      : null;
    if (!profile) continue;
    const pieces: Array<{ type: string; name: string }> = [
      { type: "PIECE_IDENTITE", name: "CNI / passeport — " + intern.name + ".pdf" },
      { type: "ASSURANCE", name: "Attestation d'assurance stage — " + intern.name + ".pdf" },
    ];
    for (const piece of pieces) {
      const existing = await db.studentDocument.findFirst({ where: { studentId: profile.id, name: piece.name }, select: { id: true } });
      if (existing) continue;
      await db.studentDocument.create({
        data: {
          studentId: profile.id,
          internId: intern.id,
          type: piece.type,
          name: piece.name,
          url: `https://documents.${DEMO_MAIL}/${slugify(piece.name)}`,
          uploadedAt: daysAgo(rint(10, 45)),
        },
      });
      created += 1;
    }
    if (!profile.cvUrl) {
      await db.studentProfile.update({
        where: { id: profile.id },
        data: {
          cvUrl: `https://documents.${DEMO_MAIL}/cv/${slugify(intern.name)}.pdf`,
        },
      });
      const cvName = "CV — " + intern.name + ".pdf";
      const cvExists = await db.studentDocument.findFirst({ where: { studentId: profile.id, name: cvName }, select: { id: true } });
      if (!cvExists) {
        await db.studentDocument.create({
          data: {
            studentId: profile.id,
            type: "CV",
            name: cvName,
            url: `https://documents.${DEMO_MAIL}/cv/${slugify(intern.name)}.pdf`,
            uploadedAt: daysAgo(rint(15, 50)),
          },
        });
        created += 1;
      }
    }
  }
  console.log(`   ✓ ${created} documents déposés (CNI, assurance, CV, rapports finaux)`);
}

async function enrichAnnouncements(): Promise<number> {
  const departments = await db.department.findMany({
    select: { id: true, code: true, name: true },
    take: 10,
    orderBy: { createdAt: "asc" },
  });
  let created = 0;
  for (const [i, dept] of departments.entries()) {
    const chef = await db.universityMember.findFirst({
      where: { role: "HEAD_OF_DEPARTMENT", departmentId: dept.id },
      select: { user: { select: { fullName: true } } },
    });
    const author = chef?.user.fullName ?? "Chef de Département";
    const titles = [
      {
        title: `Session de soutenances ${ACADEMIC_YEAR} — calendrier`,
        content:
          "Chers étudiants et encadreurs, la session de soutenances se tiendra conformément au calendrier académique. Les dossiers complets (rapport final, convention, attestation de stage) doivent être déposés au secrétariat au moins dix jours avant la date programmée. Les Maîtres de Mémoire remettront leurs rapports de lecture au plus tard la veille de chaque soutenance.",
        deadline: addDays(NOW, 30),
        audience: "ALL_DEPARTMENT",
      },
      {
        title: "Harmonisation des grilles d'évaluation des mémoires",
        content:
          "Note à l'attention des Maîtres de Mémoire : la grille unifiée (rédaction, méthodologie, résultats — 15 points) et le rapport de lecture type sont disponibles au secrétariat. Merci de les utiliser pour les soutenances de la session en cours afin d'harmoniser les PV de jury.",
        deadline: null,
        audience: "SUPERVISORS_ONLY",
      },
    ];
    const seed = titles[i % titles.length];
    const existing = await db.departmentAnnouncement.findFirst({ where: { departmentId: dept.id, title: seed.title }, select: { id: true } });
    if (existing) continue;
    await db.departmentAnnouncement.create({
      data: {
        departmentId: dept.id,
        authorName: author,
        title: seed.title,
        content: seed.content,
        deadline: seed.deadline,
        targetAudience: seed.audience,
      },
    });
    created += 1;
  }
  console.log(`   ✓ ${created} notes de service publiées (calendrier soutenances, harmonisation des grilles)`);
  return created;
}

/* ======================================================================== */
/* ÉTAPE 9 — Notifications in-app : la cloche de chaque espace est remplie  */
/* ======================================================================== */
async function enrichNotifications(interns: InternRow[]): Promise<void> {
  console.log("9/9 · Notifications in-app (cloche des 6 espaces)…");
  const existing = await db.notification.findMany({ select: { userId: true, title: true } });
  const seen = new Set(existing.map((n) => `${n.userId}|${n.title}`));
  const perUser = new Map<string, number>();
  let created = 0;

  async function push(
    userId: string | null | undefined,
    type: NotifType,
    title: string,
    message: string,
    link: string,
    ageDays: number,
  ): Promise<void> {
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
        createdAt: daysAgo(ageDays),
      },
    });
    created += 1;
  }

  const actifs = interns.filter((i) => i.status === "ACTIF" && i.student !== null);
  const step = Math.max(1, Math.floor(actifs.length / 14));
  const sampled = actifs.filter((_, idx) => idx % step === 0).slice(0, 14);

  /* --- Étudiants : tâches, messages, conventions, présences, soutenances --- */
  for (const [i, intern] of sampled.entries()) {
    const studentUserId = intern.student?.userId;
    const week = weeksElapsedOf(intern);
    await push(studentUserId, "TACHE", `Nouvelle tâche hebdomadaire — semaine ${week}`,
      `${intern.company.name} vous a assigné la mission de la semaine ${week} : « ${intern.position} ». Consultez votre espace Mon Stage pour la détailler.`,
      "/etudiant/mon-stage", 1 + (i % 6));
    if (intern.tutor) {
      await push(studentUserId, "MESSAGE", `Message de ${intern.tutor.name}`,
        `Votre maître de stage vous a écrit dans la messagerie du stage : « Merci pour le compte-rendu, voyons les corrections jeudi… »`,
        "/etudiant/mon-stage", 1 + (i % 4));
    }
    const convention = await db.convention.findFirst({
      where: { internId: intern.id },
      select: { signedStudent: true, signedCompany: true, pedagogicalApproved: true, signedUniversity: true, reference: true },
    });
    if (convention && !convention.signedUniversity) {
      await push(studentUserId, "CONVENTION", `Convention ${convention.reference} — circuit en cours`,
        `Circuit : étudiant ${convention.signedStudent ? "✓" : "✗"} · entreprise ${convention.signedCompany ? "✓" : "✗"} · visa chef de département ${convention.pedagogicalApproved ? "✓" : "…"} · signature Direction ${convention.signedUniversity ? "✓" : "…"}.`,
        "/etudiant/documents", 2 + (i % 7));
    } else if (convention) {
      await push(studentUserId, "CONVENTION", "Convention signée par la Direction des Stages",
        `Votre convention ${convention.reference} est entièrement signée. Elle est téléchargeable (PDF + QR de vérification) dans votre coffre-fort documentaire.`,
        "/etudiant/documents", 4 + (i % 6));
    }
    await push(studentUserId, "PRESENCE", `Feuille de présence — semaine ${week}`,
      "Votre feuille de présence de la semaine a été transmise à votre maître de stage pour validation (4/5 jours).",
      "/etudiant/mon-stage", 2 + (i % 5));
  }

  /* --- Tuteurs : journaux, présences, messagerie --- */
  const tutors = new Map<string, { userId: string; name: string }>();
  for (const intern of actifs) {
    if (intern.tutor?.userId) tutors.set(intern.tutor.userId, { userId: intern.tutor.userId, name: intern.tutor.name });
  }
  let ti = 0;
  for (const tutor of tutors.values()) {
    const mine = actifs.filter((i) => i.tutor?.userId === tutor.userId).slice(0, 3);
    for (const [j, intern] of mine.entries()) {
      await push(tutor.userId, "JOURNAL", `Journal de bord à consulter — ${intern.name}`,
        `L'étudiant(e) a soumis le journal de la semaine ${weeksElapsedOf(intern)} (« ${intern.position} »). Un retour écrit accélère la rédaction de son mémoire.`,
        "/tuteur/suivi", 1 + ((ti + j) % 5));
      await push(tutor.userId, "PRESENCE", `Feuille de présence à valider — ${intern.name}`,
        `La feuille de présence de la semaine ${weeksElapsedOf(intern)} attend votre validation (4 jours présents sur 5).`,
        "/tuteur/suivi", 2 + ((ti + j) % 6));
    }
    await push(tutor.userId, "MESSAGE", "Nouveau message dans la messagerie du stage",
      "Un échange tripartite vous attend : l'étudiant(e) partage l'avancement de la semaine et une question technique.",
      "/tuteur/messagerie", 1 + (ti % 4));
    ti += 1;
  }

  /* --- Maîtres de Mémoire : versions de mémoire, messages privés, soutenances --- */
  const supervisors = new Map<string, string>(); // userId → name
  for (const intern of actifs) {
    if (intern.thesisSupervisor?.userId) supervisors.set(intern.thesisSupervisor.userId, intern.thesisSupervisor.name);
  }
  let si = 0;
  for (const [supUserId, supName] of supervisors.entries()) {
    const mine = actifs.filter((i) => i.thesisSupervisor?.userId === supUserId).slice(0, 3);
    for (const [j, intern] of mine.entries()) {
      await push(supUserId, "THESE", `Version du mémoire soumise — ${intern.name}`,
        `Une nouvelle version du mémoire (« ${intern.thesisTitle ?? intern.position} ») est déposée dans votre espace Encadrement. Notes de l'étudiant(e) incluses.`,
        "/maitre-memoire/memorants", 1 + ((si + j) % 6));
      await push(supUserId, "MESSAGE", `Message privé de ${intern.name}`,
        "Dans le canal confidentiel Étudiant ↔ Maître de Mémoire : question sur la méthodologie du chapitre 3.",
        "/maitre-memoire/messagerie", 2 + ((si + j) % 5));
    }
    await push(supUserId, "EVALUATION", "Rappel — rapport de lecture",
      "La grille du Rapporteur (rédaction, méthodologie, résultats) est disponible pour les soutenances programmées de vos mémoires.",
      "/maitre-memoire/evaluations", 4 + (si % 5));
    si += 1;
  }

  /* --- Chefs de Département : conventions à viser, demandes, dépôts, incidents --- */
  const chefByDept = new Map<string, { userId: string; name: string }>();
  const chefRows = await db.universityMember.findMany({
    where: { role: "HEAD_OF_DEPARTMENT", departmentId: { not: null } },
    select: { departmentId: true, userId: true, user: { select: { fullName: true } } },
  });
  for (const c of chefRows) if (c.departmentId) chefByDept.set(c.departmentId, { userId: c.userId, name: c.user.fullName });

  const pendingVisa = await db.convention.findMany({
    where: { status: "EN_ATTENTE", pedagogicalApproved: false, departmentId: { not: null } },
    select: { reference: true, studentName: true, departmentId: true },
    take: 12,
    orderBy: { createdAt: "desc" },
  });
  let vi = 0;
  for (const conv of pendingVisa) {
    const chef = conv.departmentId ? chefByDept.get(conv.departmentId) : undefined;
    if (!chef) continue;
    await push(chef.userId, "CONVENTION", `Visa pédagogique demandé — ${conv.studentName}`,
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
    const chef = chefByDept.get(req.departmentId);
    if (!chef) continue;
    await push(chef.userId, "DEMANDE", `Nouvelle demande : ${req.subject}`,
      `${req.student.user.fullName} a déposé une requête officielle. Une réponse écrite est attendue dans l'espace Chef de Département.`,
      "/chef-departement/etudiants", 2);
  }
  const deposited = interns.filter((i) => i.defenseStatus === "DEPOSITED" || i.defenseStatus === "VALIDATED_FOR_JURY").slice(0, 5);
  for (const [i, intern] of deposited.entries()) {
    const chef = intern.departmentId ? chefByDept.get(intern.departmentId) : undefined;
    if (!chef) continue;
    await push(chef.userId, "SOUTENANCE", `Dépôt final — dossier de ${intern.name}`,
      `Le rapport final est déposé (${intern.department?.code ?? "département"}). Vérifiez la recevabilité et programmez la soutenance.`,
      "/chef-departement/soutenances", 3 + (i % 4));
  }
  const openIncidents = await db.internshipIncident.findMany({
    where: { resolved: false },
    select: { severity: true, internshipId: true },
    take: 4,
  });
  for (const incident of openIncidents) {
    const intern = interns.find((i) => i.id === incident.internshipId);
    const chef = intern?.departmentId ? chefByDept.get(intern.departmentId) : undefined;
    if (!intern || !chef) continue;
    await push(chef.userId, "INCIDENT", `Incident ${incident.severity} — ${intern.name}`,
      `${intern.company.name} a signalé un incident sur le stage. Une médiation avec la Direction des Stages est en cours.`,
      "/chef-departement/suivi", 2);
  }

  /* --- Direction des Stages : signatures, PV à viser, transferts, incidents --- */
  const schoolAdmins = new Map<string, string>(); // universityId → adminUserId
  const adminRows = await db.universityMember.findMany({
    where: { role: "ADMIN_SCHOOL" },
    select: { universityId: true, userId: true },
  });
  for (const a of adminRows) schoolAdmins.set(a.universityId, a.userId);

  const readyToSign = await db.convention.findMany({
    where: { pedagogicalApproved: true, signedUniversity: false, departmentId: { not: null } },
    select: { reference: true, studentName: true, departmentId: true },
    take: 10,
  });
  const uniByDept = new Map<string, string>();
  const deptRows = await db.department.findMany({ select: { id: true, universityId: true } });
  for (const d of deptRows) uniByDept.set(d.id, d.universityId);
  let gi = 0;
  for (const conv of readyToSign) {
    const uniId = conv.departmentId ? uniByDept.get(conv.departmentId) : undefined;
    const admin = uniId ? schoolAdmins.get(uniId) : undefined;
    if (!admin) continue;
    await push(admin, "CONVENTION", `Signature officielle attendue — ${conv.studentName}`,
      `Visa pédagogique accordé pour la convention ${conv.studentName} (${conv.reference}). La signature de la Direction des Stages finalise le circuit.`,
      "/etablissement/conventions", 1 + (gi % 5));
    gi += 1;
    if (gi >= 6) break;
  }
  const submittedPv = interns.filter((i) => i.pvVisaStatus === "SUBMITTED").slice(0, 3);
  for (const [i, intern] of submittedPv.entries()) {
    const admin = intern.universityId ? schoolAdmins.get(intern.universityId) : undefined;
    if (!admin) continue;
    await push(admin, "EVALUATION", `PV de jury en attente de visa — ${intern.name}`,
      `Le procès-verbal de soutenance (${intern.matricule}) est transmis par le département. Votre visa institutionnel clôt le dossier.`,
      "/etablissement/pv-jury", 2 + i);
  }
  const pendingTransfers = await db.departmentTransferRequest.findMany({
    where: { status: "PENDING" },
    select: { student: { select: { user: { select: { fullName: true } } } }, fromDepartmentId: true, toDepartmentId: true },
    take: 3,
  });
  for (const tr of pendingTransfers) {
    const uniId = uniByDept.get(tr.fromDepartmentId) ?? uniByDept.get(tr.toDepartmentId);
    const admin = uniId ? schoolAdmins.get(uniId) : undefined;
    if (!admin) continue;
    await push(admin, "TRANSFERT", "Transfert inter-départements à arbitrer",
      `Demande déposée pour ${tr.student.user.fullName}. Votre décision réassigne automatiquement le profil étudiant.`,
      "/etablissement/dashboard", 2);
  }
  for (const incident of openIncidents) {
    const intern = interns.find((i) => i.id === incident.internshipId);
    const admin = intern?.universityId ? schoolAdmins.get(intern.universityId) : undefined;
    if (!intern || !admin) continue;
    await push(admin, "INCIDENT", `Incident ${incident.severity} — médiation requise`,
      `${intern.company.name} signale un incident sur le stage de ${intern.name}. Saisissez la médiation depuis l'espace Établissement.`,
      "/etablissement/suivi", 2);
  }

  /* --- Admins RH : candidatures, conventions signées, évaluations à finaliser --- */
  const rhByCompany = new Map<string, string>();
  const rhRows = await db.teamMember.findMany({
    where: { role: "ADMIN_RH", active: true, userId: { not: null } },
    select: { companyId: true, userId: true },
  });
  for (const rh of rhRows) {
    if (typeof rh.userId === "string" && rh.userId.length > 0) rhByCompany.set(rh.companyId, rh.userId);
  }
  const freshCandidatures = await db.candidature.findMany({
    where: { status: "NOUVELLE" },
    select: { studentName: true, companyId: true, offer: { select: { title: true } } },
    take: 14,
    orderBy: { createdAt: "asc" },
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
    take: 8,
    orderBy: { updatedAt: "desc" },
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
  for (const [i, intern] of actifs.slice(0, 6).entries()) {
    if (weeksElapsedOf(intern) < 9) continue;
    const rh = rhByCompany.get(intern.company.id);
    if (!rh) continue;
    await push(rh, "EVALUATION", `Évaluation de fin de stage à préparer — ${intern.name}`,
      `Le stage de ${intern.name} entre dans sa dernière phase (semaine ${weeksElapsedOf(intern)}/12). Préparez la grille d'évaluation /5 avant l'attestation.`,
      "/entreprise/evaluations", 2 + i);
  }

  /* --- Comptes canoniques : garantir quelques notifications même sans stage échantillonné --- */
  const kkia = await db.company.findUnique({ where: { name: "KKiaPay" }, select: { id: true } });
  if (kkia) {
    const marcelle = await db.user.findUnique({ where: { email: "marcelle.ahouansou@kkiapay.me" }, select: { id: true } });
    const rachelle = await db.candidature.findFirst({
      where: { companyId: kkia.id, status: "ACCEPTEE" },
      select: { studentName: true },
    });
    if (marcelle && rachelle) {
      await push(marcelle.id, "STAGE", "Conversion en stagiaire à finaliser",
        `La candidature de ${rachelle.studentName} est ACCEPTEE — ouvrez le pipeline et cliquez « Convertir en stagiaire » pour créer le stage (le circuit de convention démarre automatiquement).`,
        "/entreprise/candidatures", 1);
    }
  }
  const chefGei = await db.user.findUnique({ where: { email: "chef.gei@insti-lokossa.bj" }, select: { id: true } });
  const kkiaVisa = kkia
    ? await db.convention.findFirst({ where: { companyId: kkia.id, status: "EN_ATTENTE", pedagogicalApproved: false }, select: { studentName: true, reference: true } })
    : null;
  if (chefGei && kkiaVisa) {
    await push(chefGei.id, "CONVENTION", `Visa pédagogique demandé — ${kkiaVisa.studentName}`,
      `Convention ${kkiaVisa.reference} (KKiaPay) en attente de votre visa pédagogique dans l'espace Chef de Département.`,
      "/chef-departement/conventions", 1);
  }
  const memoire = await db.user.findUnique({ where: { email: "memoire.gei@insti-lokossa.bj" }, select: { id: true } });
  if (memoire) {
    await push(memoire.id, "THESE", "Encadrement : 2 séances à planifier ce mois",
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
      "Le jeu de démonstration a ajouté étudiants, stages et conventions de l'INSTI Lokossa. Consultez le tableau de bord Établissement.",
      "/etablissement/dashboard", 3);
  }
  const senami = await db.user.findUnique({ where: { email: "senami.djogbenou@ifri.uac.bj" }, select: { id: true } });
  if (senami) {
    await push(senami.id, "MESSAGE", "Votre coach carrière a analysé votre CV",
      "L'espace Studio IA a généré des suggestions d'optimisation pour votre CV — idéal avant la prochaine candidature.",
      "/etudiant/studio-ia", 2);
    await push(senami.id, "CANDIDATURE", "Nouvelles offres compatibles publiées",
      "Des offres correspondent à votre profil cette semaine (score de compatibilité IA ≥ 80). Postulez en un clic.",
      "/etudiant/offres", 1);
  }

  console.log(`   ✓ ${created} notifications créées (récentes non-lues + anciennes lues, plafond 9 / utilisateur)`);
}

/* ======================================================================== */
/* Vérification : chaque compte canonique accepte le mot de passe de démo   */
/* ======================================================================== */
async function sanityCheckPasswords(): Promise<boolean> {
  const emailsToCheck = [
    "stages@insti-lokossa.bj", "chef.gei@insti-lokossa.bj", "memoire.gei@insti-lokossa.bj",
    "serge.dossou@kkiapay.me", "marcelle.ahouansou@kkiapay.me", "rachelle.agboton@insti-lokossa.bj",
    "senami.djogbenou@ifri.uac.bj", "rh@orange-benin.demo.stagetrack.bj",
  ];
  let ok = 0;
  let missing = 0;
  for (const email of emailsToCheck) {
    const user = await db.user.findUnique({ where: { email }, select: { passwordHash: true } });
    if (!user) {
      missing += 1;
      continue;
    }
    const valid = await verifyPassword(DEMO_PASSWORD, user.passwordHash);
    if (valid) ok += 1;
    else console.error(`   ✗ MOT DE PASSE INVALIDE pour ${email}`);
  }
  console.log(`   ✓ Vérification connexion : ${ok} comptes acceptent « ${DEMO_PASSWORD} »${missing > 0 ? ` (${missing} comptes absents — exécutez d'abord db:seed:demo-mass)` : ""}`);
  return missing === 0;
}

/* ======================================================================== */
/* Récapitulatif final + comptes VIP                                        */
/* ======================================================================== */
async function printSummary(): Promise<void> {
  const [
    users, students, interns, actifs, conventions, notifications, revisions,
    sessions, amendments, incidents, requests, transfers, matricules, documents,
    announcements, pedagogicalNotes, messages, defenses,
  ] = await Promise.all([
    db.user.count(),
    db.studentProfile.count(),
    db.intern.count(),
    db.intern.count({ where: { status: "ACTIF" } }),
    db.convention.count(),
    db.notification.count(),
    db.thesisRevision.count(),
    db.supervisionSession.count(),
    db.internshipAmendment.count(),
    db.internshipIncident.count(),
    db.departmentRequest.count(),
    db.departmentTransferRequest.count(),
    db.allowedMatricule.count(),
    db.studentDocument.count(),
    db.departmentAnnouncement.count(),
    db.internalPedagogicalNote.count(),
    db.stageMessage.count(),
    db.intern.count({ where: { defenseStatus: { in: ["DEPOSITED", "MISSING_DOCS", "VALIDATED_FOR_JURY", "SCHEDULED", "DEFENDED"] } } }),
  ]);
  console.log("\n=============== ENRICHISSEMENT TERMINÉ ===============");
  console.log(`Comptes utilisateurs           : ${users}`);
  console.log(`Profils étudiants              : ${students}`);
  console.log(`Stagiaires (ACTIF)             : ${interns} (${actifs} ACTIF)`);
  console.log(`Conventions                    : ${conventions}`);
  console.log(`Stages en circuit de soutenance : ${defenses}`);
  console.log(`Versions de mémoire            : ${revisions}`);
  console.log(`Séances d'encadrement          : ${sessions}`);
  console.log(`Avenants / Incidents           : ${amendments} / ${incidents}`);
  console.log(`Requêtes / Transferts          : ${requests} / ${transfers}`);
  console.log(`Matricules pré-certifiés       : ${matricules}`);
  console.log(`Documents étudiants            : ${documents}`);
  console.log(`Notes de service               : ${announcements}`);
  console.log(`Concertations privées          : ${pedagogicalNotes}`);
  console.log(`Messages tripartites           : ${messages}`);
  console.log(`NOTIFICATIONS in-app           : ${notifications}`);
  console.log("\n----------- COMPTES VIP (mot de passe unique) -----------");
  console.log(`Mot de passe de TOUS les comptes : ${DEMO_PASSWORD}`);
  console.log("");
  console.log("ÉTUDIANT (espace /etudiant — identifiant = matricule)");
  console.log("  Vitrine stage complet   : INSTI-2026-001 (Rodrigue Ahouandjinou)");
  console.log("  Scénario bug (auto-réparation) : INSTI-2026-015 (Rachelle Agboton)");
  console.log("  Vitrine IFRI            : IFRI-2026-042 (Sènami Djogbenou)");
  console.log("  Masse académique        : INSTI-2026-101 … UNSTIM-2026-108");
  console.log("  Masse professionnelle   : PRO-2026-101 … PRO-2026-130");
  console.log("");
  console.log("ENTREPRISE (/entreprise) & TUTEUR (/tuteur)");
  console.log("  KKiaPay Admin RH        : marcelle.ahouansou@kkiapay.me");
  console.log("  KKiaPay Tuteur          : serge.dossou@kkiapay.me  ·  aicha.kponou@kkiapay.me");
  console.log(`  Masse (103 sociétés)    : rh@{slug}.demo.stagetrack.bj · tuteur2@{slug}.demo.stagetrack.bj`);
  console.log("");
  console.log("UNIVERSITÉ (/etablissement) · CHEF DE DÉPARTEMENT (/chef-departement) · MAÎTRE DE MÉMOIRE (/maitre-memoire)");
  console.log("  Direction des Stages    : stages@insti-lokossa.bj");
  console.log("  Chef GEI                : chef.gei@insti-lokossa.bj (Nadège Ahouansou)");
  console.log("  Autres chefs            : chef.gc@…, chef.gmp@…, chef.gl@insti-lokossa.bj, chef.gl@ifri.uac.bj, chef.ig@ifri.uac.bj");
  console.log("  Maître de Mémoire       : memoire.gei@insti-lokossa.bj (Prof. — encadrement GEI)");
  console.log(`  Universités (masse)     : stages@{insti-lokossa|ifri|eneam|epac|uac|unstim}.demo.stagetrack.bj`);
  console.log("=======================================================\n");
}

/* ------------------------------- Point d'entrée ------------------------------- */
async function main(): Promise<void> {
  passwordHash = await hashPassword(DEMO_PASSWORD);
  console.log(`Seed D'ENRICHISSEMENT StageTrack — année académique ${ACADEMIC_YEAR}`);
  console.log(`Mot de passe de démonstration unifié : ${DEMO_PASSWORD}\n`);
  await step1Socle();                                   // 1
  await unifyPasswords();                               // 2
  await ensureKkiaPayRh();                              // 2b
  const interns = await loadInterns();
  await fillMissingMessages(interns);                   // 2c
  await seedBugScenario();                              // 2d
  await enrichDefenses(interns);                        // 3
  await enrichThesisWork(interns);                      // 4
  await enrichAmendments(interns);                      // 5
  await enrichIncidents(interns);                       // 6
  await enrichRequestsAndTransfers(interns);            // 7
  await enrichMatricules();                             // 8a
  await enrichDocuments(interns);                       // 8b
  await enrichAnnouncements();                          // 8c
  const refreshed = await loadInterns();
  await enrichNotifications(refreshed);                 // 9
  await sanityCheckPasswords();
  await printSummary();
  await db.$disconnect();
}

main().catch(async (e: unknown) => {
  console.error("Échec du seed d'enrichissement :", e);
  await db.$disconnect();
  process.exit(1);
});
