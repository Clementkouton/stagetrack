"use server";

/**
 * Server Actions du Dashboard Établissement StageTrack.
 * -----------------------------------------------------
 * Permissions strictes : les actions « Admin Université » vérifient
 * role === ADMIN_SCHOOL, les actions « Chef de Département » vérifient
 * role === HEAD_OF_DEPARTMENT, et toute écriture est bornée au périmètre
 * (université / département) du membre de session courante.
 */
import { revalidatePath } from "next/cache";
import { randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/password";
import { refreshSessionAfterProfileUpdate } from "@/lib/session";
import { getEtablissementContext, type EtablissementContext } from "@/lib/etablissement-data";
import { sendVisaGrantedToAdmin, sendReadyToDefend, getChefEmailForIntern, sendTransferDecision, sendPvVisaConfirmed, sendInstitutionalCredentials, sendConventionFullySigned, sendThesisSupervisorAssigned } from "@/lib/mailer";
import { mentionForGrade } from "@/lib/academic-year";
import {
  createNotification,
  getChefUserIdsForDepartmentId,
  getChefUserIdsForIntern,
  getCompanyAdminUserIds,
  getSchoolAdminUserIds,
  notifyManyUsers,
} from "@/lib/notifications";

export interface ActionResult<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}

export interface HeadCredentials {
  email: string;
  fullName: string;
  tempPassword: string;
  departmentCode: string;
  departmentName: string;
}

const ETABLISSEMENT_PATHS = [
  "/etablissement",
  "/etablissement/dashboard",
  "/etablissement/departements",
  "/etablissement/etudiants",
  "/etablissement/conventions",
  "/etablissement/suivi",
  "/etablissement/evaluations",
  "/etablissement/parametres",
  "/etablissement/partenariats",
  "/etablissement/pv-jury",
  "/etablissement/historique",
  "/chef-departement",
  "/chef-departement/dashboard",
  "/chef-departement/etudiants",
  "/chef-departement/conventions",
  "/chef-departement/encadreurs",
  "/chef-departement/suivi",
  "/chef-departement/evaluations",
  "/chef-departement/profil",
  "/maitre-memoire",
  "/maitre-memoire/dashboard",
  "/maitre-memoire/memorants",
  "/maitre-memoire/messagerie",
  "/maitre-memoire/suivi",
  "/maitre-memoire/evaluations",
  "/maitre-memoire/profil",
];

const SIDE_EFFECT_PATHS = [
  "/etudiant",
  "/etudiant/dashboard",
  "/etudiant/mon-stage",
  "/etudiant/documents",
  "/etudiant/profil",
  "/entreprise/documents",
  "/entreprise/stagiaires",
  "/entreprise/evaluations",
];

function revalidateAll(): void {
  for (const path of [...ETABLISSEMENT_PATHS, ...SIDE_EFFECT_PATHS]) revalidatePath(path);
}

const hashPasswordFn = (plain: string) => hashPassword(plain);

/** Mot de passe temporaire lisible et sécurisé : « StageTrack@XXXX-XX! ». */
function generateTempPassword(): string {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const bytes = randomBytes(8);
  const letters = alphabet[bytes[0] % alphabet.length] + alphabet[bytes[1] % alphabet.length];
  const digits = String(((bytes[2] << 8) | bytes[3]) % 10000).padStart(4, "0");
  return `StageTrack@${letters}${digits}!`;
}

/* ============================== GARDES ============================== */

async function requireAdmin(): Promise<ActionResult<undefined> | EtablissementContext> {
  const ctx = await getEtablissementContext();
  if (!ctx) return { ok: false, error: "Base de données inaccessible — vérifiez DATABASE_URL." };
  if (ctx.role !== "ADMIN_SCHOOL") {
    return { ok: false, error: "Action réservée à l'Admin Université (Direction des Stages)." };
  }
  return ctx;
}

/* ==================== PRÉ-INSCRIPTIONS — IMPORT CSV DES MATRICULES ==================== */

export interface ImportMatriculesResult {
  ok: boolean;
  error?: string;
  data?: { imported: number; updated: number; skipped: number; errors: string[] };
}

/** Normalise un niveau libre en code court (L1…M2). */
function normalizeLevel(raw: string): string | null {
  const value = raw.trim().toUpperCase().replace(/\s+/g, "");
  if (["L1", "LICENCE1"].includes(value)) return "L1";
  if (["L2", "LICENCE2"].includes(value)) return "L2";
  if (["L3", "LICENCE3", "LICENCE"].includes(value)) return "L3";
  if (["M1", "MASTER1", "MASTER"].includes(value)) return "M1";
  if (["M2", "MASTER2"].includes(value)) return "M2";
  return null;
}

/** Découpe une ligne CSV simple (séparateur , ou ;, guillemets de base gérés). */
function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i]!;
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if ((char === "," || char === ";") && !inQuotes) {
      cells.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }
  cells.push(current.trim());
  return cells;
}

/**
 * Import CSV des matricules autorisés (pré-inscriptions) — Admin Université.
 * Format attendu (séparateur , ou ;) : matricule ; nom complet ; niveau (L1…M2).
 * Une ligne d'en-tête est tolérée et ignorée. Les matricules existants sont
 * mis à jour (nom / niveau) sans dupliquer la ligne.
 */
export async function importMatriculesCsv(csvContent: string): Promise<ImportMatriculesResult> {
  const guard = await requireAdmin();
  if ("ok" in guard && guard.ok === false) return { ok: false, error: guard.error };
  const ctx = guard as EtablissementContext;

  const lines = csvContent
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length === 0) return { ok: false, error: "Fichier CSV vide." };
  if (lines.length > 800) return { ok: false, error: "800 lignes maximum par import — découpez le fichier." };

  const errors: string[] = [];
  let imported = 0;
  let updated = 0;
  let skipped = 0;
  const seen = new Set<string>();
  const rows: { matricule: string; fullName: string | null; level: string | null }[] = [];

  lines.forEach((line, index) => {
    const cells = parseCsvLine(line);
    if (index === 0 && /matricule/i.test(line)) return; // en-tête tolérée
    const matricule = (cells[0] ?? "").toUpperCase().replace(/\s+/g, "");
    if (matricule.length < 4 || matricule.length > 30) {
      if (matricule) errors.push(`Ligne ${index + 1} : matricule « ${cells[0]} » invalide.`);
      skipped += 1;
      return;
    }
    if (seen.has(matricule)) {
      errors.push(`Ligne ${index + 1} : matricule « ${matricule} » en doublon dans le fichier.`);
      skipped += 1;
      return;
    }
    seen.add(matricule);
    const fullName = (cells[1] ?? "").trim().slice(0, 90) || null;
    const levelRaw = (cells[2] ?? "").trim();
    let level: string | null = null;
    if (levelRaw) {
      level = normalizeLevel(levelRaw);
      if (!level) {
        errors.push(`Ligne ${index + 1} : niveau « ${levelRaw} » non reconnu (attendu L1, L2, L3, M1 ou M2).`);
      }
    }
    rows.push({ matricule, fullName, level });
  });

  if (rows.length === 0) {
    return { ok: false, error: errors.length > 0 ? errors.slice(0, 5).join(" · ") : "Aucun matricule valide détecté." };
  }

  try {
    for (const row of rows) {
      const existing = await db.allowedMatricule.findUnique({ where: { matricule: row.matricule } });
      if (existing) {
        await db.allowedMatricule.update({
          where: { matricule: row.matricule },
          data: {
            universityId: ctx.universityId,
            departmentId: ctx.departmentId ?? existing.departmentId,
            fullName: row.fullName ?? existing.fullName,
            level: row.level ?? existing.level,
          },
        });
        updated += 1;
      } else {
        await db.allowedMatricule.create({
          data: {
            matricule: row.matricule,
            universityId: ctx.universityId,
            departmentId: ctx.departmentId ?? null,
            fullName: row.fullName,
            level: row.level,
          },
        });
        imported += 1;
      }
    }
    revalidatePath("/etablissement/etudiants");
    revalidatePath("/etablissement/dashboard");
    return { ok: true, data: { imported, updated, skipped, errors: errors.slice(0, 8) } };
  } catch {
    return { ok: false, error: "Import impossible — vérifiez le fichier et réessayez." };
  }
}

