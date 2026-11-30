"use server";

/**
 * Server Actions Prisma du Dashboard Étudiant StageTrack.
 * -------------------------------------------------------
 * Toutes les actions sont typées strictement (zéro `any`), vérifient
 * l'appartenance des ressources au profil étudiant courant et revalident
 * les pages concernées (côté étudiant ET côté entreprise/établissement).
 */
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getSessionUser, refreshSessionAfterProfileUpdate } from "@/lib/session";
import { getSessionDemoStudent } from "@/lib/etudiant-seed";
import { computeOfferPriority } from "@/lib/etudiant-data";
import { hashPassword, verifyPassword } from "@/lib/password";
import { stripDangerousHtml } from "@/lib/sanitize";
import {
  createNotification,
  getChefUserIdsForDepartmentId,
  getChefUserIdsForIntern,
  getCompanyAdminUserIds,
  getInternPartyUserIds,
  getSchoolAdminUserIds,
  notifyManyUsers,
} from "@/lib/notifications";
import {
  sendFinalReportDepositedToChef,
  getChefEmailForIntern,
  sendThesisSubmittedToSupervisor,
} from "@/lib/mailer";

export interface ActionResult<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}

const STUDENT_PATHS = [
  "/etudiant",
  "/etudiant/dashboard",
  "/etudiant/offres",
  "/etudiant/candidatures",
  "/etudiant/studio-ia",
  "/etudiant/mon-stage",
  "/etudiant/documents",
  "/etudiant/historique",
  "/etudiant/profil",
];

const BACK_OFFICE_PATHS = [
  "/entreprise/suivi",
  "/entreprise/stagiaires",
  "/entreprise/documents",
  "/entreprise/candidatures",
  "/entreprise/evaluations",
];

function revalidateStudent(): void {
  for (const path of STUDENT_PATHS) revalidatePath(path);
}

function revalidateBackOffice(): void {
  for (const path of BACK_OFFICE_PATHS) revalidatePath(path);
}

/* ========================= CANDIDATURES (ATS) ========================= */

export interface ApplicationInput {
  offerId: string;
  coverLetter: string;
}

export async function createApplication(input: ApplicationInput): Promise<ActionResult> {
  const coverLetter = input.coverLetter.trim();
  if (coverLetter.length < 30) {
    return { ok: false, error: "La lettre de motivation doit contenir au moins 30 caractères (ou utilisez la génération IA)." };
  }
  // Assainissement : suppression des fragments HTML dangereux (<script>, onerror=…) avant insertion.
  const safeCoverLetter = stripDangerousHtml(coverLetter).slice(0, 4000);
  try {
    const student = await getSessionDemoStudent();
    const offer = await db.offer.findUnique({
      where: { id: input.offerId },
      include: {
        company: true,
        exclusiveUniversity: { select: { acronym: true, name: true } },
      },
    });
    if (!offer) return { ok: false, error: "Offre introuvable ou retirée de la publication." };
    if (offer.status !== "PUBLIEE") return { ok: false, error: "Cette offre n'est plus ouverte aux candidatures." };

    // Exclusivité entreprise-université (Axe 2) : contrôle serveur systématique,
    // même si le bouton est désactivé côté client.
    const priority = computeOfferPriority(offer, student.universityId);
    if (priority.isLocked) {
      const beneficiary = priority.acronym ?? "une autre université";
      return {
        ok: false,
        error: priority.untilLabel
          ? `Cette offre est réservée en priorité aux étudiants de ${beneficiary} jusqu'au ${priority.untilLabel}.`
          : `Cette offre est réservée en priorité aux étudiants de ${beneficiary}.`,
      };
    }

    const duplicate = await db.candidature.findFirst({
      where: { offerId: offer.id, studentId: student.id },
      select: { id: true },
    });
    if (duplicate) return { ok: false, error: "Vous avez déjà postulé à cette offre : suivez son avancement dans « Mes candidatures »." };

    await db.candidature.create({
      data: {
        companyId: offer.companyId,
        offerId: offer.id,
        studentId: student.id,
        studentName: student.fullName,
        matricule: student.matricule,
        university: student.universityName,
        email: student.email,
        phone: student.phone,
        cvSummary: `Étudiant ${student.universityName} — ${student.fieldOfStudy} (${student.level}). Compétences : ${student.skills.join(", ")}.`,
        coverLetter: safeCoverLetter,
        status: "NOUVELLE",
      },
    });

    // Déclencheur 5 : notification de l'Admin RH de l'entreprise (non bloquant).
    const rh = await db.teamMember.findFirst({
      where: { companyId: offer.companyId, role: "ADMIN_RH", active: true },
      include: { user: { select: { email: true, fullName: true } } },
      orderBy: { createdAt: "asc" },
    });
    const rhEmail = rh?.user?.email ?? rh?.email ?? null;
    if (rhEmail) {
      const { sendNewApplicationAlert } = await import("@/lib/mailer");
      void sendNewApplicationAlert({
        rhEmail,
        rhName: rh?.user?.fullName ?? rh?.name ?? "Responsable RH",
        studentName: student.fullName,
        matricule: student.matricule,
        university: student.universityName,
        offerTitle: offer.title,
        companyName: offer.company.name,
      }).catch(() => undefined);
    }
    // Notification interne : nouvelle candidature pour l'Admin RH (non bloquante).
    await notifyManyUsers(await getCompanyAdminUserIds(offer.companyId), {
      type: "CANDIDATURE",
      title: "Nouvelle candidature reçue",
      message: `${student.fullName} (${student.matricule} — ${student.universityName}) a postulé à « ${offer.title} ».`,
      link: "/entreprise/candidatures",
    });

    revalidateStudent();
    revalidateBackOffice();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible d'envoyer la candidature (erreur base de données)." };
  }
}

