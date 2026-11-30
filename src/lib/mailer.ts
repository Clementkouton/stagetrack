/**
 * Notifications e-mail StageTrack — Gmail SMTP (nodemailer).
 * ------------------------------------------------------------------
 * Transporteur configuré via `GMAIL_USER` + `GMAIL_APP_PASSWORD` (.env),
 * service "gmail". Chaque envoi est enveloppé dans un try / catch asynchrone
 * NON bloquant : si GMAIL_USER / GMAIL_APP_PASSWORD manque ou en cas d'erreur
 * réseau, l'échec est journalisé proprement sans jamais faire échouer la
 * Server Action appelante.
 *
 * Les 14 déclencheurs branchés dans l'application :
 *   1. Inscription (/api/auth/register)                → sendWelcomeEmail ;
 *   2. Stagiaire pro (createDirectIntern)              → sendDirectInternWelcome ;
 *   3. Création d'un tuteur (addTeamMember)            → sendTeamMemberCredentials ;
 *   4. Chef de Département / Maître de Mémoire         → sendInstitutionalCredentials ;
 *   5. Nouvelle candidature (createApplication)        → sendNewApplicationAlert ;
 *   6. Convocation entretien (scheduleInterview)       → sendInterviewConvocation ;
 *   7. Acceptation + convention (convertCandidature…)  → sendConventionReadyToSign ;
 *   8. Circuit de signature (entreprise → visa →       → sendConventionPendingVisa /
 *      signature finale SIGNED_ALL)                       sendVisaGrantedToAdmin /
 *                                                          sendConventionFullySigned ;
 *   9. Attribution Maître de Mémoire                   → sendThesisSupervisorAssigned ;
 *  10. Thème / mémoire soumis                          → sendThesisSubmittedToSupervisor ;
 *  11. Séance d'encadrement planifiée                  → sendSupervisionSessionInvitation ;
 *  12. « Bon à Soutenir »                              → sendReadyToDefend ;
 *  13. Dépôt final + soutenance + jury                 → sendFinalReportDepositedToChef /
 *                                                          sendDefenseConvocation /
 *                                                          sendJuryInvitationToTutor ;
 *  14. Avenant, incident, relance pédagogique          → sendAmendmentForVisa /
 *                                                          sendInternshipIncidentAlert /
 *                                                          sendSupervisorReminder.
 *
 * Templates HTML responsive aux couleurs StageTrack : Vert Sapin #0B393C,
 * Or Académique #B8A02E, bouton d'action direct vers la page concernée
 * (préfixé par NEXT_PUBLIC_APP_URL).
 */
import { db } from "@/lib/db";

/** Adresse d'expédition affichée. */
const FROM_NAME = "StageTrack";

/**
 * URL publique de l'application : tous les boutons d'action des e-mails
 * pointent vers une adresse ABSOLUE construite à partir de cette base.
 */
export const APP_URL = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") || "https://vercel.app";

/** Transforme un chemin interne (« /etudiant/documents ») en URL absolue cliquable. */
function absoluteUrl(path: string): string {
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  return `${APP_URL}${path.startsWith("/") ? path : `/${path}`}`;
}

/** Couleurs de marque pour les templates HTML. */
const BRAND = "#0B393C";
const GOLD = "#B8A02E";

interface MailPayload {
  to: string;
  subject: string;
  html: string;
  text: string;
}

interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  auth: { user: string; pass: string };
  from: string;
}

/** Transporteur Gmail — null en mode dégradé (console). */
async function getTransport(): Promise<SmtpConfig | null> {
  const user = process.env.GMAIL_USER?.trim();
  // Google affiche les mots de passe d'application par groupes de 4 lettres
  // (« abcd efgh ijkl mnop ») : on retire TOUS les espaces avant l'authentification.
  const pass = process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, "");
  if (!user || !pass) return null;
  return {
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user, pass },
    from: `${FROM_NAME} <${user}>`,
  };
}

/** Envoie l'e-mail (Gmail) ou journalise en console (fallback dev). */
async function sendMail(payload: MailPayload): Promise<boolean> {
  const config = await getTransport();
  if (!config) {
    console.log(
      `\n[GMAIL non configuré — mode dégradé console]\nÀ : ${payload.to}\nObjet : ${payload.subject}\n${payload.text}\n`,
    );
    return false;
  }
  try {
    const nodemailer = await import("nodemailer");
    const transporter = nodemailer.createTransport({
      service: "gmail",
      host: config.host,
      port: config.port,
      secure: config.secure,
      auth: config.auth,
    });
    await transporter.sendMail({
      from: config.from,
      to: payload.to,
      subject: payload.subject,
      text: payload.text,
      html: payload.html,
    });
    return true;
  } catch (error) {
    console.error("[mail] Échec d'envoi :", error instanceof Error ? error.message : error);
    return false;
  }
}

