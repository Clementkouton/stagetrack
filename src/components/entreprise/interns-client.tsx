"use client";

/**
 * Mes stagiaires — répertoire des stagiaires actifs / terminés avec fiches 360°,
 * barre de progression du stage, tuteur assigné, checklist d'onboarding et tag vivier.
 *
 * Axes transversaux (2 & 3) :
 *  - Avenants de stage (prolongation / changement de tuteur / missions) avec circuit
 *    « proposé → visa département → signature université » ;
 *  - Incidents signalés à l'établissement (médiation Direction des Stages) ;
 *  - Huis clos (mémoire confidentiel), co-validation du cahier des charges
 *    avec le Maître de Mémoire, bilan mi-parcours partagé, invitation au jury.
 */
import { useMemo, useState, useTransition } from "react";
import {
  IconAlertTriangle,
  IconAward,
  IconBook,
  IconBooks,
  IconBuilding,
  IconCalendarStats,
  IconCircleCheck,
  IconCircleX,
  IconContract,
  IconCopy,
  IconFilePlus,
  IconFlag,
  IconGavel,
  IconId,
  IconLoader2,
  IconLock,
  IconMail,
  IconPhone,
  IconPlus,
  IconSchool,
  IconSparkles,
  IconUserCircle,
  IconUsersGroup,
} from "@tabler/icons-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import {
  approveScopingTutor,
  createDirectIntern,
  createInternshipAmendment,
  reportInternshipIncident,
  saveMidtermReviewTutor,
  setConfidentialThesis,
  terminateIntern,
  toggleOnboardingItem,
  toggleVivierTag,
  type AmendmentType,
  type DirectInternCredentials,
  type IncidentSeverity,
} from "@/app/entreprise/actions";
import type { EntrepriseTutorOption } from "@/lib/entreprise-data";
import { AMENDMENT_TYPE_LABELS, INCIDENT_SEVERITY_LABELS } from "@/lib/coordination";
import { colorFor, formatDateFr, formatDateTimeFr, initialsOf } from "@/lib/entreprise-format";
import { cn } from "@/lib/utils";

export interface AmendmentRow {
  id: string;
  /** PROLONGATION | TUTOR_CHANGE | MISSIONS_UPDATE */
  type: string;
  details: string;
  newEndDate: string | null;
  newTutorName: string | null;
  departmentApproved: boolean;
  universitySigned: boolean;
  createdAt: string;
}

export interface IncidentRow {
  id: string;
  reportedByName: string;
  /** MEDIUM | HIGH */
  severity: string;
  description: string;
  resolved: boolean;
  universityResolution: string | null;
  createdAt: string;
}

export interface InternCard {
  id: string;
  name: string;
  matricule: string;
  university: string;
  /** Département pédagogique (ex. « Génie Électrique et Informatique (GEI) »). */
  department: string | null;
  email: string;
  position: string;
  tutorName: string;
  /** Maître de Mémoire (encadrement académique côté université). */
  thesisSupervisor: { fullName: string; email: string; title: string | null } | null;
  thesisTitle: string | null;
  thesisStatus: string;
  startDate: string;
  endDate: string;
  totalWeeks: number;
  currentWeek: number;
  status: string;
  vivierTag: boolean;
  onboarding: Array<{ label: string; done: boolean }>;
  /** Année académique du stage (ex. « 2026-2027 »). */
  academicYear: string;
  /** Axe 3 — huis clos / co-validation / bilan mi-parcours / invitation au jury. */
  isConfidentialThesis: boolean;
  scopingApprovedByTutor: boolean;
  scopingApprovedBySupervisor: boolean;
  midtermReviewNote: string | null;
  tutorInvitedToJury: boolean;
  defenseDate: string | null;
  defenseRoom: string | null;
  /** Axe 2 — avenants & incidents du stage (triés du plus récent au plus ancien). */
  amendments: AmendmentRow[];
  incidents: IncidentRow[];
  /** Stagiaire professionnel recruté hors cursus universitaire (universityId null) — convention bipartite. */
  isDirectHire: boolean;
}

const THESIS_STATUS_LABELS: Record<string, string> = {
  A_VALIDER: "Thème à valider",
  TOPIC_APPROVED: "Thème validé",
  REVISION_REQUESTED: "Corrections demandées",
  READY_TO_DEFEND: "Bon à Soutenir délivré",
};

/** Convertit une date ISO en valeur exploitable par <input type="datetime-local">. */
function toDatetimeLocal(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Pré-remplissage de la référence stagiaire PRO-AAAA-XXXX (ouverture de modale). */
function nextProReference(): string {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 4; i++) suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
  return `PRO-${new Date().getFullYear()}-${suffix}`;
}

/* ============ Recrutement direct — stagiaire hors université ============ */

interface DirectInternForm {
  fullName: string;
  email: string;
  phone: string;
  matricule: string;
  title: string;
  department: string;
  tutorId: string;
  startDate: string;
  endDate: string;
}

const EMPTY_DIRECT_FORM: DirectInternForm = {
  fullName: "",
  email: "",
  phone: "",
  matricule: "",
  title: "",
  department: "",
  tutorId: "",
  startDate: "",
  endDate: "",
};

function FieldLabel({ icon, children }: { icon: React.ReactNode; children: string }) {
  return (
    <label className="flex items-center gap-1.5 text-xs font-semibold text-ink">
      <span className="text-brand">{icon}</span>
      {children}
    </label>
  );
}

/**
 * Modale « + Ajouter un stagiaire » : recrutement direct d'un stagiaire
 * professionnel / perfectionnement / hors cursus universitaire. Affiche
 * d'abord le formulaire (avec l'avertissement Licence/Master obligatoire),
 * puis la fenêtre récapitulative des identifiants (« Copier les identifiants »).
 */
