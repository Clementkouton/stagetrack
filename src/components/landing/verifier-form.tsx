"use client";

/**
 * Formulaire de saisie du code de vérification (page /verifier).
 * Normalise la saisie (espaces, casse), contrôle le format minimal puis
 * redirige vers la page de résultat /verifier/[code].
 */
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { IconArrowRight, IconLoader2, IconQrcode } from "@tabler/icons-react";
import { cn } from "@/lib/utils";

export function VerifierForm() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const normalized = code.trim().replace(/\s+/g, "");
    if (normalized.length < 6) {
      setError("Le code de vérification contient au moins 6 caractères — vérifiez la saisie.");
      return;
    }
    setError(null);
    setPending(true);
    window.location.assign(`/verifier/${encodeURIComponent(normalized)}`);
  };

  return (
    <form onSubmit={onSubmit} className="mx-auto w-full max-w-xl" noValidate>
      <label htmlFor="verification-code" className="sr-only">
        Code de vérification du document
      </label>
      <div
        className={cn(
          "flex flex-col gap-3 rounded-2xl border bg-white p-3 shadow-[0_16px_40px_-16px_rgba(11,57,60,0.2)] sm:flex-row sm:items-center",
          error ? "border-red-300" : "border-slate-200/80",
        )}
      >
        <span className="pointer-events-none absolute" aria-hidden />
        <div className="relative flex flex-1 items-center">
          <IconQrcode size={19} className="pointer-events-none absolute left-3.5 text-slate-400" />
          <input
            id="verification-code"
            name="code"
            type="text"
            inputMode="text"
            autoComplete="off"
            spellCheck={false}
            value={code}
            onChange={(e) => {
              setCode(e.target.value);
              if (error) setError(null);
            }}
            placeholder="Collez le code figurant sous le QR Code…"
            className="h-12 w-full rounded-xl border border-slate-200/80 bg-slate-50/60 pl-11 pr-3 font-mono text-[13px] tracking-wide text-ink placeholder:font-sans placeholder:tracking-normal placeholder:text-slate-400 transition-colors focus:border-brand/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand/15"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "verification-error" : undefined}
          />
        </div>
        <button
          type="submit"
          disabled={pending || code.trim().length === 0}
          className={cn(
            "inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-xl px-6 text-[13px] font-semibold text-white transition-all duration-200",
            pending || code.trim().length === 0
              ? "cursor-not-allowed bg-slate-300"
              : "bg-brand shadow-md shadow-brand/20 hover:bg-brand-dark",
          )}
        >
          {pending ? (
            <IconLoader2 size={17} className="animate-spin" />
          ) : (
            <IconArrowRight size={17} />
          )}
          Vérifier le document
        </button>
      </div>
      {error && (
        <p id="verification-error" role="alert" className="mt-2.5 text-center text-[13px] font-medium text-red-600">
          {error}
        </p>
      )}
    </form>
  );
}
