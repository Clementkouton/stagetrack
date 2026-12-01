"use client";

/**
 * Étudiants rattachés (client) — recherche par nom/matricule, filtres
 * département / spécialité / niveau / statut, tableau + fiche complète (Sheet).
 */
import {
  IconArrowsLeftRight,
  IconBuildingSkyscraper,
  IconCalendarMonth,
  IconCircleCheck,
  IconExternalLink,
  IconFileDescription,
  IconFileText,
  IconGavel,
  IconIdBadge,
  IconLoader2,
  IconLock,
  IconMail,
  IconMailForward,
  IconMessage,
  IconPhone,
  IconSchool,
  IconSearch,
  IconSend,
  IconUpload,
  IconUser,
} from "@tabler/icons-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { useRouter } from "next/navigation";
import { assignThesisSupervisor, importMatriculesCsv } from "@/app/etablissement/actions";
import {
  addPedagogicalNote,
  inviteTutorToJury,
  requestTransfer,
  submitPvForVisa,
} from "@/app/chef-departement/coordination-actions";
import type { EtabStudentRow } from "@/lib/etablissement-data";
import { colorFor, initialsOf, formatDateFr, formatDateTimeFr } from "@/lib/entreprise-format";
import { cn } from "@/lib/utils";
import { useMemo, useState, useTransition } from "react";

export interface EtudiantsPayload {
  isChef: boolean;
  universityAcronym: string;
  departmentFilter: string | null;
  students: EtabStudentRow[];
  /** Maîtres de Mémoire du département (Chef uniquement) pour l'affectation. */
  supervisors: { memberId: string; fullName: string; grade: string | null; workload: number; maxWorkload: number }[];
  /** Pré-inscriptions CSV — matricules autorisés (Admin uniquement). */
  matricules: { pending: number; claimed: number };
  /** Coordination pédagogique du Chef, indexée par identifiant de stage
   *  (Intern) — optionnel pour rester rétrocompatible avec l'espace Admin. */
  chefDetails?: Record<string, ChefInternDetail>;
  /** Autres départements de l'université (demande de transfert, Chef uniquement). */
  otherDepartments?: { id: string; code: string; name: string }[];
}

/** Données de coordination pédagogique rattachées à un stage (circuit PV). */
export interface ChefInternDetail {
  internId: string;
  thesisTitle: string | null;
  isConfidentialThesis: boolean;
  scopingApprovedByTutor: boolean;
  scopingApprovedBySupervisor: boolean;
  defenseStatus: string;
  defenseDateISO: string | null;
  defenseRoom: string | null;
  tutorInvitedToJury: boolean;
  tutorName: string | null;
  pvVisaStatus: string; // NONE | SUBMITTED | VISA_OK
  pvVisaAtISO: string | null;
  companyEvaluation: {
    technique: number;
    ponctualite: number;
    autonomie: number;
    espritEquipe: number;
    finalized: boolean;
  } | null;
  rapporteur: {
    writing: number | null;
    method: number | null;
    results: number | null;
    report: string | null;
  } | null;
  pedagogicalNotes: {
    id: string;
    senderName: string;
    senderRoleLabel: string;
    content: string;
    createdAtISO: string;
  }[];
}

const LEVELS = ["Licence 1", "Licence 2", "Licence 3", "Master 1", "Master 2"];
const STATUSES = [
  { value: "ACTIF", label: "En stage" },
  { value: "RECHERCHE", label: "En recherche" },
  { value: "TERMINE", label: "Terminé" },
];