async function requireChef(): Promise<ActionResult<undefined> | EtablissementContext> {
  const ctx = await getEtablissementContext();
  if (!ctx) return { ok: false, error: "Base de données inaccessible — vérifiez DATABASE_URL." };
  if (ctx.role !== "HEAD_OF_DEPARTMENT" || !ctx.departmentId) {
    return { ok: false, error: "Action réservée au Chef de Département." };
  }
  return ctx;
}

/* ============================== DÉPARTEMENTS (ADMIN) ============================== */

export interface CreateDepartmentInput {
  name: string;
  code: string;
  specialties: string[];
  headFullName: string;
  headEmail: string;
}

export async function createDepartmentWithHead(input: CreateDepartmentInput): Promise<ActionResult<HeadCredentials>> {
  const name = input.name.trim();
  const code = input.code.trim().toUpperCase();
  const headFullName = input.headFullName.trim();
  const headEmail = input.headEmail.trim().toLowerCase();
  const specialties = input.specialties.map((s) => s.trim()).filter(Boolean).slice(0, 12);

  if (name.length < 4) return { ok: false, error: "Le nom du département est requis (4 caractères minimum)." };
  if (!/^[A-Z0-9]{2,6}$/.test(code)) return { ok: false, error: "Le code du département doit contenir 2 à 6 lettres/chiffres (ex. GEI)." };
  if (specialties.length < 1) return { ok: false, error: "Ajoutez au moins une spécialité au département." };
  if (headFullName.length < 4) return { ok: false, error: "Le nom complet du Chef de Département est requis." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(headEmail)) return { ok: false, error: "Email institutionnel du Chef invalide." };

  const guard = await requireAdmin();
  if ("ok" in guard && guard.ok === false) return { ok: false, error: guard.error };
  const ctx = guard as EtablissementContext;

  const tempPassword = generateTempPassword();
  try {
    const duplicate = await db.department.findUnique({
      where: { universityId_code: { universityId: ctx.universityId, code } },
      select: { id: true },
    });
    if (duplicate) return { ok: false, error: `Le code « ${code} » existe déjà dans votre établissement.` };
    const emailTaken = await db.user.findUnique({ where: { email: headEmail }, select: { id: true } });
    if (emailTaken) return { ok: false, error: "Un compte utilise déjà cet email institutionnel." };

    const department = await db.department.create({
      data: { universityId: ctx.universityId, name, code, specialties },
      select: { id: true, name: true, code: true },
    });

    const user = await db.user.create({
      data: {
        email: headEmail,
        passwordHash: await hashPasswordFn(tempPassword),
        fullName: headFullName,
        role: "UNIVERSITY",
        // Première connexion : le Chef devra compléter son profil (onboarding).
        profileCompleted: false,
      },
      select: { id: true },
    });
    await db.universityMember.create({
      data: {
        userId: user.id,
        universityId: ctx.universityId,
        departmentId: department.id,
        role: "HEAD_OF_DEPARTMENT",
        title: `Chef du Département ${code}`,
      },
    });

    // Déclencheur 4 : identifiants institutionnels du Chef (non bloquant).
    void sendInstitutionalCredentials({
      to: headEmail,
      memberName: headFullName,
      roleLabel: "Chef de Département",
      universityName: ctx.universityName,
      departmentCode: department.code,
      tempPassword,
    }).catch(() => undefined);

    revalidateAll();
    return {
      ok: true,
      data: {
        email: headEmail,
        fullName: headFullName,
        tempPassword,
        departmentCode: department.code,
        departmentName: department.name,
      },
    };
  } catch {
    return { ok: false, error: "Impossible de créer le département (erreur base de données)." };
  }
}

export async function resetDepartmentHeadPassword(memberId: string): Promise<ActionResult<HeadCredentials>> {
  const guard = await requireAdmin();
  if ("ok" in guard && guard.ok === false) return { ok: false, error: guard.error };
  const ctx = guard as EtablissementContext;

  try {
    const member = await db.universityMember.findUnique({
      where: { id: memberId },
      include: { user: { select: { id: true, email: true, fullName: true } }, department: { select: { code: true, name: true } } },
    });
    if (!member || member.universityId !== ctx.universityId) {
      return { ok: false, error: "Chef de Département introuvable dans votre établissement." };
    }
    if (member.role !== "HEAD_OF_DEPARTMENT") {
      return { ok: false, error: "Seul le mot de passe d'un Chef de Département peut être réinitialisé ici." };
    }
    const tempPassword = generateTempPassword();
    await db.user.update({ where: { id: member.user.id }, data: { passwordHash: await hashPasswordFn(tempPassword) } });
    revalidateAll();
    return {
      ok: true,
      data: {
        email: member.user.email,
        fullName: member.user.fullName,
        tempPassword,
        departmentCode: member.department?.code ?? "—",
        departmentName: member.department?.name ?? "",
      },
    };
  } catch {
    return { ok: false, error: "Impossible de réinitialiser le mot de passe." };
  }
}

export interface ReplaceHeadInput {
  departmentId: string;
  headFullName: string;
  headEmail: string;
}