/** Gabarit HTML de marque (en-tête Vert Sapin + accent Or). */
function wrapHtml(title: string, bodyHtml: string): string {
  return `<!doctype html>
<html lang="fr"><body style="margin:0;padding:0;background:#F8FAFC;font-family:Arial,Helvetica,sans-serif;">
  <div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;">
    <div style="background:${BRAND};padding:22px 28px;">
      <span style="display:inline-block;background:#ffffff;border-radius:6px;padding:5px 10px;">
        <strong style="color:${BRAND};letter-spacing:1px;">StageTrack</strong>
      </span>
      <p style="margin:10px 0 0;color:#ffffff;font-size:15px;font-weight:bold;">${title}</p>
    </div>
    <div style="padding:26px 28px;color:#1e293b;font-size:14px;line-height:1.65;">${bodyHtml}</div>
    <div style="border-top:3px solid ${GOLD};padding:14px 28px;background:#f8fafc;">
      <p style="margin:0;font-size:11px;color:#64748b;">
        StageTrack — la plateforme béninoise de gestion des stages.<br />
        Universités, entreprises et étudiants : un circuit unique, vérifiable par QR Code.
      </p>
    </div>
  </div>
</body></html>`;
}

async function send(
  to: string,
  subject: string,
  intro: string,
  lines: string[],
  cta?: { label: string; url: string },
): Promise<boolean> {
  const ctaAbsolute = cta ? { label: cta.label, url: absoluteUrl(cta.url) } : undefined;
  const html = wrapHtml(
    subject,
    `<p style="margin:0 0 14px;">${intro}</p>
     <ul style="margin:0 0 18px;padding-left:18px;">${lines.map((l) => `<li style="margin-bottom:6px;">${l}</li>`).join("")}</ul>
     ${ctaAbsolute ? `<a href="${ctaAbsolute.url}" style="display:inline-block;background:${BRAND};color:#ffffff;padding:10px 18px;border-radius:10px;text-decoration:none;font-weight:bold;font-size:13px;">${ctaAbsolute.label}</a>` : ""}`,
  );
  return sendMail({
    to,
    subject: `StageTrack — ${subject}`,
    text: `${intro}\n\n${lines.map((l) => `• ${l}`).join("\n")}${ctaAbsolute ? `\n\n${ctaAbsolute.label} : ${ctaAbsolute.url}` : ""}`,
    html,
  });
}

/* ========================= 1. CONVOCATION ENTRETIEN ========================= */

export async function sendInterviewConvocation(params: {
  studentEmail: string;
  studentName: string;
  companyName: string;
  offerTitle: string;
  interviewAt: Date;
}): Promise<boolean> {
  const dateFr = new Intl.DateTimeFormat("fr-FR", {
    weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit",
  }).format(params.interviewAt);
  return send(
    params.studentEmail,
    "Convocation à un entretien",
    `Bonjour ${params.studentName}, votre candidature a retenu l'attention de l'entreprise.`,
    [
      `<strong>${params.companyName}</strong> vous convoque à un entretien.`,
      `Poste visé : <strong>${params.offerTitle}</strong>`,
      `Date et heure : <strong>${dateFr}</strong>`,
      "Préparez votre CV et arrivez 10 minutes en avance — bonne chance !",
    ],
  );
}

/* ============ 2. CONVENTION SIGNÉE ENTREPRISE → CHEF DÉPARTEMENT ============ */

export async function sendConventionPendingVisa(params: {
  chefEmail: string;
  chefName: string;
  studentName: string;
  companyName: string;
  reference: string;
}): Promise<boolean> {
  return send(
    params.chefEmail,
    "Convention à viser pédagogiquement",
    `Bonjour ${params.chefName}, une convention vient d'être signée par l'entreprise et attend votre visa pédagogique.`,
    [
      `Étudiant : <strong>${params.studentName}</strong>`,
      `Entreprise d'accueil : <strong>${params.companyName}</strong>`,
      `Référence : <strong>${params.reference}</strong>`,
    ],
    { label: "Ouvrir Conventions & Visas", url: "/chef-departement/conventions" },
  );
}

/* ============== 3. VISA PÉDAGOGIQUE ACCORDÉ → ADMIN UNIVERSITÉ ============== */

export async function sendVisaGrantedToAdmin(params: {
  adminEmail: string;
  studentName: string;
  reference: string;
  chefName: string;
}): Promise<boolean> {
  return send(
    params.adminEmail,
    "Visa pédagogique accordé — signature finale attendue",
    `Le visa pédagogique d'une convention vient d'être accordé par le Chef de Département.`,
    [
      `Étudiant : <strong>${params.studentName}</strong>`,
      `Référence : <strong>${params.reference}</strong>`,
      `Visa apposé par : <strong>${params.chefName}</strong>`,
      "Il ne reste que la signature administrative finale (Direction des Stages).",
    ],
    { label: "Ouvrir les conventions", url: "/etablissement/conventions" },
  );
}

/* ========= 4. THÈME / MÉMOIRE SOUMIS → MAÎTRE DE MÉMOIRE ========= */

