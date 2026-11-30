/**
 * Constantes & règles de coordination pédagogique StageTrack (Piliers 2 & 3).
 * ---------------------------------------------------------------------------
 * Libellés normalisés des avenants, incidents, notes de service et règle de
 * détection des mémorants « en retard de thème » (> 21 jours sans thème
 * validé) partagée par le Chef de Département et le Maître de Mémoire.
 */

/** Libellés des types d'avenant de stage (InternshipAmendment.type). */
export const AMENDMENT_TYPE_LABELS: Record<string, string> = {
  PROLONGATION: "Prolongation de stage",
  TUTOR_CHANGE: "Changement de tuteur",
  MISSIONS_UPDATE: "Mise à jour des missions",
};

/** Libellés de gravité des incidents (InternshipIncident.severity). */
export const INCIDENT_SEVERITY_LABELS: Record<string, string> = {
  MEDIUM: "Gravité moyenne",
  HIGH: "Gravité élevée",
};

/** Cibles d'une note de service (DepartmentAnnouncement.targetAudience). */
export const ANNOUNCEMENT_AUDIENCE_LABELS: Record<string, string> = {
  SUPERVISORS_ONLY: "Maîtres de Mémoire uniquement",
  ALL_DEPARTMENT: "Toute la filière (étudiants + encadreurs)",
};

/** Seuil de détection d'un mémorant en retard de thème. */
export const THESIS_DELAY_DAYS = 21;

/** Nombre de jours entiers écoulés depuis une date. */
export function daysSince(date: Date, now: Date = new Date()): number {
  return Math.floor((now.getTime() - date.getTime()) / 86_400_000);
}

/**
 * Règle d'alerte « retard de thème » : le dossier de stage a plus de
 * THESIS_DELAY_DAYS jours et le thème n'est ni validé (TOPIC_APPROVED) ni
 * mené jusqu'au Bon à Soutenir (READY_TO_DEFEND). La date de référence est la
 * création du dossier de stage (approximation de la date d'affectation).
 */
export function isThesisDelayed(
  thesisStatus: string,
  createdAt: Date,
  now: Date = new Date(),
): boolean {
  if (thesisStatus === "TOPIC_APPROVED" || thesisStatus === "READY_TO_DEFEND") return false;
  return daysSince(createdAt, now) > THESIS_DELAY_DAYS;
}
