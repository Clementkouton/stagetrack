"use client";

/**
 * Module 7 (client) — Mon profil académique : badge matricule vérifié,
 * rattachement en cascade Université → Département → Spécialité → Niveau,
 * carte de confirmation officielle avec le Chef de Département assigné,
 * édition du téléphone, du CV et des tags de compétences.
 */
import { useMemo, useState } from "react";
import {
  IconCheck,
  IconChevronDown,
  IconCircleCheck,
  IconCircleX,
  IconExternalLink,
  IconEye,
  IconEyeOff,
  IconIdBadge,
  IconLoader2,
  IconLock,
  IconMail,
  IconPhone,
  IconPhoto,
  IconPlus,
  IconSchool,
  IconShieldCheck,
  IconSparkles,
} from "@tabler/icons-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { updateStudentAcademicProfile, updateStudentProfile, changeMyPassword, type AcademicProfileResult } from "@/app/etudiant/actions";
import { colorFor, initialsOf } from "@/lib/entreprise-format";
import { cn } from "@/lib/utils";

export interface CascadeUniversity {
  id: string;
  name: string;
  acronym: string;
  city: string | null;
  departments: { id: string; name: string; code: string; specialties: string[] }[];
}

export interface DepartmentHeadInfo {
  fullName: string;
  title: string;
  email: string;
}

const LEVELS = [
  "Licence 1",
  "Licence 2",
  "Licence 3",
  "Master 1",
  "Master 2",
  "Ingénieur 1",
  "Ingénieur 2",
  "Ingénieur 3",
  "Doctorat",
  "BTS / DUT",
];

/** Carte de confirmation officielle (encadré vert sapin / or). */
function AttachmentConfirmation({
  result,
}: {
  result: Pick<AcademicProfileResult, "universityName" | "universityAcronym" | "universityCity" | "departmentName" | "departmentCode" | "specialty" | "level" | "head">;
}) {
  return (
    <div className="rounded-2xl border-2 border-brand/25 bg-gradient-to-br from-brand-50 to-gold-50 p-4 sm:p-5">
      <p className="flex items-center gap-1.5 text-[13.5px] font-bold uppercase tracking-wide text-emerald-800">
        <IconCircleCheck size={15} />
        Rattachement académique confirmé
      </p>
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-brand/20 bg-white p-3.5">
          <p className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wide text-slate-400">
            <IconSchool size={12} className="text-brand" /> Établissement
          </p>
          <p className="mt-1 text-[13px] font-bold leading-snug text-ink">{result.universityName}</p>
          <p className="text-xs text-body">
            {result.universityAcronym}
            {result.universityCity ? ` · ${result.universityCity}` : ""}
          </p>
        </div>
        <div className="rounded-xl border border-gold/30 bg-white p-3.5">
          <p className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wide text-slate-400">
            <IconSparkles size={12} className="text-gold" /> Département &amp; Spécialité
          </p>
          <p className="mt-1 text-[13px] font-bold leading-snug text-ink">{result.departmentName}</p>
          <p className="text-xs text-body">
            {result.specialty} · {result.level}
          </p>
        </div>
      </div>
      <div className="mt-3 rounded-xl border border-emerald-700/30 bg-emerald-50 p-3.5">
        <p className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wide text-emerald-800">
          <IconShieldCheck size={13} /> Chef de Département assigné automatiquement
        </p>
        {result.head ? (
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
            <p className="text-[13px] font-bold text-ink">{result.head.fullName}</p>
            <Badge variant="outline" className="rounded-lg border-emerald-700/30 bg-white text-[12px] font-semibold text-emerald-800">
              {result.head.title}
            </Badge>
            <a href={`mailto:${result.head.email}`} className="flex items-center gap-1 text-xs font-semibold text-brand underline-offset-2 hover:underline">
              <IconMail size={12} /> {result.head.email}
            </a>
          </div>
        ) : (
          <p className="mt-1.5 text-xs italic text-body">
            Aucun Chef de Département n&apos;est encore nommé — votre Direction des Stages peut le créer depuis l&apos;espace
            établissement.
          </p>
        )}
      </div>
    </div>
  );
}

