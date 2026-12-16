/**
 * Strict value parsers for imports in any source language (W2-MH-1): dates, numbers, identifiers.
 * Rule: never guess. An ambiguous or invalid value returns an explicit issue code; the raw value is always kept.
 * Pure; no I/O.
 */

export type DateOrder = "DMY" | "MDY" | "YMD";
export type DateParse =
  | { ok: true; iso: string; order: DateOrder }
  | { ok: false; code: "DATE_AMBIGUOUS" | "DATE_INVALID" | "DATE_TWO_DIGIT_YEAR" };

const ARABIC_INDIC = "٠١٢٣٤٥٦٧٨٩";
const EXT_ARABIC_INDIC = "۰۱۲۳۴۵۶۷۸۹";

/** Arabic-Indic and Persian digits become Western digits; everything else is unchanged. */
export function normalizeDigits(s: string): string {
  let out = "";
  for (const ch of s) {
    const a = ARABIC_INDIC.indexOf(ch);
    const e = EXT_ARABIC_INDIC.indexOf(ch);
    out += a >= 0 ? String(a) : e >= 0 ? String(e) : ch;
  }
  return out;
}

/** Invisible direction and formatting marks that Excel and RTL editors insert. */
const BIDI = /[؜​-‏‪-‮⁦-⁩﻿]/g;
export const stripBidi = (s: string): string => s.replace(BIDI, "");
export const hasBidi = (s: string): boolean => /[؜​-‏‪-‮⁦-⁩﻿]/.test(s);

