/**
 * Seed MASSIF de démonstration StageTrack — alimente toute la base.
 * -----------------------------------------------------------------
 *  - ~100 comptes ENTREPRISE (Admin RH + Tuteur chacun) dont 45 avec
 *    VRAIS logos (service favicon Google, domaines vérifiés) ;
 *  - 6 universités (INSTI, IFRI, ENEAM, EPAC, UAC, UNSTIM) avec
 *    départements, Chefs de Département et Maîtres de Mémoire ;
 *  - 48 étudiants académiques + 30 STAGIAIRES PROFESSIONNELS
 *    (matricules PRO-2026-…, conventions bipartites) ;
 *  - ~108 offres de stage publiées, ~110 candidatures (ATS),
 *    ~57 stagiaires en poste avec tâches, présences, journaux,
 *    conventions (codes QR), évaluations, attestations, messagerie
 *    tripartite, partenariats universités ↔ entreprises.
 *
 * Mot de passe de DÉMONSTRATION unique pour tous les comptes :
 *     StageTrack@2026!      (identique au README §5)
 *
 * IDPOTENT & NON DESTRUCTIF : chaque ligne vérifie l'existence avant
 * création (emails/unsiques dédiés *.demo.stagetrack.bj) — les données
 * existantes (KKiaPay, INSTI…) ne sont jamais supprimées.
 *
 * Run :  npm run db:seed:demo-mass   (ou : npx tsx scripts/seed-demo-mass.ts)
 */
import { PrismaClient, type DefenseStatus } from "@prisma/client";
import { hashPassword } from "../src/lib/password";
import { avatarSvgDataUrl } from "../src/lib/avatar";
import { attestationContent } from "../src/lib/entreprise-templates";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

/* Hachage du mot de passe de démonstration — calculé au démarrage du main(). */
let passwordHash = "";

/* Chargement manuel de .env : les valeurs du fichier priment sur
   l'environnement courant (comportement identique au seed officiel). */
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

/* Mot de passe de démonstration partagé (README §5). Haché UNE fois
   avec crypto.scrypt natif puis réutilisé : identique au système réel. */
const DEMO_PASSWORD = "StageTrack@2026!";

/* Domaine e-mail dédié au jeu de démonstration massif (idempotence &
   nettoyage aisé : tous les comptes créés par ce script s'y retrouvent). */
const DEMO_MAIL = "demo.stagetrack.bj";

/* Étiquette officielle des stagiaires hors cursus universitaire
   (identique à src/app/entreprise/actions.ts). */
const PRO_SCHOOL_LABEL = "Stage professionnel (Hors université)";

/* ------------------------- Aléatoire déterministe ------------------------ */
let seedState = 20261129;
const rnd = (): number => {
  seedState = (seedState * 1664525 + 1013904223) % 4294967296;
  return seedState / 4294967296;
};
const rint = (min: number, max: number): number => min + Math.floor(rnd() * (max - min + 1));
const pick = <T,>(arr: readonly T[], i: number): T => arr[((i % arr.length) + arr.length) % arr.length];
const addDays = (d: Date, n: number): Date => new Date(d.getTime() + n * 86400000);
const NOW = new Date();
const ACADEMIC_YEAR = (() => {
  const m = NOW.getMonth();
  const start = m >= 8 ? NOW.getFullYear() : NOW.getFullYear() - 1;
  return `${start}-${start + 1}`;
})();

/** Slug ASCII sans accents (e-mails de démonstration). */
function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

/** Logo « vrai » via le service favicon Google (domaine vérifié). */
function realLogo(domain: string): string {
  return `https://www.google.com/s2/favicons?domain=${domain}&sz=128`;
}

/* =============================== DONNÉES ================================ */

interface UniversitySeed {
  acronym: string;
  name: string;
  city: string;
  /** Domaine public pour le logo (null → avatar initiales généré). */
  logoDomain: string | null;
  /** Domaine des e-mails de démonstration du personnel. */
  mailSlug: string;
  /** Départements à garantir (upsert) — les codes existants sont conservés. */
  departments: Array<{
    code: string;
    name: string;
    specialties: string[];
    /** Chef créé UNIQUEMENT si le département n'existe pas encore. */
    newHead?: { name: string; email: string };
  }>;
}

const UNIVERSITIES: UniversitySeed[] = [
  {
    acronym: "INSTI",
    name: "Institut National Supérieur de Technologie Industrielle de Lokossa (UNSTIM)",
    city: "Lokossa",
    logoDomain: null,
    mailSlug: "insti-lokossa",
    departments: [
      { code: "GEI", name: "Génie Électrique et Informatique", specialties: ["Informatique Industrielle", "Télécommunications", "Réseaux", "Électrotechnique"] },
      { code: "GC", name: "Génie Civil", specialties: ["Bâtiment & Travaux Publics", "Hydraulique", "Topographie"] },
      { code: "GMP", name: "Génie Mécanique et Productique", specialties: ["Maintenance Industrielle", "Productique", "Énergétique"] },
      { code: "GL", name: "Génie Logiciel", specialties: ["Génie Logiciel", "Data & IA", "Cloud & DevOps"] },
    ],
  },
  {
    acronym: "IFRI",
    name: "Institut de Formation et de Recherche en Informatique (IFRI / UAC)",
    city: "Abomey-Calavi",
    logoDomain: null,
    mailSlug: "ifri",
    departments: [
      { code: "GL", name: "Génie Logiciel", specialties: ["Génie Logiciel", "Data & IA", "Cloud & DevOps"] },
      { code: "IG", name: "Informatique de Gestion", specialties: ["Systèmes d'Information", "Business Intelligence"] },
    ],
  },
  {
    acronym: "ENEAM",
    name: "École Nationale d'Économie Appliquée et de Management (ENEAM / UAC)",
    city: "Abomey-Calavi",
    logoDomain: null,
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
    logoDomain: null,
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
    logoDomain: "uac.bj",
    mailSlug: "uac",
    departments: [
      { code: "SEG", name: "Sciences Économiques et de Gestion", specialties: ["Économie Appliquée", "Gestion des Entreprises"], newHead: { name: "Sylvain Houédanou", email: `chef.seg@uac.${DEMO_MAIL}` } },
    ],
  },
  {
    acronym: "UNSTIM",
    name: "Université Nationale des Sciences, Technologies, Ingénierie et Mathématiques (UNSTIM)",
    city: "Abomey",
    logoDomain: "unstim.bj",
    mailSlug: "unstim",
    departments: [
      { code: "MI", name: "Mathématiques et Informatique", specialties: ["Informatique Fondamentale", "Data Science"], newHead: { name: "Eusèbe Agbota", email: `chef.mi@unstim.${DEMO_MAIL}` } },
      { code: "ST", name: "Sciences et Technologies", specialties: ["Énergies Renouvelables", "Matériaux"], newHead: { name: "Clarisse Amoussou", email: `chef.st@unstim.${DEMO_MAIL}` } },
    ],
  },
];

interface CompanySeed {
  name: string;
  sector: string;
  city: string;
  description: string;
  /** Domaine réel → vrai logo favicon + site web. Absent → société fictive. */
  domain?: string;
}

/* Entreprises RÉELLES (secteurs béninois & régionaux) — domaines vérifiés
   : chaque favicon ci-dessous est un vrai logo indexé par Google. */