/* ==================== TÂCHES DU STAGE (InternshipTask) ==================== */

const TASK_STATUSES = ["A_FAIRE", "EN_COURS", "VALIDE"] as const;
export type StudentTaskStatus = (typeof TASK_STATUSES)[number];

export async function updateTaskStatus(taskId: string, status: StudentTaskStatus): Promise<ActionResult> {
  if (!TASK_STATUSES.includes(status)) return { ok: false, error: "Statut de tâche invalide." };
  try {
    const student = await getSessionDemoStudent();
    const task = await db.internshipTask.findUnique({
      where: { id: taskId },
      include: {
        intern: {
          select: {
            studentId: true,
            tutor: { select: { userId: true } },
          },
        },
      },
    });
    if (!task || task.intern.studentId !== student.id) return { ok: false, error: "Tâche introuvable." };
    await db.internshipTask.update({ where: { id: taskId }, data: { status } });
    // Tâche soumise à validation du maître de stage → notification tuteur.
    if (status === "VALIDE" && task.intern.tutor?.userId) {
      void createNotification({
        userId: task.intern.tutor.userId,
        type: "TACHE",
        title: "Tâche en attente de validation",
        message: `${student.fullName} marque sa tâche comme terminée — validez son avancement dans le suivi du stage.`,
        link: "/tuteur/suivi",
      }).catch(() => undefined);
    }
    revalidateStudent();
    revalidateBackOffice();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible de mettre à jour la tâche." };
  }
}

/* ======================= PRÉSENCES (PresenceSheet) ======================= */

export interface PresenceInput {
  internId: string;
  periodLabel: string;
  daysPresent: number;
}

export async function submitPresenceSheet(input: PresenceInput): Promise<ActionResult> {
  const label = input.periodLabel.trim();
  if (label.length < 5) return { ok: false, error: "Précisez le libellé de la période (ex. « Semaine 7 »)." };
  if (!Number.isInteger(input.daysPresent) || input.daysPresent < 0 || input.daysPresent > 5) {
    return { ok: false, error: "Le nombre de jours présents doit être compris entre 0 et 5." };
  }
  try {
    const student = await getSessionDemoStudent();
    const intern = await db.intern.findUnique({ where: { id: input.internId }, select: { studentId: true, totalWeeks: true } });
    if (!intern || intern.studentId !== student.id) return { ok: false, error: "Stage introuvable." };
    const duplicate = await db.presenceSheet.findFirst({
      where: { internId: input.internId, periodLabel: label },
      select: { id: true },
    });
    if (duplicate) return { ok: false, error: `Une feuille « ${label} » a déjà été soumise pour ce stage.` };
    await db.presenceSheet.create({
      data: {
        internId: input.internId,
        periodLabel: label,
        daysPresent: input.daysPresent,
        totalDays: 5,
        status: "A_VALIDER",
      },
    });
    // Notification tuteur : feuille de présence à valider (non bloquante).
    const presenceParties = await getInternPartyUserIds(input.internId);
    if (presenceParties.tutorUserId) {
      void createNotification({
        userId: presenceParties.tutorUserId,
        type: "PRESENCE",
        title: "Feuille de présence à valider",
        message: `${student.fullName} a déclaré sa présence pour « ${label} ».`,
        link: "/tuteur/suivi",
      }).catch(() => undefined);
    }
    revalidateStudent();
    revalidateBackOffice();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible de déclarer la présence." };
  }
}

