/**
 * Country / market policy packs — fail-closed for markets without approved config.
 */

export type CountryCode = "EG" | "SA" | "AE" | "QA" | "KW" | "BH" | "OM" | "XX";

export type CountryPolicyPack = {
  countryCode: CountryCode;
  version: string;
  approvedProcessingLocations: string[];
  crossBorderTransferAllowed: boolean;
  requiresLegalSignOff: boolean;
  defaultCurrency: string;
  defaultLocale: string;
  defaultTimezone: string;
  languages: string[];
  status: "FOUNDATION" | "LEGAL_REVIEW" | "AUTHORIZED_LIVE";
};

const packs = new Map<CountryCode, CountryPolicyPack>();

export function registerCountryPack(pack: CountryPolicyPack): void {
  packs.set(pack.countryCode, pack);
}

export function getCountryPack(code: CountryCode): CountryPolicyPack | undefined {
  return packs.get(code);
}

/** Fail-closed: unknown market cannot process PHI. */
export function assertProcessingAllowed(
  code: CountryCode,
  cell: string,
): { ok: true; pack: CountryPolicyPack } | { ok: false; code: "NO_PACK" | "CELL_NOT_APPROVED" | "LEGAL_SIGN_OFF_REQUIRED" } {
  const pack = packs.get(code);
  if (!pack) return { ok: false, code: "NO_PACK" };
  if (!pack.approvedProcessingLocations.includes(cell)) return { ok: false, code: "CELL_NOT_APPROVED" };
  if (pack.requiresLegalSignOff && pack.status !== "AUTHORIZED_LIVE") {
    return { ok: false, code: "LEGAL_SIGN_OFF_REQUIRED" };
  }
  return { ok: true, pack };
}

export const EG_FOUNDATION: CountryPolicyPack = {
  countryCode: "EG",
  version: "0.1.0",
  approvedProcessingLocations: ["eu-central-1"], // Path A Frankfurt pending PDPC — fail-closed for live PHI
  crossBorderTransferAllowed: false,
  requiresLegalSignOff: true,
  defaultCurrency: "EGP",
  defaultLocale: "ar",
  defaultTimezone: "Africa/Cairo",
  languages: ["ar", "en"],
  status: "FOUNDATION",
};

/** SA GCC stub — empty approved cells; fail-closed until counsel + residency approval. */
export const SA_FOUNDATION: CountryPolicyPack = {
  countryCode: "SA",
  version: "0.1.0",
  approvedProcessingLocations: [],
  crossBorderTransferAllowed: false,
  requiresLegalSignOff: true,
  defaultCurrency: "SAR",
  defaultLocale: "ar",
  defaultTimezone: "Asia/Riyadh",
  languages: ["ar", "en"],
  status: "FOUNDATION",
};

/** AE GCC stub — empty approved cells; fail-closed until counsel + residency approval. */
export const AE_FOUNDATION: CountryPolicyPack = {
  countryCode: "AE",
  version: "0.1.0",
  approvedProcessingLocations: [],
  crossBorderTransferAllowed: false,
  requiresLegalSignOff: true,
  defaultCurrency: "AED",
  defaultLocale: "ar",
  defaultTimezone: "Asia/Dubai",
  languages: ["ar", "en"],
  status: "FOUNDATION",
};

export const XX_SYNTHETIC: CountryPolicyPack = {
  countryCode: "XX",
  version: "0.1.0",
  approvedProcessingLocations: ["test-lab"],
  crossBorderTransferAllowed: true,
  requiresLegalSignOff: false,
  defaultCurrency: "XXX",
  defaultLocale: "en",
  defaultTimezone: "UTC",
  languages: ["en"],
  status: "AUTHORIZED_LIVE",
};
