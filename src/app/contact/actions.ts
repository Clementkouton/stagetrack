"use server";

/**
 * Server Action du formulaire de contact public (/contact).
 * -----------------------------------------------------------
 * Validation stricte (zod) + rate-limit anti-spam (3 messages / 10 min / IP)
 * + assainissement des champs (neutralisation HTML/JS avant émission) puis
 * envoi réel d'un e-mail vers la boîte support (GMAIL_USER) via le module
 * mailer (nodemailer / Gmail SMTP). En mode dégradé (SMTP non configuré),
 * le message est journalisé en console et la confirmation reste affichée
 * à l'utilisateur.
 */
import { headers } from "next/headers";
import { z } from "zod";
import { db } from "@/lib/db";
import { sendContactMessage } from "@/lib/mailer";
import {
  CONTACT_BLOCKED_MESSAGE,
  RATE_LIMITS,
  clientIpFromHeaders,
  contactKey,
  hitRateLimit,
} from "@/lib/rate-limit";
import { sanitizeEmail, sanitizeText } from "@/lib/sanitize";

const contactSchema = z.object({
  fullName: z.string().trim().min(2, "Indiquez votre nom complet.").max(120),
  email: z.string().trim().email("Adresse e-mail invalide.").max(160),
  profile: z.enum(["Étudiant", "Entreprise", "Université", "Autre"]),
  subject: z.string().trim().min(3, "Précisez le sujet de votre message.").max(160),
  message: z
    .string()
    .trim()
    .min(10, "Votre message doit contenir au moins 10 caractères.")
    .max(4000),
});

export interface ContactActionResult {
  ok: boolean;
  /** Message de confirmation ou d'erreur affiché sous le formulaire. */
  message: string;
  /** true si l'e-mail est réellement parti via SMTP (vs mode dégradé). */
  emailed: boolean;
}

export async function submitContactForm(formData: FormData): Promise<ContactActionResult> {
  // 1. Anti-spam : 3 messages max / 10 min / IP (avant toute autre traitement).
  const store = await headers();
  const ip = clientIpFromHeaders(store);
  const rl = hitRateLimit(contactKey(ip), RATE_LIMITS.CONTACT.limit, RATE_LIMITS.CONTACT.windowMs);
  if (!rl.allowed) {
    return { ok: false, emailed: false, message: CONTACT_BLOCKED_MESSAGE };
  }

  // 2. Validation structurelle (zod).
  const parsed = contactSchema.safeParse({
    fullName: formData.get("fullName"),
    email: formData.get("email"),
    profile: formData.get("profile"),
    subject: formData.get("subject"),
    message: formData.get("message"),
  });
  if (!parsed.success) {
    return {
      ok: false,
      emailed: false,
      message: parsed.error.issues[0]?.message ?? "Formulaire incomplet ou invalide.",
    };
  }

  // 3. Assainissement défensif : neutralisation de tout fragment HTML/JS
  //    avant insertion dans le corps de l'e-mail (mode HTML et console).
  const fullName = sanitizeText(parsed.data.fullName, 120);
  const email = sanitizeEmail(parsed.data.email);
  const subject = sanitizeText(parsed.data.subject, 160);
  const message = sanitizeText(parsed.data.message, 4000);
  if (fullName.length < 2 || subject.length < 3 || message.length < 10) {
    return {
      ok: false,
      emailed: false,
      message: "Le message contient des caractères non autorisés (HTML ou scripts) — réécrivez-le en texte simple.",
    };
  }

  try {
    // Alimentation TEMPS RÉEL de la console d'administration (stagetrack-admin) :
    // chaque message de contact crée un SupportTicket dans la base Neon partagée,
    // traité ensuite depuis le centre de supervision (réponse par e-mail Gmail).
    try {
      await db.supportTicket.create({
        data: {
          senderName: fullName,
          senderEmail: email,
          profileType: parsed.data.profile,
          subject,
          message,
          category: "OTHER",
          status: "OPEN",
        },
      });
    } catch (ticketError) {
      // Non bloquant : l'e-mail part même si la création du ticket échoue.
      console.error(
        "[contact] Création du SupportTicket impossible :",
        ticketError instanceof Error ? ticketError.message : ticketError,
      );
    }

    const emailed = await sendContactMessage({
      fullName,
      email,
      profile: parsed.data.profile,
      subject,
      message,
    });
    return {
      ok: true,
      emailed,
      message: emailed
        ? `Merci ${fullName} ! Votre message est bien parti — notre équipe vous répond à ${email} sous 48 h ouvrées.`
        : `Merci ${fullName} ! Votre message a été enregistré. (Mode démonstration : SMTP non configuré, le message est visible dans les journaux du serveur.)`,
    };
  } catch (error) {
    console.error(
      "[contact] Échec d'envoi du message :",
      error instanceof Error ? error.message : error,
    );
    return {
      ok: false,
      emailed: false,
      message:
        "Une erreur technique est survenue lors de l'envoi. Réessayez dans un instant ou écrivez directement à stagetrack.insti@gmail.com.",
    };
  }
}