/* ===================== JOURNAL DE BORD (WeeklyJournal) ===================== */

export interface JournalInput {
  internId: string;
  week: number;
  content: string;
}

export async function submitWeeklyJournal(input: JournalInput): Promise<ActionResult> {
  const content = input.content.trim();
  if (content.length < 40) return { ok: false, error: "Le compte-rendu hebdomadaire doit contenir au moins 40 caractères." };
  if (!Number.isInteger(input.week) || input.week < 1 || input.week > 52) {
    return { ok: false, error: "Numéro de semaine invalide." };
  }
  try {
    const student = await getSessionDemoStudent();
    const intern = await db.intern.findUnique({ where: { id: input.internId }, select: { studentId: true } });
    if (!intern || intern.studentId !== student.id) return { ok: false, error: "Stage introuvable." };
    await db.weeklyJournal.create({
      data: { internId: input.internId, week: input.week, content },
    });
    // Notification tuteur : journal hebdomadaire soumis (non bloquante).
    const journalParties = await getInternPartyUserIds(input.internId);
    if (journalParties.tutorUserId) {
      void createNotification({
        userId: journalParties.tutorUserId,
        type: "JOURNAL",
        title: "Journal de bord soumis",
        message: `${student.fullName} a soumis son bilan de la semaine ${input.week}.`,
        link: "/tuteur/suivi",
      }).catch(() => undefined);
    }
    revalidateStudent();
    revalidateBackOffice();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible de soumettre le journal de bord." };
  }
}

/* ================= CONVENTIONS (signature étudiant) ================= */

export async function signMyConvention(conventionId: string): Promise<ActionResult> {
  try {
    const student = await getSessionDemoStudent();
    const convention = await db.convention.findUnique({
      where: { id: conventionId },
      include: { intern: { select: { studentId: true, universityId: true } } },
    });
    if (!convention) return { ok: false, error: "Convention introuvable." };
    if (convention.intern && convention.intern.studentId !== student.id) {
      return { ok: false, error: "Cette convention n'est pas rattachée à votre profil." };
    }
    if (convention.signedStudent) return { ok: false, error: "Vous avez déjà signé cette convention." };
    const updated = await db.convention.update({
      where: { id: conventionId },
      data: { signedStudent: true },
    });
    // Convention BIPARTITE (stage hors université : internship.universityId
    // === null) : les 2 signatures Entreprise ↔ Stagiaire suffisent — pas de
    // visa Chef de Département ni de signature Direction des Stages.
    const bipartite = convention.intern?.universityId == null;
    const fullySigned = bipartite
      ? updated.signedStudent && updated.signedCompany
      : updated.signedStudent && updated.signedCompany && updated.signedUniversity;
    await db.convention.update({
      where: { id: conventionId },
      data: { status: fullySigned ? "SIGNEE" : "EN_ATTENTE" },
    });
    // Signature étudiant → notification Admin RH (étape suivante) + confirmation
    // Direction des Stages si la convention devient entièrement signée.
    const rhUserIds = await getCompanyAdminUserIds(convention.companyId);
    await notifyManyUsers(rhUserIds, {
      type: "CONVENTION",
      title: fullySigned ? "Convention entièrement signée" : "Signature étudiant enregistrée",
      message: fullySigned
        ? `La convention ${convention.reference} de ${convention.studentName} est désormais entièrement signée.`
        : `${convention.studentName} a signé la convention ${convention.reference} — votre signature entreprise est attendue.`,
      link: "/entreprise/documents",
    });
    if (fullySigned && convention.intern?.universityId) {
      await notifyManyUsers(await getSchoolAdminUserIds(convention.intern.universityId), {
        type: "CONVENTION",
        title: "Convention entièrement signée",
        message: `La convention ${convention.reference} (${convention.studentName}) est désormais entièrement signée.`,
        link: "/etablissement/conventions",
      });
    }
    revalidateStudent();
    revalidateBackOffice();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible d'enregistrer votre signature." };
  }
}