const REAL_COMPANIES: CompanySeed[] = [
  { name: "Orange Bénin", sector: "Télécoms & Internet", city: "Cotonou", domain: "orange.com", description: "Premier opérateur de téléphonie mobile et d'Internet du Bénin : réseaux mobiles, fibre, Orange Money et services numériques pour particuliers et entreprises." },
  { name: "MTN Bénin", sector: "Télécoms & Internet", city: "Cotonou", domain: "mtn.bj", description: "Opérateur de télécommunications majeur au Bénin : voix, data, Mobile Money (MoMo) et solutions d'entreprise sur l'ensemble du territoire." },
  { name: "Wave Mobile Money", sector: "Fintech & Paiements", city: "Cotonou", domain: "wave.com", description: "Fintech ouest-africaine qui révolutionne le transfert d'argent mobile : frais réduits, application simple et réseau d'agents de quartier." },
  { name: "Ecobank Bénin", sector: "Banque", city: "Cotonou", domain: "ecobank.com", description: "Banque panafricaine présente dans 33 pays : comptes professionnels, crédits, change et banque digitale Ecobank Mobile / Omni." },
  { name: "UBA Bénin", sector: "Banque", city: "Cotonou", domain: "ubagroup.com", description: "United Bank for Africa, banque panafricaine : banque de détail, corporate, Leo l'assistant IA bancaire et Paiement UBA Mobile." },
  { name: "NSIA Banque Bénin", sector: "Banque & Assurance", city: "Cotonou", domain: "nsiagroup.com", description: "Filiale béninoise du groupe NSIA : banque universelle, assurances dommages et vie, solutions d'épargne et de crédit aux PME." },
  { name: "BOAD", sector: "Finance de développement", city: "Lomé", domain: "boad.org", description: "Banque Ouest-Africaine de Développement : financement des grands projets d'infrastructures des États de l'UEMOA (énergie, routes, éducation)." },
  { name: "EBID", sector: "Finance de développement", city: "Lomé", domain: "ebid.org", description: "Banque d'Investissement et de Développement de la CEDEAO : appui au secteur privé et aux projets communautaires en Afrique de l'Ouest." },
  { name: "Banque Mondiale Bénin", sector: "Coopération financière", city: "Cotonou", domain: "worldbank.org", description: "Groupe de la Banque Mondiale au Bénin : financements et expertise pour la réduction de la pauvreté, l'éducation, la santé et le numérique." },
  { name: "BAD Bénin", sector: "Coopération financière", city: "Cotonou", domain: "afdb.org", description: "Banque Africaine de Développement : « High 5 » — électrifier, nourrir, industrialiser, intégrer et améliorer la qualité de vie des Africains." },
  { name: "FedaPay", sector: "Fintech & Paiements", city: "Cotonou", domain: "fedapay.com", description: "Startup fintech béninoise : intégration de paiements mobile money et carte bancaire pour les développeurs via API, énormément adoptée par les PME." },
  { name: "CinetPay", sector: "Fintech & Paiements", city: "Cotonou", domain: "cinetpay.com", description: "Agrégateur de paiements mobiles ouest-africain : MTN, Moov, Orange Money et cartes, avec plugins e-commerce et API développeur." },
  { name: "Gozem", sector: "Mobilité & Super App", city: "Cotonou", domain: "gozem.co", description: "Super app ouest-africaine : VTC, livraison, transports et services financiers (GoSusu) au Bénin, au Togo et au Cameroun." },
  { name: "SBEE", sector: "Énergie électrique", city: "Cotonou", domain: "sbee.bj", description: "Société Béninoise d'Énergie Électrique : production, transport et distribution de l'électricité, compteurs prépayés et électrification rurale." },
  { name: "SONEB", sector: "Eau potable", city: "Cotonou", domain: "soneb.bj", description: "Société Nationale des Eaux du Bénin : production et distribution d'eau potable urbaine, gestion du réseau et facturation." },
  { name: "Port Autonome de Cotonou", sector: "Logistique portuaire", city: "Cotonou", domain: "portdecotonou.bj", description: "Poumon économique du Bénin : manutention conteneurs et vrac, terminaux, douanes et corridor vers le Niger. Des centaines de stagiaires chaque année." },
  { name: "Bolloré Logistics Bénin", sector: "Transport & Logistique", city: "Cotonou", domain: "bollore-logistics.com", description: "Chaussée du corridor Cotonou–Niamey : transit, entreposage, transport multi-modal et chaîne logistique complète." },
  { name: "MAERSK Bénin", sector: "Transport maritime", city: "Cotonou", domain: "maersk.com", description: "Le plus grand armateur de porte-conteneurs du monde : lignes régulières sur Cotonou, agence, e-booking et logistique intégrée." },
  { name: "CMA CGM Bénin", sector: "Transport maritime", city: "Cotonou", domain: "cmacgm.com", description: "Groupe français de transport maritime et logistique : agence de Cotonou, terminal, cabotage régional et solutions douanières." },
  { name: "Air Côte d'Ivoire — Agence Cotonou", sector: "Aviation", city: "Cotonou", domain: "aircotedivoire.com", description: "Compagnie aérienne régionale : liaison Abidjan–Cotonou et hub de la CEDEAO, exploitation, commercial et opérations aéroportuaires." },
  { name: "Songhaï Bénin", sector: "Agro-écologie", city: "Porto-Novo", domain: "songhai.org", description: "Centre de formation en agriculture durable mondialement connu : élevage, pisciculture, agro-alimentaire et énergies renouvelables en circuit fermé." },
  { name: "IITA Bénin", sector: "Recherche agronomique", city: "Abomey-Calavi", domain: "iita.org", description: "Institut International d'Agriculture Tropicale : recherche sur le manioc, l'igname, la banane et les systèmes agricoles, stations de pointe au Bénin." },
  { name: "Sogea-Satom Bénin", sector: "BTP & Travaux publics", city: "Cotonou", domain: "sogea-satom.com", description: "Groupe VINCI Construction en Afrique : grands chantiers routiers, hydrauliques et bâtiments au Bénin depuis plusieurs décennies." },
  { name: "Colas Bénin", sector: "Routes & Travaux publics", city: "Cotonou", domain: "colas.com", description: "Leader mondial de la construction et de l'entretien des routes : autoroutes, pistes rurales et aménagements urbains au Bénin." },
  { name: "ANPT Bénin", sector: "Administration numérique", city: "Porto-Novo", domain: "anpt.bj", description: "Agence nationale des infrastructures numériques et des systèmes d'information de l'État béninois : e-gouvernement, interconnexion des administrations." },
  { name: "Sèmè City", sector: "Innovation & Recherche", city: "Sèmè-Podji", domain: "semecity.bj", description: "Cité internationale de l'innovation et du savoir du Bénin : incubation, recherche-développement, campus universitaires et laboratoires." },
  { name: "PNUD Bénin", sector: "Coopération internationale", city: "Cotonou", domain: "undp.org", description: "Programme des Nations Unies pour le développement : gouvernance, environnement, croissance inclusive et aides aux politiques publiques." },
  { name: "UNICEF Bénin", sector: "Coopération internationale", city: "Cotonou", domain: "unicef.org", description: "Fonds des Nations Unies pour l'enfance : santé, nutrition, éducation, WASH et protection de l'enfant dans les 12 départements du Bénin." },
  { name: "OMS Bénin", sector: "Santé publique", city: "Cotonou", domain: "who.int", description: "Bureau pays de l'Organisation Mondiale de la Santé : programmes de vaccination, surveillance épidémiologique et systèmes de santé." },
  { name: "Plan International Bénin", sector: "ONG enfance & développement", city: "Cotonou", domain: "plan-international.org", description: "ONG humanitaire de développement : droits des enfants et jeunes filles, éducation, protection et autonomisation économique." },
  { name: "CARE International Bénin", sector: "ONG humanitaire", city: "Cotonou", domain: "care-international.org", description: "ONG internationale de lutte contre la pauvreté : sécurité alimentaire, microfinance villageoise, eau et résilience climatique." },
  { name: "SNV Bénin", sector: "ONG développement", city: "Cotonou", domain: "snv.org", description: "Organisation néerlandaise de développement : agriculture durable, énergie renouvelable et accès aux services WASH." },
  { name: "Médecins Sans Frontières Bénin", sector: "ONG médicale", city: "Cotonou", domain: "msf.org", description: "ONG médicale internationale : soins d'urgence, pédiatrie et lutte contre les épidémies dans les zones vulnérables." },
  { name: "Oxfam Bénin", sector: "ONG développement", city: "Cotonou", domain: "oxfam.org", description: "Confédération d'ONG : agriculture familiale, genre, plaidoyer foncier et réponse aux crises humanitaires." },
  { name: "Save the Children Bénin", sector: "ONG enfance", city: "Cotonou", domain: "savethechildren.net", description: "Leader mondial pour les droits des enfants : éducation d'urgence, nutrition et protection dans les régions du nord Bénin." },
  { name: "CICR Bénin", sector: "Humanitaire", city: "Cotonou", domain: "icrc.org", description: "Comité International de la Croix-Rouge : droit humanitaire, assistance aux personnes déplacées et rétablissement des liens familiaux." },
  { name: "WaChap", sector: "Communication & Marketing digital", city: "Cotonou", domain: "wachap.com", description: "Agence béninoise de communication digitale : gestion de communautés, campagnes publicitaires numériques et outils WhatsApp Business." },
  { name: "Swinmo", sector: "Tech & Services numériques", city: "Abomey-Calavi", domain: "swinmo.com", description: "Entreprise technologique béninoise : plateformes de paiements, solutions fintech et services numériques pour la sous-région." },
  { name: "Axazara", sector: "Informatique & IA", city: "Cotonou", domain: "axazara.com", description: "Studio technologique : intelligence artificielle, data et développement d'applications pour les entreprises ouest-africaines." },
  { name: "Bénin Web TV", sector: "Médias", city: "Cotonou", domain: "beninwebtv.com", description: "Premier média en ligne béninois : rédaction web, production vidéo, infographie et monétisation publicitaire." },
  { name: "Canal+ Bénin", sector: "Médias & Divertissement", city: "Cotonou", domain: "canalplus.com", description: "Groupe de télévision par satellite : bouquets TV, production de contenus locaux, sport et distribution au Bénin." },
  { name: "TotalEnergies Bénin", sector: "Énergie & Distribution", city: "Cotonou", domain: "totalenergies.com", description: "Station-service et distribution de carburants et lubrifiants : réseau de stations, logistique pétrolière et énergies nouvelles." },
  { name: "Vivo Energy Bénin", sector: "Distribution carburants", city: "Cotonou", domain: "vivoenergy.com", description: "Distributeur des produits Shell au Bénin : stations-service, carburants industriels, bitume et programmes de sécurité HSE." },
  { name: "KKiaPay", sector: "Fintech & Paiements", city: "Cotonou", domain: "kkiapay.me", description: "Solution béninoise de paiement mobile intégrée : API, widgets marchands et agences physiques (données complétées — voir seed officiel)." },
  { name: "Université d'Abomey-Calavi", sector: "Enseignement supérieur", city: "Abomey-Calavi", domain: "uac.bj", description: "Première université publique du Bénin : formations scientifiques, administratives et partenariats industriels pour l'insertion des diplômés." },
];

/* Entreprises de démonstration FICTIONS mais réalistes (logo = avatar
   de marque généré) — complètent le vivier jusqu'à 100 comptes. */
