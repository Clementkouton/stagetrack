/**
 * Mon Profil (Chef de Département) : onboarding en 3 étapes à la première
 * connexion (?onboarding=1) — photo de profil (Vercel Blob / avatar auto),
 * titre officiel, changement de mot de passe (icône œil).
 */
import { db } from "@/lib/db";
import { getEtablissementContext } from "@/lib/etablissement-data";
import {
  MemberProfileClient,
  type MemberProfilePayload,
} from "@/components/etablissement/parametres-client";
import { EtabDbError } from "@/components/etablissement/shell";

export const dynamic = "force-dynamic";

export default async function ChefProfilPage({
  searchParams,
}: {
  searchParams: Promise<{ onboarding?: string }>;
}) {
  const ctx = await getEtablissementContext();
  if (!ctx) return <EtabDbError message="Base de données inaccessible." />;

  const { onboarding } = await searchParams;
  const sessionUser = await db.user.findUnique({
    where: { id: ctx.sessionUserId },
    select: { avatarUrl: true },
  });

  const payload: MemberProfilePayload = {
    memberName: ctx.memberName,
    memberEmail: ctx.memberEmail,
    memberTitle: ctx.memberTitle,
    memberAvatarUrl: sessionUser?.avatarUrl ?? null,
    role: "HEAD_OF_DEPARTMENT",
    departmentName: ctx.departmentName,
    universityName: ctx.universityName,
    universityAcronym: ctx.universityAcronym,
    isOnboarding: onboarding === "1",
    homeHref: "/chef-departement/dashboard",
  };
  return <MemberProfileClient payload={payload} />;
}