/* ================= COFFRE-FORT (StudentDocument) ================= */

const DOCUMENT_TYPES = ["PIECE_IDENTITE", "ASSURANCE", "RAPPORT_STAGE", "CV", "AUTRE"] as const;
export type StudentDocumentType = (typeof DOCUMENT_TYPES)[number];

const MAX_DOCUMENT_CHARS = 1_500_000; // ≈ 1,1 Mo en data URL

export interface DocumentInput {
  type: StudentDocumentType;
  name: string;
  url?: string;
  content?: string;
}

export async function uploadStudentDocument(input: DocumentInput): Promise<ActionResult> {
  const name = input.name.trim();
  if (name.length < 3) return { ok: false, error: "Le nom du document doit contenir au moins 3 caractères." };
  if (!DOCUMENT_TYPES.includes(input.type)) return { ok: false, error: "Type de document invalide." };
  if (!input.url && !input.content) return { ok: false, error: "Déposez un fichier ou renseignez un lien externe." };
  if (input.content && input.content.length > MAX_DOCUMENT_CHARS) {
    return { ok: false, error: "Fichier trop volumineux (max ≈ 1 Mo). Utilisez un lien externe (Drive, GitHub…)." };
  }
  if (input.url && !/^https?:\/\/.+/.test(input.url.trim())) {
    return { ok: false, error: "Le lien externe doit commencer par http:// ou https://." };
  }
  try {
    const student = await getSessionDemoStudent();
    await db.studentDocument.create({
      data: {
        studentId: student.id,
        type: input.type,
        name,
        url: input.url?.trim() || null,
        content: input.content || null,
      },
    });
    revalidateStudent();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible de déposer le document." };
  }
}

export async function deleteStudentDocument(documentId: string): Promise<ActionResult> {
  try {
    const student = await getSessionDemoStudent();
    const document = await db.studentDocument.findUnique({ where: { id: documentId }, select: { studentId: true } });
    if (!document || document.studentId !== student.id) return { ok: false, error: "Document introuvable." };
    await db.studentDocument.delete({ where: { id: documentId } });
    revalidateStudent();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible de supprimer le document." };
  }
}

/* ==================== PROFIL ACADÉMIQUE (StudentProfile) ==================== */

export interface StudentProfileInput {
  fieldOfStudy: string;
  level: string;
  phone: string;
  cvUrl: string;
  skills: string[];
  /** Photo de profil téléversée (Vercel Blob ou data URL). */
  avatarUrl?: string;
}

export async function updateStudentProfile(input: StudentProfileInput): Promise<ActionResult> {
  const fieldOfStudy = input.fieldOfStudy.trim();
  if (fieldOfStudy.length < 2) return { ok: false, error: "La filière est requise." };
  if (!input.level) return { ok: false, error: "Sélectionnez votre niveau d'études." };
  if (input.phone.trim() && !/^[+\d][\d\s().-]{7,19}$/.test(input.phone.trim())) {
    return { ok: false, error: "Numéro de téléphone invalide (ex. +229 97 41 25 36)." };
  }
  if (input.cvUrl.trim() && !/^(https?:\/\/|data:(image\/|application\/pdf))/.test(input.cvUrl.trim())) {
    return { ok: false, error: "Le lien du CV doit commencer par http://, https:// ou être un fichier téléversé." };
  }
  if (input.avatarUrl && !/^(https?:\/\/|data:image\/)/.test(input.avatarUrl.trim())) {
    return { ok: false, error: "Lien de photo invalide." };
  }
  const skills = input.skills.map((s) => s.trim()).filter(Boolean).slice(0, 15);
  if (skills.length === 0) return { ok: false, error: "Ajoutez au moins une compétence technique." };
  try {
    const student = await getSessionDemoStudent();
    await db.studentProfile.update({
      where: { id: student.id },
      data: {
        fieldOfStudy,
        level: input.level,
        phone: input.phone.trim() || null,
        cvUrl: input.cvUrl.trim() || null,
        skills,
        ...(input.avatarUrl !== undefined
          ? { user: { update: { avatarUrl: input.avatarUrl.trim() || null } } }
          : {}),
      },
    });
    revalidateStudent();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible d'enregistrer le profil académique." };
  }
}

