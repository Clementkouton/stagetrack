# StageTrack — Plateforme complète de gestion des stages (PostgreSQL / Neon)

Application **100 % française** de gestion des stages au Bénin : landing page publique, **Dashboard Entreprise**, **Dashboard Étudiant** et **Dashboard Établissement (Université → Départements → Chefs de Département → Étudiants)**, connectés à **PostgreSQL / Neon** via Prisma et propulsés par les **modèles de production Groq**.

> Stack : **Next.js 16 (App Router)** · **TypeScript 5 strict** · **Tailwind CSS 4** · **shadcn/ui** · **Prisma + PostgreSQL/Neon** · **Recharts** · **Groq SDK** · **@tabler/icons-react**

---

## 1. Prérequis

| Outil | Version minimale | Téléchargement |
|---|---|---|
| **Node.js** | 20.x (LTS) | https://nodejs.org |
| **npm** (inclus avec Node) | 10.x | — |
| **VS Code** | dernière | https://code.visualstudio.com |
| **Compte Neon** (gratuit) | — | https://neon.tech |
| **Clé Groq** (optionnelle) | — | https://console.groq.com/keys |

---

## 2. Configuration de la base (Neon)

1. Créez un projet sur **https://neon.tech** (ex. `stagetrackdb`).
2. Récupérez les deux chaînes de connexion :
   - **Pooled** (hôte avec `-pooler`) → `DATABASE_URL` ;
   - **Direct** (sans `-pooler`) → `DIRECT_URL`.
3. Copiez `.env.example` vers `.env` et renseignez :

```env
DATABASE_URL="postgresql://USER:PASSWORD@ep-xxxx-pooler.region.aws.neon.tech/stagetrackdb?sslmode=require"
DIRECT_URL="postgresql://USER:PASSWORD@ep-xxxx.region.aws.neon.tech/stagetrackdb?sslmode=require"
GROQ_API_KEY=
```

> Le fichier `.env` est ignoré par Git — ne le commitez jamais.

---

## 3. Installation et initialisation

```powershell
npm install          # installe les dépendances + génère le client Prisma (postinstall)
npx prisma db push   # crée toutes les tables sur votre base Neon
npm run db:seed      # seed Entreprise : KKiaPay, offres, 68 candidatures, 12 stagiaires…
```

**Aucun autre seed n'est nécessaire** : les espaces Étudiant et Établissement s'auto-alimentent
au premier chargement (seeds idempotents intégrés aux Server Actions) :
- l'espace **Étudiant** crée l'étudiant de démonstration `IFRI-2026-042` (Sènami Djogbenou) avec ses candidatures, son stage actif (semaine 6/12), sa convention à signer et son stage terminé (évaluation + attestation) ;
- l'espace **Établissement** crée l'université **INSTI Lokossa** avec son Admin (Direction des Stages), **4 départements** (GEI, GC, GMP, GL) et leurs **Chefs de Département**, **15 étudiants** (`INSTI-2026-001` → `015`), 6 stages actifs + 2 terminés avec conventions aux différents états du circuit à 4 étapes.

---

## 4. Lancer le projet

```powershell
npm run dev
```

