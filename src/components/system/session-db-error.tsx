/**
 * Écran « Base de données indisponible — session préservée » (composant serveur).
 * -------------------------------------------------------------------------------
 * Affiché par les layouts des espaces privés lorsque `getSessionUser()` lève
 * `SessionDbUnavailableError` (PostgreSQL/Neon momentanément injoignable après
 * nouvel essai). Points clés :
 *  - la session JWT N'EST PAS détruite : l'utilisateur retente sans repasser
 *    par /auth — aucune déconnexion silencieuse ;
 *  - composant serveur pur : aucun JavaScript client embarqué ;
 *  - charte StageTrack (Bleu Royal #0852dd / Vert Sapin #0B3B70).
 */
import { IconDatabaseOff, IconRefresh } from "@tabler/icons-react";

export function SessionDbError(): React.ReactElement {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] px-4">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200/80 bg-white p-8 text-center shadow-sm">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50">
          <IconDatabaseOff size={26} className="text-brand" />
        </span>
        <h1 className="mt-4 text-lg font-bold text-ink">Connexion à la base de données impossible</h1>
        <p className="mt-2 text-[13px] leading-relaxed text-body">
          La base <strong>PostgreSQL / Neon</strong> est momentanément inaccessible (latence réseau
          ou démarrage à froid du compute). <strong>Votre session est intacte</strong> — vous n&apos;avez
          pas été déconnecté.
        </p>
        <p className="mt-4 inline-flex items-center gap-2 rounded-lg bg-brand-50 px-4 py-2 text-[13px] font-semibold text-brand">
          <IconRefresh size={16} stroke={1.8} />
          Rechargez la page dans quelques instants (F5).
        </p>
        <p className="mt-4 rounded-lg bg-slate-50 p-3 text-left text-xs leading-relaxed text-slate-700">
          Vérification côté déploiement : les variables{" "}
          <code className="rounded bg-slate-100 px-1.5 py-0.5">DATABASE_URL</code> et{" "}
          <code className="rounded bg-slate-100 px-1.5 py-0.5">DIRECT_URL</code> doivent pointer
          vers la base Neon de production, puis{" "}
          <code className="rounded bg-slate-100 px-1.5 py-0.5">npx prisma generate</code> doit
          avoir été exécuté.
        </p>
      </div>
    </div>
  );
}
