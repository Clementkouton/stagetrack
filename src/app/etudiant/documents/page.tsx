/**
 * Module 6 — Documents & Conventions : circuit de signature tripartite,
 * coffre-fort documentaire (StudentDocument), attestation de fin de stage
 * et consultation de l'évaluation finale.
 *
 * Nouveau — Circuit Officiel de Dépôt Final & Soutenance :
 *  - auto-création de la Convention du stage actif (avec verificationCode
 *    unique → immédiatement signable et téléchargeable en PDF QR) ;
 *  - bloc « Dépôt Officiel au Chef de Département & Soutenance »
 *    (finalReportUrl, DefenseStatus, requêtes DepartmentRequest).
 */
import { db } from "@/lib/db";
import { getSessionDemoStudent } from "@/lib/etudiant-seed";
import { repairAcceptedStudentInternships, ensureConventionForIntern } from "@/lib/internship-ensure";
import { DbErrorInline } from "@/components/etudiant/shell";
import { DocumentsClient, type DocumentsData } from "@/components/etudiant/documents-client";
import { DepotOfficiel, type DepotOfficielData, type DefenseStatusUi } from "@/components/etudiant/depot-officiel";

export const dynamic = "force-dynamic";

/**
 * Garantit qu'une convention existe pour chaque stage actif de l'étudiant :
 * délègue au helper partagé ensureConventionForIntern (verificationCode
 * unique → signature immédiate + PDF QR téléchargeable).
 */
async function ensureActiveInternConvention(studentId: string): Promise<void> {
  const actives = await db.intern.findMany({
    where: { studentId, status: { in: ["ACTIF", "TERMINE"] } },
    select: { id: true, conventions: { select: { id: true } } },
  });
  const missing = actives.filter((i) => i.conventions.length === 0);
  for (const intern of missing) {
    await ensureConventionForIntern(intern.id);
  }
}

