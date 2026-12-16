/**
 * Multilingual message catalogue for Switch / migration UI strings: ar, en, fr, es.
 * FIXTURE_TESTED. fr and es are MACHINE_DRAFT (NEEDS_NATIVE_REVIEW); critical-domain copy is never shown from them.
 * No invented legal copy; quotes carry estimates and disclaimers only.
 *
 * Additive: the original API (`t`, `hasMessage`, `listLocales`, `MESSAGE_KEYS`, `assertCatalogueParity`) keeps its behaviour
 * for ar and en. French and Spanish are off by default (`selectableLocales`) until a flag turns them on.
 */
import en from "./messages.en.json" with { type: "json" };
import ar from "./messages.ar.json" with { type: "json" };
import fr from "./messages.fr.json" with { type: "json" };
import es from "./messages.es.json" with { type: "json" };
import meta from "./message-meta.json" with { type: "json" };

export type CatalogueLocale = "en" | "ar" | "fr" | "es";
export type LegacyLocale = "en" | "ar";

export type MessageKey = keyof typeof en;

const CATALOGUES: Record<CatalogueLocale, Record<string, string>> = { en, ar, fr, es };

/** Fixed order and autonyms (never translated, never a flag). */
export const ALL_LOCALES: readonly CatalogueLocale[] = ["ar", "en", "fr", "es"];
export const LOCALE_AUTONYM: Record<CatalogueLocale, string> = { ar: "العربية", en: "English", fr: "Français", es: "Español" };
export const LOCALE_DIR: Record<CatalogueLocale, "rtl" | "ltr"> = { ar: "rtl", en: "ltr", fr: "ltr", es: "ltr" };
/** Approved source languages tried after the requested one (contract fallback policy). */
const APPROVED_FALLBACK: Record<CatalogueLocale, CatalogueLocale[]> = { ar: ["en"], en: ["ar"], fr: ["en", "ar"], es: ["en", "ar"] };

export const MESSAGE_KEYS = Object.keys(en) as MessageKey[];

/** Original behaviour: the two languages shipped before fr and es. */
export function listLocales(): LegacyLocale[] {
  return ["en", "ar"];
}

export type LocaleSupport = Record<CatalogueLocale, boolean>;
/** Rollout switches. fr and es are OFF until the platform flags (platform.i18n_fr, platform.i18n_es) turn them on. */
export const DEFAULT_SUPPORT: Readonly<LocaleSupport> = Object.freeze({ ar: true, en: true, fr: false, es: false });

export function selectableLocales(support: Partial<LocaleSupport> = {}): CatalogueLocale[] {
  const s = { ...DEFAULT_SUPPORT, ...support };
  return ALL_LOCALES.filter((l) => s[l]);
}

/** Maps any tag (fr-CA, es-419, ar-EG, en-GB, FR_ca) to a supported language, or null. Never throws. */
export function toCatalogueLocale(tag: unknown): CatalogueLocale | null {
  if (typeof tag !== "string" || tag.length > 35) return null;
  const base = tag.trim().toLowerCase().split(/[-_]/, 1)[0] ?? "";
  return (ALL_LOCALES as readonly string[]).includes(base) ? (base as CatalogueLocale) : null;
}

export function hasMessage(locale: CatalogueLocale, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(CATALOGUES[locale], key);
}

/** Raw text for a locale. Unchanged contract for ar and en; fr and es are returned as written (see `resolveMessage` for gating). */
export function t(locale: CatalogueLocale, key: MessageKey): string {
  return CATALOGUES[locale][key] as string;
}

const PLURAL_SUFFIX = /_(zero|one|two|few|many|other)$/;
const PLURAL_BASES = new Set<string>(meta.pluralBases);
const LEGACY = new Set<string>(meta.legacyKeys);
export const PLURAL_CATEGORIES: Record<CatalogueLocale, readonly string[]> = {
  ar: ["zero", "one", "two", "few", "many", "other"],
  en: ["one", "other"],
  fr: ["one", "many", "other"],
  es: ["one", "many", "other"],
};

/** `capture.rows_captured_few` becomes `capture.rows_captured`; any other key is returned unchanged. */
export function baseKey(key: string): string {
  const m = PLURAL_SUFFIX.exec(key);
  return m && PLURAL_BASES.has(key.slice(0, m.index)) ? key.slice(0, m.index) : key;
}

