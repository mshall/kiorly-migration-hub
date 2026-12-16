/**
 * One-call import front end (W2-MH-1): bytes in, typed rows plus stable issue codes out.
 * The language of the data and the operator's UI language are independent: issues carry codes and parameters,
 * and the caller renders them in the operator language with the catalogue. Pure; no I/O.
 */
import { decodeSourceBytes, sniffDelimiter, parseDelimited, DELIMITER_NAME, type Delimiter, type SourceEncoding } from "./source-text.core.js";
import { parseDate, parseNumber, parseIdentifier, type DateOrder, type NumberFormat, type Identifier } from "./field-parse.core.js";
import { matchHeaders, IDENTIFIER_FIELDS, type TargetField, type HeaderMatch } from "./header-alias.core.js";
import { readIdentifierRow, undoCsvSafe } from "./localized-export.core.js";

export type IssueCode =
  | "ENCODING_UNKNOWN" | "ENCODING_INVALID" | "ENCODING_REPLACEMENT" | "ENCODING_UNSUPPORTED"
  | "DELIMITER_AMBIGUOUS" | "DELIMITER_UNDETECTED" | "COLUMN_COUNT" | "EMPTY"
  | "DATE_AMBIGUOUS" | "DATE_INVALID" | "DATE_TWO_DIGIT_YEAR" | "ID_DIRECTION_MARKS" | "ID_LEADING_ZERO_LOST" | "HEADER_UNRECOGNIZED"
  | "BOM_REMOVED";

export type PipelineIssue = { code: IssueCode; severity: "blocker" | "warn" | "info"; row: number; column: string; value?: string; params: Record<string, string | number> };

export type ImportOptions = { encoding?: SourceEncoding; delimiter?: Delimiter; dateOrder?: DateOrder; numberFormat?: NumberFormat; expectedLength?: Partial<Record<TargetField, number>> };

export type ImportedRow = { row: number; values: Partial<Record<TargetField, string>>; identifiers: Partial<Record<TargetField, Identifier>>; raw: string[] };

export type ImportOutcome =
  | { ok: false; issues: PipelineIssue[] }
  | { ok: true; encoding: SourceEncoding; encodingConfidence: string; delimiter: Delimiter; delimiterName: string; headers: HeaderMatch[]; rows: ImportedRow[]; issues: PipelineIssue[]; fromLocalizedExport: boolean };

const DATE_FIELDS: ReadonlySet<TargetField> = new Set<TargetField>(["dateOfBirth"]);

export function importSourceFile(bytes: Uint8Array, opts: ImportOptions = {}): ImportOutcome {
  const issues: PipelineIssue[] = [];
  const fail = (code: IssueCode, params: Record<string, string | number> = {}): ImportOutcome => ({ ok: false, issues: [...issues, { code, severity: "blocker", row: 0, column: "", params }] });

  const dec = decodeSourceBytes(bytes, opts.encoding ? { encoding: opts.encoding } : {});
  if (!dec.ok) return fail(dec.code, dec.params);
  if (dec.bomRemoved) issues.push({ code: "BOM_REMOVED", severity: "info", row: 0, column: "", params: {} });
  if (dec.text.trim() === "") return fail("EMPTY");

  const sniff = sniffDelimiter(dec.text, opts.delimiter);
  if (!sniff.ok) return fail(sniff.code, { candidates: sniff.candidates.map((c) => (c === "\t" ? "tab" : c)).join(" ") });

  const parsed = parseDelimited(dec.text, sniff.delimiter);
  if (parsed.rows.length === 0) return fail("EMPTY");

  let headerIdx = 0;
  let fields: TargetField[] | null = readIdentifierRow(parsed.rows[0]!);
  let headers: HeaderMatch[];
  if (fields) {
    headerIdx = 1; // caption row is skipped; stable ids drive the mapping
    headers = parsed.rows[0]!.slice(1).map((c, i) => ({ column: i + 1, caption: c, field: fields![i]!, duplicateOf: null }));
    headers.unshift({ column: 0, caption: parsed.rows[0]![0]!, field: null, duplicateOf: null });
  } else headers = matchHeaders(parsed.rows[0]!);

  const width = parsed.rows[headerIdx]!.length;
  for (const h of headers) if (h.field === null && h.column >= 0 && !(fields && h.column === 0)) issues.push({ code: "HEADER_UNRECOGNIZED", severity: "warn", row: parsed.rowNumbers[headerIdx]!, column: h.caption, params: { column: h.caption } });

  const rows: ImportedRow[] = [];
  for (let r = headerIdx + 1; r < parsed.rows.length; r++) {
    const cells = parsed.rows[r]!;
    const rowNo = parsed.rowNumbers[r]!;
    if (cells.length !== width) {
      issues.push({ code: "COLUMN_COUNT", severity: "blocker", row: rowNo, column: "", params: { row: rowNo, found: cells.length, expected: width } });
      continue;
    }
    const values: ImportedRow["values"] = {};
    const identifiers: ImportedRow["identifiers"] = {};
    let rowOk = true;
    headers.forEach((h) => {
      if (!h.field) return;
      const rawCell = cells[h.column]!;
      const cell = fields ? undoCsvSafe(rawCell) : rawCell;
      if (cell.trim() === "") return;
      if (DATE_FIELDS.has(h.field)) {
        const d = parseDate(cell, opts.dateOrder);
        if (!d.ok) {
          rowOk = false;
          issues.push({ code: d.code, severity: "blocker", row: rowNo, column: h.caption, value: cell, params: { row: rowNo, column: h.caption, value: cell } });
        } else values[h.field] = d.iso;
      } else if (IDENTIFIER_FIELDS.has(h.field)) {
        const id = parseIdentifier(cell, opts.expectedLength?.[h.field] !== undefined ? { expectedLength: opts.expectedLength[h.field]! } : {});
        identifiers[h.field] = id;
        values[h.field] = id.stored;
        if (id.hadDirectionMarks) issues.push({ code: "ID_DIRECTION_MARKS", severity: "warn", row: rowNo, column: h.caption, value: id.stored, params: { row: rowNo, column: h.caption, value: id.stored } });
        if (id.leadingZeroSuspect) {
          rowOk = false;
          issues.push({ code: "ID_LEADING_ZERO_LOST", severity: "blocker", row: rowNo, column: h.caption, value: id.stored, params: { row: rowNo, column: h.caption, value: id.stored } });
        }
      } else values[h.field] = cell.trim();
    });
    if (rowOk) rows.push({ row: rowNo, values, identifiers, raw: cells });
  }
  void parseNumber;
  return { ok: true, encoding: dec.encoding, encodingConfidence: dec.confidence, delimiter: sniff.delimiter, delimiterName: DELIMITER_NAME[sniff.delimiter], headers, rows, issues, fromLocalizedExport: fields !== null };
}
