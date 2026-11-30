/**
 * Données du seed v2 — pools déterministes (aucune dépendance réseau ici).
 * -----------------------------------------------------------------------
 * Noms béninois genrés (pour assortir les portraits), 8 universités,
 * 34 entreprises RÉELLES béninoises / régionales (domaines vérifiés pour
 * les vrais logos), générateur d'entreprises fictives, modèles d'offres
 * par famille de métier et banques de contenus (mémoires, incidents,
 * requêtes, notes de service, messages…).
 *
 * Tout est déterministe (RNG seedé) : deux exécutions produisent les
 * mêmes noms / matricules → idempotence garantie côté base.
 */

/* ------------------------- Aléatoire déterministe ------------------------ */
let seedState = 20261130;
export const rnd = (): number => {
  seedState = (seedState * 1664525 + 1013904223) % 4294967296;
  return seedState / 4294967296;
};
export const rint = (min: number, max: number): number => min + Math.floor(rnd() * (max - min + 1));
export function pick<T>(arr: readonly T[], i: number): T {
  return arr[((i % arr.length) + arr.length) % arr.length];
}
export const addDays = (d: Date, n: number): Date => new Date(d.getTime() + n * 86400000);
export const NOW = new Date();
export const ACADEMIC_YEAR = (() => {
  const m = NOW.getMonth();
  const start = m >= 8 ? NOW.getFullYear() : NOW.getFullYear() - 1;
  return `${start}-${start + 1}`;
})();

export const DEMO_PASSWORD = "StageTrack@2026!";
export const DEMO_MAIL = "demo.stagetrack.bj";
export const PRO_SCHOOL_LABEL = "Stage professionnel (Hors université)";

export function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

/* ------------------------------ Personnes -------------------------------- */
export interface GenderedName {
  readonly n: string;
  readonly g: "m" | "f";
}
export const FIRST_NAMES: readonly GenderedName[] = [
  { n: "Rodrigue", g: "m" }, { n: "Sylvain", g: "m" }, { n: "Marius", g: "m" }, { n: "Ulrich", g: "m" },
  { n: "Éric", g: "m" }, { n: "Hervé", g: "m" }, { n: "Blaise", g: "m" }, { n: "Aristide", g: "m" },
  { n: "Firmin", g: "m" }, { n: "Romuald", g: "m" }, { n: "Charles", g: "m" }, { n: "Eusèbe", g: "m" },
  { n: "Léonce", g: "m" }, { n: "Théophile", g: "m" }, { n: "Marcellin", g: "m" }, { n: "Bruno", g: "m" },
  { n: "Darius", g: "m" }, { n: "Fulbert", g: "m" }, { n: "Oswald", g: "m" }, { n: "Sèdjro", g: "m" },
  { n: "Mahutin", g: "m" }, { n: "Ephrème", g: "m" }, { n: "Gédéon", g: "m" }, { n: "Karim", g: "m" },
  { n: "Rachidi", g: "m" }, { n: "Moussa", g: "m" }, { n: "Séraphin", g: "m" }, { n: "Guy", g: "m" },
  { n: "Médard", g: "m" }, { n: "Norbert", g: "m" }, { n: "Dénis", g: "m" }, { n: "Alain", g: "m" },
  { n: "Patrick", g: "m" }, { n: "Josué", g: "m" }, { n: "Élie", g: "m" }, { n: "Ismaël", g: "m" },
  { n: "Grace", g: "f" }, { n: "Christelle", g: "f" }, { n: "Josiane", g: "f" }, { n: "Pélagie", g: "f" },
  { n: "Sabine", g: "f" }, { n: "Inès", g: "f" }, { n: "Rachelle", g: "f" }, { n: "Sènami", g: "f" },
  { n: "Nadège", g: "f" }, { n: "Bernadette", g: "f" }, { n: "Yolande", g: "f" }, { n: "Clarisse", g: "f" },
  { n: "Marcelle", g: "f" }, { n: "Aïcha", g: "f" }, { n: "Vicentia", g: "f" }, { n: "Colombe", g: "f" },
  { n: "Espérance", g: "f" }, { n: "Aurélie", g: "f" }, { n: "Léa", g: "f" }, { n: "Hermine", g: "f" },
  { n: "Ornella", g: "f" }, { n: "Chimène", g: "f" }, { n: "Rosalie", g: "f" }, { n: "Mireille", g: "f" },
  { n: "Sandrine", g: "f" }, { n: "Estelle", g: "f" }, { n: "Naomie", g: "f" }, { n: "Déborah", g: "f" },
  { n: "Ayaba", g: "f" }, { n: "Kafui", g: "f" }, { n: "Akouvi", g: "f" }, { n: "Abra", g: "f" },
] as const;
export const LAST_NAMES: readonly string[] = [
  "Ahouandjinou", "Djogbenou", "Agboton", "Dohou", "Kpassou", "Lokonon", "Tossou", "Tossavi",
  "Koudjodji", "Sagbo", "Adjonou", "Ayele", "Zinsou", "Agbodjan", "Ahouansou", "Kponou",
  "Dossou", "Houédanou", "Agbota", "Koya", "Toho", "Adjaha", "Hounkpe", "Adjovi",
  "Gbaguidi", "Hounsou", "Sossou", "Akakpo", "Codjo", "Aholou", "Dako", "Glélé",
  "Agossou", "Agbo", "Houndé", "Adjallé", "Akpo", "Alladaye", "Ayena", "Bocco",
  "Cakpo", "Dansou", "Dovonou", "Fanou", "Gansonou", "Hounkpatin", "Houtondji", "Kiki",
  "Koudjo", "Lokossou", "Massougbodji", "Mensah", "Noukpo", "Olou", "Quenum", "Sèhonou",
  "Tchibozo", "Toffa", "Vodounou", "Zannou", "Adandé", "Bankolé", "Chitou", "Gansey",
] as const;

export interface PersonSeed {
  readonly full: string;
  readonly first: string;
  readonly last: string;
  readonly gender: "m" | "f";
}

/** Nom déterministe d'indice i (toujours identique entre deux exécutions). */
export function personName(i: number): PersonSeed {
  const first = FIRST_NAMES[(i * 7 + 3) % FIRST_NAMES.length];
  const last = LAST_NAMES[(i * 5 + 1) % LAST_NAMES.length];
  return { full: `${first.n} ${last}`, first: first.n, last, gender: first.g };
}

export function phoneOf(i: number): string {
  const p = (i % 9) + 1;
  const a = String(100 + ((i * 37) % 900));
  const b = String(10 + ((i * 53) % 90));
  const c = String(10 + ((i * 71) % 90));
  return `+229 01 ${p}${a.slice(0, 2)} ${a.slice(1)} ${b} ${c}`;
}

