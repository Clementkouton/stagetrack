/**
 * Journal d'activité multi-acteurs StageTrack → console stagetrack-admin.
 * -----------------------------------------------------------------------
 * `logActivity()` alimente la table `ActivityLog` de la base Neon PARTAGÉE :
 * la console d'administration lit ces événements en temps réel pour suivre
 * l'activité de chaque espace (Étudiant, Entreprise, Tuteur, Université,
 * Chef de Département, Maître de Mémoire).
 *
 * NON BLOQUANT : toute erreur est silencieusement ignorée — une panne de
 * journalisation ne doit jamais faire échouer l'action métier de
 * l'utilisateur.
 */
import type { LogActorCategory } from "@prisma/client";
import { db } from "@/lib/db";

export interface LogActivityInput {
  /** Catégorie d'acteur (enum LogActorCategory partagé avec l'admin). */
  category: LogActorCategory;
  /** Id de l'utilisateur concerné (User.id) si acteur humain, sinon null. */
  actorUserId: string | null;
  /** Nom lisible affiché dans la console admin. */
  actorName: string;
  /** E-mail de l'acteur (si connu). */
  actorEmail?: string | null;
  /** Code technique : AUTH_LOGIN, CANDIDATURE_SUBMITTED, OFFER_PUBLISHED… */
  action: string;
  /** Détail lisible affiché dans la console admin. */
  description: string;
  /** Type de cible : "Offer", "Convention", "Candidature"… */
  targetType?: string | null;
  /** Id de la cible. */
  targetId?: string | null;
}

export async function logActivity(input: LogActivityInput): Promise<void> {
  try {
    await db.activityLog.create({
      data: {
        category: input.category,
        actorUserId: input.actorUserId,
        actorName: input.actorName,
        actorEmail: input.actorEmail ?? null,
        action: input.action,
        description: input.description,
        targetType: input.targetType ?? null,
        targetId: input.targetId ?? null,
      },
    });
  } catch (error) {
    // Journalisation silencieuse : jamais bloquante pour l'utilisateur.
    console.error(
      "[activity-logger] Écriture ActivityLog impossible :",
      error instanceof Error ? error.message : error,
    );
  }
}
