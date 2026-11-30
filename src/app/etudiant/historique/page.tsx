/**
 * Onglet « Historique & Archives » — parcours académique complet de
 * l'étudiant : tous ses stages (toutes années académiques), attestations &
 * conventions archivées, candidatures clôturées, demande de transfert
 * éventuelle, export CSV du parcours et impression du bilan.
 *
 * Le filtre par année est porté par le paramètre d'URL `?annee=…` (ou "ALL")
 * afin que la sélection reste partageable et re-rendue côté serveur.
 */
import type { Metadata } from "next";
import { getSessionDemoStudent } from "@/lib/etudiant-seed";
import { academicYearOptions, computeCurrentAcademicYear } from "@/lib/academic-year";
import { loadStudentArchives, type StudentArchivesData } from "@/lib/etudiant-data";
import { DbErrorInline } from "@/components/etudiant/shell";
import { HistoriqueClient } from "@/components/etudiant/historique-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Historique & Archives — StageTrack",
  description:
    "Parcours académique complet de l'étudiant : stages par année académique, attestations et conventions archivées, candidatures clôturées, export CSV et bilan imprimable.",
  robots: { index: false },
};

interface HistoriqueResult {
  ok: boolean;
  data?: StudentArchivesData;
  years?: string[];
  error?: string;
}

async function loadHistorique(year: string): Promise<HistoriqueResult> {
  try {
    const student = await getSessionDemoStudent();
    const data = await loadStudentArchives(student.id, year, {
      fullName: student.fullName,
      matricule: student.matricule,
      schoolName: student.universityName,
    });
    return {
      ok: true,
      data,
      years: academicYearOptions(computeCurrentAcademicYear()),
    };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Erreur de base de données" };
  }
}

export default async function StudentHistoriquePage({
  searchParams,
}: {
  searchParams: Promise<{ annee?: string }>;
}) {
  const params = await searchParams;
  const year = params.annee ?? "ALL";
  const result = await loadHistorique(year);

  if (!result.ok || !result.data) {
    return <DbErrorInline message={result.error ?? "Erreur de chargement des archives."} />;
  }

  return (
    <HistoriqueClient
      data={result.data}
      selectedYear={year}
      years={result.years ?? []}
    />
  );
}