/* ---------------------------- Universités -------------------------------- */
export interface UniversitySeed {
  readonly acronym: string;
  readonly name: string;
  readonly city: string;
  /** Domaines officiels à essayer pour le VRAI logo (le 1er qui répond gagne). */
  readonly logoDomains: readonly string[];
  readonly mailSlug: string;
  readonly departments: readonly {
    readonly code: string;
    readonly name: string;
    readonly specialties: readonly string[];
    readonly newHead?: { readonly name: string; readonly email: string };
  }[];
}
export const UNIVERSITIES: readonly UniversitySeed[] = [
  {
    acronym: "INSTI",
    name: "Institut National Supérieur de Technologie Industrielle de Lokossa (UNSTIM)",
    city: "Lokossa",
    logoDomains: ["insti-lokossa.bj", "unstim.bj"],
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
    logoDomains: ["ifri.uac.bj", "uac.bj"],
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
    logoDomains: ["eneam-uac.bj", "uac.bj"],
    mailSlug: "eneam",
    departments: [
      { code: "IG", name: "Informatique de Gestion", specialties: ["Informatique de Gestion", "Business Intelligence"], newHead: { name: "Romuald Sagbo", email: `chef.ig@eneam.${DEMO_MAIL}` } },
      { code: "GES", name: "Sciences de Gestion", specialties: ["Finance & Comptabilité", "Marketing", "Ressources Humaines"], newHead: { name: "Bernadette Koya", email: `chef.ges@eneam.${DEMO_MAIL}` } },
      { code: "MKT", name: "Marketing & Communication", specialties: ["Marketing Digital", "Communication d'Entreprise"], newHead: { name: "Estelle Dovonou", email: `chef.mkt@eneam.${DEMO_MAIL}` } },
    ],
  },
  {
    acronym: "EPAC",
    name: "École Polytechnique d'Abomey-Calavi (EPAC / UAC)",
    city: "Abomey-Calavi",
    logoDomains: ["epac-uac.bj", "uac.bj"],
    mailSlug: "epac",
    departments: [
      { code: "GE", name: "Génie Électrique", specialties: ["Systèmes Électriques", "Automatisme & Informatique Industrielle"], newHead: { name: "Charles Toho", email: `chef.ge@epac.${DEMO_MAIL}` } },
      { code: "GM", name: "Génie Mécanique", specialties: ["Maintenance Industrielle", "Conception & Fabrication"], newHead: { name: "Yolande Adjaha", email: `chef.gm@epac.${DEMO_MAIL}` } },
      { code: "CH", name: "Chimie & Génie de l'Environnement", specialties: ["Qualité & Environnement", "Procédés Chimiques"], newHead: { name: "Clarisse Amoussou", email: `chef.ch@epac.${DEMO_MAIL}` } },
    ],
  },
  {
    acronym: "UAC",
    name: "Université d'Abomey-Calavi (UAC)",
    city: "Abomey-Calavi",
    logoDomains: ["uac.bj"],
    mailSlug: "uac",
    departments: [
      { code: "SEG", name: "Sciences Économiques et de Gestion", specialties: ["Économie Appliquée", "Gestion des Entreprises"], newHead: { name: "Sylvain Houédanou", email: `chef.seg@uac.${DEMO_MAIL}` } },
      { code: "MAE", name: "Mathématiques Appliquées", specialties: ["Actuariat", "Modélisation"], newHead: { name: "Eusèbe Agbota", email: `chef.mae@uac.${DEMO_MAIL}` } },
    ],
  },
  {
    acronym: "UNSTIM",
    name: "Université Nationale des Sciences, Technologies, Ingénierie et Mathématiques (UNSTIM)",
    city: "Abomey",
    logoDomains: ["unstim.bj"],
    mailSlug: "unstim",
    departments: [
      { code: "MI", name: "Mathématiques et Informatique", specialties: ["Informatique Fondamentale", "Data Science"], newHead: { name: "Hervé Koudjodji", email: `chef.mi@unstim.${DEMO_MAIL}` } },
      { code: "ST", name: "Sciences et Technologies", specialties: ["Énergies Renouvelables", "Matériaux"], newHead: { name: "Norbert Olou", email: `chef.st@unstim.${DEMO_MAIL}` } },
    ],
  },
  {
    acronym: "UP",
    name: "Université de Parakou (UP)",
    city: "Parakou",
    logoDomains: ["up.bj", "universite-parakou.bj"],
    mailSlug: "parakou",
    departments: [
      { code: "STIC", name: "Sciences et Technologies de l'Information et de la Communication", specialties: ["Réseaux & Télécoms", "Génie Logiciel"], newHead: { name: "Médard Akakpo", email: `chef.stic@parakou.${DEMO_MAIL}` } },
      { code: "AGRO", name: "Agronomie", specialties: ["Agro-business", "Élevage"], newHead: { name: "Rosalie Toffa", email: `chef.agro@parakou.${DEMO_MAIL}` } },
    ],
  },
  {
    acronym: "IAI",
    name: "Institut Africain d'Informatique — Bénin (IAI)",
    city: "Cotonou",
    logoDomains: ["iai.bj", "iaibenin.com"],
    mailSlug: "iai",
    departments: [
      { code: "GSI", name: "Génie des Systèmes d'Information", specialties: ["Systèmes d'Information", "Cloud & DevOps"], newHead: { name: "Patrick Tchibozo", email: `chef.gsi@iai.${DEMO_MAIL}` } },
    ],
  },
];