const DEMO_COMPANIES: CompanySeed[] = [
  { name: "GéoBénin Ingénierie", sector: "BTP & Ingénierie", city: "Cotonou", description: "Bureau d'études techniques : topographie, SIG, géotechnique et suivi de chantiers d'infrastructures publiques." },
  { name: "Atelier Industriel Lokossa", sector: "Industrie & Maintenance", city: "Lokossa", description: "Atelier de fabrication métallique et maintenance industrielle : chaudronnerie, machines agricoles et lignes de conditionnement." },
  { name: "Cotonou Digital Agency", sector: "Informatique & IA", city: "Cotonou", description: "Agence digitale full-service : développement web et mobile, référencement et stratégie de croissance pour PME béninoises." },
  { name: "Adjovi & Fils Distribution", sector: "Commerce & Distribution", city: "Cotonou", description: "Import-export et distribution de denrées : réseau de grossistes sur les marchés Dantokpa, Missebo et Missèbo." },
  { name: "Atinkpahou BTP", sector: "BTP & Ingénierie", city: "Porto-Novo", description: "Entreprise de construction : bâtiments administratifs, écoles et routes communales dans l'Ouémé." },
  { name: "Djègbè Agroalimentaire", sector: "Agro-industrie", city: "Bohicon", description: "Transformation de céréales locales : farines enrichies, mawè industriel et jus de fruits pasteurisés." },
  { name: "Houénou Conseil & Audit", sector: "Conseil & Services", city: "Cotonou", description: "Cabinet de conseil en gestion : audit comptable, contrôle interne et appui à la formalisation des TPE/PME." },
  { name: "Kakpo Énergies Renouvelables", sector: "Énergie & Environnement", city: "Parakou", description: "Solutions solaires : kits résidentiels, mini-réseaux villageois et maintenance de centrales photovoltaïques." },
  { name: "Aho-Glèdjo Logistique", sector: "Logistique & Transport", city: "Cotonou", description: "Transit et transport sous douane sur le corridor Cotonou–Niamey : flotte camions et entrepôts sécurisés." },
  { name: "Tokpodoun Import-Export", sector: "Commerce & Distribution", city: "Sèmè-Kraké", description: "Négociant frontalier : ciment, riz, sucre et produits pétroliers vers le Niger et le Nigeria." },
  { name: "Gbaguidi & Associés Juridique", sector: "Conseil & Services", city: "Porto-Novo", description: "Étude d'avocats : droit des affaires OHADA, droit du travail et accompagnement des investisseurs." },
  { name: "Alassane Transport Express", sector: "Logistique & Transport", city: "Parakou", description: "Transport de marchandises et de personnes : lignes Parakou–Malanville et location de cars climatisés." },
  { name: "Bio Yerima Agro-Sud", sector: "Agro-industrie", city: "Djougou", description: "Élevage et transformation : volailles, charcuterie locale et distribution de provendes aux aviculteurs." },
  { name: "Sènou Finances Micro", sector: "Finance & Microfinance", city: "Abomey-Calavi", description: "Institution de microfinance : crédit aux commerçantes, tontines digitalisées et épargne scolaire." },
  { name: "Agbodjan Métaux & Soudure", sector: "Industrie & Maintenance", city: "Lomé", description: "Charpente métallique et serrurerie d'art : portails, châssis de chantiers et blindage industriel." },
  { name: "Tossavi Imprimerie Moderne", sector: "Médias & Communication", city: "Cotonou", description: "Imprimerie offset et numérique : affiches, emballages alimentaires et supports de campagnes électorales." },
  { name: "Kpossou Net Solutions", sector: "Informatique & IA", city: "Abomey-Calavi", description: "Fournisseur d'accès Internet sans fil (WISP) et réseau d'entreprises : fibre locale, Wi-Fi public et supervision NOC." },
  { name: "Dohou Bâtiment & Génie Civil", sector: "BTP & Ingénierie", city: "Ouidah", description: "Construction de villas et lotissements : études, gros œuvre et finitions haut de gamme sur la côte." },
  { name: "Hounsou Céramique Bénin", sector: "Industrie & Maintenance", city: "Grand-Popo", description: "Production de carreaux en terre cuite et de briques stabilisées écologiques pour la construction durable." },
  { name: "Aïzèbè Cosmétiques Naturels", sector: "Cosmétique & Bien-être", city: "Abomey", description: "Cosmétiques au karité et huiles essentielles : laboratoire, marque propre et export vers la sous-région." },
  { name: "Zannou Sécurité Privée", sector: "Sécurité & Gardiennage", city: "Cotonou", domain: undefined, description: "Gardiennage d'entreprises et surveillance électronique : vidéos, alarmes et agents certifiés." },
  { name: "Akakpo Formation Pro", sector: "Éducation & Formation", city: "Cotonou", description: "Centre de formation professionnelle : bureautique, comptabilité, électricité bâtiment et préparation aux concours." },
  { name: "Lokossa Agro Industries", sector: "Agro-industrie", city: "Lokossa", description: "Usine de transformation de maïs et de manioc : gari industriels, amidon et provendes pour le Couffo." },
  { name: "Parakou Auto Services", sector: "Automobile & Mobilité", city: "Parakou", description: "Garage multimarques : diagnostics électroniques, entretien flottes de sociétés et vente de pièces d'origine." },
  { name: "Natitingou Tourisme Aventures", sector: "Hôtellerie & Tourisme", city: "Natitingou", description: "Agence réceptive Atacora : circuits Taneka, parc de la Pendjari et écotourisme communautaire." },
  { name: "Porto-Novo Patrimoine & Culture", sector: "Culture & Événementiel", city: "Porto-Novo", description: "Opérateur culturel : musée des Cultures, festivals artistiques et visites guidées de la capitale." },
  { name: "Bohicon Metalworks", sector: "Industrie & Maintenance", city: "Bohicon", description: "Fabrication d'équipements agroalimentaires : fours à pain, broyeurs et réservoirs inox sur mesure." },
  { name: "Ouidah Artisanat Export", sector: "Artisanat & Export", city: "Ouidah", description: "Coopérative d'artisans : sculpture, tissage et bijoux exportés vers l'Europe et les États-Unis." },
  { name: "Abomey Textile Créations", sector: "Textile & Mode", city: "Abomey", description: "Atelier de confection : wax premium, costumes traditionnels et uniformes de travail en grandes séries." },
  { name: "Dassa Santé Plus", sector: "Santé & Pharmacie", city: "Dassa-Zoumè", description: "Clinique privée et pharmacie : consultations, imagerie, laboratoire d'analyses et mutuelles santé." },
  { name: "Malanville Transsahélien", sector: "Logistique & Transport", city: "Malanville", description: "Plateforme logistique frontalière : dédouanement, stockage frigorifique et transport vers le Niger." },
  { name: "Kandi Agro-Élevage", sector: "Agro-industrie", city: "Kandi", description: "Exploitation intégrée : riziculture, bovins et unité de production d'aliments de bétail dans l'Alibori." },
  { name: "Cotonou Port Services", sector: "Logistique portuaire", city: "Cotonou", domain: undefined, description: "Prestataire de manutention privée : acconage, consignation et sécurité des marchandises au port." },
  { name: "Sèmè-Podji Industries", sector: "Zone industrielle", city: "Sèmè-Podji", description: "Parc d'activités : accueil d'usines agroalimentaires, unités d'assemblage et services partagés." },
  { name: "Calavi Smart Services", sector: "Informatique & IA", city: "Abomey-Calavi", description: "Développement d'applications et data : plateformes e-gov, apps fintech et centres d'appels externalisés." },
  { name: "Ganvié Éco-Tourisme", sector: "Hôtellerie & Tourisme", city: "Ganvié", description: "Cité lacustre : circuits en pirogue, lodges flottants et promotion du patrimoine UNESCO." },
  { name: "Grand-Popo Hôtellerie du Littoral", sector: "Hôtellerie & Tourisme", city: "Grand-Popo", description: "Complexe balnéaire : hôtellerie, restauration et événementiel au bord de l'océan Atlantique." },
  { name: "Comè Agri-Fresh", sector: "Agro-industrie", city: "Comè", description: "Chaîne du froid agricole : collecte d'ananas et légumes, conditionnement et export aérien." },
  { name: "Vedoko Construction", sector: "BTP & Ingénierie", city: "Cotonou", description: "Travaux divers : voiries urbaines, drainage, gabions et terrassements pour les collectivités." },
  { name: "Fidjrossè Beach Resort", sector: "Hôtellerie & Tourisme", city: "Cotonou", description: "Station balnéaire : chambres vue mer, salles de conférence et séminaires d'entreprise." },
  { name: "Pahou Fish Farms", sector: "Pêche & Aquaculture", city: "Pahou", description: "Pisciculture intensive : tilapia et catfish, éclosserie et transformation fumée." },
  { name: "Zagnanado Caoutchouc", sector: "Agro-industrie", city: "Zagnanado", description: "Plantation et usine de coprah/caoutchouc : récolte, coagulation et export industriel." },
  { name: "Sakété Bois & Papier", sector: "Bois & Aménagement", city: "Sakété", description: "Scierie industrielle et menuiserie : placages, palettes export et meubles de bureau." },
  { name: "Kétou Riz du Zou", sector: "Agro-industrie", city: "Kétou", description: "Rizerie moderne : décorticage, étuvage et distribution du riz local dans le Zou." },
  { name: "Cové Café Cacao", sector: "Agro-industrie", city: "Covè", description: "Coopérative de plantations : café robusta et cacao fermenté, laboratoire de qualité." },
  { name: "Bantè Mines & Minéraux", sector: "Mines & Carrières", city: "Bantè", description: "Exploitation de carrières : granulats, sable lagunaire et analyse géologique de sites." },
  { name: "Bassila Charpente Industrielle", sector: "Bois & Aménagement", city: "Bassila", description: "Valorisation du bois : charpentes lamellées, séchoirs et mobilier scolaire." },
  { name: "Djougou Commerce Sahel", sector: "Commerce & Distribution", city: "Djougou", description: "Comptoir commercial transfrontalier : céréales, oignons et bétail vers le Sahel." },
  { name: "Ouèssè Coton Fibre", sector: "Textile & Mode", city: "Ouèssè", description: "Égrenage de coton et filature : fibre de qualité export et tissus techniques." },
  { name: "Bembéréké Élevage Moderne", sector: "Agro-industrie", city: "Bembéréké", description: "Ferme d'élevage bovin et ovin : insémination, embouche et centre de collecte lait." },
  { name: "Nikki Tourisme & Cavalerie", sector: "Hôtellerie & Tourisme", city: "Nikki", description: "Écotourisme Bariba : cavalerie, festivals culturels et hébergements en terre de Nikki." },
  { name: "Hêvè Digital Lab", sector: "Informatique & IA", city: "Cotonou", description: "Laboratoire numérique : UX design, MVP de startups et formations aux métiers du web." },
  { name: "Sinwé Payment Services", sector: "Fintech & Paiements", city: "Abomey-Calavi", description: "Système d'encaissement pour tontines et artisans : USSD, app marchand et reconciliation." },
  { name: "Tchékiri Assurance Services", sector: "Banque & Assurance", city: "Cotonou", description: "Courtage d'assurance : IARD, santé collective des entreprises et prévoyance." },
  { name: "Wémèxwè Médias & Création", sector: "Médias & Communication", city: "Porto-Novo", description: "Studio créatif : production documentaire, motion design et campagne d'affichage urbain." },
  { name: "Adjara Food Industries", sector: "Agro-industrie", city: "Adjara", description: "Unité agroalimentaire : jus d'ananas, confitures et concentrés de tomate industriels." },
  { name: "Hozin Recrutement & RH", sector: "Conseil & Services", city: "Cotonou", description: "Cabinet RH : recrutement, externalisation de la paie et formation en gestion d'équipes." },
  { name: "Ahozon Data Center", sector: "Informatique & IA", city: "Abomey-Calavi", description: "Hébergement et cloud souverain : salles serveurs, sauvegarde et hébergement d'applications publiques." },
];