export async function sendThesisSubmittedToSupervisor(params: {
  supervisorEmail: string;
  supervisorName: string;
  studentName: string;
  thesisTitle: string;
  hasFile: boolean;
}): Promise<boolean> {
  return send(
    params.supervisorEmail,
    "Nouveau mémoire à examiner",
    `Bonjour ${params.supervisorName}, votre mémorant vient de soumettre son travail.`,
    [
      `Étudiant : <strong>${params.studentName}</strong>`,
      `Thème : <strong>${params.thesisTitle}</strong>`,
      params.hasFile
        ? "Une nouvelle version PDF du mémoire est déposée et téléchargeable."
        : "Le thème / la problématique a été soumis — aucun fichier PDF joint.",
    ],
    { label: "Examiner dans Mes Mémorants", url: "/maitre-memoire/memorants" },
  );
}

/* ============ 5. BON À SOUTENIR DÉLIVRÉ → ÉTUDIANT & CHEF ============ */

export async function sendReadyToDefend(params: {
  studentEmail: string;
  studentName: string;
  chefEmail: string | null;
  thesisTitle: string;
  supervisorName: string;
}): Promise<boolean> {
  const title = "« Bon à Soutenir » délivré";
  const intro = `Félicitations ! Votre Maître de Mémoire vous autorise officiellement à soutenir votre mémoire.`;
  const lines = [
    `Mémoire : <strong>${params.thesisTitle}</strong>`,
    `Délivré par : <strong>${params.supervisorName}</strong>`,
    "Présentez-vous à votre Chef de Département pour organiser la soutenance avec le jury.",
  ];
  const okStudent = await send(params.studentEmail, title, intro, lines);
  if (params.chefEmail) {
    await send(
      params.chefEmail,
      "Bon à Soutenir délivré par un Maître de Mémoire",
      `Le Maître de Mémoire ${params.supervisorName} a délivré le « Bon à Soutenir » d'un mémorant.`,
      [
        `Étudiant : <strong>${params.studentName}</strong>`,
        `Mémoire : <strong>${params.thesisTitle}</strong>`,
        "Le dossier peut être programmé en soutenance (PV Jury disponible).",
      ],
      { label: "Ouvrir Évaluations & Jury", url: "/chef-departement/evaluations" },
    );
  }
  return okStudent;
}

/* ============ 6. DÉPÔT FINAL → CHEF DE DÉPARTEMENT ============ */

export async function sendFinalReportDepositedToChef(params: {
  chefEmail: string;
  chefName: string;
  studentName: string;
  thesisTitle: string;
  companyName: string;
  departmentCode: string;
}): Promise<boolean> {
  return send(
    params.chefEmail,
    "Dépôt officiel du mémoire final",
    `Bonjour ${params.chefName}, un étudiant de votre filière vient de déposer officiellement son rapport / mémoire final.`,
    [
      `Étudiant : <strong>${params.studentName}</strong>`,
      `Mémoire : <strong>${params.thesisTitle}</strong>`,
      `Stage effectué chez : <strong>${params.companyName}</strong>`,
      `Département : <strong>${params.departmentCode}</strong>`,
      "Contrôlez la recevabilité du dossier (note entreprise + « Bon à Soutenir ») puis programmez la soutenance.",
    ],
    { label: "Ouvrir Soutenances & Requêtes", url: "/chef-departement/soutenances" },
  );
}

/* ============ 7. CONVOCATION À LA SOUTENANCE → ÉTUDIANT & RAPPORTEUR ============ */

export async function sendDefenseConvocation(params: {
  recipientEmail: string;
  recipientName: string;
  recipientIsStudent: boolean;
  studentName: string;
  thesisTitle: string;
  defenseDate: Date;
  room: string;
  juryPresident: string;
  juryExaminer: string;
  supervisorName: string;
}): Promise<boolean> {
  const dateFr = new Intl.DateTimeFormat("fr-FR", {
    weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit",
  }).format(params.defenseDate);
  const intro = params.recipientIsStudent
    ? `Bonjour ${params.recipientName}, votre soutenance de mémoire est officiellement programmée.`
    : `Bonjour ${params.recipientName}, une soutenance est programmée pour votre mémorant — vous êtes Rapporteur du jury.`;
  return send(
    params.recipientEmail,
    "Convocation officielle à la soutenance",
    intro,
    [
      `Étudiant : <strong>${params.studentName}</strong>`,
      `Mémoire : <strong>${params.thesisTitle}</strong>`,
      `Date & heure : <strong>${dateFr}</strong>`,
      `Salle : <strong>${params.room}</strong>`,
      `Président du jury : <strong>${params.juryPresident}</strong>`,
      `Rapporteur (Maître de Mémoire) : <strong>${params.supervisorName}</strong>`,
      `Examinateur : <strong>${params.juryExaminer}</strong>`,
    ],
  );
}

/* ============ 8. NOTE FINALE PUBLIÉE → ÉTUDIANT ============ */

export async function sendDefenseGradePublished(params: {
  studentEmail: string;
  studentName: string;
  thesisTitle: string;
  grade: number;
  mention: string;
}): Promise<boolean> {
  return send(
    params.studentEmail,
    "Note finale de soutenance publiée",
    `Félicitations ${params.studentName} ! Le jury a publié la note finale de votre mémoire.`,
    [
      `Mémoire : <strong>${params.thesisTitle}</strong>`,
      `Note finale : <strong>${params.grade.toFixed(2)} / 20</strong>`,
      `Mention : <strong>${params.mention}</strong>`,
      "Votre PV de Jury est disponible auprès du secrétariat de votre département.",
    ],
  );
}