/* ----------------------------- Entreprises ------------------------------- */
export interface CompanySeed {
  readonly name: string;
  readonly sector: string;
  readonly city: string;
  readonly description: string;
  /** Domaine réel → site web + tentative de VRAI logo. */
  readonly domain?: string;
  /** Domaines de secours pour le logo si le premier échoue. */
  readonly altDomains?: readonly string[];
}
export const REAL_COMPANIES: readonly CompanySeed[] = [
  { name: "Orange Bénin", sector: "Télécoms & Internet", city: "Cotonou", domain: "orange.com", altDomains: ["orange.bj", "sonatel.com"], description: "Premier opérateur de téléphonie mobile et d'Internet du Bénin : réseaux mobiles, fibre, Orange Money et services numériques pour particuliers et entreprises." },
  { name: "MTN Bénin", sector: "Télécoms & Internet", city: "Cotonou", domain: "mtn.com", altDomains: ["mtn.bj"], description: "Opérateur de télécommunications majeur au Bénin : voix, data, Mobile Money (MoMo) et solutions d'entreprise sur l'ensemble du territoire." },
  { name: "Moov Africa Bénin", sector: "Télécoms & Internet", city: "Cotonou", domain: "moovafrica.net", description: "Réseau mobile d'Ethio Telecom en Afrique : forfaits voix/data, Moov Money et solutions d'interconnexion pour les entreprises béninoises." },
  { name: "Wave Mobile Money", sector: "Fintech & Paiements", city: "Cotonou", domain: "wave.com", description: "Fintech ouest-africaine qui révolutionne le transfert d'argent mobile : frais réduits, application simple et réseau d'agents de quartier." },
  { name: "KKiaPay", sector: "Fintech & Paiements", city: "Cotonou", domain: "kkiapay.me", description: "Solution béninoise d'agrégation de paiements : plugin e-commerce, API de collecte Mobile Money et tableau de bord marchand en temps réel." },
  { name: "CinetPay", sector: "Fintech & Paiements", city: "Cotonou", domain: "cinetpay.com", description: "Plateforme d'agrégation de paiements mobiles en Afrique de l'Ouest : collecte MTN/Moov/Wave/Orange Money, API REST et payout marchands." },
  { name: "FedaPay", sector: "Fintech & Paiements", city: "Cotonou", domain: "fedapay.com", description: "Infrastructure de paiement béninoise : intégration Mobile Money & cartes, dashboards développeurs, facturation automatisée pour PME." },
  { name: "Ecobank Bénin", sector: "Banque", city: "Cotonou", domain: "ecobank.com", description: "Banque panafricaine présente dans 33 pays : comptes professionnels, crédits, change et banque digitale Ecobank Mobile / Omni." },
  { name: "UBA Bénin", sector: "Banque", city: "Cotonou", domain: "ubagroup.com", description: "United Bank for Africa, banque panafricaine : banque de détail, corporate, assistant bancaire Léo et paiements UBA Mobile." },
  { name: "NSIA Banque Bénin", sector: "Banque & Assurance", city: "Cotonou", domain: "nsiagroup.com", description: "Filiale béninoise du groupe NSIA : banque universelle, assurances dommages et vie, solutions d'épargne et de crédit aux PME." },
  { name: "Bank Of Africa Bénin", sector: "Banque", city: "Cotonou", domain: "bankofafrica.bj", altDomains: ["bankofafrica.com"], description: "Réseau BOA au Bénin : comptes courants, crédits entreprises, commerce international et banque à distance BOA Mobile Money." },
  { name: "Orabank Bénin", sector: "Banque", city: "Cotonou", domain: "orabankgroup.com", description: "Groupe bancaire régional présent dans 13 pays : financement des PME, leasing, change et services digitaux Ora Cash." },
  { name: "Coris Bank Bénin", sector: "Banque", city: "Cotonou", domain: "corisbank.com", description: "Banque panafricaine d'origine burkinabè : comptes et crédits aux particuliers/entreprises, monétique et transferts internationaux." },
  { name: "BOAD", sector: "Finance de développement", city: "Lomé", domain: "boad.org", description: "Banque Ouest-Africaine de Développement : financement des grands projets d'infrastructures des États de l'UEMOA (énergie, routes, éducation)." },
  { name: "EBID", sector: "Finance de développement", city: "Lomé", domain: "ebid.org", description: "Banque d'Investissement et de Développement de la CEDEAO : appui au secteur privé et aux projets communautaires en Afrique de l'Ouest." },
  { name: "Banque Africaine de Développement — Bureau Bénin", sector: "Finance de développement", city: "Cotonou", domain: "afdb.org", description: "Groupe de la Banque Africaine de Développement au Bénin : financements « High 5 », appui au numérique, à l'énergie et à l'agriculture." },
  { name: "Banque Mondiale — Bureau Bénin", sector: "Coopération financière", city: "Cotonou", domain: "worldbank.org", description: "Groupe de la Banque Mondiale au Bénin : financements et expertise pour la réduction de la pauvreté, l'éducation, la santé et le numérique." },
  { name: "PNUD Bénin", sector: "Coopération internationale", city: "Cotonou", domain: "undp.org", description: "Programme des Nations Unies pour le développement : gouvernance, croissance inclusive, résilience climatique et digitalisation des services publics." },
  { name: "UNICEF Bénin", sector: "Coopération internationale", city: "Cotonou", domain: "unicef.org", description: "Fonds des Nations Unies pour l'enfance : éducation, santé maternelle, eau/hygiène et protection de l'enfant dans les départements béninois." },
  { name: "OMS Bénin", sector: "Santé publique", city: "Cotonou", domain: "who.int", description: "Bureau pays de l'Organisation Mondiale de la Santé : appui aux systèmes de santé, surveillance épidémiologique et couverture sanitaire universelle." },
  { name: "GIZ Bénin", sector: "Coopération technique", city: "Cotonou", domain: "giz.de", description: "Agence allemande de coopération technique : projets formation professionnelle, énergies renouvelables, agriculture et gouvernance numérique." },
  { name: "AFD au Bénin", sector: "Coopération financière", city: "Cotonou", domain: "afd.fr", description: "Agence Française de Développement : financements et expertise pour la transition écologique, les villes durables et la formation professionnelle." },
  { name: "Plan International Bénin", sector: "ONG & Développement", city: "Abomey-Calavi", domain: "plan-international.org", altDomains: ["plan-international.be"], description: "ONG de développement axée sur les droits des enfants et l'égalité des filles : éducation, protection, jeunesse employable dans 11 départements." },
  { name: "CNSS Bénin", sector: "Sécurité sociale", city: "Cotonou", domain: "cnss.bj", description: "Caisse Nationale de Sécurité Sociale : immatriculation des travailleurs, prestations familiales, risques professionnels et retraite." },
  { name: "TotalEnergies Bénin", sector: "Énergie & Hydrocarbures", city: "Cotonou", domain: "totalenergies.com", description: "Distribution de carburants et lubrifiants, réseau de stations-service, énergie solaire et offres pour industriels sur tout le territoire." },
  { name: "SBEE", sector: "Énergie électrique", city: "Cotonou", domain: "sbee.bj", description: "Société Béninoise d'Énergie Électrique : production, transport et distribution de l'électricité, compteurs prépayés et extensions réseau." },
  { name: "SONEB", sector: "Eau & Assainissement", city: "Cotonou", domain: "soneb.bj", description: "Société Nationale des Eaux du Bénin : production et distribution d'eau potable en zone urbaine, branchement social et digitalisation client." },
  { name: "CEB", sector: "Énergie régionale", city: "Cotonou", domain: "ceb-ueoa.org", description: "Communauté Électrique du Bénin : développement des infrastructures électriques communautaires Bénin–Togo et échanges transfrontaliers." },
  { name: "Bolloré Transport & Logistics Cotonou", sector: "Logistique & Transport", city: "Cotonou", domain: "bollore.com", description: "Corridor Cotonou–Niamey : manutention portuaire, transport routier, entreposage douanier et chaîne logistique intégrée." },
  { name: "DHL Express Bénin", sector: "Logistique & Transport", city: "Cotonou", domain: "dhl.com", description: "Transport express international : envois documentaires et colis, dédouanement, solutions e-commerce transfrontalières." },
  { name: "Jumia Bénin", sector: "E-commerce", city: "Cotonou", domain: "jumia.com", altDomains: ["jumia.com.ng"], description: "Marketplace panafricaine : vente en ligne, logistique du dernier kilomètre, Jumia Pay et services de livraison pour vendeurs partenaires." },
  { name: "Gozem Bénin", sector: "Mobilité & Tech", city: "Cotonou", domain: "gozem.com", description: "Super-app de mobilité ouest-africaine : VTC, moto-taxis, livraison, paiement intégré et flotte de motos électriques à Cotonou." },
  { name: "SOBEBRA", sector: "Agro-industrie & Boissons", city: "Cotonou", domain: "sobebra.com", description: "Brasseries et boissons du Bénin : production, distribution et marketing de bières, softs et eaux minérales (filiale du groupe Castel)." },
  { name: "ARCEP Bénin", sector: "Régulation & Numérique", city: "Cotonou", domain: "arcep.bj", altDomains: ["arcep-benin.bj"], description: "Autorité de Régulation des Communications Électroniques et de la Poste : licences, quality of service, numérotation et fréquences." },
  { name: "ASIN Bénin", sector: "Administration numérique", city: "Cotonou", domain: "asin.bj", description: "Agence des Systèmes d'Information et du Numérique : projets gouvernementaux (Gouv Bénin Mobile, interopérabilité, données de l'État)." },
];

/* Entreprises fictives : 166 noms générés de façon déterministe. */
const FAKE_HEADS: readonly string[] = [
  "Afri", "Bénino", "Golf", "Zénith", "Djoliba", "Sahel", "Atacora", "Mono", "Ouémé", "Kora",
  "Wémè", "Tokpa", "Ganvié", "Pendjari", "Azoli", "Sèmè", "Abomey", "Dantokpa", "Ida", "Savalou",
  "Kandi", "Djougou", "Porto", "Calavi", "Bohicon", "Dassa", "Bantè", "Comè", "Adjohoun", "Sèmè-Kpodji",
];
const FAKE_TAILS: readonly string[] = [
  "Tech", "Soft", "Digital", "Consulting", "Logistics", "Énergie", "Agro", "BTP", "Finance", "Santé",
  "Média", "Industries", "Solutions", "Services", "Systèmes", "Infrastructures", "Télécoms", "Mobilité",
  "Data", "Robotics", "Architecture", "Trading", "Agribusiness", "Distribution", "Sécurité", "Environnement",
];
const FAKE_LEGAL: readonly string[] = ["SARL", "SA", "Group", "& Fils", "Bénin", "Services Plus", "Co.", "International"];
const FAKE_SECTORS: readonly string[] = [
  "Technologies & Numérique", "Conseil & Ingénierie", "Agro-industrie", "BTP & Immobilier", "Logistique & Transport",
  "Énergie & Environnement", "Santé & Pharmacie", "Médias & Communication", "Hôtellerie & Tourisme", "Distribution & Retail",
  "Finance & Microfinance", "Textile & Artisanat",
];

