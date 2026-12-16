/**
 * Localized exports (W2-MH-1). Column captions follow the operator's language; the first line carries stable
 * machine identifiers so a re-import never depends on the caption language. Error reports are in the operator language.
 * No dependency on the UI catalogue: callers pass the captions (from the i18n catalogue) so this module stays pure.
 */
import { TARGET_FIELDS, type TargetField } from "./header-alias.core.js";
import { IDENTIFIER_FIELDS } from "./header-alias.core.js";

/** Marker of the identifier row. Re-import reads this row and ignores the caption row. */
export const IDENTIFIER_ROW_MARKER = "#kiorly:fields";

/** Neutralizes spreadsheet formula injection. Identifiers that start with + or - (phones) are protected too, and stay readable as text. */
export function csvSafe(value: string): string {
  const first = value[0];
  return first !== undefined && "=+-@\t\r".includes(first) ? `'${value}` : value;
}

/** Reverses `csvSafe` when reading an export back (only a leading apostrophe followed by a formula starter). */
export function undoCsvSafe(value: string): string {
  return value.length > 1 && value[0] === "'" && "=+-@\t\r".includes(value[1]!) ? value.slice(1) : value;
}

export function csvCell(value: string, delimiter = ","): string {
  const v = csvSafe(value);
  return v.includes('"') || v.includes(delimiter) || v.includes("\n") || v.includes("\r") ? `"${v.replace(/"/g, '""')}"` : v;
}

export type ExportRow = Partial<Record<TargetField, string>>;

/**
 * Builds a CSV (UTF-8 with BOM so Excel opens Arabic and accents correctly). Line 1: marker plus stable ids. Line 2: captions.
 * Identifier fields are written as text; the leading-apostrophe guard applies only to formula starters, never to digits.
 */
export function buildLocalizedExport(rows: readonly ExportRow[], captions: Readonly<Record<TargetField, string>>, opts: { delimiter?: "," | ";" } = {}): string {
  const d = opts.delimiter ?? ",";
  const fields = TARGET_FIELDS;
  const lines = [
    [IDENTIFIER_ROW_MARKER, ...fields].map((c) => csvCell(c, d)).join(d),
    ["", ...fields.map((f) => captions[f])].map((c) => csvCell(c, d)).join(d),
    ...rows.map((r) => ["", ...fields.map((f) => r[f] ?? "")].map((c) => csvCell(c, d)).join(d)),
  ];
  return "﻿" + lines.join("\r\n") + "\r\n";
}

/** Reads the stable identifier row of an export produced above. Returns null if the file has no marker (a plain import). */
export function readIdentifierRow(headerRow: readonly string[]): TargetField[] | null {
  if ((headerRow[0] ?? "").trim() !== IDENTIFIER_ROW_MARKER) return null;
  const known = new Set<string>(TARGET_FIELDS);
  const ids = headerRow.slice(1).map((s) => s.trim());
  return ids.every((i) => known.has(i)) ? (ids as TargetField[]) : null;
}

export { IDENTIFIER_FIELDS };

export type ImportIssue = {
  /** 1-based physical record number (header is 1). */
  row: number;
  column: string;
  /** Stable machine code, never translated, for example DATE_AMBIGUOUS. */
  code: string;
  severity: "blocker" | "warn" | "info";
  /** Already localized message text, supplied by the caller. */
  message: string;
  value?: string;
  suggestion?: string;
};

export type ErrorReportCaptions = {
  row: string; column: string; code: string; severity: string; message: string; value: string; suggestion: string;
  severities: Record<ImportIssue["severity"], string>;
};

/** Error report in the operator language. The code column stays the stable English-free code so support can search it. */
export function buildErrorReport(issues: readonly ImportIssue[], c: ErrorReportCaptions, opts: { delimiter?: "," | ";" } = {}): string {
  const d = opts.delimiter ?? ",";
  const head = [c.row, c.column, c.code, c.severity, c.message, c.value, c.suggestion];
  const body = issues.map((i) => [String(i.row), i.column, i.code, c.severities[i.severity], i.message, i.value ?? "", i.suggestion ?? ""]);
  return "﻿" + [head, ...body].map((r) => r.map((x) => csvCell(x, d)).join(d)).join("\r\n") + "\r\n";
}