interface ProfilInfo {
  fullName: string;
  email: string;
  matricule: string;
  universityId: string | null;
  departmentId: string | null;
  specialty: string | null;
  fieldOfStudy: string;
  level: string;
  phone: string;
  cvUrl: string;
  skills: string[];
  photoUrl: string | null;
}

/**
 * Sécurité du compte — changement de mot de passe (icône œil pour révéler
 * la saisie). Disponible pour l'étudiant classique ET le stagiaire
 * professionnel de l'Espace Stagiaire Entreprise.
 */
function PasswordChangeCard() {
  const { toast } = useToast();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (newPassword !== confirmPassword) {
      toast({ title: "Confirmation différente", description: "Les deux saisies du nouveau mot de passe ne correspondent pas.", variant: "destructive" });
      return;
    }
    setBusy(true);
    try {
      const result = await changeMyPassword({ currentPassword, newPassword });
      if (result.ok) {
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
        toast({ title: "Mot de passe modifié", description: "Utilisez-le dès votre prochaine connexion." });
      } else {
        toast({ title: "Modification impossible", description: result.error, variant: "destructive" });
      }
    } finally {
      setBusy(false);
    }
  };

  const valid =
    currentPassword.length > 0 &&
    newPassword.length >= 8 &&
    /[A-Za-z]/.test(newPassword) &&
    /[0-9]/.test(newPassword) &&
    newPassword !== currentPassword &&
    confirmPassword === newPassword;

  const passwordInput = (
    name: string,
    value: string,
    setter: (v: string) => void,
    revealed: boolean,
    toggle: () => void,
    placeholder: string,
    autoComplete: string,
  ) => (
    <div className="relative">
      <Input
        id={name}
        type={revealed ? "text" : "password"}
        value={value}
        onChange={(e) => setter(e.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        className="h-10 rounded-xl pr-10 text-[13px]"
      />
      <button
        type="button"
        onClick={toggle}
        aria-label={revealed ? "Masquer le mot de passe" : "Afficher le mot de passe"}
        title={revealed ? "Masquer" : "Afficher"}
        className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-brand"
      >
        {revealed ? <IconEyeOff size={16} /> : <IconEye size={16} />}
      </button>
    </div>
  );

  return (
    <Card className="border-slate-200/80 shadow-sm">
      <CardContent className="space-y-3.5 p-4 sm:p-5">
        <div>
          <h2 className="text-[13px] font-bold text-ink">Sécurité du compte</h2>
          <p className="text-xs text-body">
            Changez votre mot de passe régulièrement — 8 caractères minimum, avec lettres et chiffres.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="pwd-current" className="text-xs font-semibold text-ink">Mot de passe actuel</Label>
            {passwordInput("pwd-current", currentPassword, setCurrentPassword, showCurrent, () => setShowCurrent((v) => !v), "••••••••", "current-password")}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pwd-new" className="text-xs font-semibold text-ink">Nouveau mot de passe</Label>
            {passwordInput("pwd-new", newPassword, setNewPassword, showNew, () => setShowNew((v) => !v), "8+ caractères", "new-password")}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pwd-confirm" className="text-xs font-semibold text-ink">Confirmer le nouveau</Label>
            {passwordInput("pwd-confirm", confirmPassword, setConfirmPassword, showConfirm, () => setShowConfirm((v) => !v), "Ressaisissez", "new-password")}
          </div>
        </div>
        <div className="flex justify-end">
          <Button
            onClick={() => void submit()}
            disabled={!valid || busy}
            className="h-9 gap-1.5 rounded-xl bg-brand text-xs font-semibold text-white hover:bg-brand-dark"
          >
            {busy ? <IconLoader2 size={14} className="animate-spin" /> : <IconLock size={14} />}
            Mettre à jour le mot de passe
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export function ProfilClient({
  profile,
  universities,
  currentHead,
  candidatureCount,
  isDirectHire = false,
}: {
  profile: ProfilInfo;
  universities: CascadeUniversity[];
  currentHead: DepartmentHeadInfo | null;
  candidatureCount: number;
  /** Stagiaire professionnel (hors université) : affiche l'encadré « Rattacher mon compte ». */
  isDirectHire?: boolean;
}) {
  const { toast } = useToast();

  /* -------------------- Cascade parcours académique -------------------- */
  const [universityId, setUniversityId] = useState(profile.universityId ?? "");
  const [departmentId, setDepartmentId] = useState(profile.departmentId ?? "");
  const [specialty, setSpecialty] = useState(profile.specialty ?? "");
  const [level, setLevel] = useState(profile.level || "Licence 3");
  const [savingAcademic, setSavingAcademic] = useState(false);
  const [confirmation, setConfirmation] = useState<AcademicProfileResult | null>(null);

  const selectedUniversity = universities.find((u) => u.id === universityId) ?? null;
  const selectedDepartment = selectedUniversity?.departments.find((d) => d.id === departmentId) ?? null;

  const cascadeDirty =
    universityId !== (profile.universityId ?? "") ||
    departmentId !== (profile.departmentId ?? "") ||
    specialty !== (profile.specialty ?? "") ||
    level !== (profile.level || "Licence 3");

  const onUniversityChange = (value: string) => {
    setUniversityId(value);
    setDepartmentId("");
    setSpecialty("");
    setConfirmation(null);
  };
  const onDepartmentChange = (value: string) => {
    setDepartmentId(value);
    setSpecialty("");
    setConfirmation(null);
  };

  const saveAcademic = async () => {
    if (!universityId || !departmentId || !specialty) return;
    setSavingAcademic(true);
    try {
      const result = await updateStudentAcademicProfile({
        universityId,
        departmentId,
        specialty,
        level,
      });
      if (result.ok && result.data) {
        setConfirmation(result.data);
        toast({
          title: "Parcours académique enregistré",
          description: result.data.head
            ? `Chef de Département assigné : ${result.data.head.fullName}.`
            : "Vos stages actifs ont été rattachés à votre département.",
        });
      } else {
        toast({ title: "Enregistrement impossible", description: result.error, variant: "destructive" });
      }
    } finally {
      setSavingAcademic(false);
    }
  };

  /* -------------------- Informations personnelles -------------------- */
  const [fieldOfStudy, setFieldOfStudy] = useState(profile.fieldOfStudy);
  const [phone, setPhone] = useState(profile.phone);
  const [cvUrl, setCvUrl] = useState(profile.cvUrl);
  const [skills, setSkills] = useState<string[]>(profile.skills);
  const [photoUrl, setPhotoUrl] = useState(profile.photoUrl ?? "");
  const [newSkill, setNewSkill] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  /** Téléverse la photo de profil vers /api/upload (Vercel Blob). */
  const pickPhoto = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast({ title: "Format invalide", description: "Choisissez une image (PNG, JPG ou WebP).", variant: "destructive" });
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast({ title: "Image trop lourde", description: "10 Mo maximum — compressez votre photo.", variant: "destructive" });
      return;
    }
    setUploadingPhoto(true);
    try {
      const body = new FormData();
      body.append("file", file);
      body.append("kind", "photo-etudiant");
      const res = await fetch("/api/upload", { method: "POST", body });
      const json: { ok: boolean; url?: string; error?: string } = await res.json();
      if (json.ok && json.url) {
        setPhotoUrl(json.url);
        toast({ title: "Photo téléversée", description: "Enregistrez le profil pour l'appliquer." });
      } else {
        toast({ title: "Téléversement impossible", description: json.error ?? "Réessayez.", variant: "destructive" });
      }
    } catch {
      toast({ title: "Téléversement impossible", description: "Vérifiez votre connexion.", variant: "destructive" });
    } finally {
      setUploadingPhoto(false);
    }
  };

  const addSkill = () => {
    const value = newSkill.trim();
    if (!value) return;
    if (skills.some((s) => s.toLowerCase() === value.toLowerCase())) {
      toast({ title: "Compétence déjà présente", variant: "destructive" });
      return;
    }
    if (skills.length >= 15) {
      toast({ title: "Maximum 15 compétences", description: "Gardez votre profil focalisé sur vos points forts.", variant: "destructive" });
      return;
    }
    setSkills((prev) => [...prev, value]);
    setNewSkill("");
  };

  const removeSkill = (skill: string) => setSkills((prev) => prev.filter((s) => s !== skill));

  const save = async () => {
    setSaving(true);
    try {
      const result = await updateStudentProfile({ fieldOfStudy, level, phone, cvUrl, skills, avatarUrl: photoUrl || undefined });
      if (result.ok) {
        toast({ title: "Profil académique mis à jour", description: "Vos informations sont à jour pour les recruteurs." });
      } else {
        toast({ title: "Enregistrement impossible", description: result.error, variant: "destructive" });
      }
    } finally {
      setSaving(false);
    }
  };

  const hasChanges =
    fieldOfStudy !== profile.fieldOfStudy ||
    level !== (profile.level || "Licence 3") ||
    phone !== profile.phone ||
    cvUrl !== profile.cvUrl ||
    photoUrl !== (profile.photoUrl ?? "") ||
    skills.join("|") !== profile.skills.join("|");

  const schoolLabel = useMemo(() => {
    const confirmed = confirmation;
    if (confirmed) return `${confirmed.universityAcronym} — ${confirmed.departmentName}`;
    if (selectedDepartment && selectedUniversity) {
      return `${selectedUniversity.acronym} — ${selectedDepartment.name}`;
    }
    return universities.find((u) => u.id === profile.universityId)?.acronym ?? "Établissement à rattacher";
  }, [confirmation, selectedDepartment, selectedUniversity, universities, profile.universityId]);

  /* Stagiaire professionnel : le bloc de rattachement académique est replié
     (encadré discret) tant qu'il ne souhaite pas reprendre des études. */
  const [attachOpen, setAttachOpen] = useState(!isDirectHire);

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div>
        <h1 className="text-xl font-bold text-ink sm:text-2xl">{isDirectHire ? "Mon profil" : "Mon profil académique"}</h1>
        <p className="text-[13px] text-body">Votre carte d&apos;identité StageTrack, visible par les recruteurs.</p>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        {/* ------------------------ Carte identité ------------------------ */}
        <Card className="border-slate-200/80 shadow-sm lg:col-span-2">
          <div className="bg-brand px-4 py-6 text-white sm:px-5">
            <div className="flex items-center gap-3">
              <label htmlFor="student-photo-input" className="relative shrink-0 cursor-pointer" title="Téléverser votre photo (Vercel Blob)">
                <span className={cn("flex h-14 w-14 items-center justify-center overflow-hidden rounded-2xl text-lg font-bold text-white", colorFor(profile.fullName))}>
                  {photoUrl ? (
                    <img src={photoUrl} alt="Photo de profil" className="h-full w-full object-cover" />
                  ) : (
                    initialsOf(profile.fullName)
                  )}
                </span>
                <span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full border-2 border-brand bg-gold text-ink">
                  {uploadingPhoto ? <IconLoader2 size={12} className="animate-spin" /> : <IconPhoto size={12} />}
                </span>
              </label>
              <input
                id="student-photo-input"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                onChange={(e) => {
                  void pickPhoto(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
              <div className="min-w-0">
                <p className="truncate text-base font-bold">{profile.fullName}</p>
                <p className="flex items-center gap-1 text-xs text-white/75">
                  <IconMail size={12} /> {profile.email}
                </p>
              </div>
            </div>
            <div className="mt-4 rounded-xl border border-gold/40 bg-gold/10 p-3">
              <p className="flex items-center gap-1.5 text-[13.5px] font-bold uppercase tracking-wide text-gold">
                <IconShieldCheck size={14} /> Matricule vérifié
              </p>
              <p className="mt-1 flex items-center gap-2 text-lg font-bold tracking-wide text-white">
                <IconIdBadge size={18} className="text-gold" />
                {profile.matricule}
              </p>
              <p className="mt-1 text-[12px] text-white/60">Détecté automatiquement à la connexion — non modifiable.</p>
            </div>
          </div>
          <CardContent className="space-y-3 p-4 sm:p-5">
            <div className="flex items-start gap-2.5">
              <IconSchool size={17} className="mt-0.5 shrink-0 text-brand" />
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Établissement rattaché</p>
                <p className="text-[13px] font-semibold text-ink">
                  {isDirectHire && !confirmation ? "Stage professionnel (Hors université)" : schoolLabel}
                </p>
                {selectedUniversity?.city ? <p className="text-xs text-body">{selectedUniversity.city} · Bénin</p> : null}
              </div>
            </div>
            <Separator />
            <div className="flex items-start gap-2.5">
              <IconShieldCheck size={17} className="mt-0.5 shrink-0 text-brand" />
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Chef de Département</p>
                {(confirmation?.head ?? currentHead) ? (
                  <>
                    <p className="text-[13px] font-semibold text-ink">{(confirmation?.head ?? currentHead)?.fullName}</p>
                    <p className="truncate text-xs text-body">{(confirmation?.head ?? currentHead)?.title}</p>
                    <p className="truncate text-xs text-body">{(confirmation?.head ?? currentHead)?.email}</p>
                  </>
                ) : (
                    <p className="text-[13px] italic text-body">Sélectionnez votre département pour l&apos;identifier automatiquement.</p>
                )}
              </div>
            </div>
            <Separator />
            <div className="flex items-start gap-2.5">
              <IconSparkles size={17} className="mt-0.5 shrink-0 text-gold" />
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Activité StageTrack</p>
                <p className="text-[13px] font-semibold text-ink">{candidatureCount} candidature{candidatureCount > 1 ? "s" : ""} via la plateforme</p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* ------------------------ Formulaire ------------------------ */}
        <div className="space-y-4 lg:col-span-2">
          {/* -------- Stagiaire professionnel : encadré discret de bascule vers un parcours universitaire -------- */}
          {isDirectHire ? (
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 p-3.5">
              <button
                type="button"
                onClick={() => setAttachOpen((v) => !v)}
                aria-expanded={attachOpen}
                className="flex w-full items-center gap-2.5 text-left"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand">
                  <IconSchool size={16} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-semibold text-ink">
                    Vous reprenez des études en Licence ou Master ?
                  </span>
                  <span className="block text-xs text-body">Rattacher mon compte à une université</span>
                </span>
                <IconChevronDown
                  size={16}
                  className={cn("shrink-0 text-slate-400 transition-transform", attachOpen && "rotate-180")}
                />
              </button>
              {attachOpen ? (
                <p className="mt-2.5 rounded-lg bg-white p-2.5 text-[13.5px] leading-relaxed text-body">
                  Le formulaire « Parcours académique » ci-dessous vous permet de choisir votre université, votre
                  département et votre spécialité. Votre stage professionnel en cours sera rattaché au département choisi
                  (avec validation académique : Chef de Département, Maître de Mémoire et soutenance).
                </p>
              ) : null}
            </div>
          ) : null}

          {/* -------- Parcours académique en cascade -------- */}
                    {/* -------- Parcours académique en cascade -------- */}
          <Card className="min-w-0 overflow-hidden border-slate-200/80 shadow-sm">
            <CardContent className="space-y-4 p-4 sm:p-5">
              <div>
                <h2 className="text-[13px] font-bold text-ink">Parcours académique</h2>
                <p className="text-xs leading-relaxed text-body">
                  {isDirectHire
                    ? "Optionnel : choisissez votre établissement, votre département et votre niveau pour basculer vers un parcours universitaire."
                    : "Rattachement officiel : votre département et votre niveau, transmis automatiquement à votre établissement pour le suivi des conventions."}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {/* 1 · Université / Institut */}
                <div className="min-w-0">
                  <Label className="text-xs font-semibold text-ink">1 · Université / Institut</Label>
                  <Select value={universityId || undefined} onValueChange={onUniversityChange}>
                    <SelectTrigger className="mt-1 h-10 w-full min-w-0 rounded-xl text-[13px] [&>span]:truncate">
                      <SelectValue placeholder="Choisir votre établissement" />
                    </SelectTrigger>
                    <SelectContent className="max-h-64 max-w-[calc(100vw-2rem)]">
                      {universities.map((u) => (
                        <SelectItem key={u.id} value={u.id} className="whitespace-normal">
                          {u.acronym} — {u.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* 2 · Département */}
                <div className="min-w-0">
                  <Label className="text-xs font-semibold text-ink">2 · Département</Label>
                  <Select
                    value={departmentId || undefined}
                    onValueChange={onDepartmentChange}
                    disabled={!selectedUniversity || selectedUniversity.departments.length === 0}
                  >
                    <SelectTrigger className="mt-1 h-10 w-full min-w-0 rounded-xl text-[13px] [&>span]:truncate">
                      <SelectValue
                        placeholder={
                          !selectedUniversity
                            ? "Choisir d'abord une université"
                            : selectedUniversity.departments.length === 0
                              ? "Aucun département créé"
                              : "Choisir un département"
                        }
                      />
                    </SelectTrigger>
                    <SelectContent className="max-h-64 max-w-[calc(100vw-2rem)]">
                      {(selectedUniversity?.departments ?? []).map((d) => (
                        <SelectItem key={d.id} value={d.id} className="whitespace-normal">
                          {d.name} ({d.code})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* 3 · Spécialité */}
                <div className="min-w-0">
                  <Label className="text-xs font-semibold text-ink">3 · Spécialité</Label>
                  <Select value={specialty || undefined} onValueChange={setSpecialty} disabled={!selectedDepartment}>
                    <SelectTrigger className="mt-1 h-10 w-full min-w-0 rounded-xl text-[13px] [&>span]:truncate">
                      <SelectValue placeholder={selectedDepartment ? "Choisir une spécialité" : "Choisir d'abord un département"} />
                    </SelectTrigger>
                    <SelectContent className="max-h-64 max-w-[calc(100vw-2rem)]">
                      {(selectedDepartment?.specialties ?? []).map((s) => (
                        <SelectItem key={s} value={s} className="whitespace-normal">
                          {s}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* 4 · Niveau d'études */}
                <div className="min-w-0">
                  <Label className="text-xs font-semibold text-ink">4 · Niveau d&apos;études</Label>
                  <Select value={level} onValueChange={setLevel}>
                    <SelectTrigger className="mt-1 h-10 w-full min-w-0 rounded-xl text-[13px] [&>span]:truncate">
                      <SelectValue placeholder="Choisir un niveau" />
                    </SelectTrigger>
                    <SelectContent className="max-h-64 max-w-[calc(100vw-2rem)]">
                      {LEVELS.map((l) => (
                        <SelectItem key={l} value={l}>
                          {l}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Pied de carte empilé sur mobile, aligné sur desktop */}
              <div className="flex flex-col gap-3 border-t border-slate-100 pt-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs leading-relaxed text-slate-400">
                  {cascadeDirty ? "Nouveau rattachement à confirmer" : "Rattachement à jour"} — vos stages actifs suivent
                  automatiquement votre département.
                </p>
                <Button
                  onClick={() => void saveAcademic()}
                  disabled={savingAcademic || !universityId || !departmentId || !specialty || !level}
                  className="h-10 w-full justify-center gap-1.5 rounded-xl bg-brand px-4 text-xs font-semibold text-white hover:bg-brand-dark sm:h-9 sm:w-auto sm:shrink-0"
                >
                  {savingAcademic ? <IconLoader2 size={15} className="shrink-0 animate-spin" /> : <IconCheck size={15} className="shrink-0" />}
                  <span className="truncate">
                    {isDirectHire ? "Rattacher mon compte" : "Enregistrer mon parcours"}
                  </span>
                </Button>
              </div>

              {confirmation ? (
                <div className="pt-1">
                  <AttachmentConfirmation result={confirmation} />
                </div>
              ) : null}
            </CardContent>
          </Card>


          
          {/* -------- Informations personnelles -------- */}
          <Card className="border-slate-200/80 shadow-sm">
            <CardContent className="space-y-4 p-4 sm:p-5">
              <div>
                <h2 className="text-[13px] font-bold text-ink">Informations &amp; compétences</h2>
                <p className="text-xs text-body">Ces informations accompagnent chacune de vos candidatures.</p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="profil-filiere" className="text-xs font-semibold text-ink">Filière (libre)</label>
                  <Input
                    id="profil-filiere"
                    value={fieldOfStudy}
                    onChange={(e) => setFieldOfStudy(e.target.value)}
                    placeholder="Ex. Génie Logiciel"
                    className="mt-1 h-10 rounded-xl text-[13px]"
                  />
                </div>
                <div>
                  <label htmlFor="profil-phone" className="flex items-center gap-1 text-xs font-semibold text-ink">
                    <IconPhone size={12} /> Téléphone
                  </label>
                  <Input
                    id="profil-phone"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+229 97 41 25 36"
                    className="mt-1 h-10 rounded-xl text-[13px]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="profil-cv" className="flex items-center gap-1 text-xs font-semibold text-ink">
                    <IconExternalLink size={12} /> Lien du CV (Drive, GitHub)
                  </label>
                  <Input
                    id="profil-cv"
                    value={cvUrl}
                    onChange={(e) => setCvUrl(e.target.value)}
                    placeholder="https://…"
                    className="mt-1 h-10 rounded-xl text-[13px]"
                  />
                </div>
              </div>

              <Separator />

              <div>
                <label htmlFor="profil-skill" className="text-xs font-semibold text-ink">
                  Compétences techniques ({skills.length}/15)
                </label>
                <div className="mt-2 flex gap-2">
                  <Input
                    id="profil-skill"
                    value={newSkill}
                    onChange={(e) => setNewSkill(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addSkill();
                      }
                    }}
                    placeholder="Ex. React, SQL, Figma…"
                    className="h-10 flex-1 rounded-xl text-[13px]"
                  />
                  <Button type="button" onClick={addSkill} className="h-10 w-10 shrink-0 rounded-xl bg-brand p-0 text-white hover:bg-brand-dark" aria-label="Ajouter la compétence">
                    <IconPlus size={16} />
                  </Button>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {skills.length === 0 ? (
                    <p className="text-xs text-body">Aucune compétence — ajoutez au moins une compétence pour postuler.</p>
                  ) : (
                    skills.map((skill) => (
                      <Badge
                        key={skill}
                        variant="outline"
                        className="gap-1 rounded-lg border-brand/25 bg-brand-50 py-1 pr-1 text-xs font-medium text-brand"
                      >
                        {skill}
                        <button
                          type="button"
                          onClick={() => removeSkill(skill)}
                          aria-label={`Retirer ${skill}`}
                          className="ml-0.5 flex h-4 w-4 items-center justify-center rounded-full hover:bg-brand/15"
                        >
                          <IconCircleX size={12} />
                        </button>
                      </Badge>
                    ))
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-4">
                <p className="text-[13.5px] text-slate-400">
                  {hasChanges ? "Modifications non enregistrées" : "Profil à jour"}
                </p>
                <Button
                  onClick={() => void save()}
                  disabled={saving || !hasChanges}
                  className="h-9 gap-1.5 rounded-xl bg-brand text-xs font-semibold text-white hover:bg-brand-dark"
                >
                  {saving ? <IconLoader2 size={15} className="animate-spin" /> : <IconCheck size={15} />}
                  Enregistrer mon profil
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* -------- Sécurité du compte (mot de passe avec icône œil) -------- */}
          <PasswordChangeCard />
        </div>
      </div>
    </div>
  );
}
