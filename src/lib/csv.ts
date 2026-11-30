/**
 * Export CSV StageTrack (isomorphe : utilisable côté client).
 * ---------------------------------------------------------------------------
 * Séparateur « ; » et BOM UTF-8 pour une ouverture directe dans Excel FR.
 * Utilisé par les 6 onglets « Historique & Archives » et par le PV de Jury.
 */

export type CsvCell = string | number | boolean | null | undefined | Date;

function escapeCell(value: CsvCell): string {
  if (value === null || value === undefined) return "";
  let text: string;
  if (value instanceof Date) {
    text = new Intl.DateTimeFormat("fr-FR", {
      day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
    }).format(value);
  } else {
    text = String(value);
  }
  if (/[;"\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

/** Construit le contenu CSV (séparateur « ; », fins de ligne CRLF). */
export function toCsv(headers: string[], rows: CsvCell[][]): string {
  const lines = [headers.map(escapeCell).join(";")];
  for (const row of rows) lines.push(row.map(escapeCell).join(";"));
  return lines.join("\r\n");
}

/**
 * Déclenche le téléchargement d'un fichier CSV côté navigateur.
 * (Server Actions renvoient les données ; l'UI appelle cette aide.)
 */
export function downloadCsv(filename: string, headers: string[], rows: CsvCell[][]): void {
  const bom = "\uFEFF";
  const blob = new Blob([bom + toCsv(headers, rows)], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
