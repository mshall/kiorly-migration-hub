/**
 * Source-file text handling for imports (W2-MH-1). The language of the data is independent of the operator's UI language:
 * Arabic data under a French UI and Spanish data under an English UI must arrive intact.
 *
 * Handles UTF-8 (with or without BOM), UTF-16 (BOM), Windows-1252 and Windows-1256 (legacy Excel "CSV (comma delimited)" exports).
 * Never guesses silently: an assumed legacy encoding is reported, an ambiguous separator is rejected.
 * Pure; no I/O. Synthetic fixtures only in tests.
 */

export type SourceEncoding = "utf-8" | "utf-16le" | "utf-16be" | "windows-1252" | "windows-1256";
export const SOURCE_ENCODINGS: readonly SourceEncoding[] = ["utf-8", "utf-16le", "utf-16be", "windows-1252", "windows-1256"];

export type DecodeFailureCode = "ENCODING_UNKNOWN" | "ENCODING_INVALID" | "ENCODING_REPLACEMENT" | "ENCODING_UNSUPPORTED";
export type DecodeResult =
  | {
      ok: true;
      text: string;
      encoding: SourceEncoding;
      /** `certain`: BOM or valid non-ASCII UTF-8. `declared`: the operator chose it. `assumed`: legacy fallback, to be confirmed. */
      confidence: "certain" | "declared" | "assumed";
      bomRemoved: boolean;
      /** Stable issue codes the caller should surface (not text). */
      notes: Array<"BOM_REMOVED" | "ENCODING_ASSUMED">;
    }
  | { ok: false; code: DecodeFailureCode; params: Record<string, string> };

/** Windows-1252 0x80-0x9F. Other bytes map to the same code point (Latin-1). 0x81, 0x8D, 0x8F, 0x90, 0x9D stay as C1 controls, as browsers do. */
const CP1252_HIGH = "€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008DŽ\u008F\u0090‘’“”•–—˜™š›œ\u009DžŸ";

function decodeCp1252(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i]!;
    out += b >= 0x80 && b <= 0x9f ? CP1252_HIGH[b - 0x80] : String.fromCharCode(b);
  }
  return out;
}

function decodeStrict(label: string, bytes: Uint8Array): string | null {
  try {
    return new TextDecoder(label, { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    return null;
  }
}

function decodeUtf16(bytes: Uint8Array, little: boolean): string | null {
  if (bytes.length % 2 !== 0) return null;
  return decodeStrict(little ? "utf-16le" : "utf-16be", bytes);
}

const hasHigh = (b: Uint8Array): boolean => b.some((x) => x >= 0x80);

/** Share of high bytes that Windows-1256 reads as Arabic letters (U+0621 to U+064A). Windows-1252 text full of accents scores low. */
function arabicShare1256(bytes: Uint8Array): number {
  const high = bytes.filter((x) => x >= 0x80);
  if (high.length === 0) return 0;
  const text = decodeStrict("windows-1256", Uint8Array.from(high));
  if (text === null) return 0;
  let arabic = 0;
  for (const ch of text) {
    const c = ch.codePointAt(0)!;
    if (c >= 0x0621 && c <= 0x064a) arabic++;
  }
  return arabic / high.length;
}

function finish(text: string, encoding: SourceEncoding, confidence: "certain" | "declared" | "assumed", bomRemoved: boolean): DecodeResult {
  // U+FFFD in the result means bytes were not valid for the encoding: never import replaced characters.
  if (text.includes("�")) return { ok: false, code: "ENCODING_REPLACEMENT", params: { encoding } };
  const notes: Array<"BOM_REMOVED" | "ENCODING_ASSUMED"> = [];
  if (bomRemoved) notes.push("BOM_REMOVED");
  if (confidence === "assumed") notes.push("ENCODING_ASSUMED");
  return { ok: true, text, encoding, confidence, bomRemoved, notes };
}

/**
 * Decodes raw file bytes. `opts.encoding` is the operator's explicit choice and is applied strictly.
 * Without it: BOM first, then strict UTF-8, then UTF-16 without BOM, then a legacy fallback that is always reported as `assumed`.
 */
export function decodeSourceBytes(bytes: Uint8Array, opts: { encoding?: SourceEncoding } = {}): DecodeResult {
  if (opts.encoding !== undefined && !SOURCE_ENCODINGS.includes(opts.encoding)) return { ok: false, code: "ENCODING_UNSUPPORTED", params: { encoding: String(opts.encoding) } };

  let body = bytes;
  let bomEncoding: SourceEncoding | null = null;
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    bomEncoding = "utf-8";
    body = bytes.subarray(3);
  } else if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xfe && bytes[2] === 0 && bytes[3] === 0) {
    return { ok: false, code: "ENCODING_UNSUPPORTED", params: { encoding: "utf-32le" } };
  } else if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    bomEncoding = "utf-16le";
    body = bytes.subarray(2);
  } else if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    bomEncoding = "utf-16be";
    body = bytes.subarray(2);
  }

  const chosen = opts.encoding;
  if (bomEncoding && chosen && chosen !== bomEncoding) return { ok: false, code: "ENCODING_INVALID", params: { encoding: chosen } };
  const enc = chosen ?? bomEncoding;
  if (enc) {
    const confidence = chosen && !bomEncoding ? "declared" : "certain";
    let text: string | null;
    if (enc === "utf-8") text = decodeStrict("utf-8", body);
    else if (enc === "utf-16le") text = decodeUtf16(body, true);
    else if (enc === "utf-16be") text = decodeUtf16(body, false);
    else if (enc === "windows-1252") text = decodeCp1252(body);
    else text = decodeStrict("windows-1256", body);
    if (text === null) return { ok: false, code: enc === "windows-1256" && body.length ? "ENCODING_UNSUPPORTED" : "ENCODING_INVALID", params: { encoding: enc } };
    return finish(text, enc, confidence, bomEncoding !== null);
  }

  const utf8 = decodeStrict("utf-8", body);
  if (utf8 !== null) return finish(utf8, "utf-8", "certain", false);

  // UTF-16 without a BOM: roughly every other byte is zero in Latin text.
  const zeros = body.reduce((n, x) => n + (x === 0 ? 1 : 0), 0);
  if (body.length >= 4 && zeros / body.length > 0.3) {
    const evenZero = body.filter((x, i) => i % 2 === 0 && x === 0).length;
    const text = decodeUtf16(body, evenZero < zeros / 2);
    if (text !== null) return finish(text, evenZero < zeros / 2 ? "utf-16le" : "utf-16be", "assumed", false);
    return { ok: false, code: "ENCODING_UNKNOWN", params: {} };
  }

  // Legacy single-byte export (Excel "CSV (comma delimited)" on Windows): Western Windows-1252 or Arabic Windows-1256.
  if (!hasHigh(body)) return { ok: false, code: "ENCODING_UNKNOWN", params: {} };
  const arabic = arabicShare1256(body) >= 0.6;
  if (arabic) {
    const text = decodeStrict("windows-1256", body);
    if (text === null) return { ok: false, code: "ENCODING_UNSUPPORTED", params: { encoding: "windows-1256" } };
    return finish(text, "windows-1256", "assumed", false);
  }
  return finish(decodeCp1252(body), "windows-1252", "assumed", false);
}