/* ============ RATTACHEMENT ACADÉMIQUE EN CASCADE (Université → Département) ============ */

export interface AcademicProfileInput {
  universityId: string;
  departmentId: string;
  specialty: string;
  level: string;
}

export interface DepartmentHeadInfo {
  fullName: string;
  title: string;
  email: string;
}

export interface AcademicProfileResult {
  universityName: string;
  universityAcronym: string;
  universityCity: string | null;
  departmentName: string;
  departmentCode: string;
  specialty: string;
  level: string;
  head: DepartmentHeadInfo | null;
}

/**
 * Rattachement automatique du parcours académique :
 * 1. Met à jour StudentProfile (universityId, departmentId, specialty, level) ;
 * 2. Rattache les stages actifs de l'étudiant (Intern.universityId + departmentId) ;
 * 3. Identifie automatiquement le Chef de Département assigné et renvoie sa
 *    carte d'identité (nom, titre, email institutionnel) pour confirmation.
 */
export async function updateStudentAcademicProfile(
  input: AcademicProfileInput,
): Promise<ActionResult<AcademicProfileResult>> {
  const specialty = input.specialty.trim();
  if (!input.level) return { ok: false, error: "Sélectionnez votre niveau d'études." };
  if (!specialty) return { ok: false, error: "Sélectionnez votre spécialité dans le département choisi." };

  try {
    const student = await getSessionDemoStudent();
    const department = await db.department.findUnique({
      where: { id: input.departmentId },
      include: { university: { select: { id: true, name: true, acronym: true, city: true } } },
    });
    if (!department) return { ok: false, error: "Département introuvable." };
    if (department.universityId !== input.universityId) {
      return { ok: false, error: "Ce département ne dépend pas de l'université sélectionnée." };
    }
    if (!department.specialties.includes(specialty)) {
      return { ok: false, error: "La spécialité choisie n'existe pas dans ce département." };
    }

    await db.studentProfile.update({
      where: { id: student.id },
      data: {
        universityId: department.universityId,
        departmentId: department.id,
        specialty,
        fieldOfStudy: department.name,
        level: input.level,
        schoolName: null,
      },
    });

    // Rattacher les stages actifs de l'étudiant à l'université et au département
    await db.intern.updateMany({
      where: { studentId: student.id },
      data: { universityId: department.universityId, departmentId: department.id },
    });

    // Propager le département aux conventions rattachées (suivi établissement)
    const linkedInterns = await db.intern.findMany({
      where: { studentId: student.id },
      select: { id: true },
    });
    await db.convention.updateMany({
      where: { internId: { in: linkedInterns.map((i) => i.id) } },
      data: { departmentId: department.id },
    });

    // Onboarding complété : le proxy autorise l'accès au dashboard (JWT re-signé).
    const sessionUser = await getSessionUser();
    if (sessionUser && sessionUser.studentProfile?.id === student.id) {
      await db.user.update({ where: { id: sessionUser.id }, data: { profileCompleted: true } });
      await refreshSessionAfterProfileUpdate(sessionUser.id);
    }

    // Identification automatique du Chef de Département assigné
    const head = await db.universityMember.findFirst({
      where: { departmentId: department.id, role: "HEAD_OF_DEPARTMENT" },
      include: { user: { select: { fullName: true, email: true } } },
    });

    revalidateStudent();
    revalidatePath("/etablissement/dashboard");
    revalidatePath("/etablissement/etudiants");

    return {
      ok: true,
      data: {
        universityName: department.university.name,
        universityAcronym: department.university.acronym,
        universityCity: department.university.city,
        departmentName: department.name,
        departmentCode: department.code,
        specialty,
        level: input.level,
        head: head
          ? {
              fullName: head.user.fullName,
              title: head.title ?? `Chef du Département ${department.code}`,
              email: head.user.email,
            }
          : null,
      },
    };
  } catch {
    return { ok: false, error: "Impossible d'enregistrer le parcours académique." };
  }
}

/* ==================== MON MÉMOIRE (THÈME + PDF → MAÎTRE DE MÉMOIRE) ==================== */

export interface ThesisInput {
  internshipId: string;
  thesisTitle: string;
  thesisTopic: string;
  thesisPlan?: string;
  thesisFileUrl?: string;
}

