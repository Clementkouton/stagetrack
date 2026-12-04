import type { Metadata } from "next";
import { IconDatabaseOff } from "@tabler/icons-react";
import { db } from "@/lib/db";
import { getSessionDemoStudent } from "@/lib/etudiant-seed";
import { getStudentAlerts, type StudentAlert } from "@/lib/etudiant-data";
import { EtudiantShell, type ShellStudent } from "@/components/etudiant/shell";
import { MaintenanceScreen } from "@/components/system/maintenance-screen";
import { getSystemConfig } from "@/lib/system-config";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Espace Étudiant — StageTrack",
  description:
    "Espace étudiant StageTrack : offres de stage avec score de compatibilité IA, suivi des candidatures, Studio Carrière IA (Groq), suivi du stage actif, conventions et profil académique.",
  robots: { index: false },
};

interface ProfessionalHost {
  companyName: string;
  companyLogoUrl: string | null;
}

interface ShellData {
  ok: boolean;
  student?: ShellStudent;
  alerts?: StudentAlert[];
  /** Stagiaire professionnel recruté hors cursus universitaire (profil sans université ni département). */
  professional?: ProfessionalHost | null;
  error?: string;
}

async function loadShellData(): Promise<ShellData> {
  try {
    const student = await getSessionDemoStudent();
    const alerts = await getStudentAlerts(student.id);

    /* Mode « Espace Stagiaire Entreprise » : le profil n'est rattaché à
       aucune université ni département (stage professionnel / perfectionnement
       / hors cursus). L'hôte est la société du stage actif (ou le plus récent). */
    let professional: ProfessionalHost | null = null;
    if (!student.universityId && !student.departmentId) {
      const intern = await db.intern.findFirst({
        where: { studentId: student.id, deletedAt: null },
        orderBy: { createdAt: "desc" },
        select: { company: { select: { name: true, logoUrl: true } } },
      });
      if (intern) {
        professional = {
          companyName: intern.company.name,
          companyLogoUrl: intern.company.logoUrl,
        };
      }
    }

    return {
      ok: true,
      student: {
        fullName: student.fullName,
        matricule: student.matricule,
        schoolName: student.universityName,
        fieldOfStudy: student.fieldOfStudy,
        level: student.level,
        email: student.email,
      },
      alerts,
      professional,
    };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Erreur inconnue" };
  }
}

export default async function EtudiantLayout({ children }: { children: React.ReactNode }) {
  // Mode maintenance activé depuis la console admin stagetrack-admin :
  // l'écran de maintenance remplace tout le contenu de l'espace.
  const { maintenanceMode, maintenanceMessage } = await getSystemConfig();
  if (maintenanceMode) {
    return <MaintenanceScreen message={maintenanceMessage} />;
  }

  const data = await loadShellData();

  if (!data.ok || !data.student) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] px-4">
        <div className="w-full max-w-lg rounded-2xl border border-slate-200/80 bg-white p-8 text-center shadow-sm">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50">
            <IconDatabaseOff size={26} className="text-brand" />
          </span>
          <h1 className="mt-4 break-words text-lg font-bold text-ink">Connexion à la base impossible</h1>
          <p className="mt-2 text-[13px] leading-relaxed text-body">
            L&apos;espace étudiant nécessite la base <strong>PostgreSQL / Neon</strong>. Vérifiez que les variables
            <code className="mx-1 rounded bg-slate-100 px-1.5 py-0.5 text-xs">DATABASE_URL</code> et
            <code className="mx-1 rounded bg-slate-100 px-1.5 py-0.5 text-xs">DIRECT_URL</code>
            sont définies dans votre fichier <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">.env</code>,
            puis exécutez <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">npx prisma db push</code>.
          </p>
          <p className="mt-4 rounded-lg bg-slate-50 p-3 text-left text-xs text-slate-700">{data.error}</p>
        </div>
      </div>
    );
  }

  return (
    <EtudiantShell
      student={data.student}
      alerts={data.alerts ?? []}
      professional={data.professional ?? null}
    >
      {children}
    </EtudiantShell>
  );
}