| Route | Description |
|---|---|
| `/` | Landing page publique |
| `/auth` | Sélection du rôle + **connexion / inscription réelles** (JWT `jose` + scrypt) |
| `/api/auth/login` · `/api/auth/logout` · `/api/auth/me` · `/api/auth/register` | Endpoints d'authentification (cookie httpOnly `stagetrack_session`) |
| **Espace Entreprise** | |
| `/entreprise/dashboard` | KPIs (4 / 68 / 12 / 3) + graphique Recharts |
| `/entreprise/offres` | Offres de stage + création assistée IA |
| `/entreprise/candidatures` | Pipeline ATS Kanban + analyse IA des candidats |
| `/entreprise/stagiaires` | Fiches 360° des stagiaires |
| `/entreprise/suivi` | Missions, présences, journaux hebdo |
| `/entreprise/documents` | Conventions tripartites + attestations |
| `/entreprise/evaluations` | Grille /5 + appréciation IA |
| `/entreprise/parametres` | Équipe RH/tuteurs + vitrine |
| **Espace Étudiant** | |
| `/etudiant/dashboard` | KPIs, évolution des candidatures, alertes |
| `/etudiant/offres` | Offres + **score de compatibilité IA** + postulation 1 clic |
| `/etudiant/candidatures` | Kanban 6 colonnes + relances IA |
| `/etudiant/studio-ia` | Optimiseur CV, Générateur de lettre, Simulateur d'entretien |
| `/etudiant/mon-stage` | Missions, pointage présence, journal de bord (structuration IA) |
| `/etudiant/documents` | Signature convention + coffre-fort documentaire |
| `/etudiant/profil` | **Cascade Université → Département → Spécialité → Niveau** + carte du Chef de Département assigné |
| **Espace Établissement** | |
| `/etablissement/dashboard` | KPIs (Étudiants, Taux de placement, Conventions en attente, Stages actifs) + graphique par département (Admin) ou par niveau (Chef) + file d'actions |
| `/etablissement/departements` | *(Admin)* Cartes + tableau, **création Département + Chef avec identifiants générés**, réinitialisation de mot de passe, remplacement de chef |
| `/etablissement/etudiants` | Recherche + filtres (département, spécialité, niveau, statut) + fiche complète en tiroir |
| `/etablissement/conventions` | **Circuit à 4 étapes** : Étudiant → Entreprise → **Visa Chef de Département** → **Signature Direction** + analyse IA d'adéquation pédagogique |
| `/etablissement/suivi` | Progression (semaine X/12), taux de présence, journaux hebdo en modale |
| `/etablissement/evaluations` | Notes des maîtres de stage, **export PV Jury CSV**, téléchargement des attestations |
| `/etablissement/encadrement` | *(Maître de Mémoire)* Mémoires supervisés : intitulé, progression, journaux, évaluation entreprise |
| `/etablissement/parametres` | *(Admin)* Nom, sigle, ville — *(Chef / Maître de Mémoire)* « Mon profil » : changement de mot de passe + onboarding |

---

## 5. Authentification réelle (JWT + scrypt) & permissions

### Architecture

| Brique | Fichier | Rôle |
|---|---|---|
| Hachage des mots de passe | `src/lib/password.ts` | **crypto.scrypt natif Node.js** (`scrypt:<salt>:<hash>`, timingSafeEqual) |
| Jetons de session | `src/lib/jwt.ts` | JWT **HS256 signé avec `jose`** (Edge-compatible), cookie httpOnly `stagetrack_session` (7 jours) |
| Session serveur | `src/lib/session.ts` | `getSessionUser()` + périmètres `getStudentScope()` / `getCompanyScope()` / `getUniversityScope()` |
| Protection des routes | `src/proxy.ts` (ex-middleware Next 16) | Vérifie le JWT sur les **6 espaces privés** (`/etudiant`, `/entreprise`, `/tuteur`, `/etablissement`, `/chef-departement`, `/maitre-memoire`), redirige vers `/auth?next=…`, empêche le cross-rôle et force l'**onboarding** quand `profileCompleted === false` |
| Endpoints | `src/app/api/auth/*` | `POST /api/auth/login`, `POST /api/auth/register`, `POST /api/auth/logout`, `GET /api/auth/me` |

### Flux « première connexion » (`profileCompleted`)

1. Un compte fraîchement inscrit (ou un Chef créé par la Direction) a `profileCompleted = false` ;
2. Le proxy **redirige obligatoirement** vers la page de mise à jour du profil avec `?onboarding=1` :
   étudiant → `/etudiant/profil`, Admin RH → `/entreprise/parametres`, Tuteur → `/tuteur/profil`, Direction → `/etablissement/parametres`, Chef → `/chef-departement/profil`, Maître de Mémoire → `/maitre-memoire/profil` ;
3. L'enregistrement passe le flag à `true` en base, **re-signe le cookie JWT** et redirige vers le dashboard.

### Filtrage par rôle dans les Server Actions

L'isolation est appliquée **côté serveur** dans chaque requête Prisma et chaque Server Action ; les entrées de menu réservées disparaissent de la navigation :

