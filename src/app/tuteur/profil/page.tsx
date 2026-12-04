/**
 * « Mon Profil » du Tuteur / Maître de Stage : onboarding en 3 étapes à la
 * première connexion (?onboarding=1) — photo de profil (Vercel Blob ou avatar
 * automatique), poste/téléphone, changement de mot de passe (icône œil).
 */
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { TuteurProfilClient, type TuteurProfilePayload } from "@/components/entreprise/tuteur-profil-client";

export const dynamic = "force-dynamic";

export default async function TuteurProfilPage({
  searchParams,
}: {
  searchParams: Promise<{ onboarding?: string }>;
}) {
  const { onboarding } = await searchParams;
  const sessionUser = await getSessionUser();
  if (!sessionUser?.teamMember) return null;

  const [member, company] = await Promise.all([
    db.teamMember.findUnique({ where: { id: sessionUser.teamMember.id } }),
    db.company.findFirst({
      where: { id: sessionUser.teamMember.companyId, deletedAt: null },
      select: { name: true },
    }),
  ]);

  const payload: TuteurProfilePayload = {
    fullName: sessionUser.fullName,
    email: sessionUser.email,
    position: member?.position ?? null,
    phone: member?.phone ?? null,
    avatarUrl: sessionUser.avatarUrl,
    companyName: company?.name ?? "Votre entreprise",
    isAdmin: false,
    isOnboarding: onboarding === "1",
    homeHref: "/tuteur/dashboard",
  };
  return <TuteurProfilClient payload={payload} />;
}
