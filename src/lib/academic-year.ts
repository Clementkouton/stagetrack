/**
 * Utilitaires « année académique » StageTrack.
 * ---------------------------------------------------------------------------
 * L'année académique béninoise court de septembre N à août N+1 et s'écrit
 * « N-N+1 » (ex. « 2026-2027 »). Ces helpers alimentent le filtrage par
 * promotion dans les 6 espaces personnels (onglet Historique & Archives),
 * le paramétrage du calendrier académique (Direction des Stages) et les
 * comptes à rebours J-X des notes de service du département.
 */

/** Valeur par défaut du champ Prisma `academicYear` / `currentAcademicYear`. */
export const DEFAULT_ACADEMIC_YEAR = "2026-2027";

/** Calcule l'année académique en cours (bascule en septembre). */
export function computeCurrentAcademicYear(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = date.getMonth(); // 0 = janvier … 7 = août, 8 = septembre
  const start = m >= 8 ? y : y - 1;
  return `${start}-${start + 1}`;
}

/** Sélecteur « Historique » : année en cours + 3 promotions précédentes. */
export function academicYearOptions(current: string = computeCurrentAcademicYear()): string[] {
  const startYear = Number(current.split("-")[0] ?? yyyFallback());
  const options: string[] = [];
  for (let i = 0; i < 4; i += 1) options.push(`${startYear - i}-${startYear - i + 1}`);
  return options;
}

function yyyFallback(): string {
  return String(new Date().getFullYear());
}

/** Fragment Prisma réutilisable : filtre par année académique ("ALL" → tout). */
export function academicYearWhere(year: string | null | undefined): { academicYear?: string } {
  if (!year || year === "ALL") return {};
  return { academicYear: year };
}

/* ------------------------- Comptes à rebours J-X ------------------------- */

/** Jours restants avant l'échéance (négatif si dépassée). */
export function countdownDays(deadline: Date, now: Date = new Date()): number {
  const ms = deadline.getTime() - now.getTime();
  return Math.ceil(ms / 86_400_000);
}

/**
 * Libellé du compte à rebours : « J-12 », « Dernier jour », ou
 * « Échu depuis 3 j » si la date limite est passée. Null si pas d'échéance.
 */
export function countdownLabel(deadline: Date | null | undefined, now: Date = new Date()): string | null {
  if (!deadline) return null;
  const days = countdownDays(deadline, now);
  if (days < 0) return `Échu depuis ${Math.abs(days)} j`;
  if (days === 0) return "Dernier jour";
  return `J-${days}`;
}

/** Formate une date en français long (ex. « 12 mars 2027 »). */
export function formatDateFr(date: Date | null | undefined): string {
  if (!date) return "—";
  return new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric" }).format(date);
}

/** Formate une date + heure en français (ex. « 12/03/2027 à 14:30 »). */
export function formatDateTimeFr(date: Date | null | undefined): string {
  if (!date) return "—";
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
  }).format(date);
}

/** Mention officielle associée à une note finale /20 (PV de soutenance). */
export function mentionForGrade(grade: number): string {
  if (grade >= 16) return "Très Bien";
  if (grade >= 14) return "Bien";
  if (grade >= 12) return "Assez Bien";
  return "Passable";
}