export const PLURAL_BASE_KEYS: readonly string[] = [...PLURAL_BASES].sort();

/** Structural parity: every en key (plural groups by base) exists in the other languages, and the reverse. */
export function assertCatalogueParity(locales: readonly CatalogueLocale[] = ["en", "ar"]): { ok: true } | { ok: false; missing: string[] } {
  const bases = (l: CatalogueLocale) => new Set(Object.keys(CATALOGUES[l]).map(baseKey));
  const ref = bases("en");
  const missing: string[] = [];
  for (const l of locales) {
    if (l === "en") continue;
    const other = bases(l);
    for (const k of ref) if (!other.has(k)) missing.push(`${l}:${k}`);
    for (const k of other) if (!ref.has(k)) missing.push(`en:${k}`);
  }
  return missing.length === 0 ? { ok: true } : { ok: false, missing };
}

/** Plural groups that miss a category of their language (ar six, en two, fr and es one/many/other). */
export function incompletePluralGroups(): string[] {
  const out: string[] = [];
  for (const l of ALL_LOCALES) for (const b of PLURAL_BASES) for (const c of PLURAL_CATEGORIES[l]) if (!hasMessage(l, `${b}_${c}`)) out.push(`${l}:${b}_${c}`);
  return out;
}

/** Placeholder names of a text: {name}. */
export const placeholdersOf = (text: string): string[] => [...new Set([...text.matchAll(/\{([A-Za-z_][A-Za-z0-9_]*)\}/g)].map((m) => m[1]!))].sort();

export type ContentDomain = "ui" | "error" | "financial" | "legal" | "consent" | "clinical";
const CRITICAL = new Set<ContentDomain>(["financial", "legal", "consent", "clinical"]);
const DOMAINS = meta.domains as Record<string, ContentDomain>;
export const messageDomain = (key: string): ContentDomain => DOMAINS[baseKey(key)] ?? "ui";
export const isCriticalDomain = (d: ContentDomain): boolean => CRITICAL.has(d);
/** Installer and desktop-agent copy is tier 2: complete, but lower priority for native review. */
export const isTier2 = (key: string): boolean => meta.tier2Prefixes.some((p) => key.startsWith(p));

export type ReviewStatus = "SOURCE_APPROVED" | "MACHINE_DRAFT" | "HUMAN_REVIEWED" | "NATIVE_CRITICAL_APPROVED";
const RANK: Record<ReviewStatus, number> = { MACHINE_DRAFT: 1, HUMAN_REVIEWED: 2, NATIVE_CRITICAL_APPROVED: 3, SOURCE_APPROVED: 4 };
export function reviewStatusOf(locale: CatalogueLocale, key: string): ReviewStatus {
  const r = meta.reviewStatus[locale] as { default: ReviewStatus; legacyKeys?: ReviewStatus };
  return LEGACY.has(baseKey(key)) && r.legacyKeys ? r.legacyKeys : r.default;
}
const MIN_REVIEW = (d: ContentDomain): number => (CRITICAL.has(d) ? RANK.NATIVE_CRITICAL_APPROVED : RANK.MACHINE_DRAFT);

export type Resolved =
  | { found: true; text: string; locale: CatalogueLocale; review: ReviewStatus; degraded: boolean }
  | { found: false; reason: "MISSING" | "BLOCKED_UNREVIEWED" };

/**
 * Text to show for `key`. A candidate language is used only if its review status meets the domain minimum, so critical copy that exists
 * only as a French or Spanish machine draft is replaced by the approved source language (English, then Arabic) and marked `degraded`.
 */
export function resolveMessage(locale: CatalogueLocale, key: string, suffix = ""): Resolved {
  const full = `${key}${suffix}`;
  return resolveIn([locale, ...APPROVED_FALLBACK[locale]], locale, key, (l) => (hasMessage(l, full) ? full : null));
}