export function buildDemoCompanies(count: number): CompanySeed[] {
  const used = new Set<string>(REAL_COMPANIES.map((c) => c.name));
  const out: CompanySeed[] = [];
  let guard = 0;
  while (out.length < count && guard < count * 40) {
    const h = (out.length * 13 + guard * 7) % FAKE_HEADS.length;
    const t = (out.length * 5 + guard * 3) % FAKE_TAILS.length;
    const l = (out.length * 11 + guard) % FAKE_LEGAL.length;
    const s = (out.length * 3 + guard * 5) % FAKE_SECTORS.length;
    const name = `${FAKE_HEADS[h]} ${FAKE_TAILS[t]} ${FAKE_LEGAL[l]}`;
    guard += 1;
    if (used.has(name)) continue;
    used.add(name);
    const city = pick(["Cotonou", "Porto-Novo", "Abomey-Calavi", "Parakou", "Bohicon", "Lokossa", "Ouidah", "Natitingou"], out.length * 7 + 1);
    out.push({
      name,
      sector: FAKE_SECTORS[s],
      city,
      description: `Acteur régional du secteur « ${FAKE_SECTORS[s]} » basé à ${city} : équipes opérationnelles structurées, accueil régulier de stagiaires académiques et professionnels, projet de croissance soutenue sur le marché béninois et sous-régional.`,
    });
  }
  return out;
}

/* ------------------------- Modèles d'offres de stage ---------------------- */
export interface OfferTemplate {
  readonly title: string;
  readonly missions: readonly string[];
  readonly skills: readonly string[];
  readonly thesisTitle: string;
}
export const OFFER_TEMPLATES: readonly OfferTemplate[] = [
  {
    title: "Développeur Full-Stack (Next.js / Node.js)",
    missions: ["Concevoir des interfaces React/Next.js accessibles et performantes", "Développer des API REST/GraphQL avec Node.js et Prisma", "Écrire des tests unitaires et d'intégration automatisés", "Participer aux revues de code et à la CI/CD"],
    skills: ["TypeScript", "React / Next.js", "Node.js", "PostgreSQL", "Git & CI/CD"],
    thesisTitle: "Contribution à l'industrialisation des développements web en contexte ouest-africain",
  },
  {
    title: "Développeur Mobile (Flutter / Android)",
    missions: ["Développer des écrans Flutter à partir des maquettes Figma", "Intégrer les API de paiement mobile (Wave, MTN MoMo)", "Optimiser la consommation data sur réseaux 3G/4G", "Instrumenter le suivi de crashes et d'analytics"],
    skills: ["Flutter / Dart", "Android", "REST & JSON", "Mobile Money APIs", "Firebase"],
    thesisTitle: "Optimisation des applications mobiles sur réseaux mobiles à bande passante contrainte",
  },
  {
    title: "Data Analyst (Power BI & SQL)",
    missions: ["Collecter et nettoyer les données opérationnelles (SQL, Python)", "Construire des tableaux de bord Power BI pour le pilotage", "Automatiser les rapports hebdomadaires de la direction", "Analyser les indicateurs et proposer des plans d'action"],
    skills: ["SQL", "Power BI", "Python (pandas)", "Statistiques descriptives", "Excel avancé"],
    thesisTitle: "Tableaux de bord décisionnels pour la performance opérationnelle des entreprises béninoises",
  },
  {
    title: "Ingénieur Réseaux & Sécurité",
    missions: ["Administrer les pare-feu, VPN et segments LAN/WAN", "Déployer la supervision (Zabbix/Grafana) des sites distants", "Conduire des audits de vulnérabilités internes", "Rédiger les procédures de continuité de service"],
    skills: ["TCP/IP & routage", "Pare-feu (pfSense/Fortinet)", "Linux", "Wireshark", "Windows Server"],
    thesisTitle: "Sécurisation des infrastructures réseau d'organisations en croissance rapide",
  },
  {
    title: "DevOps & Cloud (Docker / CI-CD)",
    missions: ["Conteneuriser les applications (Docker, docker-compose)", "Automatiser les déploiements (GitHub Actions / GitLab CI)", "Administrer les serveurs Linux de production", "Mettre en place sauvegardes, alerting et plans de reprise"],
    skills: ["Docker", "Linux", "GitLab CI / GitHub Actions", "Nginx", "Ansible"],
    thesisTitle: "Automatisation des déploiements applicatifs pour les PME technologiques",
  },
  {
    title: "Ingénieur Maintenance Industrielle",
    missions: ["Assurer la maintenance préventive des lignes de production", "Diagnostiquer les pannes mécaniques et électriques", "Tenir à jour la GMAQ et l'historique des interventions", "Proposer des améliorations de fiabilité (TPM)"],
    skills: ["Maintenance préventive", "Automatisme (PLC)", "Hydraulique & pneumatique", "GMAQ", "Lecture de plans"],
    thesisTitle: "Optimisation du plan de maintenance d'une unité industrielle en environnement tropical",
  },
  {
    title: "Ingénieur Électrotechnique & Énergies",
    missions: ["Étudier les installations électriques BT/MT (canevas, choix matériels)", "Superviser les chantiers d'extension réseau", "Contrôler la conformité aux normes (NF C 15-100)", "Analyser la qualité de l'énergie et les pertes"],
    skills: ["Électrotechnique", "AutoCAD Électrique", "Caneco", "Qualité de l'énergie", "Normes installations"],
    thesisTitle: "Fiabilisation de la distribution électrique en zone urbaine dense",
  },
  {
    title: "Assistant Chef de Projet BTP",
    missions: ["Suivre l'avancement des chantiers et rédiger les rapports hebdomadaires", "Préparer les métrés, situations et attachements", "Coordonner les sous-traitants et contrôles qualité", "Assurer le suivi HSE sur site"],
    skills: ["Lecture de plans", "AutoCAD", "Métré & devis", "MS Project", "Sécurité chantier"],
    thesisTitle: "Maîtrise des délais et coûts sur les chantiers de bâtiment au Bénin",
  },
  {
    title: "Comptable & Contrôle de Gestion",
    missions: ["Saisir et rapprocher les écritures comptables (Sage)", "Participer aux clôtures mensuelles et déclarations fiscales", "Construire les budgets prévisionnels par service", "Suivre les écarts budgétaires et alertes de trésorerie"],
    skills: ["Comptabilité SYSCOHADA", "Sage / IBP", "Excel avancé", "Fiscalité béninoise", "Contrôle de gestion"],
    thesisTitle: "Contribution du contrôle de gestion à la performance des PME ouest-africaines",
  },
  {
    title: "Chargé Marketing Digital & Communication",
    missions: ["Animer les réseaux sociaux (calendrier éditorial, contenus)", "Concevoir des campagnes Meta/Google Ads et mesurer le ROI", "Rédiger newsletters et articles SEO", "Analyser les audiences et l'engagement"],
    skills: ["Meta Ads", "Google Analytics", "SEO", "Canva / Suite Adobe", "Copywriting"],
    thesisTitle: "Impact du marketing digital sur l'acquisition client des entreprises béninoises",
  },
  {
    title: "Chargé des Ressources Humaines",
    missions: ["Préparer les recrutements (sourcing, présélection, entretiens)", "Administrer le personnel (contrats, dossiers, paie assistée)", "Déployer le plan de formation et la évaluation annuelle", "Suivre les indicateurs sociaux du tableau de bord RH"],
    skills: ["Recrutement", "Droit du travail béninois", "Paie & administration", "Outils RH (ATS)", "Communication interne"],
    thesisTitle: "Digitalisation des processus RH dans les organisations béninoises",
  },
  {
    title: "Chargé Logistique & Supply Chain",
    missions: ["Planifier les approvisionnements et suivre les stocks", "Optimiser les tournées de livraison et les coûts transport", "Piloter les réceptions et les inventaires tournants", "Produire les KPI logistiques hebdomadaires"],
    skills: ["Gestion de stocks", "Excel / ERP", "Transport & douane", "Négociation fournisseurs", "Indicateurs logistiques"],
    thesisTitle: "Optimisation de la chaîne d'approvisionnement dans un corridor régional",
  },
  {
    title: "Assistant Juridique & Conformité",
    missions: ["Rédiger et vérifier contrats, conventions et courriers officiels", "Assurer la veille réglementaire (droit OHADA, travail)", "Préparer les dossiers contentieux et mises en demeure", "Animer la base documentaire juridique interne"],
    skills: ["Droit OHADA", "Droit du travail", "Rédaction juridique", "Veille réglementaire", "Gestion documentaire"],
    thesisTitle: "Sécurisation juridique des contrats commerciaux en zone OHADA",
  },
  {
    title: "Analyste Financier & Microfinance",
    missions: ["Analyser les dossiers de crédit et scorer les demandes", "Suivre le portefeuille de prêts et les impayés (PAR)", "Produire les états prévisionnels et ratios prudentiels", "Appuyer les missions de terrain des agents de crédit"],
    skills: ["Analyse financière", "Scoring crédit", "Excel avancé", "Microfinance", "Ratios prudentiels"],
    thesisTitle: "Gestion du risque de crédit dans les institutions de microfinance",
  },
  {
    title: "Ingénieur QA & Tests Logiciels",
    missions: ["Rédiger les plans et cas de tests fonctionnels", "Automatiser les tests de régression (Playwright/Cypress)", "Suivre les anomalies jusqu'à résolution (Jira)", "Valider les livraisons avant mise en production"],
    skills: ["Tests manuels", "Playwright / Cypress", "Jira", "API testing (Postman)", "Mind mapping"],
    thesisTitle: "Automatisation des tests de régression pour produits web en croissance",
  },
  {
    title: "Chef de Projet Digital & SI",
    missions: ["Recueillir les besoins métiers et rédiger les cahiers des charges", "Piloter le planning, les risques et les comités projet", "Coordonner les équipes techniques et les prestataires", "Conduite du changement et formation des utilisateurs"],
    skills: ["Gestion de projet (Agile)", "Cahier des charges", "BPMN", "Conduite du changement", "Outils collaboratifs"],
    thesisTitle: "Facteurs critiques de succès des projets de transformation digitale au Bénin",
  },
];