| Espace | Rôle | Périmètre |
|---|---|---|
| Entreprise | `ADMIN_RH` | Toute la société |
| Entreprise | `TUTEUR` | **Uniquement ses stagiaires encadrés** (`intern.tutorId`) |
| Université | `ADMIN_SCHOOL` (badge vert sapin) | Toute l'université — signature officielle des conventions |
| Université | `HEAD_OF_DEPARTMENT` (badge or) | **Son département** (`departmentId`) — visa pédagogique |
| Université | `THESIS_SUPERVISOR` (badge or) | **Ses mémoires supervisés** (`thesisSupervisorId`) |

Chaque profil dispose désormais de son **dossier d'URL dédié** : `/etudiant`, `/entreprise` (Admin RH), `/tuteur`, `/etablissement` (Direction des Stages), `/chef-departement` et `/maitre-memoire`. Le proxy redirige automatiquement chaque profil vers son espace — y compris les anciennes URLs, pour une migration sans lien mort.

### Comptes de démonstration (mot de passe : `StageTrack@2026!`)

**Un seul mot de passe pour TOUS les comptes de test : `StageTrack@2026!`** — l'onboarding de première connexion est désactivé, chaque compte ouvre directement son espace.

| Espace | Identifiant | Rôle |
|---|---|---|
| Étudiant (matricule) | `INSTI-2026-001` … `INSTI-2026-015` | Étudiants INSTI (dont `INSTI-2026-015` Rachelle — scénario « candidature ACCEPTEE sans stage », réparation auto) |
| Étudiant (matricule) | `IFRI-2026-042` | Étudiant vitrine Sènami Djogbenou (chaîne complète : offre → candidature → stage → convention → mémoire) |
| Étudiant (matricule) | `INSTI-2026-101`… `UP-2026-112`, `PRO-2026-101`… `PRO-2026-160` | Masse académique (8 universités × 12) + stagiaires professionnels — via le seed v2 |
| Entreprise | `marcelle.ahouansou@kkiapay.me` (ADMIN_RH) | KKiaPay — pipeline RH : acceptation → « Convertir en stagiaire » |
| Tuteur | `serge.dossou@kkiapay.me`, `aicha.kponou@kkiapay.me` | KKiaPay — suivi stagiaires, journaux, présences |
| Université | `stages@insti-lokossa.bj` | **Admin Université** (Direction des Stages — signature officielle) |
| Chef de Département | `chef.gei@insti-lokossa.bj`, `chef.gc@…`, `chef.gmp@…`, `chef.gl@…`, `chef.gl@ifri.uac.bj`, `chef.ig@ifri.uac.bj` | Visa pédagogique, soutenances, requêtes |
| Maître de Mémoire | `memoire.gei@insti-lokossa.bj` | Encadrement des mémoires, Rapporteur du jury |

À la création d'un nouveau Chef via la modale « Créer un Département & son Chef », un **mot de passe temporaire aléatoire** est généré et affiché dans un encadré sécurisé avec bouton « Copier les identifiants » — sa première connexion force la confirmation du profil (onboarding).

### Jeu de démonstration massif v2 — avatars & vrais logos (`db:seed:demo-v2`)

```bash
npm run db:seed:demo-v2   # ou : npx tsx scripts/seed-demo-mass-v2.ts
```

C'est **LE seed complet à exécuter** (double et enrichi de l'ancien `db:seed:demo-mass`) : il alimente toute la base (**idempotent & non destructif** — ré-exécuter ne crée aucun doublon, les données réelles ne sont jamais supprimées) et **télécharge automatiquement les images** dans `public/logos/` et `public/avatars/` :

- **Vrais logos** : unavatar.io → favicon Google 128px → DuckDuckGo pour les domaines réels (KKiaPay, Wave, IFRI, UAC, INSTI/UNSTIM…). Une entreprise sans logo public reçoit un monogramme SVG aux couleurs de marque — jamais d'image cassée. Les logos/favicon par défaut existants sont mis à niveau.
- **Vrais avatars** : portraits photographiques (randomuser.me) pour étudiants, RH, tuteurs, chefs et maîtres de mémoire (assortis au genre des prénoms), cache local `public/avatars/`.
- **Mot de passe unifié** `StageTrack@2026!` sur tous les comptes du jeu (canoniques + `*.demo.stagetrack.bj`), onboarding désactivé.