export async function replaceDepartmentHead(input: ReplaceHeadInput): Promise<ActionResult<HeadCredentials>> {
  const headFullName = input.headFullName.trim();
  const headEmail = input.headEmail.trim().toLowerCase();
  if (headFullName.length < 4) return { ok: false, error: "Le nom complet du nouveau Chef est requis." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(headEmail)) return { ok: false, error: "Email institutionnel du nouveau Chef invalide." };

  const guard = await requireAdmin();
  if ("ok" in guard && guard.ok === false) return { ok: false, error: guard.error };
  const ctx = guard as EtablissementContext;

  const tempPassword = generateTempPassword();
  try {
    const department = await db.department.findUnique({
      where: { id: input.departmentId },
      select: { id: true, code: true, name: true, universityId: true },
    });
    if (!department || department.universityId !== ctx.universityId) {
      return { ok: false, error: "Département introuvable dans votre établissement." };
    }
    const currentHead = await db.universityMember.findFirst({
      where: { departmentId: department.id, role: "HEAD_OF_DEPARTMENT" },
      include: { user: { select: { id: true, email: true } } },
    });
    if (currentHead?.user.email === headEmail) {
      return { ok: false, error: "Ce membre est déjà le Chef de ce département." };
    }
    const emailTaken = await db.user.findUnique({ where: { email: headEmail }, select: { id: true } });
    if (emailTaken) return { ok: false, error: "Un compte utilise déjà cet email institutionnel." };

    const user = await db.user.create({
      data: {
        email: headEmail,
        passwordHash: await hashPasswordFn(tempPassword),
        fullName: headFullName,
        role: "UNIVERSITY",
        profileCompleted: false,
      },
      select: { id: true },
    });
    await db.universityMember.create({
      data: {
        userId: user.id,
        universityId: ctx.universityId,
        departmentId: department.id,
        role: "HEAD_OF_DEPARTMENT",
        title: `Chef du Département ${department.code}`,
      },
    });
    // Remplacement : l'ancien chef perd le département (compte conservé).
    if (currentHead) {
      await db.universityMember.update({
        where: { id: currentHead.id },
        data: { departmentId: null, title: `${currentHead.title ?? "Chef de Département"} (remplacé)` },
      });
    }

    // Déclencheur 4 : identifiants institutionnels du nouveau Chef (non bloquant).
    void sendInstitutionalCredentials({
      to: headEmail,
      memberName: headFullName,
      roleLabel: "Chef de Département",
      universityName: ctx.universityName,
      departmentCode: department.code,
      tempPassword,
    }).catch(() => undefined);

    revalidateAll();
    return {
      ok: true,
      data: {
        email: headEmail,
        fullName: headFullName,
        tempPassword,
        departmentCode: department.code,
        departmentName: department.name,
      },
    };
  } catch {
    return { ok: false, error: "Impossible de remplacer le Chef de Département." };
  }
}

/* ============================== CONVENTIONS ============================== */

export interface VisaInput {
  conventionId: string;
  approved: boolean;
  note?: string;
}

export async function approvePedagogicalSubject(input: VisaInput): Promise<ActionResult> {
  const guard = await requireChef();
  if ("ok" in guard && guard.ok === false) return { ok: false, error: guard.error };
  const ctx = guard as EtablissementContext;

  const note = (input.note ?? "").trim();
  if (input.approved && note.length < 10) {
    return { ok: false, error: "Ajoutez une note d'avis pédagogique (10 caractères minimum) pour accorder le visa." };
  }
  if (!input.approved && note.length < 10) {
    return { ok: false, error: "Motivez le visa réservé (10 caractères minimum)." };
  }

  try {
    const convention = await db.convention.findUnique({
      where: { id: input.conventionId },
      select: {
        id: true,
        reference: true,
        departmentId: true,
        signedStudent: true,
        signedCompany: true,
        pedagogicalApproved: true,
        signedUniversity: true,
        intern: { select: { student: { select: { user: { select: { id: true } } } } } },
      },
    });
    if (!convention || convention.departmentId !== ctx.departmentId) {
      return { ok: false, error: "Convention hors de votre périmètre de département." };
    }
    if (!convention.signedStudent || !convention.signedCompany) {
      return { ok: false, error: "Les signatures étudiant et entreprise sont requises avant le visa pédagogique." };
    }
    if (convention.signedUniversity) {
      return { ok: false, error: "Convention déjà signée par la Direction des Stages — circuit terminé." };
    }
    await db.convention.update({
      where: { id: convention.id },
      data: { pedagogicalApproved: input.approved, pedagogicalNote: note },
    });
    // Déclencheur e-mail ③ — visa accordé : la Direction des Stages peut
    // apposer la signature administrative finale (non bloquant).
    if (input.approved) {
      const admin = await db.universityMember.findFirst({
        where: { role: "ADMIN_SCHOOL", universityId: ctx.universityId },
        include: { user: { select: { email: true, fullName: true } } },
        orderBy: { createdAt: "asc" },
      });
      const studentName = await db.convention
        .findUnique({ where: { id: convention.id }, select: { studentName: true, reference: true } })
        .then((c) => ({ name: c?.studentName ?? "Étudiant", ref: c?.reference ?? convention.reference }));
      if (admin) {
        void sendVisaGrantedToAdmin({
          adminEmail: admin.user.email,
          studentName: studentName.name,
          reference: studentName.ref,
          chefName: ctx.memberName,
        }).catch(() => undefined);
      }
      // Notifications internes : Direction des Stages + étudiant (non bloquantes).
      await notifyManyUsers(await getSchoolAdminUserIds(ctx.universityId), {
        type: "CONVENTION",
        title: "Visa pédagogique accordé",
        message: `Le Chef de Département a accordé le visa pédagogique sur la convention ${studentName.ref} (${studentName.name}) — signature officielle attendue.`,
        link: "/etablissement/conventions",
      });
      const visaStudentUserId = convention.intern?.student?.user?.id ?? null;
      if (visaStudentUserId) {
        void createNotification({
          userId: visaStudentUserId,
          type: "CONVENTION",
          title: "Visa pédagogique accordé",
          message: `Votre convention ${studentName.ref} a reçu le visa du Chef de Département — signature finale de la Direction des Stages en cours.`,
          link: "/etudiant/documents",
        }).catch(() => undefined);
      }
    }
    revalidateAll();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible d'enregistrer le visa pédagogique." };
  }
}

