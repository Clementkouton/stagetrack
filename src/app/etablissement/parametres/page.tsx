/**
 * Vue 7 — Paramètres & Profil :
 *  - ADMIN_SCHOOL : édition du nom, du sigle et de la ville de l'établissement ;
 *  - HEAD_OF_DEPARTMENT / ACADEMIC_SUPERVISOR : « Mon profil » — onboarding en
 *    3 étapes à la première connexion (photo/avatar, fonction, mot de passe)
 *    (profileCompleted = false → ?onboarding=1).
 */
import { db } from "@/lib/db";
import { getEtablissementContext } from "@/lib/etablissement-data";
import { academicYearOptions } from "@/lib/academic-year";
import { getAcademicCalendar } from "@/lib/etablissement-coordination";
import {
  ParametresClient,
  MemberProfileClient,
  type ParametresPayload,
  type MemberProfilePayload,
} from "@/components/etablissement/parametres-client";
import { CalendrierAcademiqueClient } from "@/components/etablissement/calendrier-academique-client";
import { EtabDbError } from "@/components/etablissement/shell";

export const dynamic = "force-dynamic";

export default async function EtablissementParametresPage({
  searchParams,
}: {
  searchParams: Promise<{ onboarding?: string }>;
}) {
  const ctx = await getEtablissementContext();
  if (!ctx) return <EtabDbError message="Base de données inaccessible." />;

  const { onboarding } = await searchParams;
  const isOnboarding = onboarding === "1";

  if (ctx.role === "ADMIN_SCHOOL") {
    const payload: ParametresPayload = {
      name: ctx.universityName,
      acronym: ctx.universityAcronym,
      city: ctx.universityCity ?? "",
      logoUrl: ctx.universityLogoUrl,
      memberName: ctx.memberName,
      memberEmail: ctx.memberEmail,
      isOnboarding,
    };

    // Calendrier académique global (année en cours, fenêtre de stage, échéance
    // des conventions, session de soutenance) — axe Direction des Stages.
    const calendar = await getAcademicCalendar(ctx.universityId);

    return (
      <div className="space-y-6">
        <ParametresClient payload={payload} />
        <CalendrierAcademiqueClient data={calendar} yearOptions={academicYearOptions()} />
      </div>
    );
  }

  // Avatar du membre de session (rattaché au compte réel, pas à la prévisualisation).
  const sessionUser = await db.user.findUnique({
    where: { id: ctx.sessionUserId },
    select: { avatarUrl: true },
  });

  const payload: MemberProfilePayload = {
    memberName: ctx.memberName,
    memberEmail: ctx.memberEmail,
    memberTitle: ctx.memberTitle,
    memberAvatarUrl: sessionUser?.avatarUrl ?? null,
    role: ctx.role,
    departmentName: ctx.departmentName,
    universityName: ctx.universityName,
    universityAcronym: ctx.universityAcronym,
    isOnboarding,
    homeHref:
      ctx.role === "ACADEMIC_SUPERVISOR"
        ? "/maitre-memoire/dashboard"
        : "/chef-departement/dashboard",
  };
  return <MemberProfileClient payload={payload} />;
}