// ---------------------------------------------------------------- delimited text

export type Delimiter = "," | ";" | "\t" | "|";
export const DELIMITERS: readonly Delimiter[] = [",", ";", "\t", "|"];
export type DelimiterResult =
  | { ok: true; delimiter: Delimiter; declared: boolean }
  | { ok: false; code: "DELIMITER_AMBIGUOUS" | "DELIMITER_UNDETECTED"; candidates: Delimiter[] };

/** Row lengths of the first lines under one delimiter, quote-aware; used only to compare candidates. */
function shapeUnder(text: string, d: Delimiter, maxRows: number): number[] {
  const rows = parseDelimited(text, d, { maxRows }).rows;
  return rows.map((r) => r.length);
}

/**
 * Finds the separator. A separator counts only when it splits every inspected row into the same number (above one) of columns.
 * Two such separators (for example a header "nom,prenom;ville") is ambiguous and is rejected so the operator chooses.
 * `declared` is the operator's choice and is never second-guessed.
 */
export function sniffDelimiter(text: string, declared?: Delimiter): DelimiterResult {
  if (declared !== undefined) return DELIMITERS.includes(declared) ? { ok: true, delimiter: declared, declared: true } : { ok: false, code: "DELIMITER_UNDETECTED", candidates: [] };
  const good: Delimiter[] = [];
  for (const d of DELIMITERS) {
    const shape = shapeUnder(text, d, 25);
    if (shape.length > 0 && shape[0]! > 1 && shape.every((n) => n === shape[0])) good.push(d);
  }
  if (good.length === 1) return { ok: true, delimiter: good[0]!, declared: false };
  if (good.length > 1) return { ok: false, code: "DELIMITER_AMBIGUOUS", candidates: good };
  return { ok: false, code: "DELIMITER_UNDETECTED", candidates: [] };
}

export type ParsedDelimited = { rows: string[][]; rowNumbers: number[] };

/**
 * RFC 4180 parser with a chosen delimiter. Cells stay strings: nothing is converted to a number, so leading zeros survive.
 * Handles CRLF, LF and CR, quoted newlines and doubled quotes. Rows with no non-blank cell are skipped.
 * `rowNumbers` are 1-based physical record numbers (header is 1) for reporting.
 */
export function parseDelimited(text: string, delimiter: Delimiter, opts: { maxRows?: number } = {}): ParsedDelimited {
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows: string[][] = [];
  const rowNumbers: number[] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let record = 0;
  const endRow = (): void => {
    row.push(field);
    field = "";
    record++;
    if (row.some((c) => c.trim() !== "")) {
      rows.push(row);
      rowNumbers.push(record);
    }
    row = [];
  };
  for (let i = 0; i < src.length; i++) {
    if (opts.maxRows !== undefined && rows.length >= opts.maxRows) break;
    const ch = src[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else inQuotes = false;
      } else field += ch;
      continue;
    }
    if (ch === '"' && field === "") inQuotes = true;
    else if (ch === delimiter) {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      endRow();
    } else field += ch;
  }
  if (field.length || row.length) endRow();
  return { rows, rowNumbers };
}

/** Delimiter caption keys of the catalogue (`file.delimiter.*`). */
export const DELIMITER_NAME: Record<Delimiter, "comma" | "semicolon" | "tab" | "pipe"> = { ",": "comma", ";": "semicolon", "\t": "tab", "|": "pipe" };
