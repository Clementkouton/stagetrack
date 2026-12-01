"use client";

/**
 * Formulaire de contact public (/contact) — client component.
 * ------------------------------------------------------------
 * Champs : Nom complet, E-mail, Profil (Étudiant / Entreprise / Université /
 * Autre), Sujet, Message. Appelle la Server Action `submitContactForm`
 * (envoi réel nodemailer → GMAIL_USER) et affiche une confirmation visuelle
 * immédiate (bandeau de succès ou d'erreur + toast).
 */
import { useState, useTransition } from "react";
import {
  IconCheck,
  IconCircleCheck,
  IconLoader2,
  IconSend,
} from "@tabler/icons-react";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { submitContactForm } from "@/app/contact/actions";

const PROFILES = ["Étudiant", "Entreprise", "Université", "Autre"] as const;

const inputClasses =
  "h-11 w-full rounded-xl border border-slate-200/80 bg-slate-50/60 px-3.5 text-[13px] text-ink placeholder:text-slate-400 transition-colors focus:border-brand/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand/15";

export function ContactForm() {
  const { toast } = useToast();
  const [pending, startTransition] = useTransition();
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (formData: FormData): void => {
    setError(null);
    startTransition(async () => {
      const result = await submitContactForm(formData);
      if (result.ok) {
        setSuccess(result.message);
        toast({
          title: "Message envoyé",
          description: "Nous revenons vers vous très vite.",
        });
      } else {
        setError(result.message);
        toast({
          title: "Envoi impossible",
          description: result.message,
          variant: "destructive",
        });
      }
    });
  };

  if (success) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex h-full flex-col items-center justify-center rounded-2xl border border-brand/20 bg-gradient-to-b from-brand-50 to-white px-6 py-14 text-center"
      >
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-brand text-white shadow-lg shadow-brand/25">
          <IconCircleCheck size={34} />
        </span>
        <h3 className="mt-5 text-lg font-extrabold text-ink">Message envoyé !</h3>
        <p className="mt-2 max-w-md text-pretty text-[13px] leading-relaxed text-body">{success}</p>
        <button
          type="button"
          onClick={() => setSuccess(null)}
          className="mt-6 inline-flex items-center gap-2 rounded-xl border-2 border-brand/25 bg-white px-5 py-2.5 text-[13px] font-semibold text-brand transition-all duration-200 hover:border-brand hover:bg-brand/5"
        >
          <IconSend size={15} />
          Envoyer un autre message
        </button>
      </div>
    );
  }

  return (
    <form
      action={handleSubmit}
      className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm sm:p-7"
      aria-label="Formulaire de contact StageTrack"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {/* Nom complet */}
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-semibold text-ink">
            Nom complet <span className="text-gold-dark">*</span>
          </span>
          <input
            name="fullName"
            type="text"
            required
            minLength={2}
            maxLength={120}
            placeholder="Ex. Marie Agbodjan"
            className={inputClasses}
            autoComplete="name"
          />
        </label>

        {/* E-mail */}
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-semibold text-ink">
            Adresse e-mail <span className="text-gold-dark">*</span>
          </span>
          <input
            name="email"
            type="email"
            required
            maxLength={160}
            placeholder="vous@exemple.com"
            className={inputClasses}
            autoComplete="email"
          />
        </label>

        {/* Profil */}
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-semibold text-ink">
            Vous êtes <span className="text-gold-dark">*</span>
          </span>
          <select
            name="profile"
            required
            defaultValue="Étudiant"
            className={cn(inputClasses, "appearance-none")}
          >
            {PROFILES.map((profile) => (
              <option key={profile} value={profile}>
                {profile}
              </option>
            ))}
          </select>
        </label>

        {/* Sujet */}
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-semibold text-ink">
            Sujet <span className="text-gold-dark">*</span>
          </span>
          <input
            name="subject"
            type="text"
            required
            minLength={3}
            maxLength={160}
            placeholder="Ex. Partenariat, problème de compte, question…"
            className={inputClasses}
          />
        </label>
      </div>

      {/* Message */}
      <label className="mt-4 block">
        <span className="mb-1.5 block text-[13px] font-semibold text-ink">
          Votre message <span className="text-gold-dark">*</span>
        </span>
        <textarea
          name="message"
          required
          minLength={10}
          maxLength={4000}
          rows={6}
          placeholder="Décrivez votre demande le plus précisément possible…"
          className="w-full rounded-xl border border-slate-200/80 bg-slate-50/60 px-3.5 py-3 text-[13px] leading-relaxed text-ink placeholder:text-slate-400 transition-colors focus:border-brand/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand/15"
        />
      </label>

      {/* Erreur éventuelle */}
      {error && (
        <p
          role="alert"
          className="mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] font-semibold text-red-700"
        >
          {error}
        </p>
      )}

      {/* Envoi */}
      <button
        type="submit"
        disabled={pending}
        className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-6 py-3.5 text-[13px] font-semibold text-white shadow-lg shadow-brand/25 transition-all duration-200 hover:bg-brand-dark disabled:cursor-wait disabled:opacity-70"
      >
        {pending ? (
          <>
            <IconLoader2 size={16} className="animate-spin" />
            Envoi en cours…
          </>
        ) : (
          <>
            <IconSend size={16} />
            Envoyer le message
            <IconCheck size={15} className="opacity-70" />
          </>
        )}
      </button>
      <p className="mt-3 text-center text-[13px] text-slate-400">
        Votre message part directement vers la boîte support StageTrack. Aucune
        donnée n&apos;est revendue ni utilisée à des fins commerciales.
      </p>
    </form>
  );
}