| Volume | Contenu |
|---|---|
| **~200 entreprises** | 34 marques réelles (domaines vérifiés, vrais logos quand disponibles) + 166 sociétés fictives nommées réaliste — chacune avec 1 Admin RH + 1 Tuteur (+ 1 tuteur adjoint 1 fois sur 4 pour les avenants) |
| **8 universités** | INSTI Lokossa, IFRI, ENEAM, EPAC, UAC, UNSTIM, **Université de Parakou, IAI Bénin** — 17 départements, Chefs, 3 Maîtres de Mémoire chacune |
| **156 étudiants** | 96 académiques (`INSTI-2026-101`… `UP-2026-112`) + **60 stagiaires professionnels** (`PRO-2026-101`…, conventions bipartites) |
| **~280 offres** | Sectorisées (16 modèles métiers), 20 % en priorité exclusive université (`exclusiveUntil`) |
| **220 candidatures** | Pipeline ATS complet (6 statuts) avec score IA, synthèse et 3 questions d'entretien |
| **114 stagiaires en poste** | 97 ACTIF + 27 TERMINÉ : tâches, feuilles de présence, journaux commentés, messagerie tripartite + canal privé |
| **114 conventions** | Tous les états du circuit (signature étudiant/entreprise, visa Chef, signature Direction), **code QR** inclus |
| **Circuit de soutenance** | Dépôts finaux, `MISSING_DOCS` avec motif, dossiers validés jury, soutenances programmées (date/salle/jury), notes Rapporteur, PV (visa Direction), notes /20 + mentions |
| **Encadrement mémoire** | 168 versions de mémoire (v1 → v2 → finale avec analyse IA), 169 séances d'encadrement (présentiel/visio, comptes-rendus) |
| **Coordination** | 26 avenants (prolongation, changement de tuteur, missions), 8 incidents (dont médiations), 8 notes pédagogiques confidentielles Chef ↔ Maître de Mémoire |
| **Administration** | 8 requêtes étudiant ↔ Chef (PENDING/APPROVED/REJECTED avec réponse écrite), 5 transferts inter-départements, 240 matricules pré-certifiés (CSV), 108 documents (coffre-fort), 76 notes de service, 80 partenariats |
| **Notifications** | ~350 notifications in-app couvrant les 6 espaces (cloche) |

**Identifiants générés** (domaine dédié `*.demo.stagetrack.bj` pour un nettoyage facile) :

| Profil | Identifiant |
|---|---|
| Admin RH entreprise | `rh@{slug-entreprise}.demo.stagetrack.bj` (ex. `rh@orange-benin.demo.stagetrack.bj`) |
| Tuteur entreprise | `tuteur@{slug-entreprise}.demo.stagetrack.bj` · tuteur adjoint : `tuteur2@{slug}.demo.stagetrack.bj` |
| Étudiant académique | matricule `INSTI-2026-101` … `UP-2026-112` (espace Étudiant) |
| Stagiaire professionnel | matricule `PRO-2026-101` … `PRO-2026-160` |
| Université | `stages@{insti-lokossa|ifri|eneam|epac|uac|unstim|parakou|iai}.demo.stagetrack.bj` |
| Chefs (universités v2) | `chef.ig@eneam…`, `chef.ges@eneam…`, `chef.mkt@eneam…`, `chef.ge@epac…`, `chef.gm@epac…`, `chef.stic@parakou…`, etc. |

