/**
 * Banques de contenus du seed massif v3 — textes, noms genrés, modèles d'offres
 * et générateur de présentations d'entreprises (~250 mots chacune).
 * Tout est déterministe : même base de démonstration à chaque exécution.
 */

/* --------------------------- Aléatoire déterministe ---------------------- */
let seedState = 20261201;
export const rnd = (): number => {
  seedState = (seedState * 1664525 + 1013904223) % 4294967296;
  return seedState / 4294967296;
};
export const rint = (min: number, max: number): number => min + Math.floor(rnd() * (max - min + 1));
export const pick = <T,>(arr: readonly T[], i: number): T => arr[((i % arr.length) + arr.length) % arr.length];
export const addDays = (d: Date, n: number): Date => new Date(d.getTime() + n * 86400000);

/** Slug ASCII sans accents (e-mails et liens de démonstration). */
export function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

/* ------------------------------ Constantes ------------------------------- */
export const DEMO_PASSWORD = "StageTrack@2026!";
export const DEMO_MAIL = "demo.stagetrack.bj";
export const PRO_SCHOOL_LABEL = "Stage professionnel (Hors université)";
export const NOW = new Date();
export const ACADEMIC_YEAR = (() => {
  const m = NOW.getMonth();
  const start = m >= 8 ? NOW.getFullYear() : NOW.getFullYear() - 1;
  return `${start}-${start + 1}`;
})();

/* --------------------- Prénoms & noms béninois genrés -------------------- */
export const FIRST_NAMES_F = [
  "Sènami", "Grâce", "Christelle", "Josiane", "Pélagie", "Sabine", "Inès", "Rachelle",
  "Nadège", "Célestine", "Aline", "Bernadette", "Yolande", "Clarisse", "Tokia", "Marcelle",
  "Adèle", "Abigail", "Marion", "Divine", "Carmelle", "Rachidatou", "Sylvie", "Naomi",
  "Chantal", "Bénédicte", "Salimata", "Vanessa", "Sandrine", "Joséphine", "Espérance",
  "Gracia", "Mireille", "Prisca", "Diane", "Ornella", "Chimène", "Sandra", "Reine", "Flora",
] as const;
export const FIRST_NAMES_M = [
  "Rodrigue", "Marius", "Ulrich", "Éric", "Aristide", "Hervé", "Blaise", "Firmin",
  "Marcelin", "Serge", "Romuald", "Charles", "Sylvain", "Eusèbe", "Koffi", "Prince",
  "Essohana", "Josué", "Yao", "Bienvenu", "Léonce", "Gédéon", "Brice", "Anicet",
  "Fabrice", "Morgan", "Tobias", "Wilfried", "Oscar", "Béranger", "Hervain", "Elvis",
  "Léopold", "Gilles", "Aristide", "Venant", "Marc", "Eustache", "Parfait", "Gédéon",
] as const;
export const LAST_NAMES = [
  "Djogbenou", "Ahouandjinou", "Hounkpe", "Adjonou", "Amoussou", "Ayélé", "Zinsou",
  "Agbodjan", "Tossou", "Dohou", "Kpassou", "Lokonon", "Koudjodji", "Tossavi", "Sagbo",
  "Agboton", "Ahouansou", "Adounkè", "Koudjo", "Dossa", "Bankolé", "Adjovi", "Kponton",
  "Hounsou", "Glèlè", "Kouton", "Konnon", "Kpossou", "Adjallé", "Dossou", "Hounkpati",
  "Sodji", "Tchéhou", "Gbédé", "Sohoué", "Vodounou", "Houngbo", "Kaki", "Zoclanclounon",
  "Bio Tchane", "Comlan", "Sagbikè", "N'Koué", "Houngnikpo", "Gbaguidi", "Tokpodoun",
  "Kakpo", "Alassane", "Sènou", "Assogba", "Houénou", "Atinkpahou", "Djègbè", "Kandi",
] as const;

export interface PersonName { fullName: string; gender: "M" | "F" }
/** Nom complet + genre (pour associer le bon portrait). */
export function personName(i: number): PersonName {
  const female = i % 2 === 0;
  const first = female ? pick(FIRST_NAMES_F, i * 3 + 1) : pick(FIRST_NAMES_M, i * 5 + 2);
  const last = pick(LAST_NAMES, i * 7 + 3);
  return { fullName: `${first} ${last}`, gender: female ? "F" : "M" };
}
export function personEmail(fullName: string, label: string): string {
  return `${slugify(fullName)}.${label}@${DEMO_MAIL}`;
}
export function phoneOf(i: number): string {
  return `+229 0${rint(1, 2)} ${String(rint(10, 99))} ${String(rint(10, 99))} ${String(rint(10, 99))}`;
}

