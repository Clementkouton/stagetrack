"use client";

/**
 * Partenariats & Accords (client) — accord-cadre Université ↔ Entreprise.
 * Formulaire de liaison d'une entreprise partenaire, activation / mise en
 * attente / suppression d'un partenariat et suivi des offres exclusives
 * réservées à l'université chez chaque partenaire actif.
 */
import { useMemo, useState, useTransition } from "react";
import {
  IconBuildingCommunity,
  IconBuildingStore,
  IconCircleCheck,
  IconCirclePlus,
  IconPackages,
  IconTrash,
  IconX,
} from "@tabler/icons-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { createPartnership, setPartnershipStatus, deletePartnership } from "@/app/etablissement/actions";
import type { CompanyOption, PartnershipRow } from "@/lib/etablissement-coordination";
import { cn } from "@/lib/utils";

export interface PartenariatsPayload {
  universityAcronym: string;
  partnerships: PartnershipRow[];
  companies: CompanyOption[];
  activeCount: number;
  pendingCount: number;
  totalExclusiveOffers: number;
}

const linkedCompanyIds = (partnerships: PartnershipRow[]) => new Set(partnerships.map((p) => p.companyId));

export function PartenariatsClient({ payload }: { payload: PartenariatsPayload }) {
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();

  const [companyId, setCompanyId] = useState("");
  const [agreementTitle, setAgreementTitle] = useState("");

  const linked = useMemo(() => linkedCompanyIds(payload.partnerships), [payload.partnerships]);

  const submitLink = () => {
    if (!companyId) {
      toast({ title: "Entreprise requise", description: "Sélectionnez une entreprise dans la liste.", variant: "destructive" });
      return;
    }
    startTransition(async () => {
      const result = await createPartnership(companyId, agreementTitle);
      if (result.ok) {
        toast({
          title: "Accord-cadre enregistré",
          description: "Le partenariat est créé en attente — activez-le dès validation de la Direction.",
        });
        setCompanyId("");
        setAgreementTitle("");
      } else {
        toast({ title: "Liaison impossible", description: result.error, variant: "destructive" });
      }
    });
  };

  const toggleStatus = (partnership: PartnershipRow) => {
    const next = partnership.status === "ACTIVE" ? "PENDING" : "ACTIVE";
    startTransition(async () => {
      const result = await setPartnershipStatus(partnership.id, next);
      if (result.ok) {
        toast({
          title: next === "ACTIVE" ? "Partenariat activé" : "Partenariat mis en attente",
          description: `${partnership.companyName} — ${next === "ACTIVE" ? "l'accord-cadre est pleinement actif." : "l'accord-cadre attend une nouvelle validation."}`,
        });
      } else {
        toast({ title: "Mise à jour impossible", description: result.error, variant: "destructive" });
      }
    });
  };

  const removePartnership = (target: PartnershipRow) => {
    startTransition(async () => {
      const result = await deletePartnership(target.id);
      if (result.ok) {
        toast({ title: "Partenariat supprimé", description: `Accord-cadre avec ${target.companyName} retiré.` });
      } else {
        toast({ title: "Suppression impossible", description: result.error, variant: "destructive" });
      }
    });
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-ink sm:text-2xl">Partenariats &amp; Accords</h1>
          <p className="text-[13px] text-body">
            Relations institutionnelles {payload.universityAcronym} ↔ entreprises : accords-cadres d&apos;accueil de
            stagiaires et offres exclusives réservées à vos étudiants.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge className="gap-1 rounded-lg bg-emerald-100 px-2.5 py-1 text-[13.5px] font-bold text-emerald-800 hover:bg-emerald-100">
            <IconCircleCheck size={13} />
            {payload.activeCount} actif(s)
          </Badge>
          <Badge className="gap-1 rounded-lg bg-gold/15 px-2.5 py-1 text-[13.5px] font-bold text-gold-dark hover:bg-gold/15">
            {payload.pendingCount} en attente
          </Badge>
          <Badge className="gap-1 rounded-lg bg-brand px-2.5 py-1 text-[13.5px] font-bold text-white hover:bg-brand-dark">
            <IconPackages size={13} />
            {payload.totalExclusiveOffers} offre(s) exclusive(s)
          </Badge>
        </div>
      </div>

      {/* Formulaire — Lier un accord-cadre */}
      <Card className="border-slate-200/80 shadow-sm">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base font-bold text-ink">
            <IconBuildingCommunity size={18} className="text-brand" />
            Lier un accord-cadre
          </CardTitle>
          <CardDescription className="text-xs text-body">
            Sélectionnez une entreprise et intitulez l&apos;accord-cadre (accueil de stagiaires, alternance, vivier de
            recrutement…). Le partenariat est créé en attente d&apos;activation.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-[1.4fr_1.6fr_auto] md:items-end">
          <div className="space-y-1.5">
            <Label htmlFor="partner-company" className="text-xs font-semibold text-ink">
              Entreprise partenaire
            </Label>
            <Select value={companyId} onValueChange={setCompanyId}>
              <SelectTrigger id="partner-company" className="h-10 rounded-xl text-[13px]">
                <SelectValue placeholder="Choisir une entreprise" />
              </SelectTrigger>
              <SelectContent className="max-h-72">
                {payload.companies.map((company) => (
                  <SelectItem key={company.id} value={company.id}>
                    {company.name}
                    {linked.has(company.id) ? " — déjà liée" : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="partner-title" className="text-xs font-semibold text-ink">
              Titre de l&apos;accord-cadre
            </Label>
            <Input
              id="partner-title"
              value={agreementTitle}
              onChange={(event) => setAgreementTitle(event.target.value)}
              placeholder="Ex. Accord-cadre accueil de stagiaires 2026-2027"
              className="h-10 rounded-xl text-[13px]"
              maxLength={120}
            />
          </div>
          <Button
            type="button"
            onClick={submitLink}
            disabled={isPending}
            className="h-10 gap-1.5 rounded-xl bg-brand px-5 text-[13px] font-semibold text-white hover:bg-brand-dark"
          >
            <IconCirclePlus size={16} />
            Lier
          </Button>
        </CardContent>
      </Card>

      {/* Liste des partenariats */}
      <Card className="border-slate-200/80 shadow-sm">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-bold text-ink">Accords-cadres de l&apos;établissement</CardTitle>
          <CardDescription className="text-xs text-body">
            Statuts de validation, titres des accords et offres exclusives « en cours » (publiées) réservées à
            l&apos;université chez chaque partenaire.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {payload.partnerships.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-slate-300 py-10 text-center">
              <IconBuildingStore size={28} className="text-slate-400" />
              <p className="text-[13px] font-semibold text-ink">Aucun accord-cadre pour le moment</p>
              <p className="max-w-md text-xs text-body">
                Liez votre première entreprise partenaire ci-dessus pour formaliser l&apos;accueil de vos stagiaires et
                l&apos;accès prioritaire à ses offres exclusives.
              </p>
            </div>
          ) : (
            <div className="max-h-96 space-y-3 overflow-y-auto pr-1 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-slate-300 [&::-webkit-scrollbar-track]:bg-slate-100 [&::-webkit-scrollbar]:w-1.5">
              {payload.partnerships.map((partnership) => {
                const isActive = partnership.status === "ACTIVE";
                return (
                  <div
                    key={partnership.id}
                    className={cn(
                      "rounded-xl border p-4 transition-colors",
                      isActive ? "border-emerald-200 bg-emerald-50/40" : "border-slate-200/80 bg-white",
                    )}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-[13px] font-bold text-ink">{partnership.companyName}</span>
                          {isActive ? (
                            <Badge className="rounded-md bg-emerald-600 px-2 py-0.5 text-[12px] font-bold text-white hover:bg-emerald-600">
                              Actif
                            </Badge>
                          ) : (
                            <Badge className="rounded-md bg-gold px-2 py-0.5 text-[12px] font-bold text-white hover:bg-gold">
                              En attente
                            </Badge>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-body">
                          {partnership.companySector} · {partnership.companyCity}
                        </p>
                        <p className="mt-2 text-xs font-semibold text-brand">{partnership.agreementTitle}</p>
                        <p className="mt-1 text-[13.5px] text-slate-700">Lié le {partnership.createdAtLabel}</p>
                      </div>
                      <div className="flex flex-col items-end gap-2">
                        <span className="inline-flex items-center gap-1 rounded-lg bg-brand-50 px-2 py-1 text-[13.5px] font-bold text-brand">
                          <IconPackages size={13} />
                          {partnership.exclusiveOffers} offre(s) exclusive(s) en cours
                        </span>
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => toggleStatus(partnership)}
                            disabled={isPending}
                            className={cn(
                              "h-8 gap-1 rounded-lg px-3 text-[13.5px] font-semibold text-white",
                              isActive ? "bg-slate-500 hover:bg-slate-600" : "bg-emerald-600 hover:bg-emerald-700",
                            )}
                          >
                            {isActive ? <IconX size={13} /> : <IconCircleCheck size={13} />}
                            {isActive ? "Remettre en attente" : "Activer le partenariat"}
                          </Button>
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-8 gap-1 rounded-lg border-red-200 px-3 text-[13.5px] font-semibold text-red-600 hover:bg-red-50"
                              >
                                <IconTrash size={13} />
                                Supprimer
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>Supprimer ce partenariat ?</AlertDialogTitle>
                                <AlertDialogDescription>
                                  L&apos;accord-cadre « {partnership.agreementTitle} » avec {partnership.companyName}
                                  {" "}sera définitivement retiré. Les offres déjà publiées ne sont pas supprimées.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Annuler</AlertDialogCancel>
                                <AlertDialogAction
                                  onClick={() => removePartnership(partnership)}
                                  className="bg-red-600 text-white hover:bg-red-700"
                                >
                                  Supprimer définitivement
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
