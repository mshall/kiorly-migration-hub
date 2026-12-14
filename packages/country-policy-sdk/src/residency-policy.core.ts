/**
 * Residency corridor helpers — fail-closed; never claim live residency approval.
 * Pack status FOUNDATION / LEGAL_REVIEW cannot process live PHI.
 */

import type { CountryCode, CountryPolicyPack } from "./country-policy.core";
import {
  AE_FOUNDATION,
  EG_FOUNDATION,
  SA_FOUNDATION,
  XX_SYNTHETIC,
  getCountryPack,
} from "./country-policy.core";

export type ResidencyDecisionCode =
  | "ALLOWED_SYNTHETIC"
  | "NO_PACK"
  | "CELL_NOT_APPROVED"
  | "CROSS_BORDER_FORBIDDEN"
  | "LEGAL_SIGN_OFF_REQUIRED"
  | "NOT_AUTHORIZED_LIVE";

export type ResidencyDecision =
  | { ok: true; code: "ALLOWED_SYNTHETIC"; pack: CountryPolicyPack }
  | { ok: false; code: Exclude<ResidencyDecisionCode, "ALLOWED_SYNTHETIC">; detail: string };

export type ResidencyPolicySnapshot = {
  countryCode: CountryCode;
  status: CountryPolicyPack["status"];
  approvedProcessingLocations: readonly string[];
  crossBorderTransferAllowed: boolean;
  requiresLegalSignOff: boolean;
  /** Honest label — never AUTHORIZED_LIVE for real markets in this wave. */
  evidenceLabel: "FIXTURE_TESTED" | "FOUNDATION" | "EXTERNAL_BLOCKED";
};

/** Built-in foundation packs for EG + GCC stubs + XX synthetic. */
export const BUILTIN_RESIDENCY_PACKS: readonly CountryPolicyPack[] = [
  EG_FOUNDATION,
  SA_FOUNDATION,
  AE_FOUNDATION,
  XX_SYNTHETIC,
];

export function snapshotResidencyPolicy(pack: CountryPolicyPack): ResidencyPolicySnapshot {
  const evidenceLabel: ResidencyPolicySnapshot["evidenceLabel"] =
    pack.countryCode === "XX"
      ? "FIXTURE_TESTED"
      : pack.status === "AUTHORIZED_LIVE"
        ? "EXTERNAL_BLOCKED"
        : "FOUNDATION";
  return {
    countryCode: pack.countryCode,
    status: pack.status,
    approvedProcessingLocations: [...pack.approvedProcessingLocations],
    crossBorderTransferAllowed: pack.crossBorderTransferAllowed,
    requiresLegalSignOff: pack.requiresLegalSignOff,
    evidenceLabel,
  };
}

/**
 * Fail-closed residency check for a proposed processing cell.
 * Real markets (EG/SA/AE/…) always require legal sign-off until AUTHORIZED_LIVE.
 * XX synthetic may process only in approved test cells.
 */
export function evaluateResidencyCorridor(
  countryCode: CountryCode,
  processingCell: string,
  options?: { transferOriginCell?: string },
): ResidencyDecision {
  const pack = getCountryPack(countryCode);
  if (!pack) {
    return { ok: false, code: "NO_PACK", detail: `no_pack:${countryCode}` };
  }

  const cell = (processingCell || "").trim();
  if (!cell || !pack.approvedProcessingLocations.includes(cell)) {
    return {
      ok: false,
      code: "CELL_NOT_APPROVED",
      detail: `cell_not_approved:${cell || "missing"}`,
    };
  }

  if (options?.transferOriginCell) {
    const origin = options.transferOriginCell.trim();
    if (origin && origin !== cell && !pack.crossBorderTransferAllowed) {
      return {
        ok: false,
        code: "CROSS_BORDER_FORBIDDEN",
        detail: `cross_border:${origin}->${cell}`,
      };
    }
  }

  if (pack.requiresLegalSignOff && pack.status !== "AUTHORIZED_LIVE") {
    return {
      ok: false,
      code: "LEGAL_SIGN_OFF_REQUIRED",
      detail: `status:${pack.status}`,
    };
  }

  if (pack.status !== "AUTHORIZED_LIVE") {
    return {
      ok: false,
      code: "NOT_AUTHORIZED_LIVE",
      detail: `status:${pack.status}`,
    };
  }

  // Only synthetic XX reaches ok:true in foundation fixtures (AUTHORIZED_LIVE + no legal gate).
  return { ok: true, code: "ALLOWED_SYNTHETIC", pack };
}

/** Convenience: EG never passes without live legal authorization. */
export function egResidencyFailClosed(processingCell: string): ResidencyDecision {
  return evaluateResidencyCorridor("EG", processingCell);
}
