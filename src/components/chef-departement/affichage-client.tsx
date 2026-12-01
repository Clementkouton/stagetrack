"use client";

/**
 * <AffichageClient /> — Affichage & Notes de service (Chef de Département).
 *
 *  - formulaire de publication d'une note de service (DepartmentAnnouncement) :
 *    titre, contenu, date limite optionnelle (datetime-local → compte à
 *    rebours J-X) et audience (Maîtres de Mémoire uniquement / toute la filière) ;
 *  - liste des notes publiées avec badges audience + compte à rebours ;
 *  - suppression d'une note.
 */
import { useState, useTransition } from "react";
import {
  IconAlertTriangle,
  IconBell,
  IconCalendarEvent,
  IconLoader2,
  IconSend,
  IconSpeakerphone,
  IconTrash,
  IconUserStar,
  IconUsersGroup,
} from "@tabler/icons-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { createDepartmentAnnouncement, deleteDepartmentAnnouncement } from "@/app/chef-departement/coordination-actions";
import { formatDateTimeFr } from "@/lib/entreprise-format";

export interface AnnouncementRow {
  id: string;
  title: string;
  content: string;
  authorName: string;
  audience: "SUPERVISORS_ONLY" | "ALL_DEPARTMENT";
  audienceLabel: string;
  deadlineISO: string | null;
  deadlineLabel: string | null;
  countdown: string | null;
  createdAtISO: string;
}

export interface AffichagePayload {
  departmentCode: string | null;
  departmentName: string | null;
  memberName: string;
  announcements: AnnouncementRow[];
}