/* ============ 9. RÉPONSE À UNE REQUÊTE OFFICIELLE → ÉTUDIANT ============ */

export async function sendDepartmentRequestReply(params: {
  studentEmail: string;
  studentName: string;
  subject: string;
  approved: boolean;
  reply: string;
}): Promise<boolean> {
  return send(
    params.studentEmail,
    "Réponse officielle à votre requête",
    `Bonjour ${params.studentName}, votre Chef de Département a traité votre requête officielle.`,
    [
      `Objet : <strong>${params.subject}</strong>`,
      `Décision : <strong>${params.approved ? "APPROUVÉE" : "REJETÉE"}</strong>`,
      `Réponse écrite : <strong>${params.reply}</strong>`,
    ],
  );
}

/* ============ 10. SÉANCE D'ENCADREMENT → ÉTUDIANT ============ */

export async function sendSupervisionSessionInvitation(params: {
  studentEmail: string;
  studentName: string;
  supervisorName: string;
  scheduledAt: Date;
  mode: string;
  locationOrUrl: string;
  agenda: string;
}): Promise<boolean> {
  const dateFr = new Intl.DateTimeFormat("fr-FR", {
    weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit",
  }).format(params.scheduledAt);
  const lieu = params.mode === "VISIO" ? `Lien visio : <strong>${params.locationOrUrl}</strong>` : `Lieu : <strong>${params.locationOrUrl}</strong>`;
  return send(
    params.studentEmail,
    "Convocation à une séance d'encadrement",
    `Bonjour ${params.studentName}, votre Maître de Mémoire vous convie à une séance d'encadrement (espace privé & confidentiel).`,
    [
      `Encadreur : <strong>${params.supervisorName}</strong>`,
      `Date & heure : <strong>${dateFr}</strong>`,
      `Format : <strong>${params.mode === "VISIO" ? "Visioconférence" : "Présentiel"}</strong>`,
      lieu,
      `Ordre du jour : <strong>${params.agenda}</strong>`,
    ],
  );
}

/* ============ 11. RELANCE THÈME NON VALIDÉ (CHEF → MAÎTRE DE MÉMOIRE) ============ */

export async function sendSupervisorReminder(params: {
  supervisorEmail: string;
  supervisorName: string;
  studentName: string;
  thesisTitle: string;
  daysSinceAssignment: number;
  chefName: string;
}): Promise<boolean> {
  return send(
    params.supervisorEmail,
    `Rappel — thème de mémoire non encore validé (${params.daysSinceAssignment} jours)`,
    `Bonjour ${params.supervisorName}, un de vos mémorants est assigné depuis ${params.daysSinceAssignment} jours sans thème validé.`,
    [
      `Étudiant concerné : <strong>${params.studentName}</strong>`,
      `Thème proposé : <strong>${params.thesisTitle || "(non renseigné)"}</strong>`,
      `Relance envoyée par : <strong>${params.chefName}</strong> (Chef de Département)`,
      "Merci de valider le thème ou de demander des corrections afin de garder le circuit de soutenance sur les rails.",
    ],
    { label: "Ouvrir Mes Mémorants", url: "/maitre-memoire/memorants" },
  );
}

/* ============ 12. INCIDENT SIGNALÉ PAR L'ENTREPRISE → UNIVERSITÉ ============ */

export async function sendInternshipIncidentAlert(params: {
  recipientEmail: string;
  recipientName: string;
  companyName: string;
  reportedByName: string;
  studentName: string;
  severity: "MEDIUM" | "HIGH";
  description: string;
}): Promise<boolean> {
  const severityLabel = params.severity === "HIGH" ? "ÉLEVÉE" : "MOYENNE";
  return send(
    params.recipientEmail,
    `Incident de stage signalé — gravité ${severityLabel}`,
    `Bonjour ${params.recipientName}, l'entreprise <strong>${params.companyName}</strong> signale un incident sur un stage en cours.`,
    [
      `Étudiant concerné : <strong>${params.studentName}</strong>`,
      `Signalé par : <strong>${params.reportedByName}</strong> (${params.companyName})`,
      `Gravité : <strong>${severityLabel}</strong>`,
      `Description : <strong>${params.description}</strong>`,
      "Une médiation de l'établissement est attendue (rencontre tripartite, réorientation ou mesures disciplinaires).",
    ],
  );
}

/* ============ 13. INVITATION OFFICIELLE DU MAÎTRE DE STAGE AU JURY ============ */

