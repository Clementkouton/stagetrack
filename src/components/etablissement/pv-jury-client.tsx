"use client";

/**
 * Transferts & PV Jury (client) — deux onglets :
 *  (a) « Transferts inter-départements » : demandes des Chefs de Département,
 *      arbitrage 1 clic (approbation → réassignation automatique du dossier
 *      pédagogique et des stages actifs, e-mail à l'étudiant) ;
 *  (b) « Visa institutionnel des PV » : PV consolidés des soutenances tenues,
 *      apposition du visa final si le Chef a transmis le PV (SUBMITTED),
 *      PV non transmis affichés en grisé.
 */
import { useState, useTransition } from "react";
import {
  IconAlertTriangle,
  IconArrowsExchange,
  IconCheck,
  IconEyeOff,
  IconGavel,
  IconIdBadge,
  IconMapPin,
  IconShieldLock,
  IconX,
} from "@tabler/icons-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { decideTransfer, grantPvVisa } from "@/app/etablissement/actions";
import type { DefensePvRow, TransferRow } from "@/lib/etablissement-coordination";
import { cn } from "@/lib/utils";

export interface PvJuryPayload {
  universityAcronym: string;
  transfers: TransferRow[];
  pvs: DefensePvRow[];
}

/* --------------------------- Onglet Transferts --------------------------- */

function TransferStatusBadge({ status }: { status: string }) {
  if (status === "APPROVED") {
    return (
      <Badge className="rounded-md bg-emerald-600 px-2 py-0.5 text-[12px] font-bold text-white hover:bg-emerald-600">
        Transfert approuvé
      </Badge>
    );
  }
  if (status === "REJECTED") {
    return (
      <Badge className="rounded-md bg-red-600 px-2 py-0.5 text-[12px] font-bold text-white hover:bg-red-600">
        Transfert refusé
      </Badge>
    );
  }
  return (
    <Badge className="rounded-md bg-gold px-2 py-0.5 text-[12px] font-bold text-white hover:bg-gold">
      En attente d&apos;arbitrage
    </Badge>
  );
}

