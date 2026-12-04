/**
 * Données & périmètre du Dashboard Entreprise StageTrack.
 * -------------------------------------------------------
 * Toutes les lectures de l'espace entreprise sont filtrées par la société du
 * membre connecté (session réelle JWT) :
 *  - ADMIN_RH : toute la société ;
 *  - TUTEUR : uniquement les stagiaires dont il est le tuteur
 *    (intern.tutorId = TeamMember.id du membre connecté).
 * Fallback : société de démonstration KKiaPay (scripts / aperçus hors session).
 */
import { db } from "@/lib/db";
import { getCompanyScope } from "@/lib/session";
import type { Prisma } from "@prisma/client";

export interface EntrepriseCompanyRef {
  id: string;
  name: string;
  sector: string;
  city: string;
  description: string;
  website: string | null;
}

/** Société du membre connecté, sinon société de démonstration.
 * Société mise à la corbeille (soft delete stagetrack-admin) → considérée introuvable. */
export async function getEntrepriseCompany(): Promise<EntrepriseCompanyRef | null> {
  const scope = await getCompanyScope();
  if (scope) {
    const company = await db.company.findFirst({ where: { id: scope.companyId, deletedAt: null } });
    if (company) return company;
  }
  const demo = await db.company.findUnique({ where: { name: "KKiaPay" } });
  return demo;
}

/** Filtre Prisma « stagiaires visibles » pour le membre connecté.
 * Corbeille (soft delete stagetrack-admin) : les stages supprimés sont
 * masqués de tous les espaces Entreprise / Tuteur via ce filtre central. */
export async function getEntrepriseInternWhere(): Promise<Prisma.InternWhereInput> {
  const scope = await getCompanyScope();
  if (!scope) {
    const company = await db.company.findUnique({ where: { name: "KKiaPay" }, select: { id: true } });
    return { companyId: company?.id ?? "__none__", deletedAt: null };
  }
  return scope.isAdmin
    ? { companyId: scope.companyId, deletedAt: null }
    : { companyId: scope.companyId, tutorId: scope.tutorId ?? undefined, deletedAt: null };
}

/** Filtre Prisma « toute donnée société » (offres, candidatures, conventions, équipe). */
export async function getEntrepriseCompanyId(): Promise<string> {
  const scope = await getCompanyScope();
  if (scope) return scope.companyId;
  const company = await db.company.findUnique({ where: { name: "KKiaPay" }, select: { id: true } });
  return company?.id ?? "";
}

/* ------------------- Partenariats & équipe (Axes 2 & 3) ------------------- */

/** Université partenaire (accord-cadre ACTIF) sélectionnable dans le formulaire d'offre. */
export interface EntreprisePartnershipOption {
  universityId: string;
  universityName: string;
  acronym: string;
  agreementTitle: string;
}

/** Accords-cadres ACTIFS entre la société et des universités (offres exclusives). */
export async function getActivePartnerships(companyId: string): Promise<EntreprisePartnershipOption[]> {
  const rows = await db.universityCompanyPartnership.findMany({
    where: { companyId, status: "ACTIVE" },
    include: { university: { select: { id: true, name: true, acronym: true } } },
    orderBy: { createdAt: "asc" },
  });
  return rows.map((p) => ({
    universityId: p.university.id,
    universityName: p.university.name,
    acronym: p.university.acronym,
    agreementTitle: p.agreementTitle,
  }));
}

/** Tuteur de l'entreprise sélectionnable dans le formulaire d'avenant. */
export interface EntrepriseTutorOption {
  id: string;
  name: string;
  position: string | null;
}

/** Membres TUTEUR actifs de la société (cible des changements de tuteur). */
export async function getCompanyTutors(companyId: string): Promise<EntrepriseTutorOption[]> {
  return db.teamMember.findMany({
    where: { companyId, role: "TUTEUR", active: true },
    orderBy: { name: "asc" },
    select: { id: true, name: true, position: true },
  });
}