export async function sendJuryInvitationToTutor(params: {
  tutorEmail: string;
  tutorName: string;
  studentName: string;
  thesisTitle: string;
  defenseDate: Date;
  room: string;
  supervisorName: string;
}): Promise<boolean> {
  const dateFr = new Intl.DateTimeFormat("fr-FR", {
    weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit",
  }).format(params.defenseDate);
  return send(
    params.tutorEmail,
    "Invitation officielle au jury de soutenance",
    `Bonjour ${params.tutorName}, en qualité de Maître de Stage, vous êtes officiellement invité au jury de soutenance de votre stagiaire.`,
    [
      `Étudiant : <strong>${params.studentName}</strong>`,
      `Mémoire : <strong>${params.thesisTitle}</strong>`,
      `Date & heure : <strong>${dateFr}</strong>`,
      `Salle / lien : <strong>${params.room}</strong>`,
      `Rapporteur du jury : <strong>${params.supervisorName}</strong> (Maître de Mémoire)`,
      "Votre regard opérationnel sur le travail en entreprise complète l'évaluation académique.",
    ],
  );
}

/* ============ 14. AVENANT PROPOSÉ → CHEF DE DÉPARTEMENT (VISA) ============ */

export async function sendAmendmentForVisa(params: {
  chefEmail: string;
  chefName: string;
  companyName: string;
  studentName: string;
  typeLabel: string;
  details: string;
}): Promise<boolean> {
  return send(
    params.chefEmail,
    "Avenant de stage en attente de votre visa",
    `Bonjour ${params.chefName}, l'entreprise <strong>${params.companyName}</strong> propose un avenant pour le stage d'un étudiant de votre filière.`,
    [
      `Étudiant : <strong>${params.studentName}</strong>`,
      `Type d'avenant : <strong>${params.typeLabel}</strong>`,
      `Détails : <strong>${params.details}</strong>`,
      "Accordez le visa du département (ou rejetez l'avenant) avant la signature administrative finale.",
    ],
  );
}

/* ===== 15. AVENANT VISÉ PAR LE CHEF → DIRECTION DES STAGES (SIGNATURE) ===== */

export async function sendAmendmentForSignature(params: {
  adminEmail: string;
  adminName: string;
  studentName: string;
  companyName: string;
  typeLabel: string;
  chefName: string;
}): Promise<boolean> {
  return send(
    params.adminEmail,
    "Avenant visé par le département — signature finale attendue",
    `Bonjour ${params.adminName}, un avenant de stage vient d'être visé par le Chef de Département et attend la signature de la Direction des Stages.`,
    [
      `Étudiant : <strong>${params.studentName}</strong>`,
      `Entreprise : <strong>${params.companyName}</strong>`,
      `Type d'avenant : <strong>${params.typeLabel}</strong>`,
      `Visa apposé par : <strong>${params.chefName}</strong>`,
    ],
  );
}

/* ============ 16. AVENANT SIGNÉ PAR L'UNIVERSITÉ → ENTREPRISE ============ */

export async function sendAmendmentSigned(params: {
  companyEmail: string;
  studentName: string;
  typeLabel: string;
}): Promise<boolean> {
  return send(
    params.companyEmail,
    "Avenant de stage signé — avenant actif",
    `L'avenant de stage que vous avez proposé est désormais signé par l'université et pleinement actif.`,
    [
      `Étudiant : <strong>${params.studentName}</strong>`,
      `Type d'avenant : <strong>${params.typeLabel}</strong>`,
      "Le circuit complet (Visa département + Signature Direction des Stages) est achevé.",
    ],
  );
}

/* ============ 17. TRANSFERT INTER-DÉPARTEMENTS DÉCIDÉ ============ */

export async function sendTransferDecision(params: {
  studentEmail: string;
  studentName: string;
  approved: boolean;
  fromCode: string;
  toCode: string;
}): Promise<boolean> {
  return send(
    params.studentEmail,
    "Décision sur votre transfert de département",
    `Bonjour ${params.studentName}, la Direction des Stages a statué sur votre demande de transfert de département.`,
    [
      `Département d'origine : <strong>${params.fromCode}</strong>`,
      `Département demandé : <strong>${params.toCode}</strong>`,
      `Décision : <strong>${params.approved ? "TRANSFERT APPROUVÉ" : "TRANSFERT REFUSÉ"}</strong>`,
      params.approved
        ? "Votre dossier pédagogique est réassigné au nouveau département — présentez-vous au secrétariat."
        : "Contactez votre Chef de Département actuel pour un accompagnement pédagogique adapté.",
    ],
  );
}

/* ============ 18. VISA INSTITUTIONNEL DU PV ACCORDÉ → CHEF ============ */

export async function sendPvVisaConfirmed(params: {
  chefEmail: string;
  chefName: string;
  studentName: string;
  grade: number;
  mention: string;
}): Promise<boolean> {
  return send(
    params.chefEmail,
    "Visa institutionnel du PV de Jury accordé",
    `Bonjour ${params.chefName}, la Direction des Stages a apposé le visa institutionnel final sur un PV de jury de votre filière.`,
    [
      `Étudiant : <strong>${params.studentName}</strong>`,
      `Note finale : <strong>${params.grade.toFixed(2)} / 20</strong>`,
      `Mention : <strong>${params.mention}</strong>`,
      "Le PV est désormais juridiquement définitif (procès-verbal institutionnalisé).",
    ],
  );
}

