<div align="center">

# StageTrack

### Plateforme nationale de gestion des stages — Étudiants · Entreprises · Établissements

**Un seul compte. Tout votre parcours stage.**

[![Production](https://img.shields.io/badge/production-stagetrack--insti.vercel.app-0852dd?logo=vercel)](https://stagetrack-insti.vercel.app)
[![Next.js 16](https://img.shields.io/badge/Next.js-16%20App%20Router-black?logo=next.js)](https://nextjs.org)
[![TypeScript strict](https://img.shields.io/badge/TypeScript-5%20strict-3178c6?logo=typescript)](https://www.typescriptlang.org)
[![Prisma](https://img.shields.io/badge/Prisma-ORM-2D3748?logo=prisma)](https://www.prisma.io)
[![PostgreSQL / Neon](https://img.shields.io/badge/PostgreSQL-Neon-0085ff)](https://neon.tech)
[![Tailwind CSS 4](https://img.shields.io/badge/Tailwind%20CSS-4-06b6d4?logo=tailwindcss)](https://tailwindcss.com)

</div>

---

## Sommaire

1. [En-tête institutionnel](#1-en-tête-institutionnel)
2. [Contexte, problématique et objectifs du projet](#2-contexte-problématique-et-objectifs-du-projet)
3. [Architecture logicielle et pile technologique](#3-architecture-logicielle-et-pile-technologique)
4. [Modélisation des six espaces acteurs et workflows complets](#4-modélisation-des-six-espaces-acteurs-et-workflows-complets)
5. [Mécanismes de sécurité](#5-mécanismes-de-sécurité)
6. [Guide d'installation, de peuplement des données de démonstration et de déploiement](#6-guide-dinstallation-de-peuplement-des-données-de-démonstration-et-de-déploiement)

---

## 1. En-tête institutionnel

| Rubrique | Détail |
|---|---|
| **Intitulé du projet** | StageTrack — Plateforme numérique intégrée de gestion des stages académiques et professionnels |
| **Nature du travail** | Projet de Soutenance de Licence en Informatique et Télécommunications |
| **Mention obtenue** | Très Bien |
| **Auteur** | Clément Kouton |
| **Superviseur académique** | M. Abel Konnon — Enseignant-chercheur Ph.D., INSTI Lokossa — UNSTIM, Bénin |
| **Institution de rattachement** | Institut National Supérieur de Technologie Industrielle de Lokossa (INSTI), sous la tutelle de l'Université Nationale des Sciences, Technologies, Ingénierie et Mathématiques (UNSTIM) |
| **Pays** | République du Bénin |
| **Application en production** | [https://stagetrack-insti.vercel.app](https://stagetrack-insti.vercel.app) |
| **Console d'administration associée** | stagetrack-admin (corbeille, suspensions, mode maintenance, journal d'activité) |

Le présent dépôt constitue la référence technique officielle du projet : il rassemble l'intégralité du code source de la plateforme, le schéma de données, les scripts de peuplement et la documentation d'exploitation. Le document est rédigé en français soutenu afin de servir simultanément de mémoire technique de soutenance et de manuel d'exploitation pour toute équipe souhaitant déployer la plateforme.

---

## 2. Contexte, problématique et objectifs du projet

### 2.1 Contexte — la gestion des stages au Bénin

Le stage constitue, dans les cursus d'enseignement supérieur technique et professionnel du Bénin, une étape obligatoire d'immersion : il conditionne la validation de la licence, alimente le mémoire de fin de formation et détermine, dans une large mesure, l'insertion professionnelle du diplômé. Sa gestion demeure pourtant largement artisanale dans la plupart des établissements : conventions imprimées en trois exemplaires, circulant physiquement entre l'étudiant, l'entreprise et l'université ; visas recueillis de main en main ; suivis hebdomadaires consignés dans des cahiers ; évaluations et attestations éditées sous Word et archivées dans des classeurs.

Cette organisation intermittente, porteuse de délais, de pertes de documents et d'opacités, se heurte à trois réalités : la dispersion géographique des acteurs (étudiants en stage hors de leur ville d'études), l'absence d'outil partagé entre les trois parties prenantes (étudiant, entreprise, établissement) et l'impossibilité, pour une administration, de produire des statistiques fiables sur le placement et l'employabilité de ses promotionnaires.

### 2.2 Problématique

Comment outiller numériquement, dans un contexte de connectivité contrainte et de budget limité, la totalité du cycle de vie d'un stage — de la publication de l'offre jusqu'à l'attestation finale et à l'archivage annuel — en garantissant :

1. l'**authenticité juridique** des conventions et attestations (documents officiels, vérifiables par tout tiers) ;
2. la **confidentialité** des échanges pédagogiques (encadrement du mémoire, concertations internes) ;
3. la **séparation stricte des responsabilités** entre six profils aux prérogatives différentes ;
4. la **traçabilité complète** des décisions (visas, signatures, évaluations, PV de soutenance) ;
5. une **démarche d'amélioration active** pour l'étudiant (assistants IA : candidature, CV, lettre, entretien) ?

### 2.3 Objectif général

Concevoir, développer et déployer une plateforme web unique, accessible et sécurisée, couvrant l'intégralité du parcours de stage au Bénin pour les étudiants, les entreprises d'accueil et les établissements d'enseignement supérieur.

### 2.4 Objectifs spécifiques

| N° | Objectif spécifique | Livrable correspondant |
|---|---|---|
| 1 | Centraliser l'offre de stage dans un catalogue public vérifié et filtrable | Catalogue public `/offres` (pagination 12/24/48, double filtre anti-fraude) |
| 2 | Industrialiser le circuit de la convention de stage (tripartite et bipartite) | Circuit à quatre étapes avec signatures horodatées et QR Code de vérification |
| 3 | Digitaliser le suivi opérationnel du stage en entreprise | Missions, feuilles de présence, journal de bord hebdomadaire, messagerie tripartite |
| 4 | Assurer l'encadrement académique privé du mémoire | Versions de mémoire, séances d'encadrement, concertations confidentielles, « Bon à Soutenir » |
| 5 | Structurer le circuit de soutenance (dépôt, jury, PV) | Dossiers de soutenance, programmation, notes du Rapporteur, procès-verbaux |
| 6 | Offrir à chaque établissement un pilotage statistique de ses cohortes | Tableaux de bord par département et par niveau, export PV Jury CSV |
| 7 | Assister les acteurs par l'IA générative sans dépendance bloquante | Copilotes Groq avec repli « mode dégradé local » déterministe |
| 8 | Garantir la sécurité des données et la vérifiabilité des documents officiels | RBAC six espaces, JWT httpOnly, scrypt, anti brute-force, QR Code infalsifiable |

---

## 3. Architecture logicielle et pile technologique

### 3.1 Principes d'architecture

StageTrack repose sur une architecture **monolithique modulaire** de type « full-stack TypeScript », déployée en continu sur Vercel et adossée à une base **PostgreSQL managée** (Neon). Ce choix — à des fins de coûts d'exploitation quasi nuls, de simplicité opérationnelle et de cohérence typographique de bout en bout — s'articule autour de trois principes :

- **Un seul langage** : TypeScript strict (aucun `any`) du client au serveur ; les types de session, de données et d'API sont partagés par des modules communs (`session-types.ts`, types dérivés du schéma Prisma).
- **Le serveur comme seule autorité** : la logique métier vit dans les Server Components et Server Actions ; les pages et composants clients ne reçoivent que des données déjà filtrées par le périmètre du rôle courant.
- **Dégradation gracieuse** : chaque service optionnel (IA Groq, stockage Blob, messagerie Gmail) possède un repli local déterministe ; la plateforme reste pleinement fonctionnelle sans clé API.

### 3.2 Pile technologique

| Couche | Technologie | Rôle dans le projet |
|---|---|---|
| Framework applicatif | **Next.js 16** (App Router, React 19, Server Actions, `src/proxy.ts` — ex-middleware) | Routage, rendu serveur, protection des six espaces privés en Edge |
| Langage | **TypeScript 5** (`strict: true`) | Sûreté de typage de bout en bout, zéro `any` |
| Base de données | **PostgreSQL** hébergé sur **Neon** (branchement production, pooler) | Persistance transactionnelle, 33 modèles |
| ORM | **Prisma** (`db push`, client généré, `PrismaClient` singleton) | Schéma déclaratif, requêtes typées, migrations |
| Interface | **Tailwind CSS 4** + **shadcn/ui** + **@tabler/icons-react** | Design system cohérent, composants accessibles, identité Bleu Royal `#0845b4` / Vert Sauge `#d9f2b4` |
| Graphiques | **Recharts** | Indicateurs de placement, évolution des candidatures |
| IA générative | **Groq SDK** — `openai/gpt-oss-120b` (repli `llama-3.3-70b-versatile`) et `openai/gpt-oss-20b` (repli `llama-3.1-8b-instant`) | Copilote RH, analyse de candidatures, score de compatibilité, coach carrière, optimisation CV, lettre de motivation, simulation d'entretien, adéquation pédagogique, rapport de cohorte |
| Documents officiels | **pdf-lib** + **qrcode** | Conventions A4 et attestations avec cachet numérique et QR Code de vérification |
| Messagerie | **Nodemailer** via **Gmail SMTP** (`GMAIL_USER` / `GMAIL_APP_PASSWORD`) | Cinq déclencheurs : convocation d'entretien, convention signée, visa pédagogique, soumission de mémoire, « Bon à Soutenir » |
| Authentification | `jose` (JWT HS256) + `crypto.scrypt` natif | Sessions HTTP-only, hachage des mots de passe |
| Stockage de fichiers | **Vercel Blob** (repli data URL base64 ≤ 4 Mo) | Logos, photos de profil, CV, mémoires PDF |
| Déploiement | **Vercel** (build `next build`, variables d'environnement chiffrées) | Production continue depuis la branche `main` |

### 3.3 Organisation du dépôt

```
prisma/schema.prisma            # 33 modèles + 5 énumérations (PostgreSQL / Neon)
src/app/                        # App Router : pages publiques, 6 espaces privés, API
src/app/api/auth/               # login · logout · register · me (scrypt + JWT)
src/app/api/pdf/                # convention & attestation — PDF A4 + QR Code
src/app/api/upload/             # téléversement durci (MIME + magic bytes)
src/app/{entreprise,tuteur}/    # espaces entreprise (Admin RH / Tuteur)
src/app/{etudiant}/             # espace étudiant (8 pages)
src/app/{etablissement,chef-departement,maitre-memoire}/  # espaces université
src/app/offres, partenaires/    # catalogue public + annuaire des partenaires
src/app/verifier/[code]/        # vérification publique des documents officiels
src/lib/                        # db, session, jwt, password, rate-limit, mailer,
                                # pdf, groq (3 modules + replis), notifications,
                                # sanitize, stagetrack-data, seeds intégrés
src/components/                 # shells, composants shadcn/ui, data-pagination
scripts/                        # seeds de démonstration + diagnostic (v2, v3, check)
```

### 3.4 Modèle de données

Le schéma Prisma (33 modèles) s'articule autour du pivot `User` (rôle `STUDENT` / `COMPANY` / `UNIVERSITY`, mot de passe scrypté, `profileCompleted`, `isSuspended` et trio de corbeille `deletedAt` / `deletedBy` / `deleteReason`) :

- **Université** : `UniversityProfile`, `Department` (spécialités `String[]`), `UniversityMember` (`ADMIN_SCHOOL` / `HEAD_OF_DEPARTMENT` / `ACADEMIC_SUPERVISOR`), `AllowedMatricule` (pré-inscriptions CSV), `DepartmentAnnouncement`, `InternalPedagogicalNote`, `DepartmentTransferRequest`, `DepartmentRequest`, `UniversityCompanyPartnership` ;
- **Entreprise** : `Company`, `TeamMember` (`ADMIN_RH` / `TUTEUR`), `Offer` (modération `isFlagged`), `Candidature` (pipeline six statuts, score IA) ;
- **Stage** : `Intern` (statut `ACTIF` / `TERMINE`, année académique, superviseur de mémoire), `InternshipTask`, `PresenceSheet`, `WeeklyJournal`, `StageMessage` (canaux tripartite / privé), `InternshipAmendment`, `InternshipIncident` ;
- **Documents & évaluation** : `Convention` (circuit à quatre étapes + `verificationCode`), `Evaluation`, `Attestation` (`verificationCode`), `ThesisRevision`, `SupervisionSession`, `StudentDocument` ;
- **Plateforme** : `Notification`, `SystemConfig` (mode maintenance), `ActivityLog` (journal partagé avec la console admin), `SupportTicket`, `AiUsageLog`.

Toute suppression d'acteur depuis la console d'administration est un **soft delete** : les six modèles sensibles (`User`, `Company`, `UniversityProfile`, `Offer`, `Internship`, `SupportTicket`) portent le trio `deletedAt`/`deletedBy`/`deleteReason` ; les portails filtrent systématiquement `deletedAt: null` et la connexion refuse les comptes corbeillés.

---

## 4. Modélisation des six espaces acteurs et workflows complets

### 4.1 Les six espaces acteurs

Chaque profil dispose de son espace URL dédié, protégé en Edge par `src/proxy.ts` et redirigé automatiquement après connexion selon le rôle réel porté par la session JWT :

| Espace | URL | Profil concerné | Prérogatives principales |
|---|---|---|---|
| **Étudiant** | `/etudiant` | Étudiant (`STUDENT`) | Catalogue des offres avec score de compatibilité IA, candidature en un clic, pipeline de candidatures Kanban, studio IA (CV, lettre, simulation d'entretien), suivi du stage (missions, présence, journal de bord), signature de convention, coffre-fort documentaire, historique |
| **Entreprise — Admin RH** | `/entreprise` | `COMPANY` + `TeamMember.ADMIN_RH` | Offres assistées par IA, pipeline ATS Kanban avec analyse des candidats, conversion « Accepter → Convertir en stagiaire », fiches 360° des stagiaires, évaluations, équipe RH/tuteurs, vitrine publique |
| **Entreprise — Tuteur / Maître de stage** | `/tuteur` | `COMPANY` + `TeamMember.TUTEUR` | Périmètre restreint à ses stagiaires encadrés (`intern.tutorId`) : missions, feuilles de présence, validation des journaux hebdomadaires, profil et onboarding dédiés |
| **Établissement — Direction des Stages** | `/etablissement` | `UNIVERSITY` + `UniversityMember.ADMIN_SCHOOL` | Tableau de bord institutionnel, création de départements et de Chefs (identifiants générés), file des conventions en attente, **signature officielle** des conventions, export PV Jury CSV, statistiques, notes de service, partenariats |
| **Chef de Département** | `/chef-departement` | `UniversityMember.HEAD_OF_DEPARTMENT` | Périmètre limité à son département : visa pédagogique des conventions, requêtes étudiantes (approbation / rejet motivés), encadreurs du département, concertations pédagogiques confidentielles |
| **Maître de Mémoire** | `/maitre-memoire` | `UniversityMember.ACADEMIC_SUPERVISOR` | Encadrement privé des mémoires (`thesisSupervisorId`) : versions, séances d'encadrement, canal privé avec l'étudiant, « Bon à Soutenir », participation au jury |

### 4.2 Workflow n° 1 — La convention de stage (tripartite et bipartite)

La convention est le pivot juridique de la plateforme. Son circuit, à quatre étapes horodatées, est implémenté par le modèle `Convention` (`signedStudent` → `signedCompany` → `pedagogicalApproved` → `signedUniversity`) :

1. **Génération** : dès qu'une candidature devient un stage (`Intern` en statut `ACTIF` — via « Convertir en stagiaire » côté RH ou validation du pipeline), le module idempotent `internship-ensure.ts` crée automatiquement la convention. La convention est **tripartite** (Étudiant — Entreprise — Université) pour les étudiants académiques rattachés à un établissement, et **bipartite** (Étudiant — Entreprise) pour les stagiaires professionnels hors établissement ;
2. **Signature étudiant** puis **signature entreprise**, en ligne, chaque acte étant horodaté ;
3. **Visa pédagogique** du Chef de Département, précédé d'une **analyse IA d'adéquation** (score, avis, recommandations) entre les missions et le profil pédagogique ;
4. **Signature officielle de la Direction des Stages** — la convention passe en `VALIDE`, un e-mail part à chaque jalon et le PDF final (quatre blocs de signatures, cachet numérique, QR Code) devient téléchargeable par les trois parties.

### 4.3 Workflow n° 2 — L'encadrement privé du mémoire

Pendant le stage, l'étudiant rédige son mémoire sous la direction d'un **Maître de Mémoire** (rôle `ACADEMIC_SUPERVISOR`, charge maximale de quinze encadrements). Le cycle, entièrement privé, comprend :

- le dépôt de **versions successives du mémoire** (`ThesisRevision` : v1, v2, version finale), chacune avec analyse IA et consignes de révision ;
- les **séances d'encadrement** (`SupervisionSession` : présentiel ou visio, comptes-rendus archivés) ;
- le **canal privé** Étudiant ↔ Maître de Mémoire (`StageMessage`, canal `PRIVE`) — distinct de la messagerie tripartite qui réunit Étudiant, Tuteur d'entreprise et Maître de Mémoire autour du suivi opérationnel ;
- les **concertations pédagogiques confidentielles** Chef de Département ↔ Maître de Mémoire (`InternalPedagogicalNote`), jamais exposées à l'étudiant ;
- l'attribution du **« Bon à Soutenir »**, qui débloque le circuit de soutenance et notifie l'étudiant et le Chef par e-mail.

### 4.4 Workflow n° 3 — Le circuit de soutenance

Le dépôt final déclenche l'itinéraire d'évaluation (`DefenseStatus`) : constitution du dossier (`MISSING_DOCS` avec motif en cas de pièce manquante), validation par le jury, programmation de la soutenance (date, salle, jury), notes du Rapporteur (Maître de Mémoire), procès-verbal visé par la Direction des Stages, puis note finale sur vingt avec mention. Les établissements disposent d'un **export PV Jury CSV** depuis l'espace établissement.

### 4.5 Workflow n° 4 — Le suivi opérationnel du stage

La vie du stage en entreprise est suivie au quotidien : planification de **missions** hebdomadaires, **feuilles de présence** pointées, **journal de bord** hebdomadaire structuré par l'IA (contenu, synthèse, questions) et validé par le tuteur, **messagerie tripartite** pour les ajustements de mission, gestion des **incidents** et **médiations** (`InternshipIncident`), des **avenants** (prolongation, changement de tuteur, mission supplémentaire — `InternshipAmendment`) et des **requêtes officielles** étudiant ↔ Chef de Département avec réponse écrite motivée.

### 4.6 Archives annuelles et traçabilité

Chaque dossier stage porte son **année académique** (`academicYear`), l'université maintient son année courante (`currentAcademicYear`) et les stages terminés restent consultables (historique étudiant, fiches archivées côté établissement). L'ensemble des actes significatifs (connexions, visas, signatures, corbeille, suspensions) alimente un **journal d'activité** (`ActivityLog`) partagé avec la console d'administration, garantissant une piste d'audit complète, année après année.

---

## 5. Mécanismes de sécurité

### 5.1 Authentification — scrypt et JWT HTTP-only

| Brique | Implémentation |
|---|---|
| Hachage des mots de passe | `crypto.scrypt` natif de Node.js au format `scrypt:<salt>:<hash>`, comparaison en temps constant (`timingSafeEqual`) — aucun mot de passe en clair, aucun sel réutilisé |
| Jeton de session | JWT **HS256** signé avec `jose` (compatible Edge), cookie `stagetrack_session` : `httpOnly`, `SameSite=Lax`, `Secure` en production, durée sept jours |
| Résolution de session | `getSessionUser()` côté serveur ; refuse les comptes corbeillés (`deletedAt` non nul) et propagée vers les six périmètres (`getStudentScope`, `getCompanyScope`, `getUniversityScope`) |
| Endpoints | `POST /api/auth/login`, `/register`, `/logout`, `GET /me` — validation d'entrée par schéma **zod** |
| Interdiction des comptes supprimés | Vérifiée à **deux niveaux** : la route de connexion renvoie 403 « Ce compte a été désactivé par l'administration. » et `getSessionUser()` rejette toute session résolue vers un compte corbeillé |
| Cohérence espace ↔ rôle | La connexion compare le rôle du compte à l'espace demandé et refuse les croisements (« Ce compte est un compte étudiant — utilisez l'espace Étudiant. ») |
| Onboarding forcé | Un compte non complété (`profileCompleted = false`) est redirigé de force vers son dossier de profil avant tout accès au dashboard ; les Chefs créés par la Direction reçoivent un mot de passe temporaire à usage unique affiché avec bouton de copie |

### 5.2 Contrôle d'accès fondé sur les rôles (RBAC)

L'isolation est appliquée **côté serveur** dans chaque requête Prisma et chaque Server Action — jamais seulement dans l'interface :

| Espace | Rôle | Périmètre de données |
|---|---|---|
| Entreprise | `ADMIN_RH` | Toute la société |
| Entreprise | `TUTEUR` | Uniquement ses stagiaires encadrés (`intern.tutorId`) |
| Université | `ADMIN_SCHOOL` | Toute l'université — signature officielle des conventions |
| Université | `HEAD_OF_DEPARTMENT` | Son département uniquement (`departmentId`) |
| Université | `ACADEMIC_SUPERVISOR` | Ses mémoires supervisés uniquement (`thesisSupervisorId`) |

Le proxy `src/proxy.ts` vérifie le JWT en Edge sur les six espaces privés, empêche le croisement de rôles (cross-rôle), force l'onboarding et redirige les anciennes URLs pour éviter tout lien mort.

### 5.3 Anti brute-force et limites d'usage

Un limiteur de débit mémoire (`rate-limit.ts`) protège les surfaces sensibles, par clé IP + identifiant :

| Surface | Limite |
|---|---|
| Connexion | **5 échecs / 15 min** → « Trop de tentatives. Réessayez dans 15 minutes. » |
| Inscription | 5 tentatives / heure / IP |
| Fonctions IA | 20 requêtes / min / utilisateur |
| Contact public | 3 messages / 10 min / IP |
| Téléversement | 30 fichiers / 10 min / utilisateur |

Un **mode maintenance** (`SystemConfig`, piloté depuis la console admin) interrompt proprement toute nouvelle connexion avec le message officiel, et la suspension d'un compte (`isSuspended` + motif) est annoncée après vérification du mot de passe, afin de ne rien divulguer à des tentatives non autorisées.

### 5.4 Vérification QR Code infalsifiable — `/verifier/[code]`

Chaque convention et chaque attestation porte un **code de vérification unique** (`verificationCode`), matérialisé par un QR Code imprimé sur le PDF officiel. Le scan conduit à la page publique `/verifier/[code]` qui interroge la base en lecture et atteste, ou non, l'authenticité du document (existence, parties, état du circuit, date). Un document falsifié — ou un QR recopié d'un autre document — ne correspond à aucun code actif et est signalé comme non authentique. Un script de rattrapage (`npm run db:backfill-verification-codes`) dote rétroactivement les documents historiques d'un code.

### 5.5 Durcissement complémentaire

- **En-têtes HTTP** sur toutes les routes : `X-Frame-Options: DENY` (anti-clickjacking), `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security` (deux ans) ;
- **Anti-IDOR** : chaque action serveur et chaque route PDF (`/api/pdf/convention/[id]`, `/api/pdf/attestation/[id]`) revérifie la propriété de la ressource (réponses 401/403/404) ;
- **Assainissement des entrées** (`stripDangerousHtml`, `sanitizeText`, `sanitizeEmail`) : neutralisation de `<script>`, `onerror=`, `javascript:` avant insertion en base ou envoi d'e-mail ;
- **Téléversement durci** : liste blanche MIME + extension + vérification des **magic bytes** (SVG refusés, exécutables déguisés rejetés), plafonds de taille, noms de fichiers assainis ;
- **Modération du catalogue** : les offres signalées (`isFlagged`) sont retirées du catalogue public, qui applique en permanence le double filtre `deletedAt: null` + `isFlagged: false`.

---

## 6. Guide d'installation, de peuplement des données de démonstration et de déploiement

### 6.1 Prérequis

| Outil | Version minimale | Source |
|---|---|---|
| Node.js | 20.x (LTS) | https://nodejs.org |
| npm | 10.x (inclus avec Node) | — |
| Compte Neon (base PostgreSQL managée, offre gratuite) | — | https://neon.tech |
| Compte Vercel (déploiement) | — | https://vercel.com |
| Clé Groq — optionnelle (mode dégradé sinon) | — | https://console.groq.com/keys |

### 6.2 Variables d'environnement (`.env`)

Copiez `.env.example` vers `.env` (jamais committé) et renseignez :

| Variable | Obligatoire | Description |
|---|---|---|
| `DATABASE_URL` | **Oui** | Chaîne **Pooled** Neon (hôte avec `-pooler`) — utilisée par l'application et les seeds |
| `DIRECT_URL` | **Oui** | Chaîne **Direct** (sans `-pooler`) — utilisée par `prisma db push` / migrations |
| `AUTH_SECRET` | **Oui** | Secret de signature des JWT de session (valeur longue aléatoire, ex. : `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`) |
| `GROQ_API_KEY` | Non | Clé IA Groq — sans elle, chaque fonction IA bascule en « mode dégradé local » déterministe, affiché comme tel |
| `BLOB_READ_WRITE_TOKEN` | Non | Vercel Blob — sans elle, `/api/upload` replie en data URL base64 (≤ 4 Mo) |
| `GMAIL_USER` / `GMAIL_APP_PASSWORD` | Non | Gmail SMTP (mot de passe d'application ; les espaces sont retirés automatiquement) — sinon journalisation console |
| `NEXT_PUBLIC_APP_URL` | Recommandé en production | URL publique — sert à l'encodage des QR Codes des PDF officiels |

```env
DATABASE_URL="postgresql://USER:PASSWORD@ep-xxxx-pooler.region.aws.neon.tech/stagetrackdb?sslmode=require"
DIRECT_URL="postgresql://USER:PASSWORD@ep-xxxx.region.aws.neon.tech/stagetrackdb?sslmode=require"
AUTH_SECRET="valeur-longue-aleatoire"
```

### 6.3 Installation locale

```bash
npm install                 # dépendances + génération du client Prisma (postinstall)
npx prisma db push          # crée / synchronise toutes les tables sur votre base
npm run db:seed             # seed canonique Entreprise (KKiaPay : offres, candidatures, stagiaires)
npm run db:seed:demo-mass-v3  # jeu de démonstration massif v3 (recommandé — voir 6.4)
npm run dev                 # http://localhost:3000
```

### 6.4 Peuplement des données de démonstration — deux générations distinctes (point d'attention majeur)

La base peut être peuplée par **deux familles de jeux de données aux identifiants différents**. Toute tentative de connexion doit utiliser les identifiants du jeu **réellement chargé** dans la base visée :

| | **Jeu canonique** | **Jeu massif v3** (`seed-demo-mass-v3.ts`) |
|---|---|---|
| Commande | `npm run db:seed` + auto-seeds intégrés aux espaces | `npm run db:seed:demo-mass-v3` (ou `npx tsx scripts/seed-demo-mass-v3.ts`) |
| Domaine e-mail | réels (`@insti-lokossa.bj`, `@kkiapay.me`) | dédié **`*.demo.stagetrack.bj`** |
| Matricules étudiants | `INSTI-2026-001` → `015`, `IFRI-2026-042` | **`INSTI-2026-101` → `121`** (et homologues par université), `PRO-2026-101` → `190` |
| Volumétrie | socle KKiaPay + université INSTI (15 étudiants) | 7 universités réelles, 15 départements avec Chefs, 28 Maîtres de Mémoire, 122 entreprises réelles, 237 étudiants (147 académiques + 90 professionnels), ~330 offres, ~330 candidatures, 171 stagiaires en poste (135 ACTIF / 36 TERMINÉ), ~880 messages, soutenance, avenants, incidents, requêtes, transferts, matricules pré-certifiés, coffre-fort, notifications |
| Idempotence | oui (vérifications d'existence) | **oui — idempotent et non destructif** : ré-exécution sans doublon, données existantes conservées, matricules/e-mails déjà présents réutilisés |

> **Cause la plus fréquente de « Connexion impossible »** : le jeu v3 crée **exclusivement** des comptes `*.demo.stagetrack.bj` et des matricules à partir de `-101`. Les identifiants « canoniques » (`stages@insti-lokossa.bj`, `INSTI-2026-001`) n'existent que si le jeu canonique a été chargé sur la même base. Si vous avez peuplé votre base avec le seed v3, connectez-vous avec les identifiants du tableau 6.5.

**Cibler la base de production (Vercel / Neon)** : le seed écrit dans la base désignée par `DATABASE_URL` (fichier `.env` local **ou** variable d'environnement). Pour peupler exactement la base utilisée par le déploiement Vercel, copiez la chaîne `DATABASE_URL` depuis *Vercel → Settings → Environment Variables* et lancez :

```bash
DATABASE_URL="postgresql://…-pooler….aws.neon.tech/stagetrackdb?sslmode=require" \
  npm run db:seed:demo-mass-v3
```

### 6.5 Identifiants du jeu massif v3 (`seed-demo-mass-v3.ts`)

**Mot de passe unique de démonstration : `StageTrack@2026!`** — onboarding de première connexion désactivé, chaque compte ouvre directement son espace.

| Profil | Identifiant | Espace de connexion |
|---|---|---|
| **Université** (Direction des Stages) | `stages@insti-lokossa.demo.stagetrack.bj` — autres établissements : `stages@{ifri\|eneam\|epac\|uac\|unstim\|up}.demo.stagetrack.bj` | Université / Entité |
| **Chef de Département** | `chef.gei@insti-lokossa.demo.stagetrack.bj` · `chef.gc@…` · `chef.gmp@…` · `chef.gl@…` · `chef.gl@ifri.demo.stagetrack.bj` · `chef.ig@ifri…` · `chef.ig@eneam…` · `chef.ges@eneam…` · `chef.ge@epac…` · `chef.gm@epac…` · `chef.seg@uac…` · `chef.mi@unstim…` · `chef.st@unstim…` · `chef.fast@up…` · `chef.fa@up…` | Université / Entité |
| **Maître de Mémoire** | `memoire1@insti-lokossa.demo.stagetrack.bj` → `memoire4@…` (motif `memoire{1..4}@{établissement}.demo.stagetrack.bj`, 4 par université) | Université / Entité |
| **Étudiant académique** | matricule **`INSTI-2026-101`** → `INSTI-2026-121` (idem `IFRI-2026-…`, `ENEAM-2026-…`, `EPAC-2026-…`, `UAC-2026-…`, `UNSTIM-2026-…`, `UP-2026-…`) | Étudiant |
| **Stagiaire professionnel** | matricule `PRO-2026-101` → `PRO-2026-190` (conventions bipartites) | Étudiant |
| **Admin RH entreprise** | `rh@kkiapay.demo.stagetrack.bj` · `rh@ecobank-benin.demo.stagetrack.bj` · `rh@mtn-benin.demo.stagetrack.bj` (motif `rh@{slug-entreprise}.demo.stagetrack.bj`) | Entreprise |
| **Tuteur / Maître de stage** | `tuteur@kkiapay.demo.stagetrack.bj` (motif `tuteur@{slug-entreprise}.demo.stagetrack.bj`) | Entreprise |

Le script affiche à l'issue de son exécution un récapitulatif « COMPTES DE TEST » et vérifie la connexion sur dix comptes représentatifs.

### 6.6 Identifiants du jeu canonique (socle KKiaPay + auto-seeds)

| Profil | Identifiant | Espace |
|---|---|---|
| Étudiant vitrine (chaîne complète : offre → candidature → stage → convention → mémoire) | matricule `IFRI-2026-042` (Sènami Djogbenou) | Étudiant |
| Étudiants INSTI | matricules `INSTI-2026-001` → `INSTI-2026-015` | Étudiant |
| Université — Direction des Stages (signature officielle) | `stages@insti-lokossa.bj` | Université / Entité |
| Chefs de Département | `chef.gei@insti-lokossa.bj` · `chef.gc@…` · `chef.gmp@…` · `chef.gl@…` · `chef.gl@ifri.uac.bj` · `chef.ig@ifri.uac.bj` | Université / Entité |
| Maître de Mémoire | `memoire.gei@insti-lokossa.bj` | Université / Entité |
| Admin RH — KKiaPay | `marcelle.ahouansou@kkiapay.me` | Entreprise |
| Tuteurs — KKiaPay | `serge.dossou@kkiapay.me` · `aicha.kponou@kkiapay.me` | Entreprise |

Le même mot de passe `StageTrack@2026!` s'applique à l'ensemble du jeu canonique.

### 6.7 Vérifier les comptes présents dans une base donnée (`db:check`)

Le script de diagnostic `scripts/check-demo-accounts.ts` liste, pour la base interrogée : la volumétrie par rôle, la présence des comptes de démonstration des deux générations (avec leurs états : suspendu, corbeille, onboarding), les familles de matricules réellement en base et les domaines e-mail rencontrés — sans jamais afficher d'identifiant de connexion :

```bash
npm run db:check                                                    # base du .env local
DATABASE_URL="postgresql://…-pooler….aws.neon.tech/stagetrackdb?sslmode=require" \
  npm run db:check                                                  # base de production
```

Comparez l'hôte imprimé par le script avec celui de la variable `DATABASE_URL` de Vercel : s'ils diffèrent, vous n'interrogez pas la même branche Neon (voir dépannage ci-dessous).

### 6.8 Déploiement sur Vercel

1. **Importer le dépôt** dans Vercel (*Add New… → Project*) ; le build `next build` ne nécessite aucun réglage supplémentaire ;
2. **Renseigner les variables d'environnement** (§6.2) dans *Settings → Environment Variables* — notamment `DATABASE_URL` (chaîne **pooler** de la branche Neon de production), `DIRECT_URL`, `AUTH_SECRET`, puis optionnellement `GROQ_API_KEY`, `BLOB_READ_WRITE_TOKEN`, `GMAIL_USER` / `GMAIL_APP_PASSWORD`, `NEXT_PUBLIC_APP_URL` ;
3. **Synchroniser le schéma** sur la base de production depuis votre machine : `DIRECT_URL="…" npx prisma db push` (ou `DATABASE_URL="…" npm run db:seed:demo-mass-v3` pour peupler) ;
4. **Vérifier la branche Neon** : sur Neon, le projet expose des branches (ex. `main`, `production`) ; la chaîne copiée doit provenir de la **même branche** que celle référencée par Vercel — une divergence produit une base « vide » côté application alors que la console Neon affiche des données ;
5. **Déployer puis contrôler** : chaque `git push` vers `main` déclenche un déploiement ; contrôlez ensuite `/verifier/[code]` sur un PDF réel et `npm run db:check` contre la chaîne de production pour confirmer la cohérence des comptes.

### 6.9 Dépannage — « Connexion impossible » et incidents courants

| Message affiché à la connexion | Cause probable | Remède |
|---|---|---|
| « Aucun compte trouvé avec cet identifiant. » | L'identifiant n'existe pas dans **la base interrogée** : jeu canonique vs jeu v3 confondu ; seed non exécuté sur la base de production ; `DATABASE_URL` de Vercel pointant vers une autre branche Neon | 1) Utilisez les identifiants du jeu réellement chargé (§6.5 ou §6.6) ; 2) vérifiez avec `DATABASE_URL="<chaîne Vercel>" npm run db:check` ; 3) re-peuplez : `DATABASE_URL="<chaîne Vercel>" npm run db:seed:demo-mass-v3` |
| « Mot de passe incorrect. » | Le compte existe ; le mot de passe est erroné | Mot de passe de démonstration unifié : `StageTrack@2026!` |
| « Ce compte a été désactivé par l'administration. » | Compte placé à la corbeille (soft delete) depuis la console stagetrack-admin | Restaurez le compte depuis la corbeille de la console admin |
| « Votre compte a été suspendu par l'administration StageTrack. Motif : … » | Suspension administrateur (`isSuspended`) | Réactivation avec levée de suspension depuis la console admin |
| « Trop de tentatives. Réessayez dans 15 minutes. » | Anti brute-force déclenché (5 échecs / 15 min, clé IP + identifiant) | Attendre quinze minutes puis réessayer avec les identifiants exacts |
| Message de maintenance officiel | `maintenanceMode` activé depuis la console admin | Désactiver le mode maintenance dans la console stagetrack-admin |
| « Ce compte est un compte étudiant / entreprise / établissement — utilisez l'espace … » | Espace de connexion ne correspondant pas au rôle du compte | Sélectionner l'espace correspondant au rôle (Étudiant, Entreprise ou Université / Entité) |
| « Connexion impossible : … » (erreur 500) | Exception serveur (base injoignable, schéma désynchronisé) | Vérifier `DATABASE_URL` / `DIRECT_URL`, lancer `npx prisma db push`, contrôler que Neon n'est pas suspendu |
| `P1001 : Can't reach database server` | Chaîne de connexion ou branche Neon incorrecte | Comparer l'hôte avec la console Neon (pooler vs direct, branche `production` vs `main`) |
| `P2021 : Table does not exist` | Schéma non synchronisé | `npx prisma db push` |
| Dashboard établissement vide en local | Socle non peuplé | `npm run db:seed` puis `npm run db:seed:demo-mass-v3` |
| Réponses IA « mode dégradé » | `GROQ_API_KEY` absente | Ajouter la clé dans `.env` (et dans Vercel) puis redéployer / redémarrer |

> **Rappel de la règle d'or** : un identifiant de démonstration ne « fonctionne » que dans la base où son jeu a été chargé, interrogée par le déploiement qui sert la page de connexion. Le trio *identifiant du bon jeu + bonne base + bon espace de connexion* résout la quasi-totalité des cas de « Connexion impossible ».

---

## Scripts npm de référence

| Commande | Action |
|---|---|
| `npm run dev` / `npm run build` / `npm start` | Développement (port 3000) · build de production · serveur de production |
| `npm run lint` | ESLint |
| `npm run db:push` / `db:generate` / `db:migrate` / `db:reset` | Synchronisation du schéma · génération du client · migration · réinitialisation |
| `npm run db:seed` | Seed canonique Entreprise (KKiaPay) |
| `npm run db:seed:demo-mass-v3` | **Jeu de démonstration massif v3 — recommandé** (idempotent, non destructif) |
| `npm run db:seed:demo-mass-v2` | Jeu massif v2 (génération précédente, conservée) |
| `npm run db:check` | Diagnostic des comptes de démonstration sur la base interrogée |
| `npm run db:backfill-verification-codes` | Attribution rétroactive des codes de vérification QR |

---

<div align="center">

**StageTrack** — Projet de Licence en Informatique et Télécommunications, Mention Très Bien
Auteur : **Clément Kouton** · Supervision : **M. Abel Konnon**, Enseignant-chercheur Ph.D. (INSTI Lokossa — UNSTIM, Bénin)

</div>
