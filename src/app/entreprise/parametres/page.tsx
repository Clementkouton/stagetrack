/**
 * Paramètres (Admin RH) : vitrine entreprise avec LOGO OBLIGATOIRE
 * (Vercel Blob) + gestion de l'équipe RH & tuteurs (création de comptes
 * avec identifiants générés et modale « Copier les identifiants »).
 */
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { getEntrepriseCompanyId } from "@/lib/entreprise-data";
import { ParametresClient, type CompanyProfile, type TeamRow } from "@/components/entreprise/parametres-client";

export const dynamic = "force-dynamic";

export default async function EntrepriseParametresPage() {
  // Dossier réservé à l'Admin RH (le tuteur a son espace /tuteur/profil).
  const sessionUser = await getSessionUser();
  const isAdmin = sessionUser?.teamMember ? sessionUser.teamMember.role === "ADMIN_RH" : false;
  if (!isAdmin || !sessionUser?.teamMember) redirect("/tuteur/profil");

  const companyId = await getEntrepriseCompanyId();
  const [company, team] = await Promise.all([
    db.company.findFirst({ where: { id: companyId, deletedAt: null } }),
    db.teamMember.findMany({ where: { companyId }, orderBy: [{ role: "asc" }, { name: "asc" }] }),
  ]);

  const profile: CompanyProfile = {
    name: company?.name ?? "KKiaPay",
    sector: company?.sector ?? "Fintech / Paiements mobiles",
    city: company?.city ?? "Cotonou",
    description: company?.description ?? "",
    website: company?.website ?? "",
    logoUrl: company?.logoUrl ?? null,
  };

  const teamRows: TeamRow[] = team.map((m) => ({
    id: m.id,
    name: m.name,
    email: m.email,
    role: m.role,
    phone: m.phone,
    active: m.active,
  }));

  return <ParametresClient profile={profile} team={teamRows} />;
}