async function loadDocuments(): Promise<{ ok: true; data: DocumentsData } | { ok: false; error: string }> {
  try {
    const student = await getSessionDemoStudent();
    // Réparation rétroactive : toute candidature acceptée obtient son stage ACTIF lié.
    await repairAcceptedStudentInternships(student.id);
    // Auto-création de la convention du stage actif si absente (idempotent).
    await ensureActiveInternConvention(student.id);

    const interns = await db.intern.findMany({ where: { studentId: student.id }, select: { id: true } });
    const internIds = interns.map((i) => i.id);

    const [conventions, documents, pastInterns] = await Promise.all([
      db.convention.findMany({
        where: internIds.length > 0 ? { internId: { in: internIds } } : { id: "___none___" },
        include: {
          company: { select: { name: true, city: true } },
          intern: { select: { position: true, universityId: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
      db.studentDocument.findMany({ where: { studentId: student.id }, orderBy: { uploadedAt: "desc" } }),
      db.intern.findMany({
        where: { studentId: student.id, status: "TERMINE" },
        include: { company: { select: { name: true } }, attestation: true, evaluation: true },
        orderBy: { endDate: "desc" },
      }),
    ]);

    return {
      ok: true,
      data: {
        conventions: conventions.map((c) => ({
          id: c.id,
          reference: c.reference,
          company: c.company.name,
          companyCity: c.company.city,
          position: c.intern?.position ?? c.position,
          university: c.university,
          status: c.status as "SIGNEE" | "EN_ATTENTE",
          signedStudent: c.signedStudent,
          signedCompany: c.signedCompany,
          signedUniversity: c.signedUniversity,
          // Convention BIPARTITE : stage hors université (circuit à 2 signatures).
          isBipartite: c.intern?.universityId == null,
          startDateISO: c.startDate ? c.startDate.toISOString() : null,
          endDateISO: c.endDate ? c.endDate.toISOString() : null,
        })),
        documents: documents.map((d) => ({
          id: d.id,
          type: d.type,
          name: d.name,
          url: d.url,
          hasFile: Boolean(d.content),
          uploadedISO: d.uploadedAt.toISOString(),
        })),
        pastInterns: pastInterns.map((intern) => ({
          id: intern.id,
          position: intern.position,
          company: intern.company.name,
          startDateISO: intern.startDate.toISOString(),
          endDateISO: intern.endDate.toISOString(),
          attestation: intern.attestation
            ? {
                id: intern.attestation.id,
                reference: intern.attestation.reference,
                content: intern.attestation.content,
                generatedISO: intern.attestation.generatedAt.toISOString(),
              }
            : null,
          evaluation:
            intern.evaluation && intern.evaluation.finalized
              ? {
                  technique: intern.evaluation.technique,
                  ponctualite: intern.evaluation.ponctualite,
                  autonomie: intern.evaluation.autonomie,
                  espritEquipe: intern.evaluation.espritEquipe,
                  appreciation: intern.evaluation.appreciation,
                }
              : null,
        })),
      },
    };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Erreur de base de données" };
  }
}

/** Charge le circuit officiel : Chef destinataire, DefenseStatus, requêtes. */
async function loadDepotOfficiel(): Promise<DepotOfficielData | null> {
  try {
    const student = await getSessionDemoStudent();
    const profile = await db.studentProfile.findUnique({
      where: { id: student.id },
      select: { departmentId: true },
    });

    // Stagiaire professionnel (hors université) : aucun dépôt au Chef de
    // Département ni circuit de soutenance — le bloc est masqué intégralement.
    if (!profile?.departmentId) return null;

    const [chef, intern] = await Promise.all([
      profile?.departmentId
        ? db.universityMember.findFirst({
            where: { departmentId: profile.departmentId, role: "HEAD_OF_DEPARTMENT" },
            include: {
              user: { select: { fullName: true, email: true } },
              department: { select: { name: true, code: true } },
            },
          })
        : Promise.resolve(null),
      db.intern.findFirst({
        where: { studentId: student.id, status: "ACTIF" },
        orderBy: { startDate: "desc" },
        select: {
          id: true,
          thesisTitle: true,
          defenseStatus: true,
          finalReportUrl: true,
          depositedAt: true,
          departmentRemark: true,
          defenseDate: true,
          defenseRoom: true,
          juryPresident: true,
          juryExaminer: true,
          finalDefenseGrade: true,
          finalMention: true,
          thesisSupervisor: { select: { user: { select: { fullName: true } } } },
        },
      }),
    ]);

    const requests = await db.departmentRequest.findMany({
      where: { studentId: student.id },
      orderBy: { createdAt: "desc" },
      take: 20,
    });

    return {
      internId: intern?.id ?? null,
      chef: chef
        ? {
            fullName: chef.user.fullName,
            title: chef.title ?? "Chef de Département",
            email: chef.user.email,
            departmentName: chef.department?.name ?? null,
            departmentCode: chef.department?.code ?? null,
          }
        : null,
      defense: intern
        ? {
            status: intern.defenseStatus as DefenseStatusUi,
            finalReportUrl: intern.finalReportUrl,
            depositedAtISO: intern.depositedAt ? intern.depositedAt.toISOString() : null,
            departmentRemark: intern.departmentRemark,
            defenseDateISO: intern.defenseDate ? intern.defenseDate.toISOString() : null,
            defenseRoom: intern.defenseRoom,
            juryPresident: intern.juryPresident,
            juryExaminer: intern.juryExaminer,
            supervisorName: intern.thesisSupervisor?.user.fullName ?? null,
            finalDefenseGrade: intern.finalDefenseGrade,
            finalMention: intern.finalMention,
            thesisTitle: intern.thesisTitle,
          }
        : null,
      requests: requests.map((r) => ({
        id: r.id,
        subject: r.subject,
        message: r.message,
        status: r.status as "PENDING" | "APPROVED" | "REJECTED",
        adminReply: r.adminReply,
        createdAtISO: r.createdAt.toISOString(),
        repliedAtISO: r.updatedAt.toISOString(),
      })),
    };
  } catch {
    return null;
  }
}

export default async function StudentDocumentsPage() {
  const result = await loadDocuments();
  if (!result.ok) return <DbErrorInline message={result.error} />;
  const depot = await loadDepotOfficiel();

  return (
    <div className="mx-auto w-full max-w-6xl">
      <DocumentsClient data={result.data} />
      {depot ? <DepotOfficiel data={depot} /> : null}
    </div>
  );
}