> Le script affiche au final un encadré « COMPTES DE TEST » récapitulant tous les identifiants prêts à l'emploi, et vérifie la connexion sur 10 comptes représentatifs.
>
> Les anciens scripts restent disponibles : `npm run db:seed:demo-mass` (volumétrie d'origine) et `npm run db:seed:demo-enrich` (enrichissement du socle canonique). Le seed v2 les englobe tous les deux.

---

## 6. Fonctionnalités IA (Groq)

| Espace | Fonction | Modèle |
|---|---|---|
| Entreprise | Copilote RH, génération d'offres, analyse candidature, tâches hebdo, appréciations | 120b / 20b |
| Étudiant | Coach Carrière (chat), optimisation CV, lettre de motivation, simulation d'entretien notée, relances, structuration du journal | 120b / 20b |
| Établissement | **Adéquation pédagogique** (score /100 + avis + recommandations), **rapport de cohorte**, **Copilote IA Académique** (prompts rapides) | 120b / 20b |

**Modèles de production** : `openai/gpt-oss-120b` (repli `llama-3.3-70b-versatile`) pour les tâches complexes, `openai/gpt-oss-20b` (repli `llama-3.1-8b-instant`) pour le temps réel.

**Sans clé `GROQ_API_KEY`**, l'application **ne casse pas** : chaque fonction bascule en « mode dégradé local » avec des contenus de repli français déterministes, clairement indiqués dans l'interface.

---

## 7. Modules de production transverses

| Module | Fichiers | Description |
|---|---|---|
| **Notifications internes (cloche in-app)** | `prisma/schema.prisma` (modèle `Notification`), `src/lib/notifications.ts`, `src/app/api/notifications/route.ts`, `src/components/notifications/notification-bell.tsx` | Complément in-app des e-mails Gmail : chaque événement métier clé des 6 espaces (candidatures, stages, conventions, tâches, journaux, mémoires, soutenances, incidents, transferts, messages tripartites/privés…) dépose une notification persistante. Cloche `<NotificationBell />` dans les 4 shells (= 6 espaces) : badge doré non-lues, popover des 20 dernières, poll léger `/api/notifications` toutes les 30 s, redirection au clic + « tout marquer comme lu ». **Après mise à jour : `npx prisma db push` pour créer la table.** |
| **Stage garanti idempotent** | `src/lib/internship-ensure.ts`, `src/app/entreprise/actions.ts`, `src/lib/etudiant-data.ts` | Toute candidature ACCEPTEE (conversion « Convertir en stagiaire » OU glisser-déposer Kanban) crée immédiatement un stage `Intern` en `status: "ACTIF"` avec les liens `studentId` / `universityId` / `departmentId` / `academicYear` issus du profil ACTUEL + sa Convention tripartite (ou bipartite) avec `verificationCode` unique. Les lectures étudiant acceptent `ACTIF` et `TERMINE` (ACTIF prioritaire) et `repairAcceptedStudentInternships()` répare rétroactivement au chargement de `/etudiant/mon-stage`, `/etudiant/dashboard` et `/etudiant/documents` les dossiers acceptés restés sans stage. |
| **Téléversement Vercel Blob** | `src/app/api/upload/route.ts` | `POST /api/upload` (multipart) : logos, photos, CV et mémoires ≤ 10 Mo, natures `logo-entreprise`, `logo-etablissement`, `photo-etudiant`, `memoire-pdf`… Sans `BLOB_READ_WRITE_TOKEN`, repli élégant en data URL base64 (≤ 4 Mo) — rien ne casse en local. |
| **PDF officiels + QR Code** | `src/lib/pdf.ts`, `src/app/api/pdf/convention/[id]`, `src/app/api/pdf/attestation/[id]`, `src/app/verifier/[code]` | Convention A4 (4 blocs de signatures horodatées) et Attestation avec cachet numérique ; chaque document porte un **QR Code** pointant vers la page publique `/verifier/[verificationCode]` qui atteste l'authenticité du document. |
| **Notifications e-mail (Gmail SMTP)** | `src/lib/mailer.ts` | nodemailer + `GMAIL_USER`/`GMAIL_APP_PASSWORD`, templates HTML aux couleurs de marque. 5 déclencheurs câblés : ① convocation entretien → étudiant, ② convention signée → Chef de Département, ③ visa pédagogique accordé → Direction des Stages, ④ thème/PDF du mémoire soumis → Maître de Mémoire, ⑤ « Bon à Soutenir » → étudiant + Chef. **Le mot de passe d'application est automatiquement nettoyé de ses espaces** (`replace(/\s+/g, "")` — Google l'affiche par groupes de 4 lettres). Sans configuration SMTP, journalisation console propre. |
| **Messagerie tripartite** | `prisma` (modèle `StageMessage`), `src/app/actions/stage-messages.ts`, `src/components/espace-membre/tripartite-chat.tsx` | Fil de discussion par stage réunissant **Étudiant · Tuteur · Maître de Mémoire** (autorisation stricte côté serveur), intégré à `/etudiant/mon-stage`, `/tuteur/*` et `/maitre-memoire/messagerie`. |
| **Offres externes** | `src/lib/external-offers.ts` | Agrégation publique **Remotive + Arbeitnow** (timeouts courts, dégradation silencieuse), badge « Offre externe », score de compatibilité IA identique et candidature sur le site d'origine. |
| **Annuaire public /partenaires** | `src/app/partenaires`, `src/lib/stagetrack-data.ts` | Vitrine ouverte des entreprises partenaires : logo officiel, ville, secteur et nombre d'offres ouvertes — accessible depuis la Navbar. |
| **Pré-inscriptions CSV** | `src/app/etablissement/actions.ts` (`importMatriculesCsv`) | La Direction importe un CSV « matricule, nom, niveau » : seuls ces matricules peuvent revendiquer un compte étudiant (modèle `AllowedMatricule`, statistiques en attente/revendiquées). |
| **PWA** | `public/manifest.json`, `src/app/layout.tsx` | Manifest installable (thème Vert Sapin), raccourcis Offres/Candidatures, métadonnées complètes. |
| **Durcissement sécurité** | `next.config.ts`, `src/proxy.ts`, `src/lib/rate-limit.ts`, `src/lib/sanitize.ts`, `src/app/api/upload/route.ts` | **En-têtes HTTP** sur toutes les routes : `X-Frame-Options: DENY` (clickjacking), `nosniff`, `Referrer-Policy`, `Permissions-Policy`, HSTS 2 ans. **Rate limiting** mémoire par clé : connexion 5 échecs / 15 min (IP + identifiant), inscription 5 / h / IP, IA 20 / min / utilisateur, contact public 3 / 10 min / IP, téléversement 30 / 10 min / utilisateur. **Assainissement des entrées** (`stripDangerousHtml`, `sanitizeText`, `sanitizeEmail`) : neutralisation `<script>`, `onerror=`, `javascript:` avant insertion base / envoi e-mail. **Garde de routes** (`src/proxy.ts`) : JWT vérifié en Edge sur les 6 espaces privés + redirections de migration. **IDOR** : chaque action serveur et route PDF (`convention/[id]`, `attestation/[id]`) revérifie la propriété de la ressource (401/403/404). **Téléversement durci** : liste blanche MIME + extension + **magic bytes** (SVG refusés, exécutables déguisés rejetés), plafonds 5/10 Mo, nom de fichier assaini. **Cookie de session** : `httpOnly`, `SameSite=Lax`, `Secure` en production. |