/* ========= 19. BIENVENUE STAGIAIRE PROFESSIONNEL (HORS UNIVERSITÉ) ========= */

/**
 * E-mail de bienvenue d'un stagiaire recruté directement par une entreprise
 * (stage professionnel / perfectionnement / hors cursus universitaire) :
 * contient ses identifiants de première connexion (Référence stagiaire /
 * Email + mot de passe temporaire) et le lien vers la page de connexion.
 */
export async function sendDirectInternWelcome(params: {
  internEmail: string;
  internName: string;
  companyName: string;
  position: string;
  reference: string;
  tempPassword: string;
  startDate: Date;
  endDate: Date;
}): Promise<boolean> {
  const fmt = (d: Date) =>
    new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "long", year: "numeric" }).format(d);
  return send(
    params.internEmail,
    "Bienvenue dans votre Espace Stagiaire Entreprise",
    `Bonjour ${params.internName}, <strong>${params.companyName}</strong> vient de créer votre stage professionnel sur StageTrack.`,
    [
      `Poste : <strong>${params.position}</strong>`,
      `Période : <strong>${fmt(params.startDate)} → ${fmt(params.endDate)}</strong>`,
      `Votre identifiant (Référence stagiaire) : <strong>${params.reference}</strong>`,
      `Email de connexion : <strong>${params.internEmail}</strong>`,
      `Mot de passe temporaire : <strong>${params.tempPassword}</strong>`,
      "Connectez-vous via l'espace Étudiant, puis changez votre mot de passe depuis « Mon profil ».",
      "Votre convention bipartite (Entreprise ↔ Stagiaire) vous attend pour signature dans « Documents & Convention ».",
    ],
    { label: "Accéder à mon espace", url: "/auth?role=etudiant" },
  );
}

/**
 * Résout l'email du Chef de Département d'un stage (via le département de
 * l'étudiant) — utilitaire pour les déclencheurs 2 et 5.
 */
export async function getChefEmailForIntern(internId: string): Promise<{ email: string; name: string } | null> {
  try {
    const intern = await db.intern.findUnique({
      where: { id: internId },
      select: {
        departmentId: true,
        universityId: true,
        student: { select: { user: { select: { email: true, fullName: true } } } },
      },
    });
    if (!intern || !intern.universityId) return null;
    const chef = await db.universityMember.findFirst({
      where: {
        role: "HEAD_OF_DEPARTMENT",
        universityId: intern.universityId,
        ...(intern.departmentId ? { departmentId: intern.departmentId } : {}),
      },
      include: { user: { select: { email: true, fullName: true } } },
      orderBy: { createdAt: "asc" },
    });
    if (chef) return { email: chef.user.email, name: chef.user.fullName };
    // Repli : l'admin de l'université (Direction des Stages).
    const admin = await db.universityMember.findFirst({
      where: { role: "ADMIN_SCHOOL", universityId: intern.universityId },
      include: { user: { select: { email: true, fullName: true } } },
    });
    return admin ? { email: admin.user.email, name: admin.user.fullName } : null;
  } catch {
    return null;
  }
}

/* ================= 20. BIENVENUE À L'INSCRIPTION (/api/auth/register) ================= */

/**
 * Déclencheur 1 — E-mail de bienvenue à la création du compte :
 *  - Étudiant      : rappel du numéro matricule (identifiant de connexion) ;
 *  - Entreprise    : rappel de l'email de connexion et du nom de la structure ;
 *  - Université    : rappel du sigle et de l'email institutionnel.
 * Le mot de passe n'est JAMAIS inclus (choisi par l'utilisateur à l'inscription).
 */
export async function sendWelcomeEmail(params: {
  to: string;
  fullName: string;
  space: "etudiant" | "entreprise" | "universite";
  matricule?: string;
  structureName?: string;
}): Promise<boolean> {
  const spaceLine =
    params.space === "etudiant"
      ? `Votre numéro matricule (identifiant de connexion) : <strong>${params.matricule ?? "—"}</strong>`
      : params.space === "entreprise"
        ? `Votre espace recruteur : <strong>${params.structureName ?? "—"}</strong>`
        : `Votre espace établissement : <strong>${params.structureName ?? "—"}</strong>`;
  const identifiant =
    params.space === "etudiant"
      ? "matricule ou email"
      : "email";
  return send(
    params.to,
    "Bienvenue sur StageTrack",
    `Bonjour ${params.fullName}, votre compte StageTrack est créé. Bienvenue dans l'écosystème qui digitalise les stages au Bénin !`,
    [
      spaceLine,
      `Connectez-vous avec votre ${identifiant} et le mot de passe que vous avez choisi.`,
      "Complétez votre profil dès la première connexion pour débloquer votre espace.",
    ],
    { label: "Accéder à mon espace", url: "/auth" },
  );
}

/* ============ 21. IDENTIFIANTS D'UN TUTEUR ENTREPRISE (addTeamMember) ============ */