function TransferCard({
  transfer,
  isPending,
  onDecide,
}: {
  transfer: TransferRow;
  isPending: boolean;
  onDecide: (requestId: string, approved: boolean) => void;
}) {
  const decided = transfer.status !== "PENDING";
  return (
    <div
      className={cn(
        "rounded-xl border p-4",
        transfer.status === "PENDING" ? "border-gold/40 bg-gold/5" : "border-slate-200/80 bg-slate-50/60",
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <IconIdBadge size={15} className="shrink-0 text-brand" />
            <span className="text-[13px] font-bold text-ink">{transfer.studentName}</span>
            <span className="text-[13.5px] font-medium text-slate-700">
              Matricule {transfer.studentMatricule}
              {transfer.studentLevel ? ` · ${transfer.studentLevel}` : ""}
            </span>
            <TransferStatusBadge status={transfer.status} />
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-lg bg-white px-2 py-1 font-semibold text-ink ring-1 ring-slate-200">
              {transfer.fromCode} — {transfer.fromName}
            </span>
            <IconArrowsExchange size={15} className={cn("shrink-0", decided ? "text-slate-400" : "text-gold-dark")} />
            <span className="rounded-lg bg-brand px-2 py-1 font-semibold text-white">
              {transfer.toCode} — {transfer.toName}
            </span>
          </div>

          <p className="mt-2 text-xs leading-relaxed text-body">
            <span className="font-semibold text-ink">Motif : </span>
            {transfer.reason}
          </p>
          <p className="mt-1 text-[13.5px] text-slate-700">Demande envoyée le {transfer.createdAtLabel}</p>
        </div>

        {!decided && (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Button
              type="button"
              size="sm"
              onClick={() => onDecide(transfer.id, true)}
              disabled={isPending}
              className="h-9 gap-1 rounded-xl bg-brand px-4 text-xs font-semibold text-white hover:bg-brand-dark"
            >
              <IconCheck size={14} />
              Approuver le transfert
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onDecide(transfer.id, false)}
              disabled={isPending}
              className="h-9 gap-1 rounded-xl border-red-200 px-4 text-xs font-semibold text-red-600 hover:bg-red-50"
            >
              <IconX size={14} />
              Rejeter
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------- Onglet Visa des PV ------------------------- */

function GradeCell({ label, value, max }: { label: string; value: number | null; max: number }) {
  return (
    <div className="rounded-xl border border-slate-200/80 bg-slate-50 px-3 py-2 text-center">
      <p className="text-[12px] font-bold uppercase tracking-wider text-slate-700">{label}</p>
      <p
        className={cn(
          "mt-0.5 text-lg font-bold",
          value === null ? "text-slate-400" : value / max >= 0.5 ? "text-emerald-700" : "text-red-600",
        )}
      >
        {value === null ? "—" : `${value}/${max}`}
      </p>
    </div>
  );
}

function PvCard({ pv, isPending, onGrantVisa }: { pv: DefensePvRow; isPending: boolean; onGrantVisa: (internId: string) => void }) {
  const isSubmitted = pv.pvVisaStatus === "SUBMITTED";
  const isVisaOk = pv.pvVisaStatus === "VISA_OK";
  const isAwaitingChef = pv.pvVisaStatus === "NONE";

  return (
    <div
      className={cn(
        "rounded-xl border p-4",
        isSubmitted && "border-gold/50 bg-gold/5",
        isVisaOk && "border-emerald-200 bg-emerald-50/40",
        isAwaitingChef && "border-slate-200 bg-slate-50 opacity-60",
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <IconGavel size={15} className="shrink-0 text-brand" />
            <span className="text-[13px] font-bold text-ink">{pv.studentName}</span>
            <span className="text-[13.5px] font-medium text-slate-700">Matricule {pv.matricule}</span>
            {pv.departmentCode && (
              <Badge variant="outline" className="rounded-md border-slate-200 px-2 py-0.5 text-[12px] font-semibold text-slate-800">
                Dépt. {pv.departmentCode}
              </Badge>
            )}
            {pv.isConfidentialThesis && (
              <Badge className="gap-1 rounded-md bg-slate-700 px-2 py-0.5 text-[12px] font-bold text-white hover:bg-slate-700">
                <IconEyeOff size={11} />
                Soutenance à huis clos
              </Badge>
            )}
            {isVisaOk && (
              <Badge className="rounded-md bg-emerald-600 px-2 py-0.5 text-[12px] font-bold text-white hover:bg-emerald-600">
                Visa institutionnel accordé{pv.pvVisaAtLabel ? ` — ${pv.pvVisaAtLabel}` : ""}
              </Badge>
            )}
            {isSubmitted && (
              <Badge className="rounded-md bg-gold px-2 py-0.5 text-[12px] font-bold text-white hover:bg-gold">
                PV transmis — visa à apposer
              </Badge>
            )}
            {isAwaitingChef && (
              <Badge variant="outline" className="rounded-md border-slate-300 bg-white px-2 py-0.5 text-[12px] font-semibold text-slate-700">
                En attente de transmission par le Chef
              </Badge>
            )}
          </div>

          <p className="mt-2 text-xs text-body">
            {pv.thesisTitle ?? "Mémoire"} — {pv.companyName}
          </p>
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-[13.5px] text-slate-700">
            {pv.defenseDateLabel && (
              <span className="inline-flex items-center gap-1">
                <IconMapPin size={12} />
                Soutenance : {pv.defenseDateLabel}
                {pv.defenseRoom ? ` · ${pv.defenseRoom}` : ""}
              </span>
            )}
            {pv.juryPresident && <span>Président du jury : {pv.juryPresident}</span>}
            {pv.juryExaminer && <span>Examinateur : {pv.juryExaminer}</span>}
          </div>
        </div>

        {isSubmitted && (
          <Button
            type="button"
            size="sm"
            onClick={() => onGrantVisa(pv.internId)}
            disabled={isPending}
            className="h-9 shrink-0 gap-1 rounded-xl bg-brand px-4 text-xs font-semibold text-white hover:bg-brand-dark"
          >
            <IconShieldLock size={14} />
            Apposer le visa institutionnel
          </Button>
        )}
      </div>

      {/* PV consolidé */}
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
        <GradeCell label="Note entreprise" value={pv.companyGrade} max={20} />
        <GradeCell label="Note Rapporteur" value={pv.rapporteurScore} max={15} />
        <div className="rounded-xl border border-brand/25 bg-brand-50 px-3 py-2 text-center">
          <p className="text-[12px] font-bold uppercase tracking-wider text-brand">
            Note finale /20 {pv.finalMention ? `· ${pv.finalMention}` : ""}
          </p>
          <p className={cn("mt-0.5 text-lg font-bold", pv.finalDefenseGrade === null ? "text-slate-400" : "text-brand")}>
            {pv.finalDefenseGrade === null ? "—" : `${pv.finalDefenseGrade}/20`}
          </p>
        </div>
      </div>

      {isAwaitingChef && (
        <p className="mt-2 flex items-start gap-1.5 rounded-lg bg-white px-3 py-2 text-[13.5px] leading-relaxed text-slate-700 ring-1 ring-slate-200">
          <IconAlertTriangle size={13} className="mt-0.5 shrink-0 text-slate-400" />
          Le Chef de Département n&apos;a pas encore transmis ce PV : le visa institutionnel sera disponible dès
          réception du procès-verbal consolidé.
        </p>
      )}
    </div>
  );
}

/* ------------------------------ Page ------------------------------ */

export function PvJuryClient({ payload }: { payload: PvJuryPayload }) {
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();

  const pendingTransfers = payload.transfers.filter((t) => t.status === "PENDING").length;
  const submittedPvs = payload.pvs.filter((p) => p.pvVisaStatus === "SUBMITTED").length;

  const decide = (requestId: string, approved: boolean) => {
    startTransition(async () => {
      const result = await decideTransfer(requestId, approved);
      if (result.ok) {
        toast({
          title: approved ? "Transfert approuvé" : "Transfert refusé",
          description: approved
            ? "Le dossier pédagogique est réassigné au département cible et l'étudiant est notifié par e-mail."
            : "La décision a été enregistrée et l'étudiant est notifié par e-mail.",
        });
      } else {
        toast({ title: "Décision impossible", description: result.error, variant: "destructive" });
      }
    });
  };

  const grantVisa = (internId: string) => {
    startTransition(async () => {
      const result = await grantPvVisa(internId);
      if (result.ok) {
        toast({
          title: "Visa institutionnel apposé",
          description: "Le PV de jury est désormais juridiquement définitif — le Chef de Département est notifié.",
        });
      } else {
        toast({ title: "Visa impossible", description: result.error, variant: "destructive" });
      }
    });
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div>
        <h1 className="text-xl font-bold text-ink sm:text-2xl">Transferts &amp; PV Jury</h1>
        <p className="text-[13px] text-body">
          Arbitrage institutionnel de la Direction des Stages {payload.universityAcronym} : transferts
          inter-départements demandés par les Chefs et visa final des procès-verbaux de soutenance.
        </p>
      </div>

      <Tabs defaultValue="transferts">
        <TabsList className="h-11 w-full justify-start gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1 sm:w-fit">
          <TabsTrigger
            value="transferts"
            className="gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold data-[state=active]:bg-white data-[state=active]:text-brand sm:px-4"
          >
            <IconArrowsExchange size={15} />
            Transferts inter-départements
            {pendingTransfers > 0 && (
              <span className="rounded-full bg-gold px-1.5 text-[12px] font-bold text-white">{pendingTransfers}</span>
            )}
          </TabsTrigger>
          <TabsTrigger
            value="pv"
            className="gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold data-[state=active]:bg-white data-[state=active]:text-brand sm:px-4"
          >
            <IconShieldLock size={15} />
            Visa institutionnel des PV
            {submittedPvs > 0 && (
              <span className="rounded-full bg-gold px-1.5 text-[12px] font-bold text-white">{submittedPvs}</span>
            )}
          </TabsTrigger>
        </TabsList>

        {/* (a) Transferts inter-départements */}
        <TabsContent value="transferts" className="mt-4">
          <Card className="border-slate-200/80 shadow-sm">
            <CardContent className="p-4">
              {payload.transfers.length === 0 ? (
                <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-slate-300 py-12 text-center">
                  <IconArrowsExchange size={28} className="text-slate-400" />
                  <p className="text-[13px] font-semibold text-ink">Aucune demande de transfert</p>
                  <p className="max-w-md text-xs text-body">
                    Les demandes formulées par vos Chefs de Département apparaîtront ici pour arbitrage — l&apos;approbation
                    réassigne automatiquement le dossier pédagogique de l&apos;étudiant.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {payload.transfers.map((transfer) => (
                    <TransferCard key={transfer.id} transfer={transfer} isPending={isPending} onDecide={decide} />
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* (b) Visa institutionnel des PV */}
        <TabsContent value="pv" className="mt-4">
          <Card className="border-slate-200/80 shadow-sm">
            <CardContent className="p-4">
              {payload.pvs.length === 0 ? (
                <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-slate-300 py-12 text-center">
                  <IconGavel size={28} className="text-slate-400" />
                  <p className="text-[13px] font-semibold text-ink">Aucune soutenance tenue</p>
                  <p className="max-w-md text-xs text-body">
                    Les PV de jury consolidés apparaissent ici dès qu&apos;une soutenance est tenue et notée — le visa
                    institutionnel rend le procès-verbal juridiquement définitif.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {payload.pvs.map((pv) => (
                    <PvCard key={pv.internId} pv={pv} isPending={isPending} onGrantVisa={grantVisa} />
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