/** Nombre total d'entreprises injectées (réelles + fictives). */
const TOTAL_COMPANIES = REAL_COMPANIES.length + DEMO_COMPANIES.length;

/* Banque de prénoms & noms béninois pour les comptes personnes. */
const FIRST_NAMES = [
  "Sènami", "Rodrigue", "Grâce", "Marius", "Christelle", "Ulrich", "Josiane", "Éric", "Pélagie", "Aristide",
  "Sabine", "Hervé", "Inès", "Blaise", "Rachelle", "Firmin", "Nadège", "Marcelin", "Célestine", "Éric",
  "Aline", "Romuald", "Bernadette", "Charles", "Yolande", "Sylvain", "Eusèbe", "Clarisse", "Tokia", "Serge",
  "Marcelle", "Adèle", "Koffi", "Abigail", "Prince", "Essohana", "Marion", "Divine", "Josué", "Carmelle",
  "Rachidatou", "Yao", "Euloge", "Bienvenu", "Omola", "Léonce", "Sylvie", "Gédéon", "Naomi", "Brice",
  "Chantal", "Anicet", "Fabrice", "Bénédicte", "Aristide", "Morgan", "Salimata", "Tobias", "Vanessa", "Wilfried",
] as const;
const LAST_NAMES = [
  "Djogbenou", "Ahouandjinou", "Hounkpe", "Adjonou", "Amoussou", "Ayélé", "Zinsou", "Agbodjan", "Tossou", "Dohou",
  "Kpassou", "Lokonon", "Koudjodji", "Tossavi", "Sagbo", "Agboton", "Ahouansou", "Adounkè", "Koudjo", "Dossa",
  "Bankolé", "Adjovi", "Kponton", "Hounsou", "Glèlè", "Kouton", "Konnon", "Kpossou", "Adjallé", "Dossou",
  "Hounkpati", "Sodji", "Tchéhou", "Gbédé", "Sohoué", "Vodounou", "Houngbo", "Kaki", "Ayélé", "Zoclanclounon",
  "Bio Tchane", "Comlan", "Sagbikè", "N'Koué", "Houngnikpo", "Gbaguidi", "Tokpodoun", "Kakpo", "Alassane", "Sènou",
] as const;
const personName = (i: number): string => `${pick(FIRST_NAMES, i)} ${pick(LAST_NAMES, i * 7 + 3)}`;
const personEmail = (i: number, label: string): string =>
  `${slugify(personName(i))}.${label}@${DEMO_MAIL}`;
const phoneOf = (i: number): string =>
  `+229 0${rint(1, 2)} ${String(rint(10, 99))} ${String(rint(10, 99))} ${String(rint(10, 99))}`;

/* ======================= MODÈLES D'OFFRES DE STAGE ======================= */

interface OfferTemplate {
  /** Familles de secteurs desservies par ce modèle. */
  families: string[];
  title: string;
  missions: string[];
  skills: string[];
  thesisTitle: string;
}