const daysIn = (y: number, m: number): number => new Date(Date.UTC(y, m, 0)).getUTCDate();
const valid = (y: number, m: number, d: number): boolean => y >= 1 && m >= 1 && m <= 12 && d >= 1 && d <= daysIn(y, m);
const iso = (y: number, m: number, d: number): string => `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

/**
 * Parses a date. ISO (yyyy-mm-dd) is always accepted. For d/m/y values the order must be declared unless one part is above 12
 * (then only one reading is possible). Two-digit years are rejected. Separators accepted: / - . and spaces.
 */
export function parseDate(raw: string, order?: DateOrder): DateParse {
  const s = normalizeDigits(stripBidi(raw)).trim();
  const m = /^(\d{1,4})[\/\-.\s](\d{1,2})[\/\-.\s](\d{1,4})$/.exec(s);
  if (!m) return { ok: false, code: "DATE_INVALID" };
  const [a, b, c] = [m[1]!, m[2]!, m[3]!];
  if (a.length === 4) {
    const y = +a, mo = +b, d = +c;
    if (c.length > 2) return { ok: false, code: "DATE_INVALID" };
    return valid(y, mo, d) ? { ok: true, iso: iso(y, mo, d), order: "YMD" } : { ok: false, code: "DATE_INVALID" };
  }
  if (c.length !== 4) return { ok: false, code: c.length === 2 ? "DATE_TWO_DIGIT_YEAR" : "DATE_INVALID" };
  if (a.length > 2) return { ok: false, code: "DATE_INVALID" };
  const x = +a, y2 = +b, yr = +c;
  const dmy = valid(yr, y2, x);
  const mdy = valid(yr, x, y2);
  if (order === "DMY") return dmy ? { ok: true, iso: iso(yr, y2, x), order } : { ok: false, code: "DATE_INVALID" };
  if (order === "MDY") return mdy ? { ok: true, iso: iso(yr, x, y2), order } : { ok: false, code: "DATE_INVALID" };
  if (order === "YMD") return { ok: false, code: "DATE_INVALID" };
  if (dmy && mdy) return x === y2 ? { ok: true, iso: iso(yr, y2, x), order: "DMY" } : { ok: false, code: "DATE_AMBIGUOUS" };
  if (dmy) return { ok: true, iso: iso(yr, y2, x), order: "DMY" };
  if (mdy) return { ok: true, iso: iso(yr, x, y2), order: "MDY" };
  return { ok: false, code: "DATE_INVALID" };
}

export type NumberFormat = "dot-decimal" | "comma-decimal";
export type NumberParse = { ok: true; value: number; format: NumberFormat } | { ok: false; code: "NUMBER_AMBIGUOUS" | "NUMBER_INVALID" };

/**
 * Parses a number. Accepts Arabic-Indic digits, the Arabic decimal (٫) and thousands (٬) separators, spaces and narrow no-break
 * spaces as grouping. A lone separator followed by exactly three digits ("1,234" / "1.234") is ambiguous unless a format is declared.
 */
export function parseNumber(raw: string, format?: NumberFormat): NumberParse {
  let s = normalizeDigits(stripBidi(raw)).trim().replace(/٫/g, ",").replace(/٬/g, ".").replace(/[\s  ']/g, "");
  if (!/^[+-]?[\d.,]+$/.test(s)) return { ok: false, code: "NUMBER_INVALID" };
  let sign = 1;
  if (s[0] === "-" || s[0] === "+") {
    if (s[0] === "-") sign = -1;
    s = s.slice(1);
  }
  if (!/^\d/.test(s) || /[.,]$/.test(s)) return { ok: false, code: "NUMBER_INVALID" };
  const dots = (s.match(/\./g) ?? []).length;
  const commas = (s.match(/,/g) ?? []).length;
  const fin = (body: string, f: NumberFormat): NumberParse => {
    const v = Number(body);
    return Number.isFinite(v) ? { ok: true, value: sign * v, format: f } : { ok: false, code: "NUMBER_INVALID" };
  };
  if (dots === 0 && commas === 0) return fin(s, format ?? "dot-decimal");
  if (dots > 0 && commas > 0) {
    const lastDot = s.lastIndexOf("."), lastComma = s.lastIndexOf(",");
    const dec = lastDot > lastComma ? "." : ",";
    const grp = dec === "." ? "," : ".";
    if (s.split(dec).length !== 2 || !validGroups(s.split(dec)[0]!, grp)) return { ok: false, code: "NUMBER_INVALID" };
    const f: NumberFormat = dec === "." ? "dot-decimal" : "comma-decimal";
    if (format && format !== f) return { ok: false, code: "NUMBER_INVALID" };
    return fin(s.split(grp).join("").replace(dec, "."), f);
  }
  const sep = dots > 0 ? "." : ",";
  const count = dots > 0 ? dots : commas;
  const parts = s.split(sep);
  if (count > 1) {
    // Repeated single separator can only be grouping.
    if (!validGroups(s, sep)) return { ok: false, code: "NUMBER_INVALID" };
    const f: NumberFormat = sep === "," ? "dot-decimal" : "comma-decimal";
    if (format && format !== f) return { ok: false, code: "NUMBER_INVALID" };
    return fin(parts.join(""), f);
  }
  const frac = parts[1]!;
  const sepFormat: NumberFormat = sep === "." ? "dot-decimal" : "comma-decimal";
  if (format) {
    if (format === sepFormat) return fin(`${parts[0]}.${frac}`, format);
    // The declared decimal is the other character, so this one groups thousands.
    return frac.length === 3 && parts[0]!.length <= 3 && parts[0] !== "0" ? fin(parts.join(""), format) : { ok: false, code: "NUMBER_INVALID" };
  }
  if (frac.length === 3 && parts[0] !== "0" && parts[0]!.length <= 3) return { ok: false, code: "NUMBER_AMBIGUOUS" };
  return fin(`${parts[0]}.${frac}`, sepFormat);
}

function validGroups(s: string, sep: string): boolean {
  const g = s.split(sep);
  return g[0]!.length >= 1 && g[0]!.length <= 3 && g.slice(1).every((x) => x.length === 3 && /^\d+$/.test(x));
}

// ---------------------------------------------------------------- identifiers

export type IdentifierKind = "phone" | "nationalId" | "medicalRecord" | "sourceId" | "generic";
export type Identifier = {
  /** Exactly as it was in the file (never altered). */
  raw: string;
  /** Raw with direction marks removed and digits left as written: what is stored. */
  stored: string;
  /** Comparison key: Western digits, no direction marks, no spaces or hyphens, case-folded. Never used for display. */
  matchKey: string;
  hadDirectionMarks: boolean;
  /** True when the value is all digits, looks like a code that normally has a fixed width, and is shorter than `expectedLength`. */
  leadingZeroSuspect: boolean;
};

/**
 * Identifiers stay strings. Mixed Arabic/Latin identifiers (for example "أ-123/ABC") keep their characters and order;
 * only the comparison key folds digits and strips invisible marks. Nothing is converted to a number.
 */
export function parseIdentifier(raw: string, opts: { expectedLength?: number } = {}): Identifier {
  const hadDirectionMarks = hasBidi(raw);
  const stored = stripBidi(raw).trim();
  const matchKey = normalizeDigits(stored).replace(/[\s\-_.\/]/g, "").toLowerCase();
  const allDigits = /^\d+$/.test(normalizeDigits(stored));
  const leadingZeroSuspect = opts.expectedLength !== undefined && allDigits && normalizeDigits(stored).length < opts.expectedLength;
  return { raw, stored, matchKey, hadDirectionMarks, leadingZeroSuspect };
}
