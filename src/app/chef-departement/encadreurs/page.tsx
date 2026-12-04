/**
 * Maîtres de Mémoire (Chef de Département) : liste des encadreurs du
 * département, charge d'encadrement (X / 6), création de comptes
 * ACADEMIC_SUPERVISOR (mot de passe temporaire copiable + réinitialisation).
 *
 * Coordination pédagogique (nouveau) : suggestions d'affectations équilibrées
 * assistées par IA pour les mémorants sans Maître de Mémoire, et alertes
 * « thème non validé (J+X) » avec relance Gmail de l'encadreur.
 */
import { db } from "@/lib/db";
import { getEtablissementContext, getSupervisorsData, type SupervisorRow } from "@/lib/etablissement-data";
import { daysSince, isThesisDelayed } from "@/lib/coordination";
import { EncadreursClient, type EncadreursCoordination, type EncadreursPayload } from "@/components/etablissement/encadreurs-client";
import { EtabDbError } from "@/components/etablissement/shell";

export const dynamic = "force-dynamic";

export default async function ChefEncadreursPage() {
  const ctx = await getEtablissementContext();
  if (!ctx) return <EtabDbError message="Base de données inaccessible." />;

  let rows: SupervisorRow[];
  try {
    rows = await getSupervisorsData(ctx);
  } catch (error) {
    return <EtabDbError message={error instanceof Error ? error.message : "Erreur de base de données"} />;
  }

  /* Coordination pédagogique : mémorants sans encadreur + alertes « retard thème ». */
  let coordination: EncadreursCoordination | null = null;
  try {
    const interns = await db.intern.findMany({
      where: { departmentId: ctx.departmentId ?? "__none__", status: "ACTIF", studentId: { not: null }, deletedAt: null },
      select: {
        id: true,
        name: true,
        matricule: true,
        thesisTitle: true,
        thesisStatus: true,
        thesisSupervisorId: true,
        lastReminderSentAt: true,
        createdAt: true,
        student: { select: { specialty: true, level: true } },
        thesisSupervisor: { select: { user: { select: { fullName: true } } } },
      },
      orderBy: { matricule: "asc" },
      take: 120,
    });

    const unassigned = interns
      .filter((i) => !i.thesisSupervisorId)
      .slice(0, 40)
      .map((i) => ({
        internId: i.id,
        studentName: i.name,
        matricule: i.matricule,
        specialty: i.student?.specialty ?? null,
        level: i.student?.level ?? null,
      }));

    const delayed = interns
      .filter((i) => i.thesisSupervisorId !== null && isThesisDelayed(i.thesisStatus, i.createdAt))
      .slice(0, 20)
      .map((i) => ({
        internId: i.id,
        studentName: i.name,
        matricule: i.matricule,
        supervisorName: i.thesisSupervisor?.user.fullName ?? null,
        daysLate: daysSince(i.createdAt),
        lastReminderISO: i.lastReminderSentAt ? i.lastReminderSentAt.toISOString() : null,
      }));

    coordination = {
      unassigned,
      supervisors: rows.map((s) => ({
        memberId: s.memberId,
        fullName: s.fullName,
        workload: s.workload,
        maxWorkload: s.maxWorkload,
      })),
      delayed,
    };
  } catch {
    coordination = null;
  }

  const payload: EncadreursPayload = {
    departmentName: ctx.departmentName,
    departmentCode: ctx.departmentCode,
    universityAcronym: ctx.universityAcronym,
    supervisors: rows,
    coordination: coordination ?? undefined,
  };
  return <EncadreursClient payload={payload} />;
}