const SECTOR_FAMILY_HINTS: ReadonlyArray<{ readonly keys: readonly string[]; readonly family: number }> = [
  { keys: ["Télécom", "Numérique", "Technolog", "Digital", "E-commerce", "Mobilité", "internet"], family: 0 },
  { keys: ["Fintech", "Paiement", "Banque", "Finance", "Microfinance", "développement"], family: 13 },
  { keys: ["Énergie", "Électrique", "eau", "régionale"], family: 6 },
  { keys: ["Logistique", "Transport"], family: 11 },
  { keys: ["Agro", "Boissons", "Distribution"], family: 11 },
  { keys: ["Régulation", "Administration", "Sécurité sociale", "Coopération", "ONG", "Santé"], family: 15 },
  { keys: ["Conseil", "Ingénierie", "Industries"], family: 5 },
  { keys: ["BTP", "Immobilier", "Artisanat", "Textile"], family: 7 },
  { keys: ["Médias", "Communication", "Hôtellerie"], family: 9 },
];
export function templateForSector(sector: string, i: number): OfferTemplate {
  for (const hint of SECTOR_FAMILY_HINTS) {
    if (hint.keys.some((k) => sector.toLowerCase().includes(k))) {
      return OFFER_TEMPLATES[(hint.family + i) % OFFER_TEMPLATES.length];
    }
  }
  return OFFER_TEMPLATES[(i + 12) % OFFER_TEMPLATES.length];
}

/* --------------------------- Banques de contenus -------------------------- */
export const GRATIFICATIONS = ["50 000 FCFA / mois", "75 000 FCFA / mois", "90 000 FCFA / mois", "120 000 FCFA / mois", "Gratification selon barème en vigueur", "150 000 FCFA / mois"] as const;
export const DURATIONS = ["3 mois", "4 mois", "6 mois", "3 mois renouvelable", "5 mois"] as const;

export const SKILL_FAMILIES: Record<string, readonly string[]> = {
  DEV: ["JavaScript", "TypeScript", "React", "Node.js", "PostgreSQL", "Docker", "Git", "Python", "API REST", "Tailwind CSS"],
  INDUS: ["Automatisme", "PLC Siemens", "Maintenance préventive", "Électrotechnique", "Hydraulique", "GMAQ", "SCADA", "Mécanique"],
  GEST: ["Comptabilité SYSCOHADA", "Excel avancé", "Gestion de projet", "Marketing digital", "Droit du travail", "Supply Chain", "Analyse financière"],
  DATA: ["SQL", "Power BI", "Python", "Statistiques", "Data cleaning", "Machine Learning", "ETL"],
};
export const FAMILY_BY_DEPT: Record<string, keyof typeof SKILL_FAMILIES> = {
  GEI: "DEV", GL: "DEV", IG: "DATA", GSI: "DEV", MI: "DATA", STIC: "DEV",
  GC: "INDUS", GMP: "INDUS", GE: "INDUS", GM: "INDUS", CH: "INDUS", ST: "INDUS", AGRO: "GEST",
  GES: "GEST", MKT: "GEST", SEG: "GEST", MAE: "DATA",
};
export const PRO_SKILL_FAMILIES: readonly (keyof typeof SKILL_FAMILIES)[] = ["DEV", "INDUS", "GEST", "DATA", "DEV"];

export const THESIS_TOPICS: readonly string[] = [
  "Apport du numérique à la traçabilité des opérations en entreprise",
  "Contribution à l'amélioration de l'expérience client par le digital",
  "Optimisation des processus internes par l'automatisation",
  "Sécurisation des systèmes d'information d'une organisation",
  "Pilotage de la performance par les tableaux de bord décisionnels",
  "Réduction des pertes énergétiques sur un site industriel",
  "Qualité de service des réseaux mobiles en zone urbaine",
  "Gestion des stocks en contexte de chaîne d'approvisionnement régionale",
  "Digitalisation des paiements et inclusion financière",
  "Maintenance préventive assistée par données en milieu tropical",
  "Facteurs de réussite des projets de transformation digitale",
  "Analyse de l'adoption des services publics numériques par les usagers",
];

export const TASK_TITLES: readonly string[] = [
  "Analyser les besoins métiers avec le service concerné",
  "Prototyper la maquette de la nouvelle fonctionnalité",
  "Développer le module d'export PDF des rapports",
  "Corriger les anomalies remontées par le support client",
  "Rédiger la documentation technique du module",
  "Automatiser la sauvegarde quotidienne des données",
  "Construire le tableau de bord des indicateurs clés",
  "Test d'intégration de la passerelle de paiement",
  "Optimiser les requêtes SQL les plus lentes",
  "Préparer la présentation d'avancement mensuelle",
  "Réaliser l'audit de sécurité des accès internes",
  "Mettre à jour le plan de maintenance préventive",
];