const OFFER_TEMPLATES: OfferTemplate[] = [
  {
    families: ["Informatique & IA", "Tech & Services numériques", "Administration numérique"],
    title: "Stagiaire Développeur Full-Stack (Next.js / Node.js)",
    missions: [
      "Participer au développement des applications web internes (React, Next.js, TypeScript)",
      "Concevoir et documenter des API REST consommées par les équipes métier",
      "Écrire des tests automatisés et corriger les anomalies remontées par la production",
      "Rédiger la documentation technique des modules livrés",
    ],
    skills: ["React / Next.js", "Node.js", "TypeScript", "PostgreSQL", "Git & CI/CD"],
    thesisTitle: "Conception d'une plateforme web de digitalisation des processus internes",
  },
  {
    families: ["Informatique & IA", "Innovation & Recherche"],
    title: "Stagiaire Data Analyst / Intelligence Artificielle",
    missions: [
      "Collecter, nettoyer et modéliser les données métier (SQL, Python)",
      "Construire des tableaux de bord de pilotage pour la direction",
      "Prototyper des modèles prédictifs simples et mesurer leur performance",
      "Restituer les analyses à l'équipe métier lors des rituels hebdomadaires",
    ],
    skills: ["Python", "SQL", "Power BI", "Statistiques", "Machine Learning (bases)"],
    thesisTitle: "Apport de l'intelligence artificielle à la décision opérationnelle en entreprise",
  },
  {
    families: ["Télécoms & Internet"],
    title: "Stagiaire Ingénieur Réseaux & Télécoms",
    missions: [
      "Participer à la supervision des équipements du réseau national (NOC)",
      "Assister les équipes terrain lors des interventions d'exploitation",
      "Analyser les indicateurs qualité de service et proposer des optimisations",
      "Contribuer à la documentation des configurations radio et IP",
    ],
    skills: ["Réseaux TCP/IP", "Cisco", "Supervision (Nagios/Zabbix)", "Radio GSM/4G", "Fibre optique"],
    thesisTitle: "Optimisation de la qualité de service des réseaux mobiles en zone urbaine dense",
  },
  {
    families: ["Banque", "Banque & Assurance", "Finance & Microfinance"],
    title: "Stagiaire Analyste Crédit & Conformité",
    missions: [
      "Instruire les dossiers de financement (analyse financière, garanties)",
      "Alimenter le reporting réglementaire de la direction des risques",
      "Participer aux contrôles de conformité et à la lutte anti-blanchiment",
      "Suivre le portefeuille et relancer les dossiers en souffrance",
    ],
    skills: ["Analyse financière", "Excel avancé", "Réglementation BCEAO", "Rigueur & confidentialité"],
    thesisTitle: "Évaluation du risque de crédit des PME dans la zone UEMOA",
  },
  {
    families: ["Fintech & Paiements"],
    title: "Stagiaire Chargé d'Intégration Marchands (Fintech)",
    missions: [
      "Accompagner les commerçants dans l'intégration des API de paiement",
      "Diagnostiquer les transactions en échec et coordonner avec les opérateurs",
      "Produire les statistiques hebdo de volume et de taux de succès",
      "Rédiger les guides d'intégration destinés aux développeurs partenaires",
    ],
    skills: ["API REST", "Webhooks", "Support technique", "Excel / Data", "Mobile Money"],
    thesisTitle: "Facteurs d'adoption des paiements mobiles par les PME au Bénin",
  },
  {
    families: ["Logistique portuaire", "Transport & Logistique", "Transport maritime", "Logistique & Transport", "Zone industrielle"],
    title: "Stagiaire Assistant Logistique & Transit",
    missions: [
      "Suivre les dossiers d'importation/exportation avec les agents de transit",
      "Contrôler les documents douaniers (DA, BL, factures) et anticiper les blocages",
      "Suivre les flux physiques en terminal et mettre à jour le système interne",
      "Préparer le reporting hebdomadaire des conteneurs et délais de dédouanement",
    ],
    skills: ["Procédures douanières", "Excel", "Systèmes TMS/WMS", "Anglais professionnel"],
    thesisTitle: "Réduction des délais de dédouanement au Port Autonome de Cotonou",
  },
  {
    families: ["Agro-industrie", "Agro-écologie", "Recherche agronomique", "Pêche & Aquaculture"],
    title: "Stagiaire Agro-Industrie / Qualité",
    missions: [
      "Participer aux contrôles qualité des intrants et des produits finis",
      "Suivre les indicateurs de production et proposer des optimisations",
      "Contribuer aux essais de nouvelles recettes ou cultures",
      "Renseigner les registres traçabilité conformément aux normes",
    ],
    skills: ["HACCP (bases)", "Suivi de production", "Collecte de données terrain", "Rigueur expérimentale"],
    thesisTitle: "Amélioration du rendement de transformation des cultures locales au Bénin",
  },
  {
    families: ["BTP & Ingénierie", "BTP & Travaux publics", "Routes & Travaux publics", "Bois & Aménagement"],
    title: "Stagiaire Assistant Conducteur de Travaux",
    missions: [
      "Préparer et suivre les plannings d'exécution des chantiers",
      "Contrôler la conformité des travaux (plans, métrés, essais matériaux)",
      "Coordonner les sous-traitants et les approvisionnements de chantier",
      "Rédiger les rapports journaliers et participer aux réunions de chantier",
    ],
    skills: ["AutoCAD", "Lecture de plans", "Métré & devis", "MS Project", "Sécurité chantier"],
    thesisTitle: "Maîtrise des coûts et délais sur les projets de construction au Bénin",
  },
  {
    families: ["Énergie électrique", "Énergie & Environnement", "Distribution carburants", "Énergie & Distribution"],
    title: "Stagiaire Ingénieur Énergie / Électrotechnique",
    missions: [
      "Participer aux études et à la maintenance des installations électriques",
      "Analyser les incidents réseau et contribuer aux plans d'action",
      "Suivre les indicateurs de performance technique (taux de dépannage, pertes)",
      "Documenter les interventions et les schémas d'exploitation",
    ],
    skills: ["Électrotechnique", "Schémas électriques", "Maintenance préventive", "Excel", "HSE"],
    thesisTitle: "Fiabilisation de la distribution électrique en milieu urbain béninois",
  },
  {
    families: ["Eau potable", "Santé publique"],
    title: "Stagiaire Ingénieur Hydraulique / WASH",
    missions: [
      "Participer au suivi des ouvrages d'eau et des indicateurs de service",
      "Contribuer aux enquêtes terrain (accès, qualité, consommation)",
      "Analyser les données de production et de facturation",
      "Rédiger des notes de synthèse à destination des partenaires",
    ],
    skills: ["Hydraulique", "Collecte de données (KoboToolbox)", "Analyse de données", "Rédaction"],
    thesisTitle: "Accès à l'eau potable en milieu urbain secondaire au Bénin",
  },
  {
    families: ["ONG humanitaire", "ONG développement", "ONG enfance", "ONG enfance & développement", "ONG médicale", "Humanitaire", "Coopération internationale", "Coopération financière"],
    title: "Stagiaire Chargé de Programmes & Suivi-Évaluation (ONG)",
    missions: [
      "Appuyer la collecte et la qualité des données des projets terrain",
      "Participer à la rédaction des rapports d'activité des bailleurs",
      "Contribuer à l'organisation des ateliers communautaires",
      "Suivre les indicateurs des projets et mettre à jour les tableaux de bord",
    ],
    skills: ["M&E (suivi-évaluation)", "KoboToolbox / Excel", "Rédaction de rapports", "Anglais", "Sens du terrain"],
    thesisTitle: "Impact des projets communautaires sur les indicateurs de développement local",
  },
  {
    families: ["Médias", "Médias & Communication", "Communication & Marketing digital", "Culture & Événementiel"],
    title: "Stagiaire Chargé de Communication Digitale",
    missions: [
      "Animer les réseaux sociaux (ligne éditoriale, calendrier de publication)",
      "Produire des contenus : articles, infographies, courtes vidéos",
      "Suivre les performances (Analytics, portées) et proposer des ajustements",
      "Appuyer l'organisation d'événements et de campagnes médiatiques",
    ],
    skills: ["Community management", "Canva / Suite Adobe", "Copywriting", "Meta Ads", "Analytics"],
    thesisTitle: "Stratégies de communication digitale des organisations béninoises",
  },
  {
    families: ["Hôtellerie & Tourisme", "Aviation"],
    title: "Stagiaire Assistant Opérations & Accueil Client",
    missions: [
      "Assurer l'accueil et l'accompagnement des clients / voyageurs",
      "Gérer les réservations et mettre à jour les systèmes internes",
      "Traiter les demandes et réclamations courantes avec courtoisie",
      "Participer au contrôle qualité de l'expérience client",
    ],
    skills: ["Accueil & relation client", "Systèmes de réservation", "Anglais", "Organisation"],
    thesisTitle: "Qualité de service et fidélisation de la clientèle dans l'hôtellerie ouest-africaine",
  },
  {
    families: ["Commerce & Distribution", "Artisanat & Export", "Textile & Mode"],
    title: "Stagiaire Assistant Gestion Commerciale & Stock",
    missions: [
      "Suivre les ventes, les commandes clients et les approvisionnements",
      "Contrôler les stocks physiques et rapprocher les inventaires",
      "Produire le reporting commercial hebdomadaire (CA, marges, rotations)",
      "Appuyer la négociation avec les fournisseurs et les clients",
    ],
    skills: ["Gestion de stock", "Excel", "Négociation", "Comptabilité (bases)"],
    thesisTitle: "Optimisation de la gestion des stocks dans la distribution ouest-africaine",
  },
  {
    families: ["Industrie & Maintenance", "Automobile & Mobilité", "Mines & Carrières"],
    title: "Stagiaire Maintenance Industrielle",
    missions: [
      "Participer à la maintenance préventive et corrective des équipements",
      "Diagnostiquer les pannes mécaniques, électriques et hydrauliques",
      "Tenir à jour la GMAO et le magasin de pièces de rechange",
      "Proposer des solutions d'amélioration de la fiabilité",
    ],
    skills: ["Mécanique industrielle", "Automatisme", "GMAO", "Hydraulique / Pneumatique", "Lecture de schémas"],
    thesisTitle: "Stratégie de maintenance préventive des équipements de production",
  },
  {
    families: ["Éducation & Formation", "Enseignement supérieur", "Conseil & Services", "Sécurité & Gardiennage", "Santé & Pharmacie", "Cosmétique & Bien-être", "Finance de développement", "Informatique & IA"],
    title: "Stagiaire Assistant Chef de Projet / Transformation Digitale",
    missions: [
      "Appuyer le pilotage des projets internes (planning, risques, livrables)",
      "Participer au cadrage et à la rédaction des cahiers des charges",
      "Animer les points d'avancement et formaliser les comptes-rendus",
      "Contribuer à l'automatisation de tâches récurrentes (outils no-code)",
    ],
    skills: ["Gestion de projet (Agile)", "Notion / Trello", "Rédaction", "Analyse des besoins", "Excel"],
    thesisTitle: "Réussite des projets de transformation digitale dans les organisations béninoises",
  },
];

/** Associe à chaque secteur un modèle d'offre (fallback : dernier). */
function templateForSector(sector: string, i: number): OfferTemplate {
  const matches = OFFER_TEMPLATES.filter((t) => t.families.includes(sector));
  return matches.length > 0 ? pick(matches, i) : pick(OFFER_TEMPLATES, i);
}

const GRATIFICATIONS = [
  "75 000 FCFA / mois",
  "90 000 FCFA / mois",
  "60 000 FCFA / mois",
  "150 000 FCFA / mois (pré-embauche)",
  "Non gratifié (stage d'observation)",
] as const;
const DURATIONS = ["3 mois", "4 mois", "6 mois", "3 mois renouvelable"] as const;

/* ========================== BANQUES DE CONTENUS ========================== */

const SKILL_FAMILIES = {
  DEV: ["React", "TypeScript", "Node.js", "PostgreSQL", "Git", "Docker", "Python"],
  CIVIL: ["AutoCAD", "Revit", "QGIS", "MS Project", "Topographie", "Métré & devis"],
  INDUS: ["Automatisme", "GMAO", "Électrotechnique", "Maintenance préventive", "Hydraulique"],
  GEST: ["Excel avancé", "Power BI", "Comptabilité OHADA", "Marketing digital", "SQL"],
} as const;
type SkillFamily = keyof typeof SKILL_FAMILIES;

const FAMILY_BY_DEPT: Record<string, SkillFamily> = {
  GEI: "DEV", GL: "DEV", MI: "DEV", INFO: "DEV", IG: "GEST", GES: "GEST",
  SEG: "GEST", GE: "INDUS", GM: "INDUS", GMP: "INDUS", GC: "CIVIL", ST: "INDUS",
};
const PRO_SKILL_FAMILIES: SkillFamily[] = ["DEV", "INDUS", "GEST", "DEV", "GEST"];

const THESIS_TOPICS = [
  "Apport des outils numériques au suivi tripartite des stages en entreprise",
  "Digitalisation de la gestion des présences et des journaux de bord",
  "Contribution des systèmes d'information à la traçabilité documentaire",
  "Sécurité des échanges de données entre entreprise et établissement",
  "Impact des tableaux de bord de pilotage sur la décision opérationnelle",
  "Automatisation du circuit de validation des conventions de stage",
] as const;

const TASK_TITLES = [
  "Prise en main de l'environnement de travail et des outils internes",
  "Étude du besoin et rédaction du cahier des charges",
  "Développement du premier livrable (module / étude / prototype)",
  "Tests, corrections et mise en situation réelle",
  "Rédaction de la documentation et transfert à l'équipe",
  "Présentation des résultats au tuteur et à l'équipe",
] as const;

const JOURNAL_CONTENTS = [
  "Intégration terminée : accès, poste et outils en place. Revue du projet avec le tuteur et cadrage des premières missions de la semaine.",
  "Avancée sur la mission principale : production du premier livrable, points de blocage identifiés et levés avec l'équipe.",
  "Semaine consacrée aux tests et aux corrections. Bonne collaboration avec les collègues, autonomie en nette progression.",
  "Documentation du livrable et restitution interne. Feedback constructif du tuteur sur la méthode de travail.",
  "Analyse des résultats de la semaine, préparation de la suite : planning ajusté avec le maître de stage.",
] as const;
const TUTOR_FEEDBACKS = [
  "Très bon investissement cette semaine, continuons sur cette lancée.",
  "Travail sérieux. Pense à documenter au fur et à mesure pour gagner du temps.",
  "Objectifs atteints. La semaine prochaine, focus sur la validation par l'équipe métier.",
  "Bon esprit d'équipe et autonomie réelle. Rien à signaler.",
] as const;

