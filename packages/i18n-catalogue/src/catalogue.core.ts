/**
 * Multilingual message catalogue stub (en + ar) for Switch / migration UI strings.
 * FIXTURE_TESTED — no invented legal copy; quotes estimates/disclaimers only.
 */
import en from "./messages.en.json" with { type: "json" };
import ar from "./messages.ar.json" with { type: "json" };

export type CatalogueLocale = "en" | "ar";

export type MessageKey = keyof typeof en;

const CATALOGUES: Record<CatalogueLocale, Record<MessageKey, string>> = {
  en: en as Record<MessageKey, string>,
  ar: ar as Record<MessageKey, string>,
};

export const MESSAGE_KEYS = Object.keys(en) as MessageKey[];

export function listLocales(): CatalogueLocale[] {
  return ["en", "ar"];
}

export function hasMessage(locale: CatalogueLocale, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(CATALOGUES[locale], key);
}

export function t(locale: CatalogueLocale, key: MessageKey): string {
  return CATALOGUES[locale][key];
}

/** Structural parity — every en key must exist in ar (and vice versa). */
export function assertCatalogueParity(): { ok: true } | { ok: false; missing: string[] } {
  const enKeys = new Set(Object.keys(en));
  const arKeys = new Set(Object.keys(ar));
  const missing: string[] = [];
  for (const k of enKeys) if (!arKeys.has(k)) missing.push(`ar:${k}`);
  for (const k of arKeys) if (!enKeys.has(k)) missing.push(`en:${k}`);
  return missing.length === 0 ? { ok: true } : { ok: false, missing };
}