export const JOURNAL_CONTENTS: readonly string[] = [
  "Semaine consacrée à la prise en main de l'environnement technique : accès, outils internes et première mission cadrée avec le tuteur.",
  "Avancement du module en cours : 60 % du développement réalisé, points bloquants identifiés et présentés lors du daily du service.",
  "Participation à la réunion inter-services : compréhension du processus bout en bout, notes prises pour le mémoire (chapitre organisation).",
  "Tests utilisateurs effectués avec 5 collègues : retours consignés, corrections planifiées avant la livraison prévue vendredi.",
  "Analyse des données opérationnelles de la semaine : premiers graphiques produits, pistes d'optimisation listées pour le rapport.",
  "Maintenance préventive réalisée sur les équipements du site : procédures vérifiées, anomalies mineures corrigées avec l'équipe technique.",
  "Rédaction du chapitre méthodologique : entretiens menés auprès des chefs de service, synthèse en cours de rédaction.",
  "Semaine dédiée à la documentation et à la préparation de la démo client : scénario prêt, jeu de données anonymisé.",
  "Support niveau 2 assuré en parallèle du développement : tickets résolus, causes racines documentées pour éviter les récidives.",
  "Mise en production de la fonctionnalité : métriques de suivi en place, aucun incident majeur constaté après 48 h.",
];

export const TUTOR_FEEDBACKS: readonly string[] = [
  "Bon volume de travail cette semaine. Pense à documenter tes choix techniques dans le journal, cela nourrira directement ton mémoire.",
  "Très bonne analyse. Pour la semaine prochaine, approfondis la partie mesures : j'attends un comparatif chiffré.",
  "Journaux clairs et réguliers — continue ainsi. Sur le fond, vérifie les cas limites avant de livrer.",
  "Retour lu. Attention au formalisme : structure tes compte-rendus en objectifs / réalisations / difficultés.",
  "Bien pour l'avancement. Nous faisons le point jeudi pour préparer l'étape suivante ensemble.",
  "Excellent investissement sur les tests. Relis le chapitre 2 de ton mémoire à la lumière de ce que tu viens d'apprendre.",
];

export const TRIPARTITE_MESSAGES: readonly string[] = [
  "Bonjour, pourriez-vous me rappeler les consignes de sécurité pour l'accès à la production demain ?",
  "Merci pour le compte-rendu de la réunion de lundi. Je mets à jour le plan de travail en conséquence.",
  "J'ai poussé la correction sur la branche principale, pouvez-vous relire avant la revue de jeudi ?",
  "La semaine prochaine, priorité au livrable client — bloquez mercredi après-midi pour la répétition de la démo.",
  "Le rapport d'avancement du mois est déposé dans le coffre-fort documentaire, vos remarques sont bienvenues.",
  "Parfait pour l'ordre du jour de la séance d'encadrement. J'apporte les premiers résultats chiffrés.",
  "Je confirme la visite de site vendredi 10 h — merci de préparer le badge temporaire de l'équipe académique.",
  "Le planning des soutenances m'arrange, je bloque les créneaux dans mon agenda professionnel.",
  "Pouvez-vous valider le cahier des charges avant vendredi pour que le développement démarre lundi ?",
  "L'accès VPN est opérationnel : je partage les identifiants par voie officielle, pas par messagerie.",
  "Merci pour votre retour sur la méthodologie, j'intègre vos corrections dans la version 2 du chapitre 3.",
  "Le bilan mi-parcours est rédigé et partagé aux deux encadrants pour validation avant transmission.",
];

export const PRIVATE_MESSAGES: readonly string[] = [
  "Bonjour Professeur, puis-je recentrer la problématique sur la partie mesurée sur le terrain plutôt que sur la revue théorique ?",
  "Votre remarque est pertinente : gardez le cadre théorique en introduction, mais faites porter la contribution sur vos données.",
  "J'ai rencontré une difficulté d'accès aux données du service, le tuteur demande un courrier officiel du département.",
  "Je prépare le courrier aujourd'hui — cela répond aussi au point évoqué lors de la dernière concertation.",
  "Les entretiens semi-directifs sont terminés (7 personnes rencontrées). Je commence le codage thématique cette semaine.",
  "Très bien. Pensez à justifier votre échantillon dans le chapitre méthodologie et à anonymiser les verbatims.",
  "La soutenance approche : dois-je préparer une démo en direct ou une captation vidéo suffit-elle ?",
  "Prévoyez une démo enregistrée + une démonstration courte en direct, avec un plan B hors-ligne.",
];

export const AI_SUMMARIES: readonly string[] = [
  "Profil cohérent avec le poste : compétences techniques alignées, premières expériences de terrain. Analyse IA favorable pour une présélection.",
  "Bonne lettre de motivation, parcours académique solide. Le score IA suggère un entretien technique de mise en situation.",
  "Candidature prometteuse : autonomie et projets universitaires pertinents. À confronter aux cas pratiques lors de l'entretien.",
  "Profil polyvalent avec un bon équilibre théorie/pratique. Recommandation IA : entretien RH puis validation technique.",
  "Expérience préalable pertinente dans le secteur. L'IA recommande de tester la maîtrise des outils métiers en entretien.",
  "Candidature régulière mais CV perfectible : l'IA conseille de vérifier la spécialisation exacte avant de retenir.",
];

export const AI_QUESTIONS: readonly string[] = [
  "Présentez un projet technique que vous avez mené de bout en bout.",
  "Comment gérez-vous une échéance serrée avec des priorités conflictuelles ?",
  "Quels outils utilisez-vous pour contrôler la qualité de votre travail ?",
  "Décrivez une panne ou un bug difficile que vous avez diagnostiqué.",
  "Comment documentez-vous pour que votre successeur comprenne votre travail ?",
  "Qu'attendez-vous concrètement de votre tuteur pendant ce stage ?",
];

export const CV_SUMMARIES: readonly string[] = [
  "Étudiant(e) ingénieur(e) en fin de cycle : projets académiques en équipe, bases solides, grande envie d'apprendre sur des produits réels.",
  "Profil technique orienté développement web/mobile : plusieurs projets personnels livrés, à l'aise avec Git et le travail en équipe.",
  "Profil gestion/finance : maîtrise du pack Office et de Sage, rigueur administrative, premières expériences en comptabilité.",
  "Élève ingénieur(e) en génie électrique : automatisme, électrotechnique et maintenance industrielle, deux projets pratiques en atelier.",
  "Profil data : SQL, Power BI et Python, projet de fin d'études sur les tableaux de bord décisionnels.",
  "Profil marketing digital : community management, campagnes Meta Ads et création de contenus pour des associations étudiantes.",
  "Étudiant(e) en supply chain : gestion de stocks, Excel avancé, stage ouvrier en entrepôt l'été dernier.",
  "Profil juridique : droit OHADA et droit du travail, excellente rédaction, expérience en secrétariat d'un cabinet d'avocats.",
];