/**
 * Déclencheur 3 — Création d'un compte Tuteur / Maître de Stage par l'Admin RH :
 * envoie les identifiants d'accès (email + mot de passe temporaire).
 */
export async function sendTeamMemberCredentials(params: {
  to: string;
  memberName: string;
  companyName: string;
  roleLabel: string;
  tempPassword: string;
}): Promise<boolean> {
  return send(
    params.to,
    "Vos identifiants d'accès Tuteur",
    `Bonjour ${params.memberName}, <strong>${params.companyName}</strong> vient de créer votre compte ${params.roleLabel} sur StageTrack.`,
    [
      `Email de connexion : <strong>${params.to}</strong>`,
      `Mot de passe temporaire : <strong>${params.tempPassword}</strong>`,
      "Changez ce mot de passe dès votre première connexion (Mes paramètres).",
    ],
    { label: "Me connecter maintenant", url: "/auth?role=entreprise" },
  );
}

/* ==== 22. IDENTIFIANTS INSTITUTIONNELS (Chef de Département / Maître de Mémoire) ==== */

/**
 * Déclencheur 4 — Création d'un compte académique par la Direction des Stages
 * ou le Chef de Département : identifiants institutionnels + mot de passe
 * temporaire (createDepartmentWithHead, replaceDepartmentHead,
 * createSupervisorAccount).
 */
export async function sendInstitutionalCredentials(params: {
  to: string;
  memberName: string;
  roleLabel: string; // « Chef de Département » | « Maître de Mémoire »
  universityName: string;
  departmentCode?: string | null;
  tempPassword: string;
}): Promise<boolean> {
  return send(
    params.to,
    `Vos identifiants ${params.roleLabel}`,
    `Bonjour ${params.memberName}, un compte ${params.roleLabel} vient d'être créé pour vous sur StageTrack (${params.universityName}).`,
    [
      params.departmentCode ? `Département : <strong>${params.departmentCode}</strong>` : "",
      `Email de connexion : <strong>${params.to}</strong>`,
      `Mot de passe temporaire : <strong>${params.tempPassword}</strong>`,
      "Changez ce mot de passe dès votre première connexion (Mon profil).",
    ].filter(Boolean),
    { label: "Me connecter maintenant", url: "/auth?role=university" },
  );
}

/* =============== 23. NOUVELLE CANDIDATURE (→ Admin RH de l'entreprise) =============== */

/**
 * Déclencheur 5 — Un étudiant postule à une offre : notification immédiate de
 * l'Admin RH (pipeline de recrutement) avec le score de compatibilité IA.
 */
export async function sendNewApplicationAlert(params: {
  rhEmail: string;
  rhName: string;
  studentName: string;
  matricule: string;
  university: string;
  offerTitle: string;
  companyName: string;
}): Promise<boolean> {
  return send(
    params.rhEmail,
    "Nouvelle candidature reçue",
    `Bonjour ${params.rhName}, un étudiant vient de postuler sur StageTrack.`,
    [
      `Candidat : <strong>${params.studentName}</strong> (${params.matricule})`,
      `Établissement : <strong>${params.university}</strong>`,
      `Offre visée : <strong>${params.offerTitle}</strong>`,
      "Ouvrez votre pipeline de candidatures pour pré-sélectionner, convoquer ou analyser ce profil.",
    ],
    { label: "Ouvrir mes candidatures", url: "/entreprise/candidatures" },
  );
}

/* ====== 24. CONVENTION GÉNÉRÉE APRÈS ACCEPTATION (→ Étudiant, à signer) ====== */

/**
 * Déclencheur 7 — La candidature est acceptée et convertie en stage : la
 * convention de stage est générée, l'étudiant est invité à la signer
 * électroniquement (étape 1 du circuit des signatures).
 */
export async function sendConventionReadyToSign(params: {
  studentEmail: string;
  studentName: string;
  companyName: string;
  position: string;
  reference: string;
}): Promise<boolean> {
  return send(
    params.studentEmail,
    "Félicitations — votre convention de stage attend votre signature",
    `Bonjour ${params.studentName}, votre stage chez <strong>${params.companyName}</strong> est accepté !`,
    [
      `Poste : <strong>${params.position}</strong>`,
      `Référence de la convention : <strong>${params.reference}</strong>`,
      "Signez électroniquement votre convention dans « Documents & Convention » : c'est la première étape du circuit officiel des signatures.",
      "Une fois signée par toutes les parties, vous pourrez télécharger le PDF officiel avec QR Code de vérification.",
    ],
    { label: "Signer ma convention", url: "/etudiant/documents" },
  );
}

/* ===== 25. CONVENTION SIGNÉE PAR TOUTES LES PARTIES (→ Étudiant & Entreprise) ===== */

/**
 * Déclencheur 8 (fin du circuit) — Toutes les signatures sont apposées
 * (Étudiant → Entreprise → Visa pédagogique → Signature Direction) : la
 * convention est pleinement valable, PDF officiel téléchargeable.
 */
