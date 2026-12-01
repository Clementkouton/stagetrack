"use client";

/**
 * Calendrier académique global (client) — Direction des Stages.
 * ---------------------------------------------------------------------------
 * Paramétrage des 4 repères officiels de l'établissement : année académique en
 * cours, fenêtre de démarrage des stages, date limite de dépôt des conventions
 * signées et session officielle des soutenances. Appelle l'action étendue
 * `updateUniversitySettings` (mode « calendar ») et affiche les repères
 * enregistrés (dates formatées côté serveur).
 */
import { useState, useTransition } from "react";
import { IconCalendarEvent, IconCheck, IconClockExclamation } from "@tabler/icons-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { updateUniversitySettings } from "@/app/etablissement/actions";
import type { AcademicCalendarData } from "@/lib/etablissement-coordination";

export interface CalendrierAcademiqueProps {
  data: AcademicCalendarData;
  /** Options du sélecteur d'année académique (année en cours + 3 précédentes). */
  yearOptions: string[];
}

export function CalendrierAcademiqueClient({ data, yearOptions }: CalendrierAcademiqueProps) {
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();

  const [year, setYear] = useState(data.currentAcademicYear);
  const [internshipWindow, setInternshipWindow] = useState(data.internshipStartWindowLocal ?? "");
  const [conventionDeadline, setConventionDeadline] = useState(data.conventionDeadlineLocal ?? "");
  const [defenseSession, setDefenseSession] = useState(data.defenseSessionDateLocal ?? "");

  const save = () => {
    startTransition(async () => {
      const result = await updateUniversitySettings({
        mode: "calendar",
        currentAcademicYear: year,
        internshipStartWindow: internshipWindow,
        conventionDeadline,
        defenseSessionDate: defenseSession,
      });
      if (result.ok) {
        toast({
          title: "Calendrier académique enregistré",
          description: `Année ${year} — les repères officiels sont publiés à tous les départements.`,
        });
      } else {
        toast({ title: "Enregistrement impossible", description: result.error, variant: "destructive" });
      }
    });
  };

  return (
    <Card className="border-slate-200/80 shadow-sm">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base font-bold text-ink">
          <IconCalendarEvent size={18} className="text-brand" />
          Calendrier académique global
        </CardTitle>
        <CardDescription className="text-xs leading-relaxed text-body">
          Repères officiels publiés aux Chefs de Département, étudiants et entreprises : année académique en cours,
          fenêtre de démarrage des stages, échéance des conventions et session des soutenances.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {/* Repères enregistrés */}
        <div className="grid gap-2 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-3">
            <p className="text-[12px] font-bold uppercase tracking-wider text-slate-700">Démarrage des stages</p>
            <p className="mt-1 flex items-center gap-1.5 text-[13px] font-semibold text-ink">
              <IconClockExclamation size={15} className="shrink-0 text-gold-dark" />
              {data.internshipStartWindowLabel}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-3">
            <p className="text-[12px] font-bold uppercase tracking-wider text-slate-700">Limite des conventions</p>
            <p className="mt-1 flex items-center gap-1.5 text-[13px] font-semibold text-ink">
              <IconClockExclamation size={15} className="shrink-0 text-gold-dark" />
              {data.conventionDeadlineLabel}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-3">
            <p className="text-[12px] font-bold uppercase tracking-wider text-slate-700">Session de soutenance</p>
            <p className="mt-1 flex items-center gap-1.5 text-[13px] font-semibold text-ink">
              <IconClockExclamation size={15} className="shrink-0 text-gold-dark" />
              {data.defenseSessionDateLabel}
            </p>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="calendar-year" className="text-xs font-semibold text-ink">
              Année académique en cours
            </Label>
            <Select value={year} onValueChange={setYear}>
              <SelectTrigger id="calendar-year" className="h-10 rounded-xl text-[13px]">
                <SelectValue placeholder="Année académique" />
              </SelectTrigger>
              <SelectContent>
                {yearOptions.map((option) => (
                  <SelectItem key={option} value={option}>
                    {option}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="calendar-window" className="text-xs font-semibold text-ink">
              Fenêtre officielle de démarrage des stages
            </Label>
            <Input
              id="calendar-window"
              type="datetime-local"
              value={internshipWindow}
              onChange={(event) => setInternshipWindow(event.target.value)}
              className="h-10 rounded-xl text-[13px]"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="calendar-deadline" className="text-xs font-semibold text-ink">
              Date limite de dépôt des conventions signées
            </Label>
            <Input
              id="calendar-deadline"
              type="datetime-local"
              value={conventionDeadline}
              onChange={(event) => setConventionDeadline(event.target.value)}
              className="h-10 rounded-xl text-[13px]"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="calendar-defense" className="text-xs font-semibold text-ink">
              Session officielle des soutenances
            </Label>
            <Input
              id="calendar-defense"
              type="datetime-local"
              value={defenseSession}
              onChange={(event) => setDefenseSession(event.target.value)}
              className="h-10 rounded-xl text-[13px]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Badge variant="outline" className="rounded-lg border-brand/30 bg-brand-50 text-[13.5px] font-semibold text-brand">
            Année publiée : {data.currentAcademicYear}
          </Badge>
          <Button
            type="button"
            onClick={save}
            disabled={isPending}
            className="h-10 gap-1.5 rounded-xl bg-brand px-5 text-[13px] font-semibold text-white hover:bg-brand-dark"
          >
            {isPending ? (
              "Enregistrement…"
            ) : (
              <>
                <IconCheck size={16} />
                Enregistrer le calendrier
              </>
            )}
          </Button>
        </div>
        <p className="text-[13.5px] leading-relaxed text-slate-700">
          Laissez un champ vide pour retirer le repère correspondant. Les comptes à rebours des notes de service et
          l&apos;archivage par promotion utilisent l&apos;année académique en cours.
        </p>
      </CardContent>
    </Card>
  );
}