---

## 8. Scripts npm

| Commande | Action |
|---|---|
| `npm run dev` | Serveur de développement (http://localhost:3000) |
| `npm run build` | Build de production |
| `npm start` | Serveur de production |
| `npm run lint` | ESLint |
| `npm run db:push` | Synchronise le schéma Prisma avec Neon |
| `npm run db:generate` | Régénère le client Prisma |
| `npm run db:seed` | Seed Entreprise (KKiaPay) |
| `npm run db:seed:demo-v2` | **Seed massif v2 (RECOMMANDÉ)** : le double enrichi — ~200 entreprises avec **vrais logos téléchargés**, 8 universités, 156 étudiants avec **photos de profil**, ~280 offres, 220 candidatures, 114 stagiaires complets, soutenance/avenants/incidents/requêtes/transferts/documents/notifications — mot de passe unique `StageTrack@2026!` (idempotent, non destructif) |
| `npm run db:seed:demo-mass` | Ancien seed massif (103 entreprises, 6 universités, 78 étudiants, 108 offres, 57 stagiaires) — conservé, englobé par le v2 |
| `npm run db:backfill-verification-codes` | Complète en une fois les `verificationCode` NULL des Conventions/Attestations historiques (les PDF réparent aussi à la volée) |
| `npm run db:migrate` | Crée une migration (`prisma migrate dev`) |

---

## 9. Structure du projet

```
prisma/schema.prisma             # Schéma PostgreSQL/Neon (17 modèles + enums Role, UniversityMemberRole) — User.profileCompleted
src/lib/db.ts                    # Client Prisma (singleton, robuste aux .env du sandbox)
src/lib/groq.ts                  # Client Groq mutualisé (bascule primaire → repli)
src/lib/groq-fallback.ts         # Replis « mode dégradé » Entreprise
src/lib/groq-etudiant.ts         # Prompts + replis Étudiant
src/lib/groq-etablissement.ts    # Prompts + replis Établissement (fit, cohorte, copilote)
src/lib/etudiant-seed.ts         # Auto-seed Étudiant (IFRI-2026-042)
src/lib/etablissement-seed.ts    # Auto-seed Établissement (INSTI Lokossa)
src/lib/etudiant-data.ts         # Requêtes/alertes Étudiant
src/lib/etudiant-format.ts       # Helpers purs client-safe (compatScore, scoreTone)
src/lib/etablissement-data.ts    # Contexte de session (JWT + prévisualisation) + requêtes des 8 vues
src/lib/password.ts              # crypto.scrypt natif (hash + vérification)
src/lib/jwt.ts                   # JWT jose (HS256) du cookie stagetrack_session
src/lib/session.ts               # getSessionUser() + périmètres de rôle (Étudiant/Entreprise/Université)
src/lib/session-types.ts         # Types partagés de session
src/lib/mailer.ts                # Notifications e-mail Gmail SMTP (5 déclencheurs)
src/lib/pdf.ts                   # Génération PDF pdf-lib (convention / attestation + QR)
src/lib/external-offers.ts       # Agrégation offres Remotive / Arbeitnow
src/proxy.ts                     # Protection des routes (JWT, rôles, onboarding profileCompleted)
src/app/api/{entreprise,etudiant,etablissement}/ai/  # Endpoints IA Groq
src/app/entreprise/              # Espace Admin RH (6 pages + actions.ts)
src/app/etudiant/                # Espace Étudiant (8 pages + actions.ts)
src/app/etablissement/           # Espace Direction des Stages (permissions Admin)
src/app/tuteur/                  # Espace Tuteur / Maître de Stage (COMPANY, non-admin)
src/app/chef-departement/        # Espace Chef de Département (visa pédagogique, encadreurs)
src/app/maitre-memoire/          # Espace Maître de Mémoire (mémoires, Bon à Soutenir)
src/app/partenaires/             # Annuaire public des entreprises partenaires
src/app/verifier/[code]/         # Page publique de vérification QR des PDF officiels
src/app/api/upload/              # Téléversement Vercel Blob (graceful degradation)
src/app/api/pdf/                 # Convention & Attestation — PDF A4 + QR Code
src/app/api/auth/                # login · logout · me · register (scrypt + JWT)
src/components/{entreprise,etudiant,etablissement}/  # Shells + composants client
scripts/seed-entreprise.ts       # Seed complet Entreprise (npm/tsx/bun)
```

**Modèles clés du schéma** : `User` (`profileCompleted`, `passwordHash` scrypt), `UniversityProfile`, `Department` (spécialités `String[]`), `UniversityMember` (`ADMIN_SCHOOL` / `HEAD_OF_DEPARTMENT` / `THESIS_SUPERVISOR`), `StudentProfile` (`universityId`, `departmentId`, `specialty`), `Company`, `TeamMember` (`userId`), `Offer`, `Candidature`, `Intern` (`departmentId`, `thesisSupervisorId`, `thesisTitle`), `InternshipTask`, `PresenceSheet`, `WeeklyJournal`, `Convention` (circuit : `signedStudent` → `signedCompany` → `pedagogicalApproved` → `signedUniversity`, `verificationCode`), `Evaluation`, `Attestation` (`verificationCode`), `StageMessage` (messagerie tripartite), `AllowedMatricule` (pré-inscriptions CSV), `StudentDocument`.

---

## 10. Dépannage

| Problème | Solution |
|---|---|
| `P1001: Can't reach database server` | Vérifiez `DIRECT_URL`/`DATABASE_URL`, et que votre Neon n'est pas suspendu |
| `P1012: Environment variable not found` | Le fichier `.env` est absent ou incomplet (refaire l'étape 2) |
| `Error: the URL must start with postgresql://` | Une ancienne variable `DATABASE_URL` est exportée dans votre terminal → fermez et rouvrez le terminal |
| `P2021: Table does not exist` | Lancez `npx prisma db push` |
| Dashboard Établissement vide | Ouvrez simplement `/etablissement/dashboard` : le seed auto se déclenche au premier chargement |
| L'IA répond « mode dégradé » | Ajoutez `GROQ_API_KEY` dans `.env` puis redémarrez `npm run dev` |
| Port 3000 occupé | `npx kill-port 3000` ou changez le port : `npm run dev -- -p 3001` |