/* ======================= MODÈLES D'OFFRES DE STAGE ======================= */
export interface OfferTemplate {
  families: string[];
  title: string;
  missions: string[];
  skills: string[];
  thesisTitle: string;
}

export const OFFER_TEMPLATES: OfferTemplate[] = [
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
    families: ["Médias", "Médias & Communication", "Communication & Marketing digital", "Culture & Événementiel", "Médias & Divertissement"],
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
    families: ["Éducation & Formation", "Enseignement supérieur", "Conseil & Services", "Sécurité & Gardiennage", "Santé & Pharmacie", "Cosmétique & Bien-être", "Finance de développement", "Informatique & IA", "Mobilité & Super App"],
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

/** Associe à chaque secteur un modèle d'offre (fallback : rotation). */
export function templateForSector(sector: string, i: number): OfferTemplate {
  const matches = OFFER_TEMPLATES.filter((t) => t.families.includes(sector));
  return matches.length > 0 ? pick(matches, i) : pick(OFFER_TEMPLATES, i);
}

export const GRATIFICATIONS = [
  "75 000 FCFA / mois", "90 000 FCFA / mois", "60 000 FCFA / mois",
  "150 000 FCFA / mois (pré-embauche)", "Non gratifié (stage d'observation)",
] as const;
export const DURATIONS = ["3 mois", "4 mois", "6 mois", "3 mois renouvelable"] as const;

/* ========================== BANQUES DE CONTENUS ========================== */
export const SKILL_FAMILIES = {
  DEV: ["React", "TypeScript", "Node.js", "PostgreSQL", "Git", "Docker", "Python"],
  CIVIL: ["AutoCAD", "Revit", "QGIS", "MS Project", "Topographie", "Métré & devis"],
  INDUS: ["Automatisme", "GMAO", "Électrotechnique", "Maintenance préventive", "Hydraulique"],
  GEST: ["Excel avancé", "Power BI", "Comptabilité OHADA", "Marketing digital", "SQL"],
  SANTE: ["Épidémiologie (bases)", "KoboToolbox", "Gestion de stocks santé", "Rédaction de rapports", "Excel"],
} as const;
export type SkillFamily = keyof typeof SKILL_FAMILIES;

export const FAMILY_BY_DEPT: Record<string, SkillFamily> = {
  GEI: "DEV", GL: "DEV", MI: "DEV", INFO: "DEV", IG: "GEST", GES: "GEST",
  SEG: "GEST", GE: "INDUS", GM: "INDUS", GMP: "INDUS", GC: "CIVIL", ST: "INDUS",
  FAST: "DEV", FA: "GEST",
};
export const PRO_SKILL_FAMILIES: SkillFamily[] = ["DEV", "INDUS", "GEST", "DEV", "GEST", "SANTE"];

export const THESIS_TOPICS = [
  "Apport des outils numériques au suivi tripartite des stages en entreprise",
  "Digitalisation de la gestion des présences et des journaux de bord",
  "Contribution des systèmes d'information à la traçabilité documentaire",
  "Sécurité des échanges de données entre entreprise et établissement",
  "Impact des tableaux de bord de pilotage sur la décision opérationnelle",
  "Automatisation du circuit de validation des conventions de stage",
] as const;

export const TASK_TITLES = [
  "Prise en main de l'environnement de travail et des outils internes",
  "Étude du besoin et rédaction du cahier des charges",
  "Développement du premier livrable (module / étude / prototype)",
  "Tests, corrections et mise en situation réelle",
  "Rédaction de la documentation et transfert à l'équipe",
  "Présentation des résultats au tuteur et à l'équipe",
] as const;

export const JOURNAL_CONTENTS = [
  "Intégration terminée : accès, poste et outils en place. Revue du projet avec le tuteur et cadrage des premières missions de la semaine.",
  "Avancée sur la mission principale : production du premier livrable, points de blocage identifiés et levés avec l'équipe.",
  "Semaine consacrée aux tests et aux corrections. Bonne collaboration avec les collègues, autonomie en nette progression.",
  "Documentation du livrable et restitution interne. Feedback constructif du tuteur sur la méthode de travail.",
  "Analyse des résultats de la semaine, préparation de la suite : planning ajusté avec le maître de stage.",
] as const;
export const TUTOR_FEEDBACKS = [
  "Très bon investissement cette semaine, continuons sur cette lancée.",
  "Travail sérieux. Pense à documenter au fur et à mesure pour gagner du temps.",
  "Objectifs atteints. La semaine prochaine, focus sur la validation par l'équipe métier.",
  "Bon esprit d'équipe et autonomie réelle. Rien à signaler.",
] as const;

export const TRIPARTITE_MESSAGES = [
  "Bonjour à tous, la semaine est bien avancée sur le premier livrable. Je partage un point d'étape avec vous.",
  "Merci pour le compte-rendu. De mon côté, l'accès à l'environnement de test est maintenant opérationnel.",
  "D'accord pour la méthodologie proposée. Je suggère de finaliser le plan avant la prochaine séance d'encadrement.",
  "Petit rappel : la feuille de présence de la semaine est à valider avant vendredi. Merci !",
  "J'ai avancé sur la partie analyse. Je vous transmettrai le document pour vos remarques demain matin.",
  "Parfait pour le planning. Je bloque jeudi après-midi pour la séance de suivi commune.",
] as const;
export const PRIVATE_MESSAGES = [
  "Bonjour Docteur, je vous transmets le premier jet du chapitre méthodologie pour vos observations.",
  "Bien reçu. Relisez le cadre théorique : deux références sont à actualiser, le reste est prometteur.",
  "Merci pour vos corrections. Je modifie la section 2 et je renvoie la version corrigée cette semaine.",
  "Très bien. Préparons la séance de vendredi : venez avec le plan détaillé du chapitre 3.",
] as const;
export const PRIVATE_ROLE = { STUDENT: "Étudiant", SUPERVISOR: "Maître de Mémoire" } as const;

export const AI_SUMMARIES = [
  "Profil solide : compétences techniques alignées avec la mission, bonne expérience de projet académique. À rencontrer.",
  "Candidature pertinente : le parcours correspond au poste, la lettre est bien structurée. Score de compatibilité élevé.",
  "Profil junior prometteur : bases correctes, forte motivation exprimée dans la lettre. Prévoir une montée en compétences rapide.",
  "Candidature moyenne : quelques compétences clés manquantes, mais le stage académique permet la formation. À présélectionner selon le vivier.",
] as const;
export const AI_QUESTIONS = [
  "Décrivez un projet technique mené en équipe : votre rôle exact et les résultats obtenus.",
  "Comment organisez-vous votre travail face à une échéance serrée et plusieurs priorités ?",
  "Quels outils utilisez-vous pour contrôler la qualité de vos livrables ?",
  "Donnez un exemple concret où vous avez appris rapidement une nouvelle technologie.",
  "Comment gérez-vous un désaccord technique au sein d'une équipe projet ?",
  "Quelle est votre compréhension du métier de notre entreprise et de nos clients ?",
] as const;
export const CV_SUMMARIES = [
  "Étudiant(e) rigoureux(se), projets académiques de bout en bout, à l'aise avec les outils numériques et le travail en équipe.",
  "Profil appliqué : bonnes bases techniques, première expérience associative, réelle motivation pour le stage.",
  "Candidat(e) dynamique avec de solides bases théoriques et un vrai sens du terrain.",
  "Profil polyvalent : sciences/technologie + pratique bureautique, autonome et rapide à l'apprentissage.",
] as const;
export const COVER_LETTERS = [
  "Madame, Monsieur,\n\nActuellement en formation, je souhaite rejoindre votre structure pour un stage de fin de cycle. Mon parcours m'a préparé(e) aux missions proposées et je suis motivé(e) à contribuer concrètement à vos projets.\n\nDans l'attente de votre retour, je vous prie d'agréer l'expression de mes salutations distinguées.",
  "Madame, Monsieur,\n\nVotre entreprise est un acteur reconnu de son secteur au Bénin. Un stage au sein de vos équipes me permettrait de mettre en pratique mes acquis et de servir vos objectifs avec sérieux et dynamisme.\n\nJe reste à votre disposition pour un entretien.\n\nCordialement.",
] as const;

export const EVALUATION_APPRECIATIONS = [
  "Stagiaire très investi(e) : qualité technique, ponctualité irréprochable et excellente intégration à l'équipe. Livrables conformes et documentés.",
  "Bon stage dans l'ensemble : progression constante, autonomie acquise en cours de période, relations professionnelles aisées.",
  "Stagiaire sérieux(se) et curieux(curieuse). Le rendu final est satisfaisant ; la rigueur documentaire reste à consolider.",
] as const;
export const RECOMMENDATIONS = ["FORTEMENT_RECOMMANDE", "RECOMMANDE", "RECOMMANDE", "NEUTRE"] as const;
export const PEDAGOGICAL_NOTES = [
  "Avis favorable : le sujet est en phase avec la formation et le service d'accueil offre de bonnes conditions d'encadrement.",
  "Visa accordé après ajustement du planning : la dimension technique du mémoire est assurée par l'entreprise.",
  "Favorable — penser à renforcer le volet méthodologique lors de la première séance d'encadrement.",
] as const;
export const DEFENSE_ROOMS = [
  "Amphi A — Campus Lokossa", "Salle des Actes", "Amphi 200 (Abomey-Calavi)",
  "Salle de soutenance — Département", "Amphi B — Université de Parakou",
] as const;
export const ONBOARDING_LABELS = [
  "Accès aux locaux et badge", "Configuration du poste de travail",
  "Réunion de cadrage avec le Maître de Stage", "Signature de la convention",
  "Présentation de l'équipe et des outils",
] as const;

/** Mention officielle associée à une note /20. */
export function mentionForGrade(grade: number): string {
  if (grade >= 16) return "Très Bien";
  if (grade >= 14) return "Bien";
  if (grade >= 12) return "Assez Bien";
  return "Passable";
}

/* ============== PRÉSENTATIONS D'ENTREPRISES (~250 mots chacune) =========== */
const IDENTITY_SENTENCES = [
  "Son organisation repose sur des équipes structurées par métier, des procédures documentées et des outils modernes de gestion.",
  "Elle accorde une place centrale à la qualité de service, à la sécurité des opérations et à la satisfaction de ses clients et partenaires.",
  "Son activité s'inscrit dans un contexte béninois en forte évolution, porté par la transformation numérique et la professionnalisation des pratiques.",
  "Elle entretient des relations suivies avec les administrations, les partenaires financiers et les acteurs de son écosystème sectoriel.",
  "Sa culture d'entreprise privilégie la rigueur, la transmission des savoir-faire et l'esprit d'équipe au service des résultats.",
  "Elle investit régulièrement dans la formation de ses collaborateurs et dans la modernisation de ses équipements et de ses systèmes d'information.",
  "Implantée au cœur d'un bassin d'activité dynamique, elle recrute et forme chaque année de nouveaux talents issus des universités et centres de formation.",
  "Sa direction accorde une attention particulière à la conformité réglementaire, à l'éthique professionnelle et à la responsabilité sociale.",
] as const;

const ORG_SENTENCES = [
  "Les services opérationnels travaillent en lien étroit avec les fonctions support : administration et finances, ressources humaines, achats et logistique.",
  "La coordination entre équipes repose sur des réunions hebdomadaires, des comptes rendus formalisés et des indicateurs de suivi partagés.",
  "Chaque service dispose de référentiels internes qui garantissent la continuité du service et la traçabilité des opérations.",
  "Les outils de travail courants incluent la bureautique avancée, des applications métier et des tableaux de bord de pilotage.",
  "La hiérarchie est accessible : les collaborateurs échangent directement avec leurs responsables sur l'avancement des dossiers et les priorités.",
  "Le travail se réalise majoritairement en équipe, avec une répartition claire des rôles et une entraide active entre collègues.",
  "Les processus qualité et sécurité sont intégrés au quotidien : contrôles systématiques, documentation à jour et amélioration continue.",
  "La relation client ou l'usager est au centre de l'organisation : réactivité, courtoisie et suivi rigoureux des engagements.",
] as const;

const STAGE_SENTENCES = [
  "La structure accueille chaque année des stagiaires académiques et des stagiaires professionnels et leur confie des missions réelles, utiles aux équipes.",
  "Le ou la stagiaire reçoit un poste de travail équipé, un accès aux outils internes et un livret d'accueil présentant les procédures essentielles.",
  "Les missions confiées sont cadrées dès le premier jour : objectifs hebdomadaires, livrables attendus et critères d'évaluation explicites.",
  "Le stage alterne travail en autonomie, participation aux réunions d'équipe et temps de formation au contact des professionnels expérimentés.",
  "Les thématiques d'accueil couvrent notamment les compétences suivantes :",
  "Les livrables produits pendant le stage alimentent directement les activités du service et servent de base à l'évaluation finale.",
  "Des anciens stagiaires ont rejoint l'équipe après leur période d'essai, preuve de la valeur accordée à cette première expérience professionnelle.",
] as const;

const SUPERVISION_SENTENCES = [
  "Un Maître de Stage désigné assure l'encadrement opérationnel : points hebdomadaires, validation des livrables et retour d'expérience régulier.",
  "L'équipe ressources humaines coordonne la partie administrative : convention de stage, présence hebdomadaire, gratification et attestation de fin de stage.",
  "En fin de période, une évaluation structurée mesure la technicité, la ponctualité, l'autonomie et l'esprit d'équipe du stagiaire selon la grille officielle.",
  "La structure collabore étroitement avec les établissements d'enseignement : thèmes de mémoire alignés avec les missions, séances d'encadrement et jurys de soutenance.",
  "Rejoindre cette équipe, c'est confronter ses acquis théoriques à la réalité du terrain, constituer un réseau professionnel et consolider un dossier de fin de formation solide.",
  "Le suivi documentaire est soigné : journal de bord hebdomadaire, feuilles de présence validées et échanges réguliers avec le Maître de Mémoire côté université.",
] as const;

const FILLER_SENTENCES = [
  "Cette expérience constitue un véritable tremplin professionnel pour un jeune diplômé ou un étudiant en fin de cycle.",
  "Les horaires et les conditions d'accueil sont adaptés au calendrier académique convenu dans la convention de stage.",
  "L'environnement de travail est moderne, respectueux et propice aux apprentissages concrets.",
  "La polyvalence demandée permet de découvrir plusieurs facets du métier au cours d'une même période.",
  "Les retours des encadreurs sont formulés de manière constructive pour permettre une progression continue.",
] as const;

/**
 * Construit une présentation d'entreprise d'environ 250 mots (226–278),
 * déterministe selon l'index : même texte à chaque exécution du seed.
 */
export function buildDescription(
  seed: { name: string; sector: string; city: string; accroche: string },
  index: number,
): string {
  const tpl = templateForSector(seed.sector, index * 3 + 1);
  const domains = tpl.skills.slice(0, 4).join(", ");
  const count = (text: string): number => text.trim().split(/\s+/).length;

  let p1 = `${seed.name} est un acteur reconnu du secteur « ${seed.sector} », établi à ${seed.city}. ${seed.accroche} `;
  p1 += pick(IDENTITY_SENTENCES, index) + " " + pick(IDENTITY_SENTENCES, index + 3);

  let p2 = `Sur le plan organisationnel, ${seed.name} répartit ses activités entre des services techniques, commerciaux et administratifs complémentaires. `;
  p2 += pick(ORG_SENTENCES, index + 1) + " " + pick(ORG_SENTENCES, index + 4);

  let p3 = `Côté stage, la structure réserve un accueil soigné aux jeunes talents envoyés par leurs établissements. `;
  p3 += pick(STAGE_SENTENCES, index) + " " + pick(STAGE_SENTENCES, index + 1) + " " + pick(STAGE_SENTENCES, index + 4) + " ";
  p3 += domains + `.`;

  let p4 = pick(SUPERVISION_SENTENCES, index + 2) + " " + pick(SUPERVISION_SENTENCES, index + 5);

  const fillers: string[] = [];
  let total = count(p1 + " " + p2 + " " + p3 + " " + p4);
  let fi = index;
  while (total < 240) {
    const f = pick(FILLER_SENTENCES, fi);
    if (!fillers.includes(f)) {
      fillers.push(f);
      total += count(f) + 1;
    }
    fi += 1;
    if (fi > index + FILLER_SENTENCES.length) break;
  }
  p4 += " " + fillers.join(" ");
  const text = [p1, p2, p3, p4].join("\n\n").replace(/\s+([.,;:!?])/g, "$1").replace(/\s{2,}/g, " ");
  return text;
}