const TRIPARTITE_MESSAGES = [
  "Bonjour à tous, la semaine est bien avancée sur le premier livrable. Je partage un point d'étape avec vous.",
  "Merci pour le compte-rendu. De mon côté, l'accès à l'environnement de test est maintenant opérationnel.",
  "D'accord pour la méthodologie proposée. Je suggère de finaliser le plan avant la prochaine séance d'encadrement.",
  "Petit rappel : la feuille de présence de la semaine est à valider avant vendredi. Merci !",
  "J'ai avancé sur la partie analyse. Je vous transmettrai le document pour vos remarques demain matin.",
  "Parfait pour le planning. Je bloque jeudi après-midi pour la séance de suivi commune.",
] as const;
const PRIVATE_MESSAGES = [
  "Bonjour Docteur, je vous transmets le premier jet du chapitre méthodologie pour vos observations.",
  "Bien reçu. Relisez le cadre théorique : deux références sont à actualiser, le reste est prometteur.",
  "Merci pour vos corrections. Je modifie la section 2 et je renvoie la version corrigée cette semaine.",
  "Très bien. Préparons la séance de vendredi : venez avec le plan détaillé du chapitre 3.",
] as const;
const PRIVATE_ROLE = { STUDENT: "Étudiant", SUPERVISOR: "Maître de Mémoire" } as const;

const AI_SUMMARIES = [
  "Profil solide : compétences techniques alignées avec la mission, bonne expérience de projet académique. À rencontrer.",
  "Candidature pertinente : le parcours correspond au poste, la lettre est bien structurée. Score de compatibilité élevé.",
  "Profil junior prometteur : bases correctes, forte motivation exprimée dans la lettre. Prévoir une montée en compétences rapide.",
  "Candidature moyenne : quelques compétences clés manquantes, mais le stage académique permet la formation. À présélectionner selon le vivier.",
] as const;
const AI_QUESTIONS = [
  "Décrivez un projet technique mené en équipe : votre rôle exact et les résultats obtenus.",
  "Comment organisez-vous votre travail face à une échéance serrée et plusieurs priorités ?",
  "Quels outils utilisez-vous pour contrôler la qualité de vos livrables ?",
  "Donnez un exemple concret où vous avez appris rapidement une nouvelle technologie.",
  "Comment gérez-vous un désaccord technique au sein d'une équipe projet ?",
  "Quelle est votre compréhension du métier de notre entreprise et de nos clients ?",
] as const;
const CV_SUMMARIES = [
  "Étudiant(ve) rigoureux(se), projets académiques de bout en bout, à l'aise avec les outils numériques et le travail en équipe.",
  "Profil appliqué : bonnes bases techniques, première expérience associative, réelle motivation pour le stage.",
  "Candidat(e) dynamique avec de solides bases théoriques et un vrai sens du terrain.",
  "Profil polyvalent : sciences/technologie + pratique bureautique, autonome et rapide à l'apprentissage.",
] as const;
const COVER_LETTERS = [
  "Madame, Monsieur,\n\nActuellement en formation, je souhaite rejoindre votre structure pour un stage de fin de cycle. Mon parcours m'a préparé(e) aux missions proposées et je suis motivé(e) à contribuer concrètement à vos projets.\n\nDans l'attente de votre retour, je vous prie d'agréer l'expression de mes salutations distinguées.",
  "Madame, Monsieur,\n\nVotre entreprise est un acteur reconnu de son secteur au Bénin. Un stage au sein de vos équipes me permettrait de mettre en pratique mes acquis et de servir vos objectifs avec sérieux et dynamisme.\n\nJe reste à votre disposition pour un entretien.\n\nCordialement.",
] as const;

const EVALUATION_APPRECIATIONS = [
  "Stagiaire très investi(e) : qualité technique, ponctualité irréprochable et excellente intégration à l'équipe. Livrables conformes et documentés.",
  "Bon stage dans l'ensemble : progression constante, autonomie acquise en cours de période, relations professionnelles aisées.",
  "Stagiaire sérieux(se) et curieux(curieuse). Le rendu final est satisfaisant ; la rigueur documentaire reste à consolider.",
] as const;
const RECOMMENDATIONS = ["FORTEMENT_RECOMMANDE", "RECOMMANDE", "RECOMMANDE", "NEUTRE"] as const;
const PEDAGOGICAL_NOTES = [
  "Avis favorable : le sujet est en phase avec la formation et le service d'accueil offre de bonnes conditions d'encadrement.",
  "Visa accordé après ajustement du planning : la dimension technique du mémoire est assurée par l'entreprise.",
  "Favorable — penser à renforcer le volet méthodologique lors de la première séance d'encadrement.",
] as const;
const DEFENSE_ROOMS = ["Amphi A — Campus Lokossa", "Salle des Actes", "Amphi 200 (Abomey-Calavi)", "Salle de soutenance — Département"] as const;
const ONBOARDING_LABELS = [
  "Accès aux locaux et badge",
  "Configuration du poste de travail",
  "Réunion de cadrage avec le Maître de Stage",
  "Signature de la convention",
  "Présentation de l'équipe et des outils",
] as const;

/** Mention officielle associée à une note /20. */
function mentionForGrade(grade: number): string {
  if (grade >= 16) return "Très Bien";
  if (grade >= 14) return "Bien";
  if (grade >= 12) return "Assez Bien";
  return "Passable";
}

/* ============================== EXÉCUTION =============================== */

interface UniRefs {
  seed: UniversitySeed;
  id: string;
  adminEmail: string;
  supervisorUsers: Array<{ memberId: string; userId: string; name: string }>;
}
interface CompanyRefs {
  seed: CompanySeed;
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
}

const uniRefs: UniRefs[] = [];
const companyRefs: CompanyRefs[] = [];
const studentRefs: StudentRefs[] = [];
const newHeadByDepartment = new Map<string, string>(); // departmentId → chef