export async function signUniversityConvention(conventionId: string): Promise<ActionResult> {
  const guard = await requireAdmin();
  if ("ok" in guard && guard.ok === false) return { ok: false, error: guard.error };
  const ctx = guard as EtablissementContext;

  try {
    const convention = await db.convention.findUnique({
      where: { id: conventionId },
      select: { id: true, departmentId: true, signedStudent: true, signedCompany: true, pedagogicalApproved: true, signedUniversity: true },
    });
    if (!convention) return { ok: false, error: "Convention introuvable." };
    if (ctx.isChef && convention.departmentId !== ctx.departmentId) {
      return { ok: false, error: "Convention hors de votre périmètre de département." };
    }
    if (!convention.signedStudent || !convention.signedCompany) {
      return { ok: false, error: "Signatures étudiant et entreprise manquantes." };
    }
    if (!convention.pedagogicalApproved) {
      return { ok: false, error: "Le visa pédagogique du Chef de Département est requis avant la signature officielle." };
    }
    if (convention.signedUniversity) return { ok: false, error: "Convention déjà signée par la Direction des Stages." };

    await db.convention.update({
      where: { id: convention.id },
      data: { signedUniversity: true, status: "SIGNEE" },
    });

    // Déclencheur 8 (SIGNED_ALL) : convention valable — PDF disponible.
    // Notification non bloquante à l'étudiant et à l'entreprise.
    const signed = await db.convention.findUnique({
      where: { id: convention.id },
      select: {
        reference: true,
        studentName: true,
        companyId: true,
        intern: {
          select: {
            email: true,
            student: { select: { user: { select: { id: true, email: true, fullName: true } } } },
          },
        },
        company: { select: { name: true } },
      },
    });
    if (signed) {
      const { sendConventionFullySigned } = await import("@/lib/mailer");
      const studentEmail = signed.intern?.student?.user?.email ?? signed.intern?.email ?? null;
      const rh = await db.teamMember.findFirst({
        where: { companyId: signed.companyId, role: "ADMIN_RH", active: true },
        include: { user: { select: { email: true, fullName: true } } },
        orderBy: { createdAt: "asc" },
      });
      const args = {
        studentName: signed.studentName,
        companyName: signed.company.name,
        universityName: ctx.universityName,
        reference: signed.reference,
      };
      if (studentEmail) {
        void sendConventionFullySigned({ ...args, recipientEmail: studentEmail, recipientName: signed.studentName, recipientIsStudent: true }).catch(() => undefined);
      }
      const rhEmail = rh?.user?.email ?? rh?.email ?? null;
      if (rhEmail) {
        void sendConventionFullySigned({ ...args, recipientEmail: rhEmail, recipientName: rh?.user?.fullName ?? rh?.name ?? "Responsable RH", recipientIsStudent: false }).catch(() => undefined);
      }
      // Notifications internes : étudiant + Admin RH (non bloquantes).
      const officialStudentUserId = signed.intern?.student?.user?.id ?? null;
      if (officialStudentUserId) {
        void createNotification({
          userId: officialStudentUserId,
          type: "CONVENTION",
          title: "Convention officiellement signée",
          message: `Votre convention ${signed.reference} est signée par la Direction des Stages — PDF officiel avec QR Code disponible.`,
          link: "/etudiant/documents",
        }).catch(() => undefined);
      }
      await notifyManyUsers(await getCompanyAdminUserIds(signed.companyId), {
        type: "CONVENTION",
        title: "Convention officiellement signée",
        message: `La convention ${signed.reference} (${signed.studentName}) est désormais entièrement signée par la Direction des Stages.`,
        link: "/entreprise/documents",
      });
    }

    revalidateAll();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible d'enregistrer la signature officielle." };
  }
}

/* ============================== PARAMÈTRES ÉCOLE (ADMIN) ============================== */

export interface UniversitySettingsInput {
  name?: string;
  acronym?: string;
  city?: string;
  /** Logo officiel (URL Vercel Blob ou data URL) — obligatoire à l'onboarding. */
  logoUrl?: string;
  // --- Calendrier académique global (Direction des Stages) ---
  /** Année académique en cours (ex. « 2026-2027 »). */
  currentAcademicYear?: string;
  /** Fenêtre officielle de démarrage des stages (chaîne datetime-local, « » → vider). */
  internshipStartWindow?: string | null;
  /** Date limite de dépôt des conventions signées (chaîne datetime-local, « » → vider). */
  conventionDeadline?: string | null;
  /** Session officielle des soutenances (chaîne datetime-local, « » → vider). */
  defenseSessionDate?: string | null;
  /**
   * Mode de mise à jour : « identity » (défaut, rétro-compatible — nom, sigle
   * et logo requis) ou « calendar » (repères académiques uniquement).
   */
  mode?: "identity" | "calendar";
}