export const COVER_LETTERS: readonly string[] = [
  "Madame, Monsieur,\n\nActuellement en fin de cycle, je souhaite rejoindre votre équipe pour un stage académique qui me permettra de mettre en pratique mes acquis sur des projets réels.\n\nRigoureux(se) et autonome, je m'investirai pleinement dans les missions confiées et préparerai mon mémoire sur une problématique utile à votre organisation.\n\nVeuillez agréer mes salutations distinguées.",
  "Madame, Monsieur,\n\nVotre entreprise incarne l'excellence dans son secteur au Bénin. Effectuer mon stage au sein de vos équipes serait pour moi une opportunité d'apprentissage incomparable.\n\nCurieux(se), ponctuel(le) et organisé(e), je saurai m'adapter à vos méthodes de travail tout en apportant un regard neuf.\n\nJe reste disponible pour un entretien à votre convenance.\n\nCordialement.",
  "Madame, Monsieur,\n\nÉtudiant(e) en dernière année, je recherche un cadre professionnel exigeant pour préparer à la fois mon mémoire de fin d'études et mon insertion professionnelle.\n\nMes expériences en projets d'équipe m'ont appris la rigueur, la communication et le respect des délais — trois qualités que je mettrai au service de vos missions.\n\nDans l'attente de votre retour, je vous prie d'agréer mes salutations respectueuses.",
  "Madame, Monsieur,\n\nLe parcours décrit dans votre offre correspond exactement à mes ambitions : un terrain concret, un encadrement structuré et des livrables mesurables.\n\nFormé(e) aux fondamentaux du métier et motivé(e) pour apprendre vite, je suis disponible immédiatement pour un stage de fin de cycle.\n\nCordialement.",
  "Madame, Monsieur,\n\nJe vous adresse ma candidature pour un stage au sein de votre structure. Mes atouts : sérieux dans le suivi des dossiers, aisance rédactionnelle et goût du travail bien fait.\n\nJe serais honoré(e) de contribuer à vos projets tout en consolidant mes compétences métiers.\n\nVeuillez agréer l'expression de ma considération distinguée.",
  "Madame, Monsieur,\n\nAncien(ne) responsable d'un club technique à l'université, j'ai appris à livrer des résultats en équipe dans des délais contraints.\n\nJe souhaite maintenant confronter ces compétences aux réalités professionnelles dans votre entreprise, et j'apporterai énergie, ponctualité et discipline.\n\nRespectueusement vôtre.",
];

export const EVALUATION_APPRECIATIONS: readonly string[] = [
  "Stagiaire très investi(e) : livrables de qualité, autonomie croissante et excellente intégration à l'équipe.",
  "Comportement professionnel remarquable : ponctualité exemplaire, communication claire avec tous les services.",
  "Bon niveau technique : progressé rapidement sur les outils métiers, Documentation soignée.",
  "Profil fiable et curieux : a pris des initiatives pertinentes sur l'optimisation des processus internes.",
  "Travail solide dans l'ensemble ; gagnerait encore en assurance pour présenter devant de grands groupes.",
  "Stage réussi : contribution réelle au service, compétences métiers consolidées, vivier talent à conserver.",
];

export const RECOMMENDATIONS = ["FORTEMENT_RECOMMANDE", "RECOMMANDE", "RECOMMANDE", "NEUTRE", "FORTEMENT_RECOMMANDE"] as const;
export const PEDAGOGICAL_NOTES: readonly string[] = [
  "Dossier conforme au règlement des stages : durée, gratification et encadrement vérifiés — visa accordé.",
  "Visa pédagogique accordé : le thème de mémoire est cohérent avec le poste et le niveau d'études.",
  "Convention vérifiée (assurance, dates, tuteur désigné) — favorable pour la suite du circuit officiel.",
  "Avis favorable sous réserve du dépôt de l'attestation d'assurance dans les 10 jours.",
  "Visa accordé ; attention à l'équilibre temps entreprise / temps rédaction mémoire rappelé au binôme.",
];

export const DEFENSE_ROOMS = ["Amphi A — Campus Lokossa", "Salle des Actes", "Amphi 200 (Abomey-Calavi)", "Salle de soutenance — Département", "Visioconférence (lien partagé)"] as const;
export const ONBOARDING_LABELS = ["Contrat & règlement intérieur", "Badge & accès locaux", "Poste de travail & comptes", "Séance avec le tuteur référent", "Cahier des charges du mémoire", "Intégration équipe projet", "Bilan mi-parcours"] as const;

export const INCIDENTS: ReadonlyArray<{ readonly severity: "MEDIUM" | "HIGH"; readonly description: string; readonly resolved: boolean; readonly universityResolution?: string }> = [
  { severity: "MEDIUM", description: "Absentéisme répété les lundis matin sans justificatif — impact sur le planning du service.", resolved: false },
  { severity: "HIGH", description: "Difficile relation tuteur/stagiaire : consignes contradictoires, ambiance dégradée au sein de l'équipe.", resolved: true, universityResolution: "Médiation effectuée avec les deux parties : recadrage des rôles, nouveau point hebdomadaire à trois instauré jusqu'à la fin du stage." },
  { severity: "MEDIUM", description: "Matériel de test endommagé lors d'une manipulation non encadrée sur le banc d'essai.", resolved: true, universityResolution: "Responsabilités clarifiées : le tuteur validait désormais toute manipulation sensible ; rappel des consignes HSE fait à l'étudiant." },
  { severity: "HIGH", description: "Fuite d'informations confidentielles sur les réseaux sociaux (captures d'écran internes).", resolved: false },
  { severity: "MEDIUM", description: "Retard significatif sur le livrable intermédiaire convenu avec le client pilote.", resolved: false },
  { severity: "MEDIUM", description: "Incident bénin sur site (chute sans gravité) — processus HSE à renforcer pour les visiteurs académiques.", resolved: true, universityResolution: "Fiche HSE mise à jour conjointement ; équipements de protection remis à l'étudiant avant chaque visite de site." },
];

export const CHEF_NOTES: readonly string[] = [
  "Point de concertation : le tuteur signale une baisse de rendement depuis trois semaines. Maintenons le cap méthodologique et articulons le planning rédaction/entreprise pour la quinzaine à venir.",
  "Cas sensible : conflit d'emploi du temps entre les séances d'encadrement et les besoins du service. Je propose un créneau fixe du mercredi après-midi, à valider par les deux parties.",
  "Le sujet mérite un recentrage sur la partie terrain. J'ai demandé à l'étudiant de reformuler la problématique ; merci de co-valider la nouvelle version du cahier des charges.",
  "Bilan mi-parcours partagé : avance satisfaisante sur le développement, retard sur la rédaction. Plan d'action arrêté avec l'étudiant, merci de suivre les jalons côté académique.",
  "Confidentiel — l'entreprise évoque une non-reconduction si le comportement ne change pas. Préparons une médiation commune avant la fin du mois.",
];

export const SUPERVISOR_NOTES: readonly string[] = [
  "Vu. J'organise une séance de cadrage cette semaine et je transmets le compte-rendu après la rencontre avec l'étudiant.",
  "D'accord pour le créneau du mercredi. L'étudiant m'a déjà remis deux versions ; je note un vrai progrès méthodologique.",
  "La reformulation de la problématique est en cours — je la co-valide dès réception et je vous en informe dans ce canal.",
  "Conforme à mon analyse. Je renforce les exigences sur la partie expérimentale : plan de mesures formalisé pour la semaine 8.",
  "Merci pour la vigilance. Je reçois l'étudiant individuellement et je vous fais un retour discret dans ce canal privé.",
];

export const MIDTERM_NOTES: readonly string[] = [
  "Bilan mi-parcours : avancement conforme, relations équipe excellentes, prochaine étape = livrable intermédiaire validé côté client.",
  "Mi-parcours solide sur le technique ; la rédaction du mémoire doit accélérer (chapitres 1-2 attendus sous 3 semaines).",
  "Bilan partagé : autonomie démontrée sur le module confié ; plan de charge rééquilibré pour protéger les séances d'encadrement.",
  "Le stagiaire a pris en charge une réunion client seul(e) : très bon signal. Points d'amélioration : rigueur documentaire.",
  "Bilan correct mais planning tendu en fin de période : priorisation convenue avec le tuteur sur deux livrables majeurs.",
];