/**
 * Soumission du thème et/ou d'une nouvelle version PDF du mémoire par
 * l'étudiant, rattachée à son stage actif. Le statut repasse à A_VALIDER
 * pour une nouvelle version après corrections demandées, et l'e-mail de
 * déclencheur ④ part vers le Maître de Mémoire (non bloquant).
 */
export async function submitThesis(input: ThesisInput): Promise<ActionResult> {
  const title = input.thesisTitle.trim();
  const topic = input.thesisTopic.trim();
  if (title.length < 5) return { ok: false, error: "L'intitulé du mémoire est requis (5 caractères minimum)." };
  if (topic.length < 20) return { ok: false, error: "Décrivez la problématique (20 caractères minimum)." };
  if (input.thesisFileUrl && !/^(https?:\/\/|data:application\/pdf)/.test(input.thesisFileUrl.trim())) {
    return { ok: false, error: "Lien de fichier invalide — téléversez un PDF." };
  }

  try {
    const student = await getSessionDemoStudent();
    const intern = await db.intern.findFirst({
      where: { id: input.internshipId, studentId: student.id },
      select: {
        id: true,
        thesisStatus: true,
        thesisSupervisorId: true,
        thesisSupervisor: { select: { user: { select: { email: true, fullName: true } } } },
      },
    });
    if (!intern) return { ok: false, error: "Stage introuvable dans votre périmètre." };
    if (intern.thesisStatus === "READY_TO_DEFEND") {
      return { ok: false, error: "Le « Bon à Soutenir » est déjà délivré — votre mémoire est prêt pour la soutenance." };
    }

    await db.intern.update({
      where: { id: intern.id },
      data: {
        thesisTitle: title,
        thesisTopic: topic,
        ...(input.thesisPlan?.trim() ? { thesisPlan: input.thesisPlan.trim() } : {}),
        ...(input.thesisFileUrl?.trim() ? { thesisFileUrl: input.thesisFileUrl.trim() } : {}),
        thesisStatus: "A_VALIDER",
        supervisorFeedback: null,
      },
    });

    // Déclencheur e-mail ④ — soumission du thème / mémoire → Maître de Mémoire.
    if (intern.thesisSupervisor) {
      void sendThesisSubmittedToSupervisor({
        supervisorEmail: intern.thesisSupervisor.user.email,
        supervisorName: intern.thesisSupervisor.user.fullName,
        studentName: student.fullName,
        thesisTitle: title,
        hasFile: Boolean(input.thesisFileUrl?.trim()),
      }).catch(() => undefined);
    }
    // Notification interne : thème / mémoire soumis au Maître de Mémoire.
    const thesisParties = await getInternPartyUserIds(intern.id);
    if (thesisParties.supervisorUserId) {
      void createNotification({
        userId: thesisParties.supervisorUserId,
        type: "THESE",
        title: "Thème / mémoire soumis",
        message: `${student.fullName} a soumis son mémoire « ${title} » — à valider dans vos encadrés.`,
        link: "/maitre-memoire/memorants",
      }).catch(() => undefined);
    }

    revalidateStudent();
    for (const path of ["/maitre-memoire/dashboard", "/maitre-memoire/memorants", "/maitre-memoire/suivi"]) {
      revalidatePath(path);
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible de soumettre le mémoire." };
  }
}

/* ============ VERSIONS DU MÉMOIRE — ESPACE PRIVÉ D'ENCADREMENT ============ */

export interface ThesisRevisionInput {
  internshipId: string;
  versionLabel: string;
  fileUrl?: string;
  studentNote?: string;
}

/**
 * Dépose une nouvelle version du mémoire dans l'espace privé d'encadrement
 * académique (Étudiant ↔ Maître de Mémoire — strictement confidentiel,
 * invisible pour l'entreprise). Notifie l'encadreur par e-mail (déclencheur ④).
 */
export async function addThesisRevision(input: ThesisRevisionInput): Promise<ActionResult> {
  const label = input.versionLabel.trim();
  if (label.length < 3) return { ok: false, error: "Libellez la version (ex. « v1 - Problématique & Plan »)." };
  if (input.fileUrl && !/^(https?:\/\/|data:application\/pdf)/.test(input.fileUrl.trim())) {
    return { ok: false, error: "Lien de fichier invalide — téléversez un PDF." };
  }

  try {
    const student = await getSessionDemoStudent();
    const intern = await db.intern.findFirst({
      where: { id: input.internshipId, studentId: student.id },
      select: {
        id: true,
        thesisTitle: true,
        thesisSupervisorId: true,
        thesisSupervisor: { select: { user: { select: { email: true, fullName: true } } } },
      },
    });
    if (!intern) return { ok: false, error: "Stage introuvable dans votre périmètre." };

    await db.thesisRevision.create({
      data: {
        internshipId: intern.id,
        versionLabel: label,
        fileUrl: input.fileUrl?.trim() || null,
        studentNote: input.studentNote?.trim() || null,
      },
    });
    if (input.fileUrl?.trim()) {
      await db.intern.update({ where: { id: intern.id }, data: { thesisFileUrl: input.fileUrl.trim() } });
    }

    if (intern.thesisSupervisor) {
      void sendThesisSubmittedToSupervisor({
        supervisorEmail: intern.thesisSupervisor.user.email,
        supervisorName: intern.thesisSupervisor.user.fullName,
        studentName: student.fullName,
        thesisTitle: intern.thesisTitle ?? label,
        hasFile: Boolean(input.fileUrl?.trim()),
      }).catch(() => undefined);
    }
    // Notification interne : nouvelle version de mémoire pour l'encadreur.
    const revisionParties = await getInternPartyUserIds(intern.id);
    if (revisionParties.supervisorUserId) {
      void createNotification({
        userId: revisionParties.supervisorUserId,
        type: "THESE",
        title: "Nouvelle version du mémoire",
        message: `${student.fullName} a déposé « ${label} » dans l'espace d'encadrement privé.`,
        link: "/maitre-memoire/memorants",
      }).catch(() => undefined);
    }

    revalidateStudent();
    for (const path of ["/maitre-memoire/memorants", "/maitre-memoire/suivi"]) revalidatePath(path);
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible de déposer la version." };
  }
}

/* ========== DÉPÔT OFFICIEL DU RAPPORT FINAL (Chef de Département) ========== */

export interface DepositFinalReportInput {
  internshipId: string;
  finalReportUrl: string;
}

/**
 * Dépose officiellement le rapport / mémoire final auprès du Chef de
 * Département (DefenseStatus → DEPOSITED). Un re-dépôt est possible après
 * une demande de correction (MISSING_DOCS). Le Chef est notifié par Gmail.
 */
export async function depositFinalReport(input: DepositFinalReportInput): Promise<ActionResult> {
  const url = input.finalReportUrl.trim();
  if (!/^(https?:\/\/|data:application\/pdf)/.test(url)) {
    return { ok: false, error: "Téléversez d'abord le PDF final de votre rapport / mémoire." };
  }

  try {
    const student = await getSessionDemoStudent();
    const intern = await db.intern.findFirst({
      where: { id: input.internshipId, studentId: student.id },
      select: {
        id: true,
        position: true,
        thesisTitle: true,
        thesisStatus: true,
        company: { select: { name: true } },
        department: { select: { code: true, id: true } },
        defenseStatus: true,
      },
    });
    if (!intern) return { ok: false, error: "Stage introuvable dans votre périmètre." };
    if (!intern.department) {
      return { ok: false, error: "Rattachez d'abord votre parcours académique (département) depuis votre profil." };
    }
    if (intern.defenseStatus === "DEFENDED") {
      return { ok: false, error: "Soutenance déjà effectuée — la note finale est publiée." };
    }
    if (intern.thesisStatus !== "READY_TO_DEFEND") {
      return { ok: false, error: "Le « Bon à Soutenir » de votre Maître de Mémoire est requis avant le dépôt officiel." };
    }

    await db.intern.update({
      where: { id: intern.id },
      data: {
        finalReportUrl: url,
        depositedAt: new Date(),
        defenseStatus: "DEPOSITED",
        departmentRemark: null,
      },
    });

    // Notification Gmail au Chef de Département (non bloquante).
    const chef = await getChefEmailForIntern(intern.id);
    if (chef && intern.department) {
      void sendFinalReportDepositedToChef({
        chefEmail: chef.email,
        chefName: chef.name,
        studentName: student.fullName,
        thesisTitle: intern.thesisTitle ?? intern.position,
        companyName: intern.company.name,
        departmentCode: intern.department.code,
      }).catch(() => undefined);
    }
    // Notification interne : dépôt officiel du rapport final au Chef.
    const chefUserIds = await getChefUserIdsForIntern(intern.id);
    await notifyManyUsers(chefUserIds, {
      type: "SOUTENANCE",
      title: "Rapport final déposé",
      message: `${student.fullName} a déposé officiellement son rapport de stage — vérifiez la recevabilité du dossier.`,
      link: "/chef-departement/soutenances",
    });

    revalidateStudent();
    revalidatePath("/chef-departement/soutenances");
    revalidatePath("/chef-departement/dashboard");
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible de déposer le rapport final." };
  }
}

/* ============ REQUÊTES OFFICIELLES (DepartmentRequest) ============ */

export interface DepartmentRequestInput {
  subject: string;
  message: string;
}

const REQUEST_SUBJECTS = [
  "Demande de prolongation de stage",
  "Changement de thème de mémoire",
  "Demande d'attestation",
  "Report de soutenance",
  "Autre requête administrative",
] as const;
export type DepartmentRequestSubject = (typeof REQUEST_SUBJECTS)[number];

/** Envoie une requête officielle au Chef de Département de l'étudiant. */
export async function createDepartmentRequest(input: DepartmentRequestInput): Promise<ActionResult> {
  const subject = input.subject.trim();
  const message = input.message.trim();
  if (subject.length < 6) return { ok: false, error: "Précisez l'objet de votre requête." };
  if (message.length < 20) return { ok: false, error: "Décrivez votre demande (20 caractères minimum)." };

  try {
    const student = await getSessionDemoStudent();
    const profile = await db.studentProfile.findUnique({
      where: { id: student.id },
      select: { departmentId: true },
    });
    if (!profile?.departmentId) {
      return { ok: false, error: "Aucun département de rattachement — complétez votre profil académique." };
    }
    await db.departmentRequest.create({
      data: { studentId: student.id, departmentId: profile.departmentId, subject, message },
    });
    // Notification interne : requête officielle au Chef de Département.
    await notifyManyUsers(
      await getChefUserIdsForDepartmentId(profile.departmentId),
      {
        type: "DEMANDE",
        title: "Requête étudiante reçue",
        message: `${student.fullName} — « ${subject} » : ${message.slice(0, 140)}`,
        link: "/chef-departement/soutenances",
      },
    );
    revalidateStudent();
    revalidatePath("/chef-departement/soutenances");
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible d'envoyer la requête." };
  }
}

/* ============ SÉCURITÉ DU COMPTE (changement de mot de passe) ============ */

export interface ChangePasswordInput {
  currentPassword: string;
  newPassword: string;
}

/**
 * Changement de mot de passe du compte étudiant (espace stagiaire classique
 * ET Espace Stagiaire Entreprise) : vérifie le mot de passe actuel (scrypt),
 * applique la charte StageTrack (8 caractères minimum, lettres + chiffres),
 * puis met à jour le hash — la session courante reste valide.
 */
export async function changeMyPassword(input: ChangePasswordInput): Promise<ActionResult> {
  const current = input.currentPassword;
  const next = input.newPassword;
  if (!current) return { ok: false, error: "Saisissez votre mot de passe actuel." };
  if (next.length < 8) return { ok: false, error: "Le nouveau mot de passe doit contenir au moins 8 caractères." };
  if (!/[A-Za-z]/.test(next) || !/[0-9]/.test(next)) {
    return { ok: false, error: "Le nouveau mot de passe doit contenir au moins une lettre et un chiffre." };
  }
  if (next === current) {
    return { ok: false, error: "Le nouveau mot de passe doit être différent de l'actuel." };
  }
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser || sessionUser.role !== "STUDENT") {
      return { ok: false, error: "Session expirée — reconnectez-vous." };
    }
    const user = await db.user.findUnique({
      where: { id: sessionUser.id },
      select: { id: true, passwordHash: true },
    });
    if (!user) return { ok: false, error: "Compte introuvable." };
    const valid = await verifyPassword(current, user.passwordHash);
    if (!valid) return { ok: false, error: "Mot de passe actuel incorrect." };
    await db.user.update({
      where: { id: user.id },
      data: { passwordHash: await hashPassword(next) },
    });
    revalidatePath("/etudiant/profil");
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible de changer le mot de passe : réessayez." };
  }
}