function StatusBadge({ status }: { status: EtabStudentRow["stageStatus"] }) {
  if (status === "ACTIF") {
    return (
      <Badge className="gap-1 rounded-lg bg-brand px-2 py-0.5 text-[12px] font-semibold text-white hover:bg-brand-dark">
        <IconCircleCheck size={11} /> En stage
      </Badge>
    );
  }
  if (status === "TERMINE") {
    return (
      <Badge variant="outline" className="gap-1 rounded-lg border-slate-300 bg-slate-100 px-2 py-0.5 text-[12px] font-semibold text-slate-800">
        Terminé
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="gap-1 rounded-lg border-gold/40 bg-gold-50 px-2 py-0.5 text-[12px] font-semibold text-gold-dark">
      En recherche
    </Badge>
  );
}

function conventionStepLabel(row: EtabStudentRow): string | null {
  if (!row.conventionState) return null;
  const s = row.conventionState;
  if (s.signedUniversity) return "Convention signée (circuit complet)";
  if (s.pedagogicalApproved) return "Visée — attente signature Direction";
  if (s.signedCompany) return "Signée étudiant + entreprise — attente visa";
  return "Circuit de signatures en cours";
}

export function EtudiantsClient({ payload }: { payload: EtudiantsPayload }) {
  const [query, setQuery] = useState("");
  const [department, setDepartment] = useState<string>("all");
  const [specialty, setSpecialty] = useState<string>("all");
  const [level, setLevel] = useState<string>("all");
  const [status, setStatus] = useState<string>("all");
  const [selected, setSelected] = useState<EtabStudentRow | null>(null);
  const { toast } = useToast();
  const [pending, startTransition] = useTransition();
  /* Import CSV des matricules autorisés (Admin). */
  const [csvImporting, setCsvImporting] = useState(false);
  const [csvResult, setCsvResult] = useState<{ imported: number; updated: number; skipped: number; errors: string[] } | null>(null);

  const departments = useMemo(
    () => Array.from(new Set(payload.students.map((s) => s.departmentCode).filter((c): c is string => Boolean(c)))).sort(),
    [payload.students],
  );
  const specialties = useMemo(
    () => Array.from(new Set(payload.students.map((s) => s.specialty).filter((v): v is string => Boolean(v)))).sort(),
    [payload.students],
  );

  const filtered = payload.students.filter((s) => {
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      if (!s.fullName.toLowerCase().includes(q) && !s.matricule.toLowerCase().includes(q)) return false;
    }
    if (department !== "all" && s.departmentCode !== department) return false;
    if (specialty !== "all" && s.specialty !== specialty) return false;
    if (level !== "all" && s.level !== level) return false;
    if (status !== "all" && s.stageStatus !== status) return false;
    return true;
  });

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div>
        <h1 className="text-xl font-bold text-ink sm:text-2xl">Étudiants rattachés</h1>
        <p className="text-[13px] text-body">
          {payload.students.length} étudiant(s) {payload.isChef ? `du département ${payload.departmentFilter}` : `de ${payload.universityAcronym}`} —
          cliquez sur une ligne pour la fiche complète.
        </p>
      </div>

      {/* ------------------- Import CSV des matricules (Admin) ------------------- */}
      {!payload.isChef ? (
        <Card className="border-brand/25 bg-brand-50/50 shadow-sm">
          <CardContent className="space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand/10 text-brand">
                  <IconFileDescription size={18} />
                </span>
                <div>
                  <h2 className="text-[13px] font-bold text-ink">Pré-inscriptions — matricules autorisés</h2>
                  <p className="text-xs text-body">
                    Importez un CSV « matricule, nom complet, niveau (L1–M2) » : seuls ces matricules pourront créer un
                    compte sur {payload.universityAcronym}.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-4 text-xs">
                <span className="text-body">
                  <span className="text-base font-extrabold text-ink">{payload.matricules.pending}</span> en attente
                </span>
                <span className="text-body">
                  <span className="text-base font-extrabold text-emerald-700">{payload.matricules.claimed}</span> revendiqués
                </span>
                <label htmlFor="matricules-csv-input" className="cursor-pointer">
                  <span className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-brand px-4 text-xs font-bold text-white hover:bg-brand-dark">
                    {csvImporting ? <IconLoader2 size={14} className="animate-spin" /> : <IconUpload size={14} />}
                    Importer un CSV
                  </span>
                  <input
                    id="matricules-csv-input"
                    type="file"
                    accept=".csv,text/csv"
                    className="sr-only"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (!file) return;
                      setCsvImporting(true);
                      setCsvResult(null);
                      const reader = new FileReader();
                      reader.onload = () => {
                        startTransition(async () => {
                          const result = await importMatriculesCsv(String(reader.result ?? ""));
                          setCsvImporting(false);
                          if (result.ok && result.data) {
                            setCsvResult(result.data);
                            toast({
                              title: "Import CSV terminé",
                              description: `${result.data.imported} nouveau(x), ${result.data.updated} mis à jour, ${result.data.skipped} ignoré(s).`,
                            });
                          } else {
                            toast({ title: "Import impossible", description: result.error, variant: "destructive" });
                          }
                        });
                      };
                      reader.onerror = () => {
                        setCsvImporting(false);
                        toast({ title: "Lecture du fichier impossible", variant: "destructive" });
                      };
                      reader.readAsText(file);
                    }}
                  />
                </label>
              </div>
            </div>
            {csvResult ? (
              <div className="rounded-xl border border-slate-200/80 bg-white p-3">
                <p className="text-xs font-bold text-ink">Résultat du dernier import</p>
                <p className="mt-1 text-[13.5px] text-body">
                  {csvResult.imported} ligne(s) créée(s) · {csvResult.updated} mise(s) à jour · {csvResult.skipped} ignorée(s)
                </p>
                {csvResult.errors.length > 0 ? (
                  <ul className="mt-1.5 space-y-0.5">
                    {csvResult.errors.map((err) => (
                      <li key={err} className="text-[13.5px] text-gold-dark">• {err}</li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {/* ------------------------- Filtres ------------------------- */}
      <Card className="border-slate-200/80 shadow-sm">
        <CardContent className="space-y-3 p-4">
          <div className="relative">
            <IconSearch size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Rechercher par nom ou numéro matricule…"
              aria-label="Rechercher un étudiant"
              className="h-10 rounded-xl pl-9 text-[13px]"
            />
          </div>
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
            {payload.isChef ? (
              <Select value="dept-locked" disabled>
                <SelectTrigger className="h-9 rounded-xl text-xs" aria-label="Département verrouillé">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="dept-locked">Dépt. {payload.departmentFilter}</SelectItem>
                </SelectContent>
              </Select>
            ) : (
              <Select value={department} onValueChange={setDepartment}>
                <SelectTrigger className="h-9 rounded-xl text-xs">
                  <SelectValue placeholder="Département" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tous départements</SelectItem>
                  {departments.map((d) => (
                    <SelectItem key={d} value={d}>Dépt. {d}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <Select value={specialty} onValueChange={setSpecialty}>
              <SelectTrigger className="h-9 rounded-xl text-xs">
                <SelectValue placeholder="Spécialité" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Toutes spécialités</SelectItem>
                {specialties.map((s) => (
                  <SelectItem key={s} value={s}>{s}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={level} onValueChange={setLevel}>
              <SelectTrigger className="h-9 rounded-xl text-xs">
                <SelectValue placeholder="Niveau" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tous niveaux</SelectItem>
                {LEVELS.map((l) => (
                  <SelectItem key={l} value={l}>{l}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger className="h-9 rounded-xl text-xs">
                <SelectValue placeholder="Statut" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tous statuts</SelectItem>
                {STATUSES.map((s) => (
                  <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <p className="text-[13.5px] text-slate-400">
            {filtered.length} résultat(s) sur {payload.students.length}
          </p>
        </CardContent>
      </Card>

      {/* ------------------------- Tableau ------------------------- */}
      <Card className="border-slate-200/80 shadow-sm">
        <CardContent className="p-0">
          <div className="max-h-96 overflow-y-auto rounded-xl">
            <Table>
              <TableHeader className="sticky top-0 bg-slate-50">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="text-xs font-semibold text-slate-700">Étudiant</TableHead>
                  <TableHead className="text-xs font-semibold text-slate-700">Département</TableHead>
                  <TableHead className="hidden text-xs font-semibold text-slate-700 sm:table-cell">Chef assigné</TableHead>
                  <TableHead className="hidden text-xs font-semibold text-slate-700 md:table-cell">Entreprise d'accueil</TableHead>
                  <TableHead className="text-right text-xs font-semibold text-slate-700">Statut</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="py-8 text-center text-[13px] text-body">
                      Aucun étudiant ne correspond à ces critères.
                    </TableCell>
                  </TableRow>
                ) : (
                  filtered.map((s) => (
                    <TableRow
                      key={s.id}
                      onClick={() => setSelected(s)}
                      className="cursor-pointer"
                      aria-label={`Fiche de ${s.fullName}`}
                    >
                      <TableCell>
                        <div className="flex items-center gap-2.5">
                          <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[13.5px] font-bold text-white", colorFor(s.fullName))}>
                            {initialsOf(s.fullName)}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-[13px] font-semibold text-ink">{s.fullName}</p>
                            <p className="truncate text-[13.5px] text-body">
                              {s.matricule} · {s.level ?? "—"} {s.specialty ? `· ${s.specialty}` : ""}
                            </p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="rounded-lg border-brand/25 bg-brand-50 text-[13.5px] font-semibold text-brand">
                          {s.departmentCode ?? "—"}
                        </Badge>
                      </TableCell>
                      <TableCell className="hidden sm:table-cell">
                        <span className="text-xs text-ink">{s.headName ?? "—"}</span>
                      </TableCell>
                      <TableCell className="hidden md:table-cell">
                        {s.companyName ? (
                          <div>
                            <p className="truncate text-xs font-semibold text-ink">{s.companyName}</p>
                            <p className="truncate text-[13.5px] text-body">{s.position}</p>
                          </div>
                        ) : (
                          <span className="text-xs text-body">—</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <StatusBadge status={s.stageStatus} />
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* ------------------------- Fiche (Sheet) ------------------------- */}
      <Sheet open={selected !== null} onOpenChange={(open) => !open && setSelected(null)}>
        <SheetContent side="right" className="w-full overflow-y-auto p-0 sm:max-w-md">
          {selected ? (
            <>
              <SheetHeader className="border-b border-slate-200/80 bg-brand px-5 py-5 text-white">
                <div className="flex items-center gap-3">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/10 text-[13px] font-bold text-white">
                    {initialsOf(selected.fullName)}
                  </span>
                  <div className="min-w-0">
                    <SheetTitle className="text-left text-base font-bold text-white">{selected.fullName}</SheetTitle>
                    <SheetDescription className="text-left text-xs text-white/70">
                      {selected.matricule} · {selected.level ?? "Niveau —"}
                    </SheetDescription>
                  </div>
                </div>
                <div className="mt-3">
                  <StatusBadge status={selected.stageStatus} />
                </div>
              </SheetHeader>

              <div className="space-y-4 px-5 py-4">
                <section>
                  <p className="text-[13.5px] font-bold uppercase tracking-wide text-slate-400">Parcours académique</p>
                  <div className="mt-2 space-y-2 text-[13px]">
                    <p className="flex items-start gap-2 text-ink">
                      <IconSchool size={15} className="mt-0.5 shrink-0 text-brand" />
                      <span>
                        {payload.universityAcronym}
                        {selected.departmentName ? ` — ${selected.departmentName}` : ""}
                        {selected.specialty ? ` · ${selected.specialty}` : ""}
                      </span>
                    </p>
                    <p className="flex items-start gap-2 text-ink">
                      <IconIdBadge size={15} className="mt-0.5 shrink-0 text-brand" />
                      <span>
                        Chef de Département : <strong>{selected.headName ?? "non nommé"}</strong>
                      </span>
                    </p>
                  </div>
                </section>
                <Separator />
                <section>
                  <p className="text-[13.5px] font-bold uppercase tracking-wide text-slate-400">Contact</p>
                  <div className="mt-2 space-y-1.5 text-[13px]">
                    <p className="flex items-center gap-2 text-ink"><IconMail size={14} className="shrink-0 text-slate-400" /> {selected.email}</p>
                    <p className="flex items-center gap-2 text-ink"><IconPhone size={14} className="shrink-0 text-slate-400" /> {selected.phone ?? "—"}</p>
                    {selected.cvUrl ? (
                      <a
                        href={selected.cvUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-2 text-[13px] font-semibold text-brand underline-offset-2 hover:underline"
                      >
                        <IconExternalLink size={14} /> Voir le CV en ligne
                      </a>
                    ) : null}
                  </div>
                </section>
                <Separator />
                <section>
                  <p className="text-[13.5px] font-bold uppercase tracking-wide text-slate-400">Stage</p>
                  {selected.companyName ? (
                    <div className="mt-2 space-y-1.5 text-[13px]">
                      <p className="flex items-center gap-2 text-ink">
                        <IconBuildingSkyscraper size={14} className="shrink-0 text-slate-400" /> {selected.companyName} — {selected.position}
                      </p>
                      {selected.startDate && selected.endDate ? (
                        <p className="flex items-center gap-2 text-ink">
                          <IconCalendarMonth size={14} className="shrink-0 text-slate-400" />
                          {formatDateFr(selected.startDate)} → {formatDateFr(selected.endDate)}
                          {selected.currentWeek ? ` (semaine ${selected.currentWeek}/${selected.totalWeeks})` : ""}
                        </p>
                      ) : null}
                      {selected.conventionRef ? (
                        <p className="flex items-start gap-2 text-xs text-body">
                          <IconFileText size={13} className="mt-0.5 shrink-0 text-slate-400" />
                          {selected.conventionRef} — {conventionStepLabel(selected)}
                        </p>
                      ) : null}
                    </div>
                  ) : (
                      <p className="mt-2 text-[13px] italic text-body">Aucun stage pour le moment — l&apos;étudiant est en recherche.</p>
                  )}
                </section>
                <Separator />
                {payload.isChef && selected.internId ? (
                  <section>
                    <p className="text-[13.5px] font-bold uppercase tracking-wide text-slate-400">Encadrement du mémoire</p>
                    <div className="mt-2 space-y-2">
                      <p className="text-[13px] text-ink">
                        Maître de Mémoire :{" "}
                        <strong>{selected.thesisSupervisorName ?? "non affecté"}</strong>
                      </p>
                      <Label htmlFor="assign-supervisor" className="text-xs text-body">
                        Affecter / réaffecter un encadreur académique
                      </Label>
                      <Select
                        value={selected.thesisSupervisorId ?? "none"}
                        onValueChange={(value) => {
                          const supervisorId = value === "none" ? null : value;
                          startTransition(async () => {
                            const result = await assignThesisSupervisor(selected.internId as string, supervisorId);
                            if (result.ok) {
                              const name =
                                value === "none"
                                  ? null
                                  : payload.supervisors.find((s) => s.memberId === value)?.fullName ?? null;
                              setSelected({ ...selected, thesisSupervisorId: supervisorId, thesisSupervisorName: name });
                              toast({
                                title: name ? "Maître de Mémoire affecté" : "Affectation retirée",
                                description: name
                                  ? `${name} encadre désormais le mémoire de ${selected.fullName}.`
                                  : `L'encadrement du mémoire de ${selected.fullName} est à pourvoir.`,
                              });
                            } else {
                              toast({ title: "Affectation impossible", description: result.error, variant: "destructive" });
                            }
                          });
                        }}
                        disabled={pending}
                      >
                        <SelectTrigger id="assign-supervisor" className="h-9 rounded-xl text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">— Non affecté —</SelectItem>
                          {payload.supervisors.map((s) => (
                            <SelectItem key={s.memberId} value={s.memberId}>
                              {s.grade ? `${s.grade} ` : ""}
                              {s.fullName} ({s.workload}/{s.maxWorkload})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {payload.supervisors.length === 0 ? (
                        <p className="text-[13.5px] text-gold-dark">
                          Aucun Maître de Mémoire dans votre département — créez-en depuis « Maîtres de Mémoire ».
                        </p>
                      ) : null}
                    </div>
                  </section>
                ) : null}
                {payload.isChef && selected.internId ? <Separator /> : null}
                {payload.isChef && payload.chefDetails && selected.internId && payload.chefDetails[selected.internId] ? (
                  <ChefCoordinationBlock
                    key={payload.chefDetails[selected.internId].internId}
                    detail={payload.chefDetails[selected.internId]}
                    studentId={selected.id}
                    otherDepartments={payload.otherDepartments ?? []}
                  />
                ) : null}
                <section>
                  <p className="text-[13.5px] font-bold uppercase tracking-wide text-slate-400">Compétences</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {selected.skills.length === 0 ? (
                      <p className="text-xs italic text-body">Non renseignées.</p>
                    ) : (
                      selected.skills.map((skill) => (
                        <Badge key={skill} variant="outline" className="rounded-lg border-brand/25 bg-brand-50 text-[13.5px] text-brand">
                          {skill}
                        </Badge>
                      ))
                    )}
                  </div>
                </section>
                <Button variant="outline" onClick={() => setSelected(null)} className="mt-2 h-9 w-full gap-1.5 rounded-xl border-slate-200/80 text-xs text-ink hover:bg-slate-50">
                  <IconUser size={14} /> Fermer la fiche
                </Button>
              </div>
            </>
          ) : null}
        </SheetContent>
      </Sheet>
    </div>
  );
}

/* ==================================================================================
   Coordination pédagogique (Chef uniquement) — bloc rendu dans la fiche étudiant
   uniquement lorsque `payload.chefDetails[internId]` est fourni par la page serveur
   (l'espace Admin Université ne passe pas cette prop : rétrocompatibilité totale).
   ================================================================================== */

/** Arrondi au quart de point le plus proche (notes /20 du PV). */
function roundQuarter(value: number): number {
  return Math.round(value * 4) / 4;
}

function ChefCoordinationBlock({
  detail,
  studentId,
  otherDepartments,
}: {
  detail: ChefInternDetail;
  /** Identifiant StudentProfile de l'étudiant (demande de transfert). */
  studentId: string;
  otherDepartments: { id: string; code: string; name: string }[];
}) {
  const { toast } = useToast();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  /* Concertation pédagogique */
  const [noteDraft, setNoteDraft] = useState("");

  /* Demande de transfert */
  const [transferDept, setTransferDept] = useState("none");
  const [transferReason, setTransferReason] = useState("");

  const companyTotal = detail.companyEvaluation
    ? roundQuarter(
        detail.companyEvaluation.technique +
          detail.companyEvaluation.ponctualite +
          detail.companyEvaluation.autonomie +
          detail.companyEvaluation.espritEquipe,
      )
    : null;
  const rapporteurTotal =
    detail.rapporteur?.writing !== null &&
    detail.rapporteur?.writing !== undefined &&
    detail.rapporteur?.method !== null &&
    detail.rapporteur?.method !== undefined &&
    detail.rapporteur?.results !== null &&
    detail.rapporteur?.results !== undefined
      ? detail.rapporteur.writing + detail.rapporteur.method + detail.rapporteur.results
      : null;

  const publishNote = () => {
    if (noteDraft.trim().length < 5) {
      toast({ title: "Note trop courte", description: "Rédigez la concertation (5 caractères minimum).", variant: "destructive" });
      return;
    }
    startTransition(async () => {
      const result = await addPedagogicalNote(detail.internId, noteDraft.trim());
      if (result.ok) {
        toast({ title: "Note de concertation publiée", description: "Visible par vous et le Maître de Mémoire uniquement." });
        setNoteDraft("");
        router.refresh();
      } else {
        toast({ title: "Publication impossible", description: result.error, variant: "destructive" });
      }
    });
  };

  const inviteTutor = () => {
    startTransition(async () => {
      const result = await inviteTutorToJury(detail.internId);
      if (result.ok) {
        toast({ title: "Invitation envoyée (Gmail)", description: `${detail.tutorName ?? "Le Maître de Stage"} est officiellement invité au jury.` });
        router.refresh();
      } else {
        toast({ title: "Invitation impossible", description: result.error, variant: "destructive" });
      }
    });
  };

  const transmitPv = () => {
    startTransition(async () => {
      const result = await submitPvForVisa(detail.internId);
      if (result.ok) {
        toast({ title: "PV transmis", description: "La Direction des Stages va apposer le visa institutionnel." });
        router.refresh();
      } else {
        toast({ title: "Transmission impossible", description: result.error, variant: "destructive" });
      }
    });
  };

  const submitTransfer = () => {
    if (transferDept === "none") {
      toast({ title: "Département requis", description: "Sélectionnez le département cible.", variant: "destructive" });
      return;
    }
    if (transferReason.trim().length < 15) {
      toast({ title: "Justification requise", description: "Justifiez la demande de transfert (15 caractères minimum).", variant: "destructive" });
      return;
    }
    const studentRowNote = "Demande transmise à la Direction des Stages pour arbitrage.";
    startTransition(async () => {
      const result = await requestTransfer(studentId, transferDept, transferReason.trim());
      if (result.ok) {
        toast({ title: "Demande de transfert créée", description: studentRowNote });
        setTransferDept("none");
        setTransferReason("");
      } else {
        toast({ title: "Demande impossible", description: result.error, variant: "destructive" });
      }
    });
  };

  return (
    <>
      {/* ------- Huis clos / confidentialité ------- */}
      {detail.isConfidentialThesis ? (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3">
          <IconLock size={16} className="mt-0.5 shrink-0 text-red-600" />
          <div>
            <p className="text-xs font-bold text-red-700">Soutenance à Huis Clos — Projet Confidentiel</p>
            <p className="mt-0.5 text-[13.5px] leading-relaxed text-red-600">
              Clause de confidentialité active : le rapport final n&apos;est pas diffusé dans la bibliothèque des mémoires.
            </p>
          </div>
        </div>
      ) : null}

      <Separator />

      {/* ------- Co-validation du cahier des charges ------- */}
      <section>
        <p className="text-[13.5px] font-bold uppercase tracking-wide text-slate-400">Cahier des charges (co-validation)</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Badge
            variant="outline"
            className={cn(
              "gap-1 rounded-lg text-[12px] font-bold",
              detail.scopingApprovedByTutor
                ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                : "border-slate-300 bg-slate-100 text-slate-700",
            )}
          >
            <IconCircleCheck size={11} />
            Maître de Stage : {detail.scopingApprovedByTutor ? "validé" : "en attente"}
          </Badge>
          <Badge
            variant="outline"
            className={cn(
              "gap-1 rounded-lg text-[12px] font-bold",
              detail.scopingApprovedBySupervisor
                ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                : "border-slate-300 bg-slate-100 text-slate-700",
            )}
          >
            <IconCircleCheck size={11} />
            Maître de Mémoire : {detail.scopingApprovedBySupervisor ? "validé" : "en attente"}
          </Badge>
        </div>
      </section>

      <Separator />

      {/* ------- PV de jury : notes entreprise + rapporteur + visa ------- */}
      <section>
        <p className="text-[13.5px] font-bold uppercase tracking-wide text-slate-400">PV de jury — pièces de notation</p>
        <div className="mt-2 space-y-2.5">
          {/* Note entreprise */}
          <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-3">
            <p className="text-xs font-bold text-ink">Note entreprise</p>
            {detail.companyEvaluation ? (
              <>
                <div className="mt-1.5 grid grid-cols-2 gap-1.5 text-[13.5px]">
                  <span className="text-body">Technique : <strong className="text-ink">{detail.companyEvaluation.technique}/5</strong></span>
                  <span className="text-body">Ponctualité : <strong className="text-ink">{detail.companyEvaluation.ponctualite}/5</strong></span>
                  <span className="text-body">Autonomie : <strong className="text-ink">{detail.companyEvaluation.autonomie}/5</strong></span>
                  <span className="text-body">Esprit d&apos;équipe : <strong className="text-ink">{detail.companyEvaluation.espritEquipe}/5</strong></span>
                </div>
                <p className="mt-1.5 text-[13.5px] font-bold text-brand">
                  Total : {companyTotal?.toFixed(2)}/20 {detail.companyEvaluation.finalized ? "· avis finalisé" : "· avis en cours"}
                </p>
              </>
            ) : (
              <p className="mt-1 text-[13.5px] italic text-body">Aucune évaluation entreprise pour le moment.</p>
            )}
          </div>

          {/* Grille Rapporteur */}
          <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-3">
            <p className="text-xs font-bold text-ink">Grille Rapporteur (Maître de Mémoire)</p>
            {detail.rapporteur ? (
              <>
                <div className="mt-1.5 grid grid-cols-3 gap-1.5 text-center text-[13.5px]">
                  <span className="rounded-lg bg-white px-1.5 py-1 text-body">
                    Rédaction<br /><strong className="text-ink">{detail.rapporteur.writing ?? "—"}/5</strong>
                  </span>
                  <span className="rounded-lg bg-white px-1.5 py-1 text-body">
                    Méthodologie<br /><strong className="text-ink">{detail.rapporteur.method ?? "—"}/5</strong>
                  </span>
                  <span className="rounded-lg bg-white px-1.5 py-1 text-body">
                    Résultats<br /><strong className="text-ink">{detail.rapporteur.results ?? "—"}/5</strong>
                  </span>
                </div>
                <p className="mt-1.5 text-[13.5px] font-bold text-brand">Total : {rapporteurTotal !== null ? `${rapporteurTotal}/15` : "grille incomplète"}</p>
                {detail.rapporteur.report ? (
                  <div className="mt-2 max-h-32 overflow-y-auto whitespace-pre-wrap rounded-lg border border-slate-200/80 bg-white p-2 text-[13.5px] leading-relaxed text-body">
                    {detail.rapporteur.report}
                  </div>
                ) : null}
              </>
            ) : (
              <p className="mt-1 text-[13.5px] italic text-body">Le Rapporteur n&apos;a pas encore déposé sa grille de lecture.</p>
            )}
          </div>

          {/* Invitation du Maître de Stage au jury */}
          {detail.defenseDateISO ? (
            <div className="rounded-xl border border-brand/25 bg-brand-50 p-3">
              <p className="text-[13.5px] font-bold text-brand">
                Soutenance : {formatDateTimeFr(detail.defenseDateISO)}
                {detail.defenseRoom ? ` — ${detail.defenseRoom}` : ""}
              </p>
              {detail.tutorInvitedToJury ? (
                <p className="mt-1.5 flex items-center gap-1 text-[13.5px] font-semibold text-emerald-700">
                  <IconCircleCheck size={12} />
                  Maître de Stage ({detail.tutorName ?? "tuteur"}) invité au jury
                </p>
              ) : (
                <>
                  <Button
                    size="sm"
                    onClick={inviteTutor}
                    disabled={pending}
                    className="mt-2 h-8 gap-1.5 rounded-lg bg-brand px-3 text-[13.5px] font-semibold text-white hover:bg-brand-dark"
                  >
                    {pending ? <IconLoader2 size={13} className="animate-spin" /> : <IconMailForward size={13} />}
                    Inviter le Maître de Stage au Jury
                  </Button>
                  {!detail.tutorName ? (
                    <p className="mt-1 text-[12px] font-semibold text-orange-700">
                      Aucun Maître de Stage rattaché à ce stage — invitation impossible.
                    </p>
                  ) : null}
                </>
              )}
            </div>
          ) : null}

          {/* Visa institutionnel du PV */}
          <div className="rounded-xl border border-slate-200/80 bg-white p-3">
            <p className="text-xs font-bold text-ink">Visa institutionnel du PV</p>
            {detail.pvVisaStatus === "VISA_OK" ? (
              <p className="mt-1.5 flex items-center gap-1 text-[13.5px] font-bold text-emerald-700">
                <IconCircleCheck size={12} />
                PV visé par la Direction{detail.pvVisaAtISO ? ` — ${formatDateFr(detail.pvVisaAtISO)}` : ""}
              </p>
            ) : detail.pvVisaStatus === "SUBMITTED" ? (
              <p className="mt-1.5 text-[13.5px] font-semibold text-gold-dark">
                PV transmis — attente du visa de la Direction des Stages.
              </p>
            ) : detail.defenseStatus === "DEFENDED" ? (
              <>
                <p className="mt-1 text-[13.5px] text-body">Soutenance effectuée — PV non encore transmis.</p>
                <Button
                  size="sm"
                  onClick={transmitPv}
                  disabled={pending}
                  className="mt-2 h-8 gap-1.5 rounded-lg bg-emerald-600 px-3 text-[13.5px] font-semibold text-white hover:bg-emerald-700"
                >
                  {pending ? <IconLoader2 size={13} className="animate-spin" /> : <IconGavel size={13} />}
                  Transmettre le PV à la Direction des Stages
                </Button>
              </>
            ) : (
              <p className="mt-1 text-[13.5px] italic text-body">Disponible après la soutenance (note finale publiée).</p>
            )}
          </div>
        </div>
      </section>

      <Separator />

      {/* ------- Concertation pédagogique (privée) ------- */}
      <section>
        <p className="text-[13.5px] font-bold uppercase tracking-wide text-slate-400">
          Concertation pédagogique (privé Chef ↔ Maître de Mémoire)
        </p>
        <p className="mt-1 flex items-start gap-1.5 rounded-lg border border-red-200 bg-red-50 p-2 text-[12px] font-semibold leading-relaxed text-red-700">
          <IconLock size={12} className="mt-0.5 shrink-0" />
          Strictement invisible pour l&apos;étudiant et l&apos;entreprise — échange confidentiel entre vous et l&apos;encadreur
          académique.
        </p>
        <div className="mt-2 space-y-2">
          {detail.pedagogicalNotes.length === 0 ? (
            <p className="text-[13.5px] italic text-body">Aucune note de concertation pour ce dossier.</p>
          ) : (
            <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
              {detail.pedagogicalNotes.map((note) => (
                <div key={note.id} className="rounded-xl border border-slate-200/80 bg-slate-50 p-2.5">
                  <p className="text-[12px] font-bold text-brand">
                    {note.senderName} · {note.senderRoleLabel} — {formatDateTimeFr(note.createdAtISO)}
                  </p>
                  <p className="mt-1 whitespace-pre-line text-[13.5px] leading-relaxed text-body">{note.content}</p>
                </div>
              ))}
            </div>
          )}
          <Textarea
            value={noteDraft}
            onChange={(e) => setNoteDraft(e.target.value)}
            rows={3}
            placeholder="Ex. : surveiller l'assiduité, cas familial délicat, réorienter le plan du chapitre 3…"
            maxLength={4000}
            className="resize-none text-xs"
          />
          <Button
            size="sm"
            onClick={publishNote}
            disabled={pending || noteDraft.trim().length < 5}
            className="h-8 gap-1.5 rounded-lg bg-brand px-3 text-[13.5px] font-semibold text-white hover:bg-brand-dark"
          >
            {pending ? <IconLoader2 size={13} className="animate-spin" /> : <IconSend size={13} />}
            Publier la note (privée)
          </Button>
        </div>
      </section>

      {/* ------- Demande de transfert inter-départements ------- */}
      {otherDepartments.length > 0 ? (
        <>
          <Separator />
          <section>
            <p className="text-[13.5px] font-bold uppercase tracking-wide text-slate-400">Transfert vers un autre département</p>
            <p className="mt-1 text-[13.5px] text-body">
              La demande est arbitrée par la Direction des Stages (validation en un clic → réassignation du dossier
              pédagogique).
            </p>
            <div className="mt-2 space-y-2">
              <Select value={transferDept} onValueChange={setTransferDept}>
                <SelectTrigger className="h-9 rounded-xl text-xs" aria-label="Département cible">
                  <SelectValue placeholder="Département cible" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">— Choisir le département cible —</SelectItem>
                  {otherDepartments.map((d) => (
                    <SelectItem key={d.id} value={d.id}>
                      {d.code} — {d.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Textarea
                value={transferReason}
                onChange={(e) => setTransferReason(e.target.value)}
                rows={2}
                placeholder="Motif pédagogique du transfert (spécialisation, réorientation…)"
                maxLength={1500}
                className="resize-none text-xs"
              />
              <Button
                size="sm"
                variant="outline"
                onClick={submitTransfer}
                disabled={pending || transferDept === "none" || transferReason.trim().length < 15}
                className="h-8 gap-1.5 rounded-lg border-brand/30 px-3 text-[13.5px] font-semibold text-brand hover:bg-brand-50"
              >
                {pending ? <IconLoader2 size={13} className="animate-spin" /> : <IconArrowsLeftRight size={13} />}
                Demander le transfert
              </Button>
            </div>
          </section>
        </>
      ) : null}
    </>
  );
}