export const REQUESTS: ReadonlyArray<{ readonly subject: string; readonly message: string; readonly status: "PENDING" | "APPROVED" | "REJECTED"; readonly reply?: string }> = [
  { subject: "Demande de prolongation de stage", message: "Madame la Directeur / Monsieur le Chef de Département,\n\nMon stage touche à sa fin alors que le livrable final nécessite trois semaines supplémentaires. L'entreprise accepte de me garder. Je sollicite une prolongation dûment visée.", status: "APPROVED", reply: "Avis favorable du département : prolongation de 4 semaines accordée, à formaliser par avenant signé par les trois parties. Transmettez l'avenant à la Direction des Stages." },
  { subject: "Changement de thème de mémoire", message: "Le thème initialement validé s'est révélé trop théorique au regard des données accessibles en entreprise. Mon maître de mémoire est d'accord pour un recentrage sur la partie mesurée.", status: "APPROVED", reply: "Nouveau thème validé après avis du Maître de Mémoire : pensez à mettre à jour la page de garde et à informer le secrétariat avant le dépôt final." },
  { subject: "Attestation de stage intermédiaire", message: "Ma banque exige une attestation de stage en cours pour finaliser un dossier de prêt étudiant. Je sollicite une attestation provisoire signée du département.", status: "APPROVED", reply: "Attestation provisoire disponible au secrétariat sous 48 h — merci de passer avec votre carte d'étudiant." },
  { subject: "Autorisation de mission terrain (Nord-Bénin)", message: "La collecte de données de mon mémoire se déroule sur les sites de Parakou et Kandi du 12 au 19 du mois. L'entreprise me libère ; je sollicite l'autorisation officielle du département.", status: "PENDING" },
  { subject: "Report de soutenance", message: "Mon jury de soutenance tombe la même semaine que la mission imposée par l'entreprise sur un autre site. Je demande un report à la session suivante.", status: "PENDING" },
  { subject: "Relevé de notes provisoire", message: "Je postule à un programme de master à l'étranger : le dossier exige un relevé officiel des notes du semestre 5, signé du Chef de Département.", status: "APPROVED", reply: "Relevé signé transmis par courriel au service des scolarités — copie enregistrée dans votre coffre-fort documentaire." },
  { subject: "Changement de maître de mémoire", message: "Mon encadreur affecté a quitté l'institution depuis six semaines sans continuité d'encadrement. Je sollicite une réaffectation pour ne pas compromettre ma session.", status: "REJECTED", reply: "Réaffectation refusée à ce stade : le Maître de Mémoire suppléant désigné par la Direction assurera l'encadrement jusqu'à la soutenance. Un point de suivi est programmé." },
  { subject: "Certificat de scolarité + convention pour visa", message: "Mon stage se déroule en partie à Lomé : l'administration togolaise exige la convention visée et un certificat de scolarité récent.", status: "PENDING" },
];

export const DOCUMENT_TYPES = ["PIECE_IDENTITE", "ASSURANCE", "CV", "RAPPORT_STAGE", "AUTRE"] as const;
export function documentNameFor(type: string, i: number): string {
  switch (type) {
    case "PIECE_IDENTITE": return "CNI / Passeport (recto-verso)";
    case "ASSURANCE": return `Attestation d'assurance responsabilité civile ${2026 + (i % 2)}`;
    case "CV": return "CV actualisé (version stage)";
    case "RAPPORT_STAGE": return "Rapport de stage final (PDF signé)";
    default: return pick(["Attestation de prise en charge", "Relevé bancaire du stage", "Lettre de recommandation du tuteur", "Fiche de renseignements"], i);
  }
}

export const ANNOUNCEMENTS: ReadonlyArray<{ readonly title: string; readonly content: string; readonly deadlineDays: number | null; readonly audience: "SUPERVISORS_ONLY" | "ALL_DEPARTMENT" }> = [
  { title: "Calendrier officiel des soutenances — session de décembre", content: "Chers étudiants et encadreurs,\n\nLes soutenances de fin de cycle se dérouleront du 10 au 21 décembre. Les créneaux individuels seront publiés sur l'affichage du département et dans l'espace Chef de Département.\n\nLes mémoires finaux doivent être déposés au secrétariat AU PLUS TARD 8 jours avant la date retenue.", deadlineDays: 21, audience: "ALL_DEPARTMENT" },
  { title: "Date limite de dépôt des conventions signées", content: "Toute convention de stage doit être entièrement signée (étudiant, entreprise, chef de département, Direction) avant le démarrage effectif du stage.\n\nPassée la date limite, la convention est refusée et le stage ne peut être enregistré sur la plateforme.", deadlineDays: 14, audience: "ALL_DEPARTMENT" },
  { title: "Harmonisation des grilles d'évaluation", content: "À l'attention des maîtres de mémoire et des tuteurs : la grille unifiée (technique, ponctualité, autonomie, esprit d'équipe — chaque critère /5) s'applique à toutes les évaluations de fin de stage à compter de cette session.", deadlineDays: null, audience: "SUPERVISORS_ONLY" },
  { title: "Séance méthodologie mémoire — tout le cycle B", content: "Une séance de méthodologie (problématique, hypothèses, plan type) se tiendra en amphi principal. Présence obligatoire pour tous les étudiants n'ayant pas encore validé leur thème.", deadlineDays: 7, audience: "ALL_DEPARTMENT" },
  { title: "Relance : attestations d'assurance manquantes", content: "Plusieurs conventions en circulation ne comportent pas d'attestation d'assurance responsabilité civile. Les étudiants concernés ont été listés — dépôt exigé dans le coffre-fort documentaire sous 10 jours.", deadlineDays: 10, audience: "ALL_DEPARTMENT" },
  { title: "Réunion de coordination des encadreurs", content: "Réunion pédagogique des maîtres de mémoire : bilan des encadrements, cas délicats et préparation des jurys. Ordre du jour détaillé transmis par courriel institutionnel.", deadlineDays: null, audience: "SUPERVISORS_ONLY" },
];

export const ALLOWED_LEVELS = ["L2", "L3", "M1", "M2"] as const;

/* ------------------ Comptes canoniques (socle README §5) ------------------ */
export const CANONICAL_EMAILS: readonly string[] = [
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

/* Genre des comptes canoniques (pour leur associer le bon portrait). */
export const CANONICAL_GENDER: Readonly<Record<string, "m" | "f">> = {
  "marcelle.ahouansou@kkiapay.me": "f",
  "aicha.kponou@kkiapay.me": "f",
  "senami.djogbenou@ifri.uac.bj": "f",
  "rodrigue.ahouandjinou@insti-lokossa.bj": "m",
  "grace.hounkpe@insti-lokossa.bj": "f",
  "sylvain.adjonou@insti-lokossa.bj": "m",
  "marius.amoussou@insti-lokossa.bj": "m",
  "christelle.ayele@insti-lokossa.bj": "f",
  "ulrich.zinsou@insti-lokossa.bj": "m",
  "josiane.agbodjan@insti-lokossa.bj": "f",
  "eric.tossou@insti-lokossa.bj": "m",
  "pelagie.dohou@insti-lokossa.bj": "f",
  "aristide.kpassou@insti-lokossa.bj": "m",
  "sabine.lokonon@insti-lokossa.bj": "f",
  "herve.koudjodji@insti-lokossa.bj": "m",
  "ines.tossavi@insti-lokossa.bj": "f",
  "blaise.sagbo@insti-lokossa.bj": "m",
  "rachelle.agboton@insti-lokossa.bj": "f",
  "serge.dossou@kkiapay.me": "m",
  "serge.dossou.demo@kkiapay.me": "m",
  "chef.gei@insti-lokossa.bj": "f",
  "chef.gc@insti-lokossa.bj": "m",
  "chef.gmp@insti-lokossa.bj": "m",
  "chef.gl@insti-lokossa.bj": "m",
  "chef.gl@ifri.uac.bj": "m",
  "chef.ig@ifri.uac.bj": "m",
  "memoire.gei@insti-lokossa.bj": "m",
  "stages@insti-lokossa.bj": "f",
};