function resolveIn(chain: CatalogueLocale[], requested: CatalogueLocale, key: string, pick: (l: CatalogueLocale) => string | null): Resolved {
  const domain = messageDomain(key);
  let blocked = false;
  for (const l of chain) {
    const full = pick(l);
    if (!full) continue;
    const review = reviewStatusOf(l, key);
    if (RANK[review] < MIN_REVIEW(domain)) {
      blocked = true;
      continue;
    }
    return { found: true, text: CATALOGUES[l][full]!, locale: l, review, degraded: l !== requested };
  }
  return { found: false, reason: blocked ? "BLOCKED_UNREVIEWED" : "MISSING" };
}

const FSI = "⁨";
const PDI = "⁩";
export type Params = Record<string, string | number>;

/** Fills {name} placeholders. Text values are wrapped in Unicode isolates so an Arabic name in a French sentence (and the reverse) keeps its order. Numbers use Western digits. */
export function format(text: string, params: Params = {}, opts: { isolate?: boolean } = {}): string {
  const isolate = opts.isolate !== false;
  return text.replace(/\{([A-Za-z_][A-Za-z0-9_]*)\}/g, (whole, name: string) => {
    if (!Object.prototype.hasOwnProperty.call(params, name)) return whole;
    const v = params[name]!;
    if (typeof v === "number") return new Intl.NumberFormat("en-US", { useGrouping: false, maximumFractionDigits: 6 }).format(v);
    return isolate ? `${FSI}${v}${PDI}` : v;
  });
}

/** A whole message in one call: gating, fallback and placeholders. Returns the key only when nothing exists anywhere. */
export function message(locale: CatalogueLocale, key: string, params: Params = {}, opts: { isolate?: boolean } = {}): string {
  const r = resolveMessage(locale, key);
  return r.found ? format(r.text, params, opts) : key;
}

/** Plural message: the category comes from the plural rules of the language that supplies the text, then gating and fallback apply. */
export function plural(locale: CatalogueLocale, base: string, count: number, params: Params = {}, opts: { isolate?: boolean } = {}): string {
  const cat = (l: CatalogueLocale): string => {
    const c = new Intl.PluralRules(l).select(count);
    return PLURAL_CATEGORIES[l].includes(c) ? c : "other";
  };
  const r = resolveIn([locale, ...APPROVED_FALLBACK[locale]], locale, base, (l) => (hasMessage(l, `${base}_${cat(l)}`) ? `${base}_${cat(l)}` : null));
  return r.found ? format(r.text, { count, ...params }, opts) : base;
}

/** Same algorithm as @kiorly/contracts `contentFingerprint` (non-cryptographic: it detects change, it does not authenticate). */
export function contentFingerprint(flat: Readonly<Record<string, string>>): string {
  let h1 = 0x811c9dc5;
  let h2 = 0xcbf29ce4;
  const feed = (s: string): void => {
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
      h2 = Math.imul(h2 ^ (c + 0x9e), 0x01000193) >>> 0;
    }
    h1 = Math.imul(h1 ^ 0xff, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ 0xfe, 0x01000193) >>> 0;
  };
  for (const k of Object.keys(flat).sort()) {
    feed(k);
    feed(flat[k]!);
  }
  return h1.toString(16).padStart(8, "0") + h2.toString(16).padStart(8, "0");
}

export const CATALOGUE_VERSION = "0.2.0";

/** Sidecar manifest in the `kiorly.i18n.bundle/1` shape of @kiorly/contracts 1.91.0. fr and es need clients that know contract 2. */
export function bundleManifest(locale: CatalogueLocale): Record<string, unknown> {
  const flat = CATALOGUES[locale];
  const source = locale === "en";
  return {
    schema: "kiorly.i18n.bundle/1",
    surface: "migration-hub",
    namespace: "common",
    locale,
    version: CATALOGUE_VERSION,
    sourceLocale: "en",
    sourceFingerprint: contentFingerprint(CATALOGUES.en),
    fingerprint: contentFingerprint(flat),
    keyCount: Object.keys(flat).length,
    review: source ? "SOURCE_APPROVED" : "MACHINE_DRAFT",
    clearedDomains: source ? ["ui", "error", "marketing", "seo", "messaging", "clinical", "consent", "financial", "legal"] : ["ui", "error", "marketing"],
    minClientContract: locale === "fr" || locale === "es" ? 2 : 1,
  };
}