function AddDirectInternDialog({
  open,
  onOpenChange,
  tutors,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tutors: EntrepriseTutorOption[];
}) {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const [credentials, setCredentials] = useState<DirectInternCredentials | null>(null);
  // Transition locale : évite de geler toute la page pendant l'appel serveur.
  const [, startTransitionScope] = useTransition();
  const [form, setForm] = useState<DirectInternForm>(EMPTY_DIRECT_FORM);

  const set = <K extends keyof DirectInternForm>(key: K, value: DirectInternForm[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen && !open) {
      // Ouverture : pré-remplit la référence PRO-AAAA-XXXX (évite tout setState dans un effet).
      setForm({ ...EMPTY_DIRECT_FORM, matricule: nextProReference() });
      setCredentials(null);
    }
    if (!nextOpen) {
      setCredentials(null);
    }
    onOpenChange(nextOpen);
  };

  const submit = () => {
    setBusy(true);
    startTransitionScope(async () => {
      try {
        const result = await createDirectIntern({
          fullName: form.fullName,
          email: form.email,
          phone: form.phone.trim() || undefined,
          matricule: form.matricule.trim() || undefined,
          title: form.title,
          department: form.department,
          tutorId: form.tutorId,
          startDateISO: form.startDate ? new Date(form.startDate).toISOString() : "",
          endDateISO: form.endDate ? new Date(form.endDate).toISOString() : "",
        });
        if (result.ok && result.data) {
          setCredentials(result.data);
          toast({
            title: "Stagiaire ajouté",
            description: "Compte créé et e-mail de bienvenue envoyé — la convention bipartite est pré-signée par l'entreprise.",
          });
        } else {
          toast({ title: "Création impossible", description: result.error, variant: "destructive" });
        }
      } finally {
        setBusy(false);
      }
    });
  };

  const valid =
    form.fullName.trim().length >= 3 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()) &&
    form.title.trim().length >= 3 &&
    form.department.trim().length >= 2 &&
    form.tutorId !== "" &&
    form.startDate !== "" &&
    form.endDate !== "" &&
    new Date(form.endDate).getTime() > new Date(form.startDate).getTime();

  const copyCredentials = () => {
    if (!credentials) return;
    const text = [
      `StageTrack — Identifiants de connexion`,
      `Nom : ${credentials.fullName}`,
      `Référence stagiaire : ${credentials.reference}`,
      `Email : ${credentials.email}`,
      `Mot de passe temporaire : ${credentials.tempPassword}`,
      `Connexion : /auth (espace Étudiant)`,
    ].join("\n");
    void navigator.clipboard
      .writeText(text)
      .then(() => toast({ title: "Identifiants copiés", description: "Collez-les dans un canal sécurisé remis au stagiaire." }))
      .catch(() => toast({ title: "Copie impossible", description: "Copiez manuellement les informations affichées.", variant: "destructive" }));
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        {credentials ? (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-ink">
                <IconCircleCheck size={18} className="text-emerald-600" />
                Stagiaire créé — identifiants d&apos;accès
              </DialogTitle>
              <DialogDescription>
                Communiquez ces identifiants au stagiaire : ils lui permettent de se connecter à son « Espace Stagiaire ».
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div className="rounded-xl border border-gold/40 bg-gold-50/70 p-4">
                <p className="text-[12px] font-bold uppercase tracking-wide text-gold-dark">Récapitulatif du compte</p>
                <div className="mt-2.5 space-y-1.5 text-[13px]">
                  <p className="flex items-center gap-2 text-ink">
                    <IconUserCircle size={15} className="text-brand" /> {credentials.fullName}
                  </p>
                  <p className="flex items-center gap-2 text-ink">
                    <IconId size={15} className="text-brand" /> Référence : <span className="font-mono font-bold">{credentials.reference}</span>
                  </p>
                  <p className="flex items-center gap-2 text-ink">
                    <IconMail size={15} className="text-brand" /> {credentials.email}
                  </p>
                  <p className="flex items-center gap-2 text-ink">
                    <IconLock size={15} className="text-brand" /> Mot de passe temporaire : <span className="font-mono font-bold">{credentials.tempPassword}</span>
                  </p>
                </div>
              </div>
              <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-body">
                Un e-mail Gmail de bienvenue contenant ces identifiants a été envoyé au stagiaire. La convention bipartite
                (Entreprise ↔ Stagiaire) est déjà pré-signée par l&apos;entreprise : elle sera finalisée dès la signature du stagiaire.
              </p>
            </div>
            <DialogFooter className="gap-2">
              <Button variant="outline" onClick={copyCredentials} className="gap-1.5 rounded-xl border-brand/30 text-brand hover:bg-brand-50">
                <IconCopy size={15} /> Copier les identifiants d&apos;accès
              </Button>
              <Button onClick={() => handleOpenChange(false)} className="rounded-xl bg-brand hover:bg-brand-dark">
                Terminer
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-ink">
                <IconFilePlus size={18} className="text-brand" />
                Ajouter un stagiaire (hors cursus universitaire)
              </DialogTitle>
              <DialogDescription>
                Création directe d&apos;un stage professionnel : compte, stage actif et convention bipartite générés automatiquement.
              </DialogDescription>
            </DialogHeader>

            {/* Avertissement obligatoire — étudiants Licence / Master */}
            <div className="flex items-start gap-3 rounded-xl border border-gold/50 bg-gold-50 p-4">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gold/20 text-gold-dark">
                <IconAlertTriangle size={17} />
              </span>
              <div>
                <p className="text-[13px] font-bold text-gold-dark">Note importante (Étudiants en Licence ou Master)</p>
                <p className="mt-1 text-xs leading-relaxed text-body">
                  Si le candidat est un étudiant en Licence ou en Master dont le stage nécessite une validation académique
                  (Chef de Département, Maître de Mémoire, soutenance), il doit créer son compte lui-même via le formulaire
                  d&apos;inscription Étudiant avec son numéro matricule universitaire. Ce formulaire est réservé aux stagiaires
                  professionnels, de perfectionnement ou hors cursus universitaire.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div className="space-y-1.5">
                <FieldLabel icon={<IconUserCircle size={13} />}>Nom complet du stagiaire *</FieldLabel>
                <Input
                  value={form.fullName}
                  onChange={(e) => set("fullName", e.target.value)}
                  placeholder="Ex. Sènami Djogbenou"
                    className="h-10 rounded-xl text-[13px]"
                />
              </div>
              <div className="space-y-1.5">
                <FieldLabel icon={<IconMail size={13} />}>Email personnel *</FieldLabel>
                <Input
                  type="email"
                  value={form.email}
                  onChange={(e) => set("email", e.target.value)}
                  placeholder="prenom.nom@email.com"
                    className="h-10 rounded-xl text-[13px]"
                />
              </div>
              <div className="space-y-1.5">
                <FieldLabel icon={<IconPhone size={13} />}>Téléphone (optionnel)</FieldLabel>
                <Input
                  value={form.phone}
                  onChange={(e) => set("phone", e.target.value)}
                    placeholder="Ex. +229 01 69 40 51 98"
                    className="h-10 rounded-xl text-[13px]"
                />
              </div>
              <div className="space-y-1.5">
                <FieldLabel icon={<IconId size={13} />}>Référence stagiaire (modifiable)</FieldLabel>
                <Input
                  value={form.matricule}
                  onChange={(e) => set("matricule", e.target.value.toUpperCase())}
                  placeholder="PRO-2026-XXXX"
                    className="h-10 rounded-xl font-mono text-[13px]"
                />
              </div>
              <div className="space-y-1.5">
                <FieldLabel icon={<IconContract size={13} />}>Intitulé du poste / stage *</FieldLabel>
                <Input
                  value={form.title}
                  onChange={(e) => set("title", e.target.value)}
                  placeholder="Ex. Développeur Front-end"
                    className="h-10 rounded-xl text-[13px]"
                />
              </div>
              <div className="space-y-1.5">
                <FieldLabel icon={<IconBuilding size={13} />}>Service / Département interne *</FieldLabel>
                <Input
                  value={form.department}
                  onChange={(e) => set("department", e.target.value)}
                  placeholder="Ex. Direction Technique"
                    className="h-10 rounded-xl text-[13px]"
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <FieldLabel icon={<IconUsersGroup size={13} />}>Tuteur / Maître de Stage assigné *</FieldLabel>
                <Select value={form.tutorId} onValueChange={(value) => set("tutorId", value)}>
                    <SelectTrigger className="h-10 rounded-xl text-[13px]">
                    <SelectValue placeholder="Sélectionner un membre de l'équipe" />
                  </SelectTrigger>
                  <SelectContent>
                    {tutors.map((tutor) => (
                      <SelectItem key={tutor.id} value={tutor.id}>
                        {tutor.name}
                        {tutor.position ? ` — ${tutor.position}` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <FieldLabel icon={<IconCalendarStats size={13} />}>Date de début *</FieldLabel>
                <Input
                  type="date"
                  value={form.startDate}
                  onChange={(e) => set("startDate", e.target.value)}
                    className="h-10 rounded-xl text-[13px]"
                />
              </div>
              <div className="space-y-1.5">
                <FieldLabel icon={<IconFlag size={13} />}>Date de fin *</FieldLabel>
                <Input
                  type="date"
                  value={form.endDate}
                  onChange={(e) => set("endDate", e.target.value)}
                    className="h-10 rounded-xl text-[13px]"
                />
              </div>
            </div>

            <p className="rounded-lg bg-brand-50 p-3 text-[13.5px] leading-relaxed text-brand">
              À la validation : compte stagiaire (mot de passe temporaire), stage actif et convention bipartite pré-signée par
              l&apos;entreprise sont créés, et l&apos;e-mail de bienvenue est envoyé automatiquement.
            </p>

            <DialogFooter className="gap-2">
              <Button variant="outline" onClick={() => handleOpenChange(false)} className="rounded-xl">
                Annuler
              </Button>
              <Button
                onClick={submit}
                disabled={!valid || busy}
                className="gap-1.5 rounded-xl bg-brand text-white hover:bg-brand-dark"
              >
                {busy ? <IconLoader2 size={15} className="animate-spin" /> : <IconPlus size={15} />}
                Créer le stagiaire
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

/* ====================== Axe 2 — Avenants de stage ====================== */

function AmendmentCircuit({ amendment }: { amendment: AmendmentRow }) {
  const steps = [
    { label: "Proposé", done: true },
    {
      label: amendment.departmentApproved ? "Visa département ✓" : "Visa département en attente",
      done: amendment.departmentApproved,
    },
    {
      label: amendment.universitySigned ? "Signature université ✓" : "Signature université en attente",
      done: amendment.universitySigned,
    },
  ];
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {steps.map((step, i) => (
        <span key={step.label} className="flex items-center gap-1.5">
          <Badge
            variant="outline"
            className={cn(
              "gap-1 text-[12px] font-bold",
              step.done
                ? "border-emerald-700/30 bg-emerald-700/10 text-emerald-800"
                : "border-slate-300 bg-slate-100 text-slate-700",
            )}
          >
            {step.done ? <IconCircleCheck size={11} /> : <IconCircleX size={11} />}
            {step.label}
          </Badge>
          {i < steps.length - 1 ? <span className="text-[12px] text-slate-300" aria-hidden>→</span> : null}
        </span>
      ))}
    </div>
  );
}

function AmendmentDialog({
  intern,
  tutors,
  open,
  onOpenChange,
}: {
  intern: InternCard;
  tutors: EntrepriseTutorOption[];
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();
  const [type, setType] = useState<AmendmentType>("PROLONGATION");
  const [details, setDetails] = useState("");
  const [newEndDate, setNewEndDate] = useState("");
  const [newTutorId, setNewTutorId] = useState("");

  /** Réinitialise le formulaire à la fermeture de la modale. */
  const handleOpenChange = (v: boolean) => {
    if (!v) {
      setType("PROLONGATION");
      setDetails("");
      setNewEndDate("");
      setNewTutorId("");
    }
    onOpenChange(v);
  };

  const submit = () => {
    startTransition(async () => {
      const result = await createInternshipAmendment({
        internshipId: intern.id,
        type,
        details,
        newEndDateISO: type === "PROLONGATION" && newEndDate ? new Date(newEndDate).toISOString() : null,
        newTutorId: type === "TUTOR_CHANGE" ? newTutorId || null : null,
      });
      if (result.ok) {
        toast({
          title: "Avenant proposé",
          description: `L'avenant « ${AMENDMENT_TYPE_LABELS[type] ?? type} » pour ${intern.name} attend le visa du Chef de Département.`,
        });
        onOpenChange(false);
      } else {
        toast({ title: "Avenant refusé", description: result.error, variant: "destructive" });
      }
    });
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-ink">
            <IconFilePlus size={18} className="text-brand" />
            Proposer un avenant
          </DialogTitle>
          <DialogDescription>
            Avenant au stage de {intern.name} — circuit : visa du Chef de Département puis signature de la
            Direction des Stages.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>Type d&apos;avenant</Label>
            <Select value={type} onValueChange={(v) => setType(v as AmendmentType)}>
              <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
              <SelectContent>
                {(Object.keys(AMENDMENT_TYPE_LABELS) as AmendmentType[]).map((t) => (
                  <SelectItem key={t} value={t}>{AMENDMENT_TYPE_LABELS[t]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {type === "PROLONGATION" ? (
            <div className="space-y-1.5">
              <Label htmlFor="amendment-end">Nouvelle date de fin du stage</Label>
              <Input
                id="amendment-end"
                type="datetime-local"
                value={newEndDate}
                onChange={(e) => setNewEndDate(e.target.value)}
                className="rounded-xl"
                required
              />
            </div>
          ) : null}

          {type === "TUTOR_CHANGE" ? (
            <div className="space-y-1.5">
              <Label>Nouveau tuteur / Maître de Stage</Label>
              <Select value={newTutorId} onValueChange={setNewTutorId}>
                <SelectTrigger className="rounded-xl"><SelectValue placeholder="Choisir un tuteur de l'entreprise" /></SelectTrigger>
                <SelectContent>
                  {tutors.length === 0 ? (
                    <SelectItem value="__none" disabled>Aucun tuteur actif dans l&apos;équipe</SelectItem>
                  ) : (
                    tutors.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.name}{t.position ? ` — ${t.position}` : ""}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
              <p className="text-[13.5px] text-body">Actuellement : {intern.tutorName}</p>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="amendment-details">Détails de l&apos;avenant</Label>
            <Textarea
              id="amendment-details"
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              rows={4}
              placeholder={
                type === "MISSIONS_UPDATE"
                  ? "Nouvelles missions, justification du changement…"
                  : "Motif de l'avenant, accord des parties, modalités…"
              }
              className="text-[13px]"
            />
            <p className="text-[13.5px] text-body">10 caractères minimum. Ces détails seront transmis au département.</p>
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} className="rounded-xl">
            Annuler
          </Button>
          <Button
            type="button"
            onClick={submit}
            disabled={isPending || details.trim().length < 10}
            className="gap-2 rounded-xl bg-brand hover:bg-brand-dark"
          >
            {isPending ? <IconLoader2 size={15} className="animate-spin" /> : <IconFilePlus size={15} />}
            Soumettre l&apos;avenant
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AmendmentsSection({ intern, tutors }: { intern: InternCard; tutors: EntrepriseTutorOption[] }) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const isActif = intern.status === "ACTIF";

  return (
    <div className="rounded-xl border border-brand/20 bg-brand-50/40 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-brand">
          <IconContract size={13} />
          Avenants de stage ({intern.amendments.length})
        </p>
        {isActif ? (
          <Button
            size="sm"
            type="button"
            onClick={() => setDialogOpen(true)}
            className="h-8 gap-1.5 rounded-lg bg-brand px-3 text-xs font-semibold hover:bg-brand-dark"
          >
            <IconFilePlus size={13} />
            Proposer un avenant
          </Button>
        ) : null}
      </div>

      {intern.amendments.length === 0 ? (
        <p className="mt-2 text-[13.5px] text-body">Aucun avenant — prolongation, changement de tuteur ou mise à jour des missions.</p>
      ) : (
        <ul className="mt-2.5 max-h-56 space-y-2.5 overflow-y-auto pr-1">
          {intern.amendments.map((amendment) => (
            <li key={amendment.id} className="rounded-lg border border-slate-200/80 bg-white p-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge variant="outline" className="border-brand/25 bg-brand-50 text-[12px] font-bold text-brand">
                  {AMENDMENT_TYPE_LABELS[amendment.type] ?? amendment.type}
                </Badge>
                <span className="text-[12px] text-slate-400">Proposé le {formatDateFr(amendment.createdAt)}</span>
              </div>
              <p className="mt-1.5 text-xs leading-snug text-body">{amendment.details}</p>
              {amendment.newEndDate ? (
                <p className="mt-1 text-[13.5px] font-semibold text-ink">Nouvelle fin : {formatDateFr(amendment.newEndDate)}</p>
              ) : null}
              {amendment.newTutorName ? (
                <p className="mt-1 text-[13.5px] font-semibold text-ink">Nouveau tuteur : {amendment.newTutorName}</p>
              ) : null}
              <div className="mt-2">
                <AmendmentCircuit amendment={amendment} />
              </div>
            </li>
          ))}
        </ul>
      )}

      {isActif ? (
        <AmendmentDialog intern={intern} tutors={tutors} open={dialogOpen} onOpenChange={setDialogOpen} />
      ) : null}
    </div>
  );
}

/* ====================== Axe 2 — Incidents de stage ====================== */

function IncidentDialog({
  intern,
  open,
  onOpenChange,
}: {
  intern: InternCard;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();
  const [severity, setSeverity] = useState<IncidentSeverity>("MEDIUM");
  const [description, setDescription] = useState("");

  /** Réinitialise le formulaire à la fermeture de la modale. */
  const handleOpenChange = (v: boolean) => {
    if (!v) {
      setSeverity("MEDIUM");
      setDescription("");
    }
    onOpenChange(v);
  };

  const submit = () => {
    startTransition(async () => {
      const result = await reportInternshipIncident(intern.id, severity, description);
      if (result.ok) {
        toast({
          title: "Incident signalé",
          description: "La Direction des Stages et le Chef de Département ont été alertés par e-mail.",
        });
        onOpenChange(false);
      } else {
        toast({ title: "Signalement refusé", description: result.error, variant: "destructive" });
      }
    });
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-ink">
            <IconAlertTriangle size={18} className="text-gold-dark" />
            Signaler un incident à l&apos;établissement
          </DialogTitle>
          <DialogDescription>
            Incident concernant {intern.name} — la Direction des Stages de {intern.university} et le Chef de
            Département reçoivent une alerte immédiate pour médiation.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>Gravité</Label>
            <Select value={severity} onValueChange={(v) => setSeverity(v as IncidentSeverity)}>
              <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="MEDIUM">{INCIDENT_SEVERITY_LABELS.MEDIUM}</SelectItem>
                <SelectItem value="HIGH">{INCIDENT_SEVERITY_LABELS.HIGH}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="incident-description">Description de l&apos;incident</Label>
            <Textarea
              id="incident-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={4}
              placeholder="Absences répétées, comportement inapproprié, non-respect du règlement…"
              className="text-[13px]"
            />
            <p className="text-[13.5px] text-body">10 caractères minimum. Le signalement est nominatif et horodaté.</p>
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} className="rounded-xl">
            Annuler
          </Button>
          <Button
            type="button"
            onClick={submit}
            disabled={isPending || description.trim().length < 10}
            className="gap-2 rounded-xl bg-gold text-white hover:bg-gold-dark hover:text-white"
          >
            {isPending ? <IconLoader2 size={15} className="animate-spin" /> : <IconAlertTriangle size={15} />}
            Envoyer le signalement
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function IncidentsSection({ intern }: { intern: InternCard }) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const isActif = intern.status === "ACTIF";

  return (
    <div className="rounded-xl border border-gold/30 bg-gold-50/50 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-gold-dark">
          <IconAlertTriangle size={13} />
          Incidents signalés ({intern.incidents.length})
        </p>
        {isActif ? (
          <Button
            size="sm"
            type="button"
            variant="outline"
            onClick={() => setDialogOpen(true)}
            className="h-8 gap-1.5 rounded-lg border-gold/40 bg-white px-3 text-xs font-semibold text-gold-dark hover:bg-gold-50"
          >
            <IconAlertTriangle size={13} />
            Signaler un incident
          </Button>
        ) : null}
      </div>

      {intern.incidents.length === 0 ? (
        <p className="mt-2 text-[13.5px] text-body">Aucun incident signalé à l&apos;établissement pour ce stage.</p>
      ) : (
        <ul className="mt-2.5 max-h-56 space-y-2.5 overflow-y-auto pr-1">
          {intern.incidents.map((incident) => (
            <li key={incident.id} className="rounded-lg border border-slate-200/80 bg-white p-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge
                    variant="outline"
                    className={cn(
                      "text-[12px] font-bold",
                      incident.severity === "HIGH"
                        ? "border-red-300 bg-red-50 text-red-700"
                        : "border-gold/40 bg-gold-50 text-gold-dark",
                    )}
                  >
                    {INCIDENT_SEVERITY_LABELS[incident.severity] ?? incident.severity}
                  </Badge>
                  {incident.resolved ? (
                    <Badge variant="outline" className="gap-1 border-emerald-700/30 bg-emerald-700/10 text-[12px] font-bold text-emerald-800">
                      <IconCircleCheck size={11} />
                      Résolu
                    </Badge>
                  ) : (
                      <Badge variant="outline" className="border-slate-300 bg-slate-100 text-[12px] font-bold text-slate-800">
                      Médiation en cours
                    </Badge>
                  )}
                </div>
                <span className="text-[12px] text-slate-400">{formatDateTimeFr(incident.createdAt)}</span>
              </div>
              <p className="mt-1.5 text-xs leading-snug text-body">{incident.description}</p>
              <p className="mt-1 text-[12px] text-slate-400">Signalé par {incident.reportedByName}</p>
              {incident.universityResolution ? (
                <p className="mt-1.5 rounded-lg border border-brand/20 bg-brand-50 p-2 text-[13.5px] leading-snug text-ink">
                  <span className="font-bold text-brand">Médiation de l&apos;établissement : </span>
                  {incident.universityResolution}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {isActif ? <IncidentDialog intern={intern} open={dialogOpen} onOpenChange={setDialogOpen} /> : null}
    </div>
  );
}

/* ===== Axe 3 — Huis clos, co-validation, bilan mi-parcours, jury ===== */

function CoordinationAcademiqueSection({ intern }: { intern: InternCard }) {
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();
  const [note, setNote] = useState(intern.midtermReviewNote ?? "");

  const toggleConfidential = (value: boolean) => {
    startTransition(async () => {
      const result = await setConfidentialThesis(intern.id, value);
      toast(
        result.ok
          ? {
              title: value ? "Huis clos activé" : "Huis clos désactivé",
              description: value
                ? `Le mémoire de ${intern.name} est désormais confidentiel (soutenance à huis clos).`
                : `Le mémoire de ${intern.name} redevient public.`,
            }
          : { title: "Erreur", description: result.error, variant: "destructive" },
      );
    });
  };

  const approveScoping = () => {
    startTransition(async () => {
      const result = await approveScopingTutor(intern.id);
      toast(
        result.ok
          ? {
              title: "Cahier des charges validé",
              description: `Validation Entreprise enregistrée pour ${intern.name}.`,
            }
          : { title: "Erreur", description: result.error, variant: "destructive" },
      );
    });
  };

  const saveMidterm = () => {
    startTransition(async () => {
      const result = await saveMidtermReviewTutor(intern.id, note);
      toast(
        result.ok
          ? { title: "Bilan mi-parcours enregistré", description: "Le bilan est partagé avec le Maître de Mémoire." }
          : { title: "Erreur", description: result.error, variant: "destructive" },
      );
    });
  };

  return (
    <div className="space-y-3 rounded-xl border border-gold/30 bg-gold-50/40 p-3.5">
      <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-gold-dark">
        <IconBooks size={13} />
        Coordination avec le Maître de Mémoire
      </p>

      {/* (a) Huis clos */}
      <div className="flex items-start justify-between gap-3 rounded-lg border border-slate-200/80 bg-white p-3">
        <div className="space-y-0.5">
          <Label htmlFor={`conf-${intern.id}`} className="text-xs font-semibold leading-snug">
            Projet confidentiel / soutenance à huis clos
          </Label>
          <p className="text-[13.5px] leading-snug text-body">
            Clause partagée avec l&apos;université : jury restreint et documents non diffusés.
          </p>
        </div>
        <Switch
          id={`conf-${intern.id}`}
          checked={intern.isConfidentialThesis}
          onCheckedChange={toggleConfidential}
          disabled={isPending}
          aria-label="Projet confidentiel / soutenance à huis clos"
        />
      </div>

      {/* (b) Co-validation du cahier des charges */}
      <div className="rounded-lg border border-slate-200/80 bg-white p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold text-ink">Cahier des charges</p>
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge
              variant="outline"
              className={cn(
                "text-[12px] font-bold",
                intern.scopingApprovedByTutor
                  ? "border-emerald-700/30 bg-emerald-700/10 text-emerald-800"
                  : "border-slate-300 bg-slate-100 text-slate-700",
              )}
            >
              Entreprise {intern.scopingApprovedByTutor ? "✓" : "—"}
            </Badge>
            <Badge
              variant="outline"
              className={cn(
                "text-[12px] font-bold",
                intern.scopingApprovedBySupervisor
                  ? "border-emerald-700/30 bg-emerald-700/10 text-emerald-800"
                  : "border-slate-300 bg-slate-100 text-slate-700",
              )}
            >
              Maître de Mémoire {intern.scopingApprovedBySupervisor ? "✓" : "—"}
            </Badge>
          </div>
        </div>
        <p className="mt-1 text-[13.5px] leading-snug text-body">
          {intern.scopingApprovedByTutor && intern.scopingApprovedBySupervisor
            ? "Double validation complète (Entreprise + Maître de Mémoire) — le cahier des charges est acté."
            : intern.scopingApprovedByTutor
              ? "Validation Entreprise apposée — en attente de la validation du Maître de Mémoire."
              : "Validez le cahier des charges rédigé avec le stagiaire (le Maître de Mémoire appose sa propre validation)."}
        </p>
        <Button
          size="sm"
          type="button"
          onClick={approveScoping}
          disabled={isPending || intern.scopingApprovedByTutor}
          className={cn(
            "mt-2 h-8 gap-1.5 rounded-lg px-3 text-xs font-semibold",
            intern.scopingApprovedByTutor
              ? "cursor-not-allowed border border-emerald-700/30 bg-emerald-700/10 text-emerald-800 hover:bg-emerald-700/10"
              : "bg-brand text-white hover:bg-brand-dark",
          )}
        >
          {intern.scopingApprovedByTutor ? <IconCircleCheck size={13} /> : <IconCircleX size={13} />}
          {intern.scopingApprovedByTutor ? "Validé par l'entreprise" : "Valider le cahier des charges"}
        </Button>
      </div>

      {/* (c) Bilan mi-parcours */}
      <div className="rounded-lg border border-slate-200/80 bg-white p-3">
        <Label htmlFor={`midterm-${intern.id}`} className="text-xs font-semibold">
          Bilan mi-parcours (partagé avec le Maître de Mémoire)
        </Label>
        <Textarea
          id={`midterm-${intern.id}`}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={3}
          placeholder="Avancement des missions, points forts, axes d'amélioration…"
          className="mt-1.5 text-[13px]"
        />
        <Button
          size="sm"
          type="button"
          onClick={saveMidterm}
          disabled={isPending || note.trim() === (intern.midtermReviewNote ?? "")}
          className="mt-2 h-8 gap-1.5 rounded-lg bg-brand px-3 text-xs font-semibold hover:bg-brand-dark"
        >
          {isPending ? <IconLoader2 size={13} className="animate-spin" /> : <IconBook size={13} />}
          Enregistrer le bilan
        </Button>
      </div>

      {/* (d) Invitation au jury */}
      {intern.tutorInvitedToJury ? (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-gold/40 bg-gold-50 p-3">
          <Badge variant="outline" className="gap-1 border-gold bg-gold text-[12px] font-bold text-white">
            <IconGavel size={11} />
            Invité au jury{intern.defenseDate ? ` — ${formatDateFr(intern.defenseDate)}` : ""}
          </Badge>
          {intern.defenseRoom ? (
            <span className="text-[13.5px] font-semibold text-gold-dark">Salle : {intern.defenseRoom}</span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/* =========================== Fiche & répertoire =========================== */

export function InternsClient({ interns, tutors = [] }: { interns: InternCard[]; tutors?: EntrepriseTutorOption[] }) {
  const [filter, setFilter] = useState<"ACTIF" | "TERMINE" | "TOUS">("ACTIF");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [, startTransition] = useTransition();
  const { toast } = useToast();

  const filtered = useMemo(
    () => (filter === "TOUS" ? interns : interns.filter((i) => i.status === filter)),
    [interns, filter],
  );

  const selected = interns.find((i) => i.id === selectedId) ?? null;
  const actifs = interns.filter((i) => i.status === "ACTIF").length;
  const termines = interns.filter((i) => i.status === "TERMINE").length;

  const toggleItem = (intern: InternCard, index: number, done: boolean) => {
    startTransition(async () => {
      const result = await toggleOnboardingItem(intern.id, index, done);
      if (!result.ok) toast({ title: "Erreur", description: result.error, variant: "destructive" });
    });
  };

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">Mes stagiaires</h1>
          <p className="mt-1 text-[13px] text-body">
            {actifs} stagiaire(s) en poste · {termines} au vivier de talents
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg border border-slate-200/80 bg-white p-1">
            {(
              [
                { key: "ACTIF", label: "En poste" },
                { key: "TERMINE", label: "Terminés" },
                { key: "TOUS", label: "Tous" },
              ] as const
            ).map((tab) => (
              <Button
                key={tab.key}
                size="sm"
                variant="ghost"
                onClick={() => setFilter(tab.key)}
                className={cn(
                  "h-7 px-3 text-xs",
                  filter === tab.key ? "bg-brand-50 text-brand hover:bg-brand-50" : "text-body",
                )}
              >
                {tab.label}
              </Button>
            ))}
          </div>
          {/* Recrutement direct — stagiaire professionnel / hors cursus universitaire */}
          <Button
            onClick={() => setAddOpen(true)}
            className="h-9 gap-1.5 rounded-xl bg-brand px-3.5 text-xs font-bold text-white shadow-sm hover:bg-brand-dark sm:px-4"
          >
            <IconPlus size={16} className="text-gold" />
            Ajouter un stagiaire
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {filtered.length === 0 ? (
          <Card className="col-span-full border-dashed border-slate-300 bg-white">
            <CardContent className="py-12 text-center text-[13px] text-body">
              Aucun stagiaire dans cette catégorie pour le moment.
            </CardContent>
          </Card>
        ) : (
          filtered.map((intern) => {
            const progressPct = Math.min(100, Math.round((intern.currentWeek / intern.totalWeeks) * 100));
            const doneCount = intern.onboarding.filter((i) => i.done).length;
            const daysLeft = Math.ceil((new Date(intern.endDate).getTime() - Date.now()) / 86400000);
            return (
              <Card
                key={intern.id}
                className={cn(
                  "border-slate-200/80 rounded-xl bg-white transition-shadow hover:shadow-md",
                  intern.status === "ACTIF" && daysLeft <= 14 && daysLeft > 0 && "border-gold/50 ring-1 ring-gold/30",
                )}
              >
                <CardContent className="p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className={cn("flex h-11 w-11 items-center justify-center rounded-full text-[13px] font-bold text-white", colorFor(intern.name))}>
                        {initialsOf(intern.name)}
                      </span>
                      <div>
                        <p className="font-bold text-ink">{intern.name}</p>
                        <p className="text-xs text-body">{intern.matricule} · {intern.university}</p>
                      </div>
                    </div>
                    {intern.status === "ACTIF" ? (
                      <Badge variant="outline" className="shrink-0 border-emerald-700/30 bg-emerald-700/10 text-[12px] font-bold text-emerald-800">
                        En poste
                      </Badge>
                    ) : (
                        <Badge variant="outline" className="shrink-0 border-slate-300 bg-slate-100 text-[12px] font-bold text-slate-800">
                        Terminé
                      </Badge>
                    )}
                  </div>

                  <p className="mt-3 flex items-start gap-1.5 text-[13px] font-medium text-ink">
                    <IconBook size={15} className="mt-0.5 shrink-0 text-brand" />
                    {intern.position}
                  </p>

                  <div className="mt-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-ink">
                        Semaine {intern.currentWeek} / {intern.totalWeeks}
                      </span>
                      <span className="text-body">{progressPct}%</span>
                    </div>
                    <Progress value={progressPct} className="mt-1.5 h-2 bg-brand-50" />
                    {intern.status === "ACTIF" ? (
                      <p className={cn("mt-1.5 text-[13.5px]", daysLeft <= 14 ? "font-semibold text-gold-dark" : "text-body")}>
                        {daysLeft > 0
                          ? `Fin du stage dans ${daysLeft} jour(s) — ${formatDateFr(intern.endDate)}`
                          : "Stage à clôturer"}
                      </p>
                    ) : (
                      <p className="mt-1.5 text-[13.5px] text-body">
                        Stage terminé le {formatDateFr(intern.endDate)}
                      </p>
                    )}
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <Badge variant="outline" className="border-brand/20 bg-brand-50 text-[12px] font-medium text-brand">
                      <IconUserCircle size={11} className="mr-1" />
                      Tuteur : {intern.tutorName}
                    </Badge>
                    {intern.isDirectHire ? (
                      <Badge variant="outline" className="gap-1 border-gold bg-gold/15 text-[12px] font-bold text-gold-dark">
                        <IconBuilding size={10} />
                        Stage professionnel
                      </Badge>
                    ) : (
                        <Badge variant="outline" className="border-slate-200 bg-slate-50 text-[12px] font-medium text-slate-700">
                        {intern.academicYear}
                      </Badge>
                    )}
                    {intern.isConfidentialThesis ? (
                      <Badge variant="outline" className="gap-1 border-slate-400 bg-slate-800 text-[12px] font-bold text-white">
                        <IconLock size={10} />
                        Huis clos
                      </Badge>
                    ) : null}
                    {intern.tutorInvitedToJury ? (
                      <Badge variant="outline" className="gap-1 border-gold bg-gold text-[12px] font-bold text-white">
                        <IconGavel size={10} />
                        Invité au jury
                      </Badge>
                    ) : null}
                    {intern.vivierTag ? (
                      <Badge variant="outline" className="border-gold/40 bg-gold-50 text-[12px] font-bold text-gold-dark">
                        <IconSparkles size={11} className="mr-1" />
                        Vivier de talents
                      </Badge>
                    ) : null}
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2">
                    <p className="text-[13.5px] text-body">
                      Onboarding : {doneCount}/{intern.onboarding.length}
                    </p>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 rounded-lg text-xs"
                      onClick={() => setSelectedId(intern.id)}
                    >
                      Fiche 360°
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })
        )}
      </div>

      {/* Fiche 360° */}
      <Dialog open={selected !== null} onOpenChange={(open) => !open && setSelectedId(null)}>
        {selected ? (
          <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-xl">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2.5 text-ink">
                <span className={cn("flex h-10 w-10 items-center justify-center rounded-full text-[13px] font-bold text-white", colorFor(selected.name))}>
                  {initialsOf(selected.name)}
                </span>
                <span>
                  {selected.name}
                  <span className="block text-xs font-medium text-body">{selected.position}</span>
                </span>
              </DialogTitle>
              <DialogDescription>
                {selected.matricule} · {selected.university} · {selected.email}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2.5 text-[13px]">
                <div className="rounded-xl border border-slate-200/80 p-3">
                  <p className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wide text-slate-400">
                    <IconCalendarStats size={12} className="text-brand" />
                    Début du stage
                  </p>
                  <p className="mt-1 font-semibold text-ink">{formatDateFr(selected.startDate)}</p>
                </div>
                <div className="rounded-xl border border-slate-200/80 p-3">
                  <p className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wide text-slate-400">
                    <IconFlag size={12} className="text-brand" />
                    Fin prévue
                  </p>
                  <p className="mt-1 font-semibold text-ink">{formatDateFr(selected.endDate)}</p>
                </div>
                <div className="rounded-xl border border-slate-200/80 p-3">
                  <p className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wide text-slate-400">
                    <IconUserCircle size={12} className="text-brand" />
                    Tuteur
                  </p>
                  <p className="mt-1 font-semibold text-ink">{selected.tutorName}</p>
                </div>
                <div className="rounded-xl border border-slate-200/80 p-3">
                  <p className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wide text-slate-400">
                    <IconSchool size={12} className="text-brand" />
                    École / Département
                  </p>
                  <p className="mt-1 font-semibold text-ink">{selected.university}</p>
                  {selected.department ? <p className="text-[13.5px] text-body">{selected.department}</p> : null}
                </div>
              </div>

              {/* Encadrement académique (masqué pour un stage hors université) */}
              {selected.isDirectHire ? (
                <div className="rounded-xl border border-gold/25 bg-gold/5 p-3">
                  <p className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wide text-gold-dark">
                    <IconBuilding size={12} />
                    Stage professionnel — hors cursus universitaire
                  </p>
                  <p className="mt-1 text-[13px] text-body">
                    Convention bipartite (Entreprise ↔ Stagiaire) : aucune validation académique (Chef de Département,
                    Maître de Mémoire ou soutenance) n&apos;est requise pour ce stage.
                  </p>
                </div>
              ) : (
              <div className="rounded-xl border border-gold/25 bg-gold/5 p-3">
                <p className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wide text-gold-dark">
                  <IconBooks size={12} />
                  Encadrement académique
                </p>
                {selected.thesisSupervisor ? (
                      <p className="mt-1 text-[13px] font-semibold text-ink">
                    {selected.thesisSupervisor.title?.split("—")[0]?.trim() || "Maître de Mémoire"}{" "}
                    {selected.thesisSupervisor.fullName}
                    <span className="block text-[13.5px] font-normal text-body">{selected.thesisSupervisor.email}</span>
                  </p>
                ) : (
                        <p className="mt-1 text-[13px] text-body">Maître de Mémoire non encore affecté par l&apos;université.</p>
                )}
                {selected.thesisTitle ? (
                  <p className="mt-1.5 text-[13.5px] leading-snug text-body">
                    Mémoire : <span className="font-semibold text-ink">{selected.thesisTitle}</span>
                  </p>
                ) : null}
                    <Badge variant="outline" className="mt-1.5 text-[11px] font-bold border-brand/25 bg-brand-50 text-brand">
                  {THESIS_STATUS_LABELS[selected.thesisStatus] ?? selected.thesisStatus}
                </Badge>
              </div>
              )}

              {/* Axes 2 & 3 — coordination transverse (réservés aux stages académiques) */}
              {selected.isDirectHire ? null : (
                <>
                  <CoordinationAcademiqueSection intern={selected} />
                  <AmendmentsSection intern={selected} tutors={tutors} />
                  <IncidentsSection intern={selected} />
                </>
              )}

              <div className="rounded-xl border border-slate-200/80 p-3.5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-400">Checklist d&apos;onboarding</p>
                  <Badge variant="outline" className="border-brand/25 bg-brand-50 text-[12px] font-bold text-brand">
                    {selected.onboarding.filter((i) => i.done).length}/{selected.onboarding.length}
                  </Badge>
                </div>
                <ul className="mt-2.5 space-y-1.5">
                  {selected.onboarding.map((item, i) => (
                    <li key={i}>
                      <button
                        type="button"
                        onClick={() => toggleItem(selected, i, !item.done)}
                        className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-[13px] transition-colors hover:bg-slate-50"
                      >
                        {item.done ? (
                          <IconCircleCheck size={17} className="shrink-0 text-emerald-700" />
                        ) : (
                          <IconCircleX size={17} className="shrink-0 text-slate-300" />
                        )}
                        <span className={cn(item.done ? "text-body line-through decoration-slate-300" : "font-medium text-ink")}>
                          {item.label}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  startTransition(async () => {
                    const result = await toggleVivierTag(selected.id, !selected.vivierTag);
                    toast(
                      result.ok
                        ? {
                            title: selected.vivierTag ? "Retiré du vivier" : "Ajouté au vivier",
                            description: selected.vivierTag
                              ? `${selected.name} n'est plus marqué(e) comme vivier de talents.`
                              : `${selected.name} est ajouté(e) au vivier de talents.`,
                          }
                        : { title: "Erreur", description: result.error, variant: "destructive" },
                    );
                  });
                }}
                className="gap-1.5 rounded-xl border-gold/40 text-gold-dark hover:bg-gold-50"
              >
                <IconAward size={15} />
                {selected.vivierTag ? "Retirer du vivier" : "Marquer vivier"}
              </Button>
              {selected.status === "ACTIF" ? (
                <Button
                  type="button"
                  onClick={() => {
                    startTransition(async () => {
                      const result = await terminateIntern(selected.id);
                      toast(
                        result.ok
                          ? { title: "Stage clôturé", description: `${selected.name} est passé(e) au statut « Terminé ».` }
                          : { title: "Erreur", description: result.error, variant: "destructive" },
                      );
                      if (result.ok) setSelectedId(null);
                    });
                  }}
                  className="gap-1.5 rounded-xl bg-brand hover:bg-brand-dark"
                >
                  <IconUsersGroup size={15} />
                  Clôturer le stage
                </Button>
              ) : null}
            </DialogFooter>
          </DialogContent>
        ) : null}
      </Dialog>

      {/* Recrutement direct — stagiaire hors cursus universitaire */}
      <AddDirectInternDialog open={addOpen} onOpenChange={setAddOpen} tutors={tutors} />
    </div>
  );
}