export function AffichageClient({ payload }: { payload: AffichagePayload }) {
  const { toast } = useToast();
  const [pending, startTransition] = useTransition();

  /* Formulaire de publication */
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [deadline, setDeadline] = useState("");
  const [audience, setAudience] = useState<"SUPERVISORS_ONLY" | "ALL_DEPARTMENT">("ALL_DEPARTMENT");

  const submit = () => {
    if (title.trim().length < 4) {
      toast({ title: "Titre requis", description: "Le titre doit contenir au moins 4 caractères.", variant: "destructive" });
      return;
    }
    if (content.trim().length < 10) {
      toast({ title: "Contenu requis", description: "Rédigez le contenu de la note (10 caractères minimum).", variant: "destructive" });
      return;
    }
    startTransition(async () => {
      const result = await createDepartmentAnnouncement({
        title: title.trim(),
        content: content.trim(),
        deadlineISO: deadline ? new Date(deadline).toISOString() : null,
        audience,
      });
      if (result.ok) {
        toast({
          title: "Note de service publiée",
          description:
            audience === "SUPERVISORS_ONLY"
              ? "Affichée aux Maîtres de Mémoire de votre filière."
              : "Affichée à toute la filière (étudiants + encadreurs).",
        });
        setTitle("");
        setContent("");
        setDeadline("");
        setAudience("ALL_DEPARTMENT");
      } else {
        toast({ title: "Publication impossible", description: result.error, variant: "destructive" });
      }
    });
  };

  const remove = (row: AnnouncementRow) => {
    startTransition(async () => {
      const result = await deleteDepartmentAnnouncement(row.id);
      if (result.ok) {
        toast({ title: "Note supprimée", description: `« ${row.title} » n'est plus affichée.` });
      } else {
        toast({ title: "Suppression impossible", description: result.error, variant: "destructive" });
      }
    });
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-ink sm:text-2xl">Affichage &amp; Notes de service</h1>
          <p className="text-[13px] text-body">
            Publiez des notes officielles et des comptes à rebours pour votre filière{" "}
            {payload.departmentCode ? `(${payload.departmentCode})` : ""} — épinglées aux espaces Maîtres de Mémoire et
            étudiants.
          </p>
        </div>
        <Badge className="shrink-0 gap-1.5 rounded-xl bg-brand px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-dark">
          <IconSpeakerphone size={14} className="text-gold" />
          {payload.announcements.length} note(s) affichée(s)
        </Badge>
      </div>

      {/* ------------------- Formulaire de publication ------------------- */}
      <Card className="border-brand/25 bg-brand-50/40 shadow-sm">
        <CardContent className="space-y-3.5 p-4 sm:p-5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand/10 text-brand">
              <IconBell size={18} />
            </span>
            <div>
              <h2 className="text-[13px] font-bold text-ink">Publier une note de service</h2>
              <p className="text-xs text-body">
                Exemples : date limite de dépôt des mémoires, séance obligatoire, consigne de rentrée… La date limite
                déclenche un compte à rebours « J-X » visible par la cible.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="announce-title">Titre de la note</Label>
              <Input
                id="announce-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex. : Date limite de dépôt des mémoires finaux"
                maxLength={150}
                className="h-10 rounded-xl text-[13px]"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="announce-deadline">Date limite (optionnelle)</Label>
              <Input
                id="announce-deadline"
                type="datetime-local"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="h-10 rounded-xl text-[13px]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="announce-content">Contenu officiel</Label>
            <Textarea
              id="announce-content"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              rows={4}
              placeholder="Rédigez la consigne officielle adressée à votre filière…"
              maxLength={4000}
              className="resize-none text-[13px]"
            />
          </div>

          <div className="grid grid-cols-1 items-end gap-3 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="announce-audience">Audience ciblée</Label>
              <Select value={audience} onValueChange={(v) => setAudience(v === "SUPERVISORS_ONLY" ? "SUPERVISORS_ONLY" : "ALL_DEPARTMENT")}>
                <SelectTrigger id="announce-audience" className="h-10 rounded-xl text-[13px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="SUPERVISORS_ONLY">Maîtres de Mémoire uniquement</SelectItem>
                  <SelectItem value="ALL_DEPARTMENT">Toute la filière (étudiants + encadreurs)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button
              onClick={submit}
              disabled={pending || title.trim().length < 4 || content.trim().length < 10}
              className="h-10 gap-2 rounded-xl bg-brand text-xs font-semibold text-white hover:bg-brand-dark"
            >
              {pending ? <IconLoader2 size={15} className="animate-spin" /> : <IconSend size={15} />}
              Publier la note de service
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* ------------------- Liste des notes publiées ------------------- */}
      {payload.announcements.length === 0 ? (
        <Card className="border-dashed border-slate-300 shadow-sm">
          <CardContent className="flex flex-col items-center py-12 text-center">
            <IconSpeakerphone size={28} className="text-slate-300" />
            <p className="mt-3 text-[13px] font-semibold text-ink">Aucune note de service pour le moment</p>
            <p className="mt-1 max-w-md text-xs leading-relaxed text-body">
              Les notes que vous publiez s&apos;afficheront ici et seront épinglées dans les espaces ciblés de votre
              filière (Maîtres de Mémoire, étudiants).
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {payload.announcements.map((a) => (
            <Card key={a.id} className="border-slate-200/80 shadow-sm">
              <CardContent className="space-y-2.5 p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[13px] font-bold text-ink">{a.title}</p>
                    <p className="mt-0.5 text-[13.5px] text-body">
                      Publiée par {a.authorName} · le {formatDateTimeFr(a.createdAtISO)}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    {a.countdown ? (
                      <Badge
                        variant="outline"
                        className="gap-1 border-gold/40 bg-gold-50 text-[12px] font-bold text-gold-dark"
                      >
                        <IconCalendarEvent size={11} />
                        {a.countdown}
                        {a.deadlineLabel ? ` · échéance ${a.deadlineLabel}` : ""}
                      </Badge>
                    ) : null}
                    <Badge
                      variant="outline"
                      className={
                        a.audience === "SUPERVISORS_ONLY"
                          ? "gap-1 border-brand/30 bg-brand-50 text-[12px] font-bold text-brand"
                          : "gap-1 border-slate-300 bg-slate-100 text-[12px] font-bold text-slate-800"
                      }
                    >
                      {a.audience === "SUPERVISORS_ONLY" ? <IconUserStar size={11} /> : <IconUsersGroup size={11} />}
                      {a.audienceLabel}
                    </Badge>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => remove(a)}
                      disabled={pending}
                      aria-label={`Supprimer la note « ${a.title} »`}
                      className="h-7 gap-1 rounded-lg border-red-200 px-2 text-[12px] font-semibold text-red-600 hover:bg-red-50"
                    >
                      {pending ? <IconLoader2 size={11} className="animate-spin" /> : <IconTrash size={11} />}
                      Supprimer
                    </Button>
                  </div>
                </div>
                <p className="whitespace-pre-line rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-body">
                  {a.content}
                </p>
                {a.countdown?.startsWith("Échu") ? (
                  <p className="flex items-center gap-1.5 rounded-lg border border-orange-300 bg-orange-50 p-2 text-[13.5px] font-semibold text-orange-700">
                    <IconAlertTriangle size={12} className="shrink-0" />
                    Échéance dépassée — pensez à publier une note de prolongation si nécessaire.
                  </p>
                ) : null}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