export async function sendConventionFullySigned(params: {
  recipientEmail: string;
  recipientName: string;
  studentName: string;
  companyName: string;
  universityName: string;
  reference: string;
  recipientIsStudent: boolean;
}): Promise<boolean> {
  return send(
    params.recipientEmail,
    "Convention de stage signée par toutes les parties",
    `Bonjour ${params.recipientName}, la convention de stage <strong>${params.reference}</strong> est désormais signée par toutes les parties.`,
    [
      `Étudiant : <strong>${params.studentName}</strong>`,
      `Entreprise d'accueil : <strong>${params.companyName}</strong>`,
      `Établissement : <strong>${params.universityName}</strong>`,
      "Le PDF officiel (circuit des 4 signatures horodatées + QR Code de vérification) est disponible dans votre espace.",
      params.recipientIsStudent
        ? "Bon début de stage — suivez vos missions chaque semaine avec votre tuteur !"
        : "Le stage est officiellement activé : suivez votre stagiaire depuis votre tableau de bord.",
    ],
    {
      label: params.recipientIsStudent ? "Télécharger ma convention" : "Ouvrir mes stagiaires",
      url: params.recipientIsStudent ? "/etudiant/documents" : "/entreprise/documents",
    },
  );
}

/* ==== 26. ATTRIBUTION D'UN MAÎTRE DE MÉMOIRE (→ Étudiant & Maître de Mémoire) ==== */

/**
 * Déclencheur 9 — Notification croisée à l'attribution de l'encadreur
 * académique : l'étudiant connaît son Maître de Mémoire, celui-ci découvre
 * son nouveau mémorant et le thème en cours.
 */
export async function sendThesisSupervisorAssigned(params: {
  supervisorEmail: string;
  supervisorName: string;
  studentEmail: string;
  studentName: string;
  thesisTitle: string;
  companyName: string;
  chefName: string;
}): Promise<boolean> {
  const okSupervisor = await send(
    params.supervisorEmail,
    "Un nouveau mémorant vous est assigné",
    `Bonjour ${params.supervisorName}, un étudiant de votre établissement vient de vous être assigné comme Maître de Mémoire.`,
    [
      `Mémorant : <strong>${params.studentName}</strong>`,
      `Thème du mémoire : <strong>${params.thesisTitle || "(à soumettre par l'étudiant)"}</strong>`,
      `Stage en cours chez : <strong>${params.companyName}</strong>`,
      "Retrouvez ce mémorant dans « Mes Mémorants » : validation du thème, versions PDF, séances d'encadrement et « Bon à Soutenir ».",
    ],
    { label: "Ouvrir Mes Mémorants", url: "/maitre-memoire/memorants" },
  );
  await send(
    params.studentEmail,
    "Votre Maître de Mémoire est désigné",
    `Bonjour ${params.studentName}, votre encadreur académique vient d'être désigné par votre établissement.`,
    [
      `Maître de Mémoire : <strong>${params.supervisorName}</strong>`,
      `Assignation effectuée par : <strong>${params.chefName}</strong>`,
      "Soumettez votre thème et votre problématique depuis « Mon mémoire » pour lancer l'encadrement.",
    ],
    { label: "Soumettre mon thème", url: "/etudiant/mon-stage" },
  );
  return okSupervisor;
}

/**
 * Message du formulaire de contact public (/contact) : route le message
 * vers la boîte support (GMAIL_USER) avec l'expéditeur en Reply-To.
 * Retourne true si l'e-mail a réellement été envoyé via Gmail SMTP.
 */
export async function sendContactMessage(params: {
  fullName: string;
  email: string;
  profile: string; // ÉTUDIANT | ENTREPRISE | UNIVERSITE | AUTRE
  subject: string;
  message: string;
}): Promise<boolean> {
  const supportAddress = process.env.GMAIL_USER || process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "stagetrack.insti@gmail.com";
  return sendMail({
    to: supportAddress,
    subject: `Contact — ${params.subject}`,
    text: `Nouveau message via le formulaire de contact.\n\nExpéditeur : ${params.fullName} <${params.email}>\nProfil : ${params.profile}\nSujet : ${params.subject}\n\n${params.message}\n\n(Répondre directement à ${params.email})`,
    html: wrapHtml(
      "Nouveau message — Formulaire de contact",
      `<p style="margin:0 0 14px;">Un visiteur a utilisé le formulaire de contact public.</p>
       <ul style="margin:0 0 18px;padding-left:18px;">
         <li style="margin-bottom:6px;">Nom : <strong>${params.fullName}</strong></li>
         <li style="margin-bottom:6px;">E-mail : <strong>${params.email}</strong></li>
         <li style="margin-bottom:6px;">Profil : <strong>${params.profile}</strong></li>
         <li style="margin-bottom:6px;">Sujet : <strong>${params.subject}</strong></li>
       </ul>
       <div style="background:#F1F5F9;border-left:3px solid ${GOLD};padding:12px 16px;border-radius:8px;white-space:pre-line;">${params.message}</div>
       <p style="margin:16px 0 0;color:#64748B;font-size:12px;">Répondre directement à <a href="mailto:${params.email}" style="color:${BRAND};font-weight:bold;">${params.email}</a></p>`,
    ),
  });
}