async function ensureUniversities(): Promise<void> {
  console.log("1/8 · Universités, départements, Chefs & Maîtres de Mémoire…");
  for (const [ui, u] of UNIVERSITIES.entries()) {
    const logoUrl = u.logoDomain ? realLogo(u.logoDomain) : null;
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
          avatarUrl: avatarSvgDataUrl(`Direction ${u.acronym}`, "Direction des Stages"),
        },
        update: {},
      });
      uni = await db.universityProfile.create({
        data: {
          userId: admin.id,
          name: u.name,
          acronym: u.acronym,
          city: u.city,
          logoUrl,
          currentAcademicYear: ACADEMIC_YEAR,
        },
      });
      console.log(`   + Université ${u.acronym} (${adminEmail})`);
    }
    const deptIds = new Map<string, string>();
    for (const d of u.departments) {
      const existing = await db.department.findUnique({
        where: { universityId_code: { universityId: uni.id, code: d.code } },
      });
      if (existing) {
        deptIds.set(d.code, existing.id);
        continue;
      }
      const created = await db.department.create({
        data: { universityId: uni.id, name: d.name, code: d.code, specialties: d.specialties },
      });
      deptIds.set(d.code, created.id);
      if (d.newHead) {
        const headUser = await db.user.upsert({
          where: { email: d.newHead.email },
          create: {
            email: d.newHead.email,
            passwordHash,
            fullName: d.newHead.name,
            role: "UNIVERSITY",
            profileCompleted: true,
            avatarUrl: avatarSvgDataUrl(d.newHead.name, `Chef du Département ${d.code}`),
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
        newHeadByDepartment.set(created.id, d.newHead.name);
        console.log(`   + Département ${d.code} — Chef : ${d.newHead.email}`);
      }
    }
    const supervisorUsers: UniRefs["supervisorUsers"] = [];
    for (let s = 1; s <= 2; s++) {
      const email = `memoire${s}@${u.mailSlug}.${DEMO_MAIL}`;
      const name = `Prof. ${personName(300 + ui * 2 + s)}`;
      const su = await db.user.upsert({
        where: { email },
        create: {
          email,
          passwordHash,
          fullName: name,
          role: "UNIVERSITY",
          profileCompleted: true,
          avatarUrl: avatarSvgDataUrl(name, "Maître de Mémoire"),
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
    uniRefs.push({ seed: u, id: uni.id, adminEmail: adminRow?.email ?? `stages@${u.mailSlug}.${DEMO_MAIL}`, supervisorUsers });
  }
}

async function ensureCompanies(): Promise<void> {
  console.log(`2/8 · Entreprises (${TOTAL_COMPANIES} comptes : Admin RH + Tuteur chacune)…`);
  const all: CompanySeed[] = [...REAL_COMPANIES, ...DEMO_COMPANIES];
  for (const [ci, seed] of all.entries()) {
    const slug = slugify(seed.name);
    let company = await db.company.findUnique({ where: { name: seed.name }, select: { id: true } });
    if (!company) {
      company = await db.company.create({
        data: {
          name: seed.name,
          sector: seed.sector,
          city: seed.city,
          description: seed.description,
          website: seed.domain ? `https://${seed.domain}` : null,
          logoUrl: seed.domain ? realLogo(seed.domain) : avatarSvgDataUrl(seed.name, seed.sector),
        },
        select: { id: true },
      });
    }
    const adminEmail = `rh@${slug}.${DEMO_MAIL}`;
    const adminName = personName(ci * 2 + 40);
    const adminUser = await db.user.upsert({
      where: { email: adminEmail },
      create: {
        email: adminEmail,
        passwordHash,
        fullName: adminName,
        role: "COMPANY",
        profileCompleted: true,
        avatarUrl: avatarSvgDataUrl(adminName, "Responsable RH"),
      },
      update: {},
    });
    const tuteurEmail = `tuteur@${slug}.${DEMO_MAIL}`;
    const tuteurName = personName(ci * 2 + 41);
    const tuteurUser = await db.user.upsert({
      where: { email: tuteurEmail },
      create: {
        email: tuteurEmail,
        passwordHash,
        fullName: tuteurName,
        role: "COMPANY",
        profileCompleted: true,
        avatarUrl: avatarSvgDataUrl(tuteurName, "Tuteur / Maître de Stage"),
      },
      update: {},
    });
    const adminTM = await db.teamMember.upsert({
      where: { email: adminEmail },
      create: {
        companyId: company.id,
        userId: adminUser.id,
        name: adminName,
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
        name: tuteurName,
        email: tuteurEmail,
        role: "TUTEUR",
        position: "Tuteur / Maître de Stage",
        phone: phoneOf(ci + 100),
        active: true,
      },
      update: {},
    });
    companyRefs.push({
      seed,
      id: company.id,
      adminEmail,
      adminUserId: adminUser.id,
      tuteurEmail,
      tuteurUserId: tuteurUser.id,
      tuteurMemberId: tuteurTM.id,
      tuteurName,
    });
    if ((ci + 1) % 20 === 0) console.log(`   … ${ci + 1}/${TOTAL_COMPANIES} entreprises traitées`);
  }
}

async function createStudents(): Promise<void> {
  console.log("3/8 · Étudiants académiques (48) + stagiaires professionnels (30)…");
  const LEVELS = ["Licence 2", "Licence 3", "Master 1", "Master 2"] as const;
  for (const [ui, u] of UNIVERSITIES.entries()) {
    const uniRow = await db.universityProfile.findUnique({ where: { acronym: u.acronym }, select: { id: true } });
    if (!uniRow) continue;
    const uName = u.name;
    for (let k = 0; k < 8; k++) {
      const idx = ui * 8 + k;
      const matricule = `${u.acronym}-2026-${101 + k}`;
      const name = personName(idx + 10);
      const deptDef = pick(u.departments, k);
      const deptRow = await db.department.findUnique({
        where: { universityId_code: { universityId: uniRow.id, code: deptDef.code } },
        select: { id: true },
      });
      const level = LEVELS[k % LEVELS.length];
      const specialty = pick(deptDef.specialties, k);
      const family = SKILL_FAMILIES[FAMILY_BY_DEPT[deptDef.code] ?? "DEV"];
      const skills = [0, 1, 2, 3, 4].map((j) => pick(family, k + j));
      const email = `${slugify(name)}@etu.${u.mailSlug}.${DEMO_MAIL}`;
      const existing = await db.studentProfile.findUnique({ where: { matricule }, select: { id: true, userId: true } });
      if (existing) {
        studentRefs.push({
          profileId: existing.id, userId: existing.userId, fullName: name, email,
          phone: phoneOf(idx), matricule, isPro: false, universityLabel: uName,
          universityId: uniRow.id, departmentId: deptRow?.id ?? null, level, specialty,
        });
        continue;
      }
      const user = await db.user.create({
        data: {
          email,
          passwordHash,
          fullName: name,
          role: "STUDENT",
          profileCompleted: true,
          avatarUrl: avatarSvgDataUrl(name, level),
        },
        select: { id: true },
      });
      const profile = await db.studentProfile.create({
        data: {
          userId: user.id,
          matricule,
          universityId: uniRow.id,
          departmentId: deptRow?.id ?? null,
          schoolName: uName,
          fieldOfStudy: deptDef.name,
          specialty,
          level,
          phone: phoneOf(idx),
          skills,
        },
        select: { id: true },
      });
      studentRefs.push({
        profileId: profile.id, userId: user.id, fullName: name, email,
        phone: phoneOf(idx), matricule, isPro: false, universityLabel: uName,
        universityId: uniRow.id, departmentId: deptRow?.id ?? null, level, specialty,
      });
    }
  }
  for (let p = 0; p < 30; p++) {
    const idx = 200 + p;
    const matricule = `PRO-2026-${101 + p}`;
    const name = personName(idx);
    const email = `${slugify(name)}.pro@${DEMO_MAIL}`;
    const family = SKILL_FAMILIES[PRO_SKILL_FAMILIES[p % PRO_SKILL_FAMILIES.length]];
    const skills = [0, 1, 2, 3].map((j) => pick(family, p + j));
    const existing = await db.studentProfile.findUnique({ where: { matricule }, select: { id: true, userId: true } });
    if (existing) {
      studentRefs.push({
        profileId: existing.id, userId: existing.userId, fullName: name, email,
        phone: phoneOf(idx), matricule, isPro: true, universityLabel: PRO_SCHOOL_LABEL,
        universityId: null, departmentId: null, level: "Stage Professionnel", specialty: "Perfectionnement professionnel",
      });
      continue;
    }
    const user = await db.user.create({
      data: {
        email,
        passwordHash,
        fullName: name,
        role: "STUDENT",
        profileCompleted: true,
        avatarUrl: avatarSvgDataUrl(name, "Stagiaire Professionnel"),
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
      profileId: profile.id, userId: user.id, fullName: name, email,
      phone: phoneOf(idx), matricule, isPro: true, universityLabel: PRO_SCHOOL_LABEL,
      universityId: null, departmentId: null, level: "Stage Professionnel", specialty: "Perfectionnement professionnel",
    });
  }
}

interface OfferRef {
  id: string;
  companyId: string;
  companyIdx: number;
  title: string;
  published: boolean;
}
const offerRefs: OfferRef[] = [];

async function createOffers(): Promise<void> {
  console.log("4/8 · Offres de stage…");
  const uniIds = uniRefs.map((r) => r.id);
  for (const [ci, c] of companyRefs.entries()) {
    const count = 1 + (ci % 3 === 0 ? 1 : 0) + (ci % 8 === 0 ? 1 : 0);
    for (let j = 0; j < count; j++) {
      const tpl = templateForSector(c.seed.sector, ci * 3 + j * 5 + 1);
      const dup = await db.offer.findFirst({ where: { companyId: c.id, title: tpl.title }, select: { id: true, status: true } });
      if (dup) {
        offerRefs.push({ id: dup.id, companyId: c.id, companyIdx: ci, title: tpl.title, published: dup.status === "PUBLIEE" });
        continue;
      }
      const roll = rnd();
      const status = roll < 0.9 ? "PUBLIEE" : roll < 0.96 ? "BROUILLON" : "POURVUE";
      const exclusive = status === "PUBLIEE" && uniIds.length > 0 && rnd() < 0.22;
      const createdAt = addDays(NOW, -(rint(1, 75) + j));
      const workMode = rnd() < 0.72 ? "SUR_SITE" : rnd() < 0.9 ? "HYBRIDE" : "TELETRAVAIL";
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
          description:
            `Intégré(e) au sein de ${c.seed.name} (${c.seed.city}), vous rejoignez une équipe opérationnelle et découvrez le quotidien d'un acteur reconnu du secteur « ${c.seed.sector} ». Encadré(e) par un maître de stage, vous participez aux missions réelles du service et contribuez à des livrables concrets. ${c.seed.description}`,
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
}

interface CandRef {
  id: string;
  offerId: string;
  companyId: string;
  studentIdx: number;
}
const candRefs: CandRef[] = [];
const candByStudentCompany = new Map<string, string>(); // `${profileId}|${companyId}` → candidatureId

async function createCandidatures(): Promise<void> {
  console.log("5/8 · Candidatures (pipeline ATS)…");
  if (studentRefs.length === 0) return;
  const publishedOffers = offerRefs.filter((o) => o.published);
  if (publishedOffers.length === 0) return;
  const used = new Set<string>();
  const STATUS_POOL = [
    "NOUVELLE", "PRESELECTIONNEE", "ENTRETIEN_PLANIFIE", "OFFRE_ENVOYEE", "ACCEPTEE", "REFUSEE",
    "NOUVELLE", "PRESELECTIONNEE", "ENTRETIEN_PLANIFIE", "REFUSEE",
  ] as const;
  let guard = 0;
  for (let i = 0; i < 110 && guard < 5000; guard++) {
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
      candRefs.push({ id: created.id, offerId: offer.id, companyId: offer.companyId, studentIdx });
    }
    i++;
  }
}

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

interface InternPlan {
  student: StudentRefs;
  company: CompanyRefs;
  terminated: boolean;
  currentWeek: number;
  planIdx: number;
}

async function createInterns(): Promise<void> {
  console.log("6/8 · Stagiaires en poste, conventions, suivi & documents officiels…");
  const hosts = companyRefs.slice(0, Math.min(48, companyRefs.length));
  if (hosts.length === 0 || studentRefs.length === 0) {
    console.log("   (aucune entreprise ou étudiant disponible — étape ignorée)");
    return;
  }
  const academic = studentRefs.filter((s) => !s.isPro);
  const pros = studentRefs.filter((s) => s.isPro);
  const plans: InternPlan[] = [];
  for (let i = 0; i < Math.min(33, academic.length); i++) {
    plans.push({ student: academic[(i * 37) % academic.length], company: hosts[(i * 5 + 2) % hosts.length], terminated: false, currentWeek: rint(3, 10), planIdx: plans.length });
  }
  for (let p = 0; p < Math.min(12, pros.length); p++) {
    plans.push({ student: pros[(p * 2 + 1) % pros.length], company: hosts[(p * 7 + 3) % hosts.length], terminated: false, currentWeek: rint(2, 9), planIdx: plans.length });
  }
  for (let i = 0; i < Math.min(9, academic.length); i++) {
    plans.push({ student: academic[(i * 13 + 4) % academic.length], company: hosts[(i * 3 + 6) % hosts.length], terminated: true, currentWeek: 12, planIdx: plans.length });
  }
  for (let p = 0; p < Math.min(3, pros.length); p++) {
    plans.push({ student: pros[(p * 9 + 7) % pros.length], company: hosts[(p * 11 + 1) % hosts.length], terminated: true, currentWeek: 12, planIdx: plans.length });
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

  for (const plan of plans) {
    const { student: st, company: c, terminated, currentWeek, planIdx } = plan;
    const already = await db.intern.findFirst({ where: { matricule: st.matricule, companyId: c.id }, select: { id: true } });
    if (already) continue;

    const totalWeeks = 12;
    const startDate = terminated
      ? addDays(NOW, -(rint(24, 40) * 7))
      : addDays(NOW, -(currentWeek * 7 + rint(1, 4)));
    const endDate = addDays(startDate, totalWeeks * 7);
    const uniAc = st.isPro ? null : uniRefs.find((r) => r.id === st.universityId) ?? null;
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
    const finalReportUrl = hasThesis && (terminated || rnd() < 0.15)
      ? `https://rapports.${DEMO_MAIL}/demo/${slugify(st.matricule)}.pdf`
      : null;
    if (hasThesis && finalReportUrl && !terminated) {
      defenseStatus = rnd() < 0.2 ? (rnd() < 0.35 ? "SCHEDULED" : "VALIDATED_FOR_JURY") : "DEPOSITED";
      depositedAt = addDays(NOW, -rint(2, 14));
      if (defenseStatus === "SCHEDULED" && uniAc) {
        defenseDate = addDays(NOW, rint(10, 30));
        defenseRoom = pick(DEFENSE_ROOMS, planIdx);
        juryPresident = uniAc.supervisorUsers[(planIdx + 1) % uniAc.supervisorUsers.length].name;
        juryExaminer = supervisor?.name ?? null;
      }
    }
    if (hasThesis && terminated) {
      depositedAt = addDays(endDate, -3);
      if (rnd() < 0.6) {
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
        defenseStatus,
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

    /* Convention (code QR de vérification auto-généré non nul) */
    const bipartite = st.isPro;
    const circuit = terminated ? "signee" : pick(CIRCUIT_POOL, planIdx);
    const signedStudent = bipartite ? planIdx % 2 === 0 || terminated : true;
    const signedCompany = bipartite ? true : circuit === "cie" || circuit === "visa" || circuit === "signee";
    const pedagogicalApproved = !bipartite && (circuit === "visa" || circuit === "signee");
    const signedUniversity = !bipartite && circuit === "signee";
    const status = bipartite ? (signedStudent && signedCompany ? "SIGNEE" : "EN_ATTENTE") : circuit === "signee" ? "SIGNEE" : "EN_ATTENTE";
    await db.convention.create({
      data: {
        companyId: c.id,
        internId: intern.id,
        reference: await nextConventionRef(),
        studentName: st.fullName,
        university: st.universityLabel,
        position,
        status,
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
      /* Évaluation finale + attestation de fin de stage */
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
      /* Tâches hebdomadaires */
      const taskCount = rint(4, 6);
      for (let t = 0; t < taskCount; t++) {
        const week = Math.min(totalWeeks, 1 + t * 2);
        const taskStatus = week < currentWeek - 1 ? "DONE" : week <= currentWeek ? (t % 2 === 0 ? "IN_PROGRESS" : "IN_REVIEW") : "TODO";
        await db.internshipTask.create({
          data: { internId: intern.id, title: pick(TASK_TITLES, planIdx + t), week, status: taskStatus, aiSuggested: rnd() < 0.2 },
        });
      }
      /* Feuilles de présence */
      const sheetCount = Math.min(currentWeek - 1, 5);
      for (let w = 1; w <= Math.max(0, sheetCount); w++) {
        await db.presenceSheet.create({
          data: {
            internId: intern.id,
            periodLabel: `Semaine ${w}`,
            daysPresent: w === sheetCount ? rint(3, 4) : pick([4, 5], w + planIdx),
            status: w === sheetCount ? "A_VALIDER" : "VALIDEE",
            submittedAt: addDays(startDate, w * 7 - 1),
          },
        });
      }
      /* Journaux hebdomadaires */
      const journalCount = Math.min(currentWeek, 3);
      for (let jw = journalCount; jw >= 1; jw--) {
        const week = Math.max(1, currentWeek - jw + 1);
        const isLatest = jw === 1;
        await db.weeklyJournal.create({
          data: {
            internId: intern.id,
            week,
            content: pick(JOURNAL_CONTENTS, planIdx + week),
            tutorFeedback: isLatest ? null : pick(TUTOR_FEEDBACKS, planIdx + week),
            createdAt: addDays(startDate, week * 7 - 2),
          },
        });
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
            internshipId: intern.id,
            channel: "TRIPARTITE",
            senderUserId: sender.userId,
            senderName: sender.name,
            senderRoleLabel: sender.label,
            content: pick(TRIPARTITE_MESSAGES, planIdx + m),
            createdAt: addDays(startDate, Math.min((m + 1) * 4, currentWeek * 6 + 1)),
          },
        });
      }
      if (supervisor) {
        for (let pm = 0; pm < 2; pm++) {
          const isStudent = pm % 2 === 0;
          await db.stageMessage.create({
            data: {
              internshipId: intern.id,
              channel: "ACADEMIC_PRIVATE",
              senderUserId: isStudent ? st.userId : supervisor.userId,
              senderName: isStudent ? st.fullName : supervisor.name,
              senderRoleLabel: isStudent ? PRIVATE_ROLE.STUDENT : PRIVATE_ROLE.SUPERVISOR,
              content: pick(PRIVATE_MESSAGES, planIdx + pm),
              createdAt: addDays(startDate, 10 + pm * 12),
            },
          });
        }
      }
    }
    console.log(`   + ${st.matricule} → ${c.seed.name} (${terminated ? "TERMINÉ" : "ACTIF"})`);
  }
}

async function createPartnershipsAndAnnouncements(): Promise<void> {
  console.log("7/8 · Partenariats universités ↔ entreprises & notes de service…");
  for (const [ui, u] of uniRefs.entries()) {
    for (let k = 0; k < 10; k++) {
      const company = companyRefs[(ui * 17 + k * 6) % companyRefs.length];
      await db.universityCompanyPartnership.upsert({
        where: { universityId_companyId: { universityId: u.id, companyId: company.id } },
        create: {
          universityId: u.id,
          companyId: company.id,
          status: "ACTIVE",
          agreementTitle: `Accord-cadre d'accueil de stagiaires ${ACADEMIC_YEAR}`,
        },
        update: { status: "ACTIVE" },
      });
    }
  }
  for (const [departmentId, headName] of newHeadByDepartment) {
    const exists = await db.departmentAnnouncement.findFirst({ where: { departmentId }, select: { id: true } });
    if (exists) continue;
    await db.departmentAnnouncement.create({
      data: {
        departmentId,
        authorName: headName,
        title: "Date limite de dépôt des conventions de stage",
        content:
          "Chers étudiants, le dépôt des conventions signées par l'entreprise doit être finalisé avant la date indiquée. Passé ce délai, le démarrage officiel du stage ne pourra pas être garanti dans le circuit pédagogique. Contactez le secrétariat du département en cas de difficulté.",
        deadline: addDays(NOW, 21),
        targetAudience: "ALL_DEPARTMENT",
      },
    });
  }
}

async function printSummary(): Promise<void> {
  const [users, companiesC, offersC, offersPubliees, candsC, actifs, termines, conventionsC, unisC, messagesC, evalsC, attestsC, partnersC] =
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
    ]);
  console.log("\n================= SEED MASSIF TERMINÉ =================");
  console.log(`Universités              : ${unisC}`);
  console.log(`Entreprises              : ${companiesC}`);
  console.log(`Utilisateurs (comptes)   : ${users}`);
  console.log(`Offres (total / publiées): ${offersC} / ${offersPubliees}`);
  console.log(`Candidatures             : ${candsC}`);
  console.log(`Stagiaires ACTIF/TERMINÉ : ${actifs} / ${termines}`);
  console.log(`Conventions (QR non nuls): ${conventionsC}`);
  console.log(`Évaluations / Attestations: ${evalsC} / ${attestsC}`);
  console.log(`Messages (tripartite+privé): ${messagesC}`);
  console.log(`Partenariats actifs      : ${partnersC}`);
  console.log("\n----------- CONNEXION DÉMONSTRATION -----------");
  console.log(`Mot de passe (tous les comptes) : ${DEMO_PASSWORD}`);
  console.log(`Étudiant académique : matricule ${UNIVERSITIES[0].acronym}-2026-101 (espace Étudiant)`);
  console.log(`Stagiaire pro       : matricule PRO-2026-101 (espace Étudiant)`);
  console.log(`Entreprise (Admin RH): ${companyRefs[0]?.adminEmail} — (espace Entreprise)`);
  console.log(`Tuteur              : ${companyRefs[0]?.tuteurEmail} — (espace Tuteur)`);
  console.log(`Université          : ${uniRefs[0]?.adminEmail} — (espace Université)`);
  console.log(`Autres universités  : stages@ifri.${DEMO_MAIL}, stages@eneam.${DEMO_MAIL}, stages@epac.${DEMO_MAIL}, stages@uac.${DEMO_MAIL}, stages@unstim.${DEMO_MAIL}`);
  console.log("Comptes entreprises  : rh@{slug-entreprise}." + DEMO_MAIL + " / tuteur@{slug-entreprise}." + DEMO_MAIL);
  console.log("=======================================================\n");
}

async function main(): Promise<void> {
  passwordHash = await hashPassword(DEMO_PASSWORD);
  console.log(`Seed MASSIF StageTrack — année académique ${ACADEMIC_YEAR}`);
  console.log(`Mot de passe de démonstration : ${DEMO_PASSWORD}\n`);
  await ensureUniversities();          // 1
  await ensureCompanies();             // 2
  await createStudents();              // 3
  await createOffers();                // 4
  await createCandidatures();          // 5
  await createInterns();               // 6
  await createPartnershipsAndAnnouncements(); // 7
  await printSummary();                // 8
  await db.$disconnect();
}

main().catch(async (e: unknown) => {
  console.error("Échec du seed :", e);
  await db.$disconnect();
  process.exit(1);
});