/** Convertit une chaîne « datetime-local » en Date (null si vide ou invalide). */
function parseDatetimeLocalOrNull(value: string | null | undefined): Date | null {
  const raw = (value ?? "").trim();
  if (!raw) return null;
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export async function updateUniversitySettings(input: UniversitySettingsInput): Promise<ActionResult> {
  const guard = await requireAdmin();
  if ("ok" in guard && guard.ok === false) return { ok: false, error: guard.error };
  const ctx = guard as EtablissementContext;

  const calendarMode = input.mode === "calendar";

  if (!calendarMode) {
    const name = (input.name ?? "").trim();
    const acronym = (input.acronym ?? "").trim().toUpperCase();
    const city = (input.city ?? "").trim();
    const logoUrl = input.logoUrl?.trim() || null;
    if (name.length < 6) return { ok: false, error: "Le nom de l'établissement est requis (6 caractères minimum)." };
    if (!/^[A-Z0-9]{2,10}$/.test(acronym)) return { ok: false, error: "Le sigle doit contenir 2 à 10 lettres/chiffres (ex. INSTI)." };
    if (!logoUrl) return { ok: false, error: "Le logo officiel est obligatoire — téléversez-le dans le bloc dédié." };
    if (logoUrl.length > 10_000_000) return { ok: false, error: "Logo trop volumineux (10 Mo maximum)." };

    try {
      const clash = await db.universityProfile.findUnique({ where: { acronym }, select: { id: true } });
      if (clash && clash.id !== ctx.universityId) {
        return { ok: false, error: `Le sigle « ${acronym} » est déjà utilisé par un autre établissement.` };
      }
      await db.universityProfile.update({
        where: { id: ctx.universityId },
        data: {
          name,
          acronym,
          city: city || null,
          logoUrl,
          // Calendrier académique global : mis à jour uniquement si transmis
          // (rétro-compatible avec le formulaire existant qui ne les envoie pas).
          ...(input.currentAcademicYear !== undefined && input.currentAcademicYear.trim()
            ? { currentAcademicYear: input.currentAcademicYear.trim() }
            : {}),
          ...(input.internshipStartWindow !== undefined
            ? { internshipStartWindow: parseDatetimeLocalOrNull(input.internshipStartWindow) }
            : {}),
          ...(input.conventionDeadline !== undefined
            ? { conventionDeadline: parseDatetimeLocalOrNull(input.conventionDeadline) }
            : {}),
          ...(input.defenseSessionDate !== undefined
            ? { defenseSessionDate: parseDatetimeLocalOrNull(input.defenseSessionDate) }
            : {}),
        },
      });
      revalidatePath("/partenaires");
      // Enregistrement des informations établissement = onboarding complété
      // (le cookie JWT est re-signé avec profileCompleted = true).
      await db.user.update({ where: { id: ctx.sessionUserId }, data: { profileCompleted: true } });
      await refreshSessionAfterProfileUpdate(ctx.sessionUserId);
      revalidateAll();
      return { ok: true };
    } catch {
      return { ok: false, error: "Impossible d'enregistrer les paramètres de l'établissement." };
    }
  }

  // Mode « calendar » : repères académiques uniquement (aucune exigence logo/identité).
  const currentAcademicYear = (input.currentAcademicYear ?? "").trim();
  if (!/^\d{4}-\d{4}$/.test(currentAcademicYear)) {
    return { ok: false, error: "Sélectionnez une année académique valide (ex. 2026-2027)." };
  }
  try {
    await db.universityProfile.update({
      where: { id: ctx.universityId },
      data: {
        currentAcademicYear,
        internshipStartWindow: parseDatetimeLocalOrNull(input.internshipStartWindow),
        conventionDeadline: parseDatetimeLocalOrNull(input.conventionDeadline),
        defenseSessionDate: parseDatetimeLocalOrNull(input.defenseSessionDate),
      },
    });
    revalidateAll();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible d'enregistrer le calendrier académique." };
  }
}

/* ============================== PROFIL MEMBRE (CHEF / MAÎTRE DE MÉMOIRE) ============================== */

export interface MemberProfileInput {
  currentPassword: string;
  newPassword: string;
}

/**
 * Profil du membre connecté (Chef de Département ou Maître de Mémoire) :
 * changement de mot de passe + confirmation des informations personnelles.
 * Enregistre l'onboarding (profileCompleted = true) et re-signe le JWT.
 */
export async function updateUniversityMemberProfile(input: MemberProfileInput): Promise<ActionResult> {
  const ctx = await getEtablissementContext();
  if (!ctx) return { ok: false, error: "Session établissement introuvable — reconnectez-vous." };
  const currentPassword = input.currentPassword;
  const newPassword = input.newPassword;
  if (newPassword.length < 8) {
    return { ok: false, error: "Le nouveau mot de passe doit contenir au moins 8 caractères." };
  }
  if (!/[A-Za-z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
    return { ok: false, error: "Le nouveau mot de passe doit contenir au moins une lettre et un chiffre." };
  }

  try {
    const sessionUser = await db.user.findUnique({
      where: { id: ctx.sessionUserId },
      select: { id: true, passwordHash: true, fullName: true, email: true, role: true, profileCompleted: true },
    });
    if (!sessionUser) return { ok: false, error: "Session introuvable." };

    const valid = await verifyPassword(currentPassword, sessionUser.passwordHash);
    if (!valid) return { ok: false, error: "Le mot de passe actuel est incorrect." };

    await db.user.update({
      where: { id: sessionUser.id },
      data: { passwordHash: await hashPasswordFn(newPassword), profileCompleted: true },
    });
    await refreshSessionAfterProfileUpdate(sessionUser.id);
    revalidateAll();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible d'enregistrer votre profil." };
  }
}

/* ============================== MAÎTRES DE MÉMOIRE (CHEF) ============================== */

export interface SupervisorCredentials {
  email: string;
  fullName: string;
  tempPassword: string;
  grade: string;
  maxWorkload: number;
}

export interface CreateSupervisorInput {
  fullName: string;
  email: string;
  grade: string;
}

/**
 * Création d'un compte Maître de Mémoire (ACADEMIC_SUPERVISOR) par le Chef de
 * Département : mot de passe temporaire affiché une fois (popup copiable),
 * onboarding obligatoire à la première connexion.
 */
export async function createSupervisorAccount(input: CreateSupervisorInput): Promise<ActionResult<SupervisorCredentials>> {
  const guard = await requireChef();
  if ("ok" in guard && guard.ok === false) return { ok: false, error: guard.error };
  const ctx = guard as EtablissementContext;

  const fullName = input.fullName.trim();
  const email = input.email.trim().toLowerCase();
  const grade = input.grade.trim() || "Enseignant-chercheur";
  if (fullName.length < 4) return { ok: false, error: "Le nom complet du Maître de Mémoire est requis." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "Email institutionnel invalide." };
  if (grade.length < 3) return { ok: false, error: "Le grade / titre est requis (ex. Prof., Dr.)." };

  const tempPassword = generateTempPassword();
  try {
    const emailTaken = await db.user.findUnique({ where: { email }, select: { id: true } });
    if (emailTaken) return { ok: false, error: "Un compte utilise déjà cet email institutionnel." };

    const user = await db.user.create({
      data: {
        email,
        passwordHash: await hashPasswordFn(tempPassword),
        fullName,
        role: "UNIVERSITY",
        profileCompleted: false, // première connexion : onboarding obligatoire
      },
      select: { id: true },
    });
    await db.universityMember.create({
      data: {
        userId: user.id,
        universityId: ctx.universityId,
        departmentId: ctx.departmentId,
        role: "ACADEMIC_SUPERVISOR",
        title: `${grade} — Maître de Mémoire`,
      },
    });

    // Déclencheur 4 : identifiants institutionnels du Maître de Mémoire (non bloquant).
    void sendInstitutionalCredentials({
      to: email,
      memberName: fullName,
      roleLabel: "Maître de Mémoire",
      universityName: ctx.universityName,
      departmentCode: ctx.departmentCode,
      tempPassword,
    }).catch(() => undefined);

    revalidateAll();
    return {
      ok: true,
      data: { email, fullName, tempPassword, grade, maxWorkload: 6 },
    };
  } catch {
    return { ok: false, error: "Impossible de créer le compte Maître de Mémoire." };
  }
}

/** Réinitialisation du mot de passe d'un Maître de Mémoire du département (Chef). */
export async function resetSupervisorPassword(memberId: string): Promise<ActionResult<SupervisorCredentials>> {
  const guard = await requireChef();
  if ("ok" in guard && guard.ok === false) return { ok: false, error: guard.error };
  const ctx = guard as EtablissementContext;

  try {
    const member = await db.universityMember.findUnique({
      where: { id: memberId },
      include: { user: { select: { id: true, email: true, fullName: true } } },
    });
    if (!member || member.universityId !== ctx.universityId || member.role !== "ACADEMIC_SUPERVISOR") {
      return { ok: false, error: "Maître de Mémoire introuvable dans votre département." };
    }
    const tempPassword = generateTempPassword();
    await db.user.update({
      where: { id: member.user.id },
      data: { passwordHash: await hashPasswordFn(tempPassword), profileCompleted: false },
    });
    revalidateAll();
    return {
      ok: true,
      data: {
        email: member.user.email,
        fullName: member.user.fullName,
        tempPassword,
        grade: member.title?.split("—")[0]?.trim() ?? "Maître de Mémoire",
        maxWorkload: 6,
      },
    };
  } catch {
    return { ok: false, error: "Impossible de réinitialiser le mot de passe." };
  }
}

/* ============================== AFFECTATION MÉMOIRE (CHEF) ============================== */

/** Assigne (ou retire) un Maître de Mémoire sur le stage d'un étudiant du département. */
export async function assignThesisSupervisor(internId: string, supervisorMemberId: string | null): Promise<ActionResult> {
  const guard = await requireChef();
  if ("ok" in guard && guard.ok === false) return { ok: false, error: guard.error };
  const ctx = guard as EtablissementContext;

  try {
    const intern = await db.intern.findUnique({
      where: { id: internId },
      select: { id: true, departmentId: true },
    });
    if (!intern || intern.departmentId !== ctx.departmentId) {
      return { ok: false, error: "Stage hors de votre département." };
    }
    if (supervisorMemberId) {
      const supervisor = await db.universityMember.findUnique({
        where: { id: supervisorMemberId },
        select: { id: true, universityId: true, role: true },
      });
      if (!supervisor || supervisor.universityId !== ctx.universityId || supervisor.role !== "ACADEMIC_SUPERVISOR") {
        return { ok: false, error: "Maître de Mémoire invalide." };
      }
    }
    await db.intern.update({
      where: { id: internId },
      data: { thesisSupervisorId: supervisorMemberId },
    });

    // Déclencheur 9 : notification croisée Étudiant ↔ Maître de Mémoire (non bloquant).
    if (supervisorMemberId) {
      const detail = await db.intern.findUnique({
        where: { id: internId },
        select: {
          name: true,
          email: true,
          thesisTitle: true,
          company: { select: { name: true } },
          student: { select: { user: { select: { id: true, email: true, fullName: true } } } },
          thesisSupervisor: { select: { user: { select: { id: true, email: true, fullName: true } } } },
        },
      });
      const supervisorEmail = detail?.thesisSupervisor?.user?.email ?? null;
      const studentEmail = detail?.student?.user?.email ?? detail?.email ?? null;
      if (supervisorEmail && studentEmail && detail) {
        void sendThesisSupervisorAssigned({
          supervisorEmail,
          supervisorName: detail.thesisSupervisor?.user?.fullName ?? "Maître de Mémoire",
          studentEmail,
          studentName: detail.student?.user?.fullName ?? detail.name,
          thesisTitle: detail.thesisTitle ?? "",
          companyName: detail.company.name,
          chefName: ctx.memberName,
        }).catch(() => undefined);
      }
      // Notifications internes : étudiant + Maître de Mémoire (non bloquantes).
      const assignedStudentUserId = detail?.student?.user?.id ?? null;
      const assignedSupervisorUserId = detail?.thesisSupervisor?.user?.id ?? null;
      if (assignedStudentUserId) {
        void createNotification({
          userId: assignedStudentUserId,
          type: "THESE",
          title: "Maître de Mémoire attribué",
          message: `${detail?.thesisSupervisor?.user?.fullName ?? "Un encadreur"} assurera l'encadrement académique de votre mémoire.`,
          link: "/etudiant/mon-stage",
        }).catch(() => undefined);
      }
      if (assignedSupervisorUserId) {
        void createNotification({
          userId: assignedSupervisorUserId,
          type: "THESE",
          title: "Nouvel étudiant à encadrer",
          message: `${detail?.student?.user?.fullName ?? detail?.name ?? "Un étudiant"} vous est assigné comme Maître de Mémoire (${detail?.company.name ?? "entreprise d'accueil"}).`,
          link: "/maitre-memoire/memorants",
        }).catch(() => undefined);
      }
    }

    revalidateAll();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible d'affecter le Maître de Mémoire." };
  }
}

/* ============================== VALIDATION DU MÉMOIRE (MAÎTRE DE MÉMOIRE) ============================== */

async function requireSupervisor(): Promise<ActionResult<undefined> | EtablissementContext> {
  const ctx = await getEtablissementContext();
  if (!ctx) return { ok: false, error: "Base de données inaccessible — vérifiez DATABASE_URL." };
  if (ctx.role !== "ACADEMIC_SUPERVISOR") {
    return { ok: false, error: "Action réservée au Maître de Mémoire." };
  }
  return ctx;
}

/** Garde-fou : le stage doit être encadré par le Maître de Mémoire connecté. */
async function supervisedInternInScope(internId: string, memberId: string): Promise<boolean> {
  const intern = await db.intern.findUnique({
    where: { id: internId },
    select: { thesisSupervisorId: true },
  });
  return intern?.thesisSupervisorId === memberId;
}

/** ① Valider le thème du mémoire (TOPIC_APPROVED). */
export async function approveThesisTopic(internId: string, note?: string): Promise<ActionResult> {
  const guard = await requireSupervisor();
  if ("ok" in guard && guard.ok === false) return { ok: false, error: guard.error };
  const ctx = guard as EtablissementContext;

  if (!(await supervisedInternInScope(internId, ctx.memberId))) {
    return { ok: false, error: "Ce mémoire n'est pas sous votre encadrement." };
  }
  try {
    const intern = await db.intern.findUnique({ where: { id: internId }, select: { thesisStatus: true } });
    if (!intern) return { ok: false, error: "Stage introuvable." };
    if (intern.thesisStatus === "READY_TO_DEFEND") {
      return { ok: false, error: "Le Bon à Soutenir est déjà délivré pour ce mémoire." };
    }
    await db.intern.update({
      where: { id: internId },
      data: {
        thesisStatus: "TOPIC_APPROVED",
        supervisorFeedback: (note ?? "").trim() || "Thème validé — problématique claire et cohérente avec la spécialité. Constituez votre bibliographie dès maintenant.",
      },
    });
    revalidateAll();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible de valider le thème." };
  }
}

/** ② Demander des corrections (REVISION_REQUESTED + feedback obligatoire). */
export async function requestThesisCorrections(internId: string, feedback: string): Promise<ActionResult> {
  const guard = await requireSupervisor();
  if ("ok" in guard && guard.ok === false) return { ok: false, error: guard.error };
  const ctx = guard as EtablissementContext;

  const text = feedback.trim();
  if (text.length < 15) return { ok: false, error: "Décrivez les corrections attendues (15 caractères minimum)." };
  if (!(await supervisedInternInScope(internId, ctx.memberId))) {
    return { ok: false, error: "Ce mémoire n'est pas sous votre encadrement." };
  }
  try {
    await db.intern.update({
      where: { id: internId },
      data: { thesisStatus: "REVISION_REQUESTED", supervisorFeedback: text },
    });
    revalidateAll();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible d'enregistrer la demande de corrections." };
  }
}

/** ③ Délivrer le Bon à Soutenir (READY_TO_DEFEND + approvedToDefendAt) — thème validé requis. */
export async function deliverReadyToDefend(internId: string): Promise<ActionResult> {
  const guard = await requireSupervisor();
  if ("ok" in guard && guard.ok === false) return { ok: false, error: guard.error };
  const ctx = guard as EtablissementContext;

  if (!(await supervisedInternInScope(internId, ctx.memberId))) {
    return { ok: false, error: "Ce mémoire n'est pas sous votre encadrement." };
  }
  try {
    const intern = await db.intern.findUnique({ where: { id: internId }, select: { thesisStatus: true } });
    if (!intern) return { ok: false, error: "Stage introuvable." };
    if (intern.thesisStatus === "READY_TO_DEFEND") {
      return { ok: false, error: "Le Bon à Soutenir est déjà délivré." };
    }
    if (intern.thesisStatus !== "TOPIC_APPROVED") {
      return { ok: false, error: "Validez d'abord le thème du mémoire avant de délivrer le Bon à Soutenir." };
    }
    await db.intern.update({
      where: { id: internId },
      data: {
        thesisStatus: "READY_TO_DEFEND",
        approvedToDefendAt: new Date(),
        supervisorFeedback:
          "Bon à Soutenir délivré — mémoire autorisé à être soutenu devant le jury. Bonne préparation de la soutenance.",
      },
    });
    // Déclencheur e-mail ⑤ — « Bon à Soutenir » → étudiant + Chef de Département (non bloquant).
    const full = await db.intern.findUnique({
      where: { id: internId },
      select: {
        thesisTitle: true,
        student: { select: { user: { select: { id: true, email: true, fullName: true } } } },
      },
    });
    if (full?.student) {
      const chef = await getChefEmailForIntern(internId);
      void sendReadyToDefend({
        studentEmail: full.student.user.email,
        studentName: full.student.user.fullName,
        chefEmail: chef?.email ?? null,
        thesisTitle: full.thesisTitle ?? "Mémoire",
        supervisorName: ctx.memberName,
      }).catch(() => undefined);
    }
    // Notifications internes : étudiant + Chef de Département (non bloquantes).
    const basStudentUserId = full?.student?.user?.id ?? null;
    if (basStudentUserId) {
      void createNotification({
        userId: basStudentUserId,
        type: "SOUTENANCE",
        title: "Bon à Soutenir délivré",
        message: `Votre Maître de Mémoire vous autorise à soutenir : déposez votre rapport final depuis vos documents.`,
        link: "/etudiant/documents",
      }).catch(() => undefined);
    }
    await notifyManyUsers(await getChefUserIdsForIntern(internId), {
      type: "SOUTENANCE",
      title: "Bon à Soutenir délivré",
      message: `${full?.student?.user?.fullName ?? "Un mémorant"} a reçu le Bon à Soutenir — dépôt officiel du rapport à suivre.`,
      link: "/chef-departement/soutenances",
    });
    revalidateAll();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible de délivrer le Bon à Soutenir." };
  }
}

/* ============================== PROFIL MEMBRE — ONBOARDING 3 ÉTAPES ============================== */

export interface MemberOnboardingInput {
  title: string;
  avatarUrl?: string;
  currentPassword: string;
  newPassword: string;
}

/**
 * Onboarding du membre connecté (Chef de Département / Maître de Mémoire) :
 * photo de profil (upload data URL ou avatar SVG auto-généré), fonction/grade
 * et nouveau mot de passe. Passe profileCompleted à true et re-signe le JWT.
 * Porte toujours sur le compte de SESSION (jamais sur la prévisualisation).
 */
export async function updateMemberOnboarding(input: MemberOnboardingInput): Promise<ActionResult> {
  const ctx = await getEtablissementContext();
  if (!ctx) return { ok: false, error: "Session établissement introuvable — reconnectez-vous." };

  const title = input.title.trim();
  if (title.length < 4) return { ok: false, error: "Votre fonction / grade est requis (4 caractères minimum)." };
  if (input.newPassword.length < 8) {
    return { ok: false, error: "Le nouveau mot de passe doit contenir au moins 8 caractères." };
  }
  if (!/[A-Za-z]/.test(input.newPassword) || !/[0-9]/.test(input.newPassword)) {
    return { ok: false, error: "Le nouveau mot de passe doit contenir au moins une lettre et un chiffre." };
  }
  if (input.avatarUrl && input.avatarUrl.length > 10_000_000) {
    return { ok: false, error: "Photo trop volumineuse (10 Mo maximum) — utilisez un avatar généré." };
  }

  try {
    const sessionUser = await db.user.findUnique({
      where: { id: ctx.sessionUserId },
      select: { id: true, passwordHash: true, universityMember: { select: { id: true } } },
    });
    if (!sessionUser) return { ok: false, error: "Session introuvable." };

    const valid = await verifyPassword(input.currentPassword, sessionUser.passwordHash);
    if (!valid) return { ok: false, error: "Le mot de passe actuel (temporaire reçu) est incorrect." };

    await db.user.update({
      where: { id: sessionUser.id },
      data: {
        passwordHash: await hashPasswordFn(input.newPassword),
        avatarUrl: input.avatarUrl?.trim() || null,
        profileCompleted: true,
      },
    });
    if (sessionUser.universityMember) {
      await db.universityMember.update({
        where: { id: sessionUser.universityMember.id },
        data: { title },
      });
    }
    await refreshSessionAfterProfileUpdate(sessionUser.id);
    revalidateAll();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible d'enregistrer votre profil." };
  }
}

/* ============================== COORDINATION & ARCHIVES (ADMIN) ============================== */
/**
 * Axe Université ↔ Chef de Département (transferts, visa PV de jury) et
 * Université ↔ Entreprise (accords-cadres). Toutes les écritures sont bornées
 * au périmètre de l'université de l'Admin Université connecté.
 */

/* ---------- Partenariats & accords-cadres (Université ↔ Entreprise) ---------- */

/** Lie (ou met à jour) un accord-cadre université ↔ entreprise (statut PENDING). */
export async function createPartnership(companyId: string, agreementTitle: string): Promise<ActionResult> {
  const guard = await requireAdmin();
  if ("ok" in guard && guard.ok === false) return { ok: false, error: guard.error };
  const ctx = guard as EtablissementContext;

  const title = agreementTitle.trim();
  if (!companyId) return { ok: false, error: "Sélectionnez une entreprise partenaire." };
  if (title.length < 6) return { ok: false, error: "Le titre de l'accord-cadre est requis (6 caractères minimum)." };

  try {
    const company = await db.company.findUnique({ where: { id: companyId }, select: { id: true, name: true } });
    if (!company) return { ok: false, error: "Entreprise introuvable." };

    await db.universityCompanyPartnership.upsert({
      where: { universityId_companyId: { universityId: ctx.universityId, companyId } },
      update: { agreementTitle: title, status: "PENDING" },
      create: { universityId: ctx.universityId, companyId, agreementTitle: title, status: "PENDING" },
    });
    revalidateAll();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible de lier l'accord-cadre." };
  }
}

/** Active (ACTIVE) ou remet en attente (PENDING) un partenariat de l'université. */
export async function setPartnershipStatus(partnershipId: string, status: "ACTIVE" | "PENDING"): Promise<ActionResult> {
  const guard = await requireAdmin();
  if ("ok" in guard && guard.ok === false) return { ok: false, error: guard.error };
  const ctx = guard as EtablissementContext;
  if (status !== "ACTIVE" && status !== "PENDING") return { ok: false, error: "Statut de partenariat invalide." };

  try {
    const partnership = await db.universityCompanyPartnership.findUnique({
      where: { id: partnershipId },
      select: { id: true, universityId: true },
    });
    if (!partnership || partnership.universityId !== ctx.universityId) {
      return { ok: false, error: "Partenariat introuvable dans votre établissement." };
    }
    await db.universityCompanyPartnership.update({
      where: { id: partnershipId },
      data: { status },
    });
    revalidateAll();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible de mettre à jour le partenariat." };
  }
}

/** Supprime définitivement un accord-cadre de l'université. */
export async function deletePartnership(partnershipId: string): Promise<ActionResult> {
  const guard = await requireAdmin();
  if ("ok" in guard && guard.ok === false) return { ok: false, error: guard.error };
  const ctx = guard as EtablissementContext;

  try {
    const partnership = await db.universityCompanyPartnership.findUnique({
      where: { id: partnershipId },
      select: { id: true, universityId: true },
    });
    if (!partnership || partnership.universityId !== ctx.universityId) {
      return { ok: false, error: "Partenariat introuvable dans votre établissement." };
    }
    await db.universityCompanyPartnership.delete({ where: { id: partnershipId } });
    revalidateAll();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible de supprimer le partenariat." };
  }
}

/* ---------- Transferts inter-départements (Université ↔ Chef de Département) ---------- */

/**
 * Arbitrage d'une demande de transfert par la Direction des Stages :
 * approbation → réassignation du StudentProfile (et des stages ACTIFS) au
 * département cible, puis e-mail de décision à l'étudiant ; refus → e-mail.
 */
export async function decideTransfer(requestId: string, approved: boolean): Promise<ActionResult> {
  const guard = await requireAdmin();
  if ("ok" in guard && guard.ok === false) return { ok: false, error: guard.error };
  const ctx = guard as EtablissementContext;

  try {
    const request = await db.departmentTransferRequest.findUnique({
      where: { id: requestId },
      include: {
        student: { select: { id: true, userId: true, user: { select: { email: true, fullName: true } } } },
        fromDepartment: { select: { code: true, universityId: true } },
        toDepartment: { select: { code: true, universityId: true } },
      },
    });
    if (!request) return { ok: false, error: "Demande de transfert introuvable." };
    if (request.fromDepartment.universityId !== ctx.universityId || request.toDepartment.universityId !== ctx.universityId) {
      return { ok: false, error: "Demande hors du périmètre de votre établissement." };
    }
    if (request.status !== "PENDING") {
      return { ok: false, error: "Cette demande a déjà été arbitrée par la Direction des Stages." };
    }

    await db.$transaction([
      db.departmentTransferRequest.update({
        where: { id: requestId },
        data: { status: approved ? "APPROVED" : "REJECTED" },
      }),
      ...(approved
        ? [
            db.studentProfile.update({
              where: { id: request.studentId },
              data: { departmentId: request.toDepartmentId },
            }),
            // Les stages ACTIFS suivent l'étudiant dans son nouveau département.
            db.intern.updateMany({
              where: { studentId: request.studentId, status: "ACTIF" },
              data: { departmentId: request.toDepartmentId },
            }),
          ]
        : []),
    ]);

    // Notification de la décision à l'étudiant (non bloquant).
    void sendTransferDecision({
      studentEmail: request.student.user.email,
      studentName: request.student.user.fullName,
      approved,
      fromCode: request.fromDepartment.code,
      toCode: request.toDepartment.code,
    }).catch(() => undefined);
    // Notification interne : décision de transfert à l'étudiant + chefs concernés.
    if (request.student.userId) {
      void createNotification({
        userId: request.student.userId,
        type: "TRANSFERT",
        title: approved ? "Transfert approuvé" : "Transfert refusé",
        message: approved
          ? `Votre transfert du département ${request.fromDepartment.code} vers ${request.toDepartment.code} est approuvé — votre dossier est désormais rattaché au nouveau département.`
          : `Votre demande de transfert vers ${request.toDepartment.code} a été refusée par la Direction des Stages.`,
        link: "/etudiant/historique",
      }).catch(() => undefined);
    }
    await notifyManyUsers(await getChefUserIdsForDepartmentId(request.toDepartmentId), {
      type: "TRANSFERT",
      title: approved ? "Nouvel étudiant transféré" : "Transfert refusé",
      message: approved
        ? `${request.student.user.fullName} rejoint votre département (${request.fromDepartment.code} → ${request.toDepartment.code}).`
        : `Demande de transfert de ${request.student.user.fullName} refusée par la Direction des Stages.`,
      link: "/chef-departement/etudiants",
    });

    revalidateAll();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible d'enregistrer la décision de transfert." };
  }
}

/* ---------- Visa institutionnel des PV de jury ---------- */

/**
 * Appose le visa institutionnel final sur un PV de jury transmis par le Chef
 * de Département (pvVisaStatus SUBMITTED → VISA_OK) puis notifie le Chef du
 * département concerné par e-mail.
 */
export async function grantPvVisa(internId: string): Promise<ActionResult> {
  const guard = await requireAdmin();
  if ("ok" in guard && guard.ok === false) return { ok: false, error: guard.error };
  const ctx = guard as EtablissementContext;

  try {
    const intern = await db.intern.findUnique({
      where: { id: internId },
      select: {
        id: true,
        name: true,
        universityId: true,
        departmentId: true,
        defenseStatus: true,
        finalDefenseGrade: true,
        finalMention: true,
        pvVisaStatus: true,
      },
    });
    if (!intern || intern.universityId !== ctx.universityId) {
      return { ok: false, error: "Stage introuvable dans votre établissement." };
    }
    if (intern.defenseStatus !== "DEFENDED") {
      return { ok: false, error: "La soutenance n'a pas encore été tenue — aucun PV à viser." };
    }
    if (intern.pvVisaStatus === "NONE") {
      return { ok: false, error: "Ce PV n'a pas encore été transmis par le Chef de Département." };
    }
    if (intern.pvVisaStatus === "VISA_OK") {
      return { ok: false, error: "Le visa institutionnel a déjà été apposé sur ce PV." };
    }

    const grade = intern.finalDefenseGrade ?? 0;
    const mention = intern.finalMention?.trim() || mentionForGrade(grade);

    await db.intern.update({
      where: { id: internId },
      data: { pvVisaStatus: "VISA_OK", pvVisaAt: new Date() },
    });

    // Notification au Chef de Département du stage (non bloquant).
    if (intern.departmentId) {
      const chef = await db.universityMember.findFirst({
        where: {
          role: "HEAD_OF_DEPARTMENT",
          universityId: ctx.universityId,
          departmentId: intern.departmentId,
        },
        include: { user: { select: { id: true, email: true, fullName: true } } },
        orderBy: { createdAt: "asc" },
      });
      if (chef) {
        void sendPvVisaConfirmed({
          chefEmail: chef.user.email,
          chefName: chef.user.fullName,
          studentName: intern.name,
          grade,
          mention,
        }).catch(() => undefined);
      }
      // Notification interne : PV de Jury visé par la Direction des Stages.
      await notifyManyUsers(
        chef?.user.id ? [chef.user.id] : await getChefUserIdsForDepartmentId(intern.departmentId),
        {
          type: "SOUTENANCE",
          title: "PV de Jury visé",
          message: `Le PV de soutenance de ${intern.name} (note ${grade}/20 — ${mention}) est visé par la Direction des Stages.`,
          link: "/chef-departement/soutenances",
        },
      );
    }

    revalidateAll();
    return { ok: true };
  } catch {
    return { ok: false, error: "Impossible d'apposer le visa institutionnel." };
  }
}
