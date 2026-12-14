/**
 * Intelligent Execution Router — selects authorized extraction methods.
 * Unknown evidence stays unknown; security/correctness cannot be traded for cost.
 */

export type ExecutionProviderId =
  | "OFFICIAL_API"
  | "NATIVE_EXPORT"
  | "BROWSER_FILE_IMPORT"
  | "BROWSER_LOCAL_PROCESSING"
  | "AUTHORIZED_DATABASE"
  | "AUTHORIZED_BACKUP"
  | "CLOUD_BROWSER_RPA"
  | "BROWSER_EXTENSION_RPA"
  | "BROWSER_SCREEN_SHARE"
  | "WINDOWS_DESKTOP_AGENT"
  | "WINDOWS_PORTABLE_AGENT"
  | "SECURE_REMOTE_DESKTOP"
  | "REPORT_EXTRACTION"
  | "PRINT_TO_PDF"
  | "OCR_DOCUMENT"
  | "HEALTHCARE_INTEROP"
  | "VENDOR_ASSISTED"
  | "HUMAN_ASSISTED";

export type HardConstraint =
  | "LEGAL_AUTHORIZATION"
  | "SOURCE_ACCESS"
  | "VENDOR_RESTRICTION"
  | "CREDENTIALS"
  | "REGIONAL_POLICY"
  | "TENANT_ISOLATION"
  | "DATA_CLASSIFICATION"
  | "CLINICAL_INTEGRITY_MIN"
  | "FINANCIAL_INTEGRITY_MIN"
  | "CONNECTOR_SECURITY_CERT"
  | "TARGET_COMPATIBILITY"
  | "USER_CONSENT"
  | "DPA";

export type ScoringProfile =
  | "MAXIMUM_ACCURACY"
  | "MINIMUM_INSTALLATION"
  | "MINIMUM_DOWNTIME"
  | "MINIMUM_COST"
  | "MAXIMUM_AUTOMATION"
  | "RESTRICTED_NETWORK"
  | "HIGH_VOLUME_ENTERPRISE"
  | "CLINICAL_SAFETY"
  | "FINANCIAL_RECONCILIATION"
  | "HYBRID";

export type ProviderCandidate = {
  id: ExecutionProviderId;
  eligible: boolean;
  rejectedReasons: HardConstraint[];
  /** Measured or unknown — never invent fidelity for untested providers. */
  expectedCompleteness: number | null;
  extractionFidelity: number | null;
  reliability: number | null;
  zeroInstallScore: number;
  businessContinuity: number | null;
  automationLevel: number | null;
  executionCost: number | null;
  customerEffort: number | null;
  requiresInstall: boolean;
  requiresBroaderPermissions: boolean;
  residencyCell: string;
};

export type ScoringWeights = {
  completeness: number;
  fidelity: number;
  reliability: number;
  zeroInstall: number;
  continuity: number;
  automation: number;
  cost: number;
  effort: number;
};

export const DEFAULT_WEIGHTS: ScoringWeights = {
  completeness: 0.25,
  fidelity: 0.2,
  reliability: 0.15,
  zeroInstall: 0.15,
  continuity: 0.1,
  automation: 0.05,
  cost: 0.05,
  effort: 0.05,
};

export function rejectIfHardFail(
  candidate: Omit<ProviderCandidate, "eligible" | "rejectedReasons"> & {
    checks: Partial<Record<HardConstraint, boolean>>;
  },
): ProviderCandidate {
  const rejectedReasons = (Object.entries(candidate.checks) as [HardConstraint, boolean][])
    .filter(([, ok]) => ok === false)
    .map(([k]) => k);
  const { checks: _c, ...rest } = candidate;
  return {
    ...rest,
    eligible: rejectedReasons.length === 0,
    rejectedReasons,
  };
}

function knownOrZero(v: number | null): number {
  return v == null ? 0 : v;
}

/** Prefer null-aware scoring: missing evidence reduces confidence rather than inventing values. */
export function scoreCandidate(c: ProviderCandidate, weights: ScoringWeights = DEFAULT_WEIGHTS): number | null {
  if (!c.eligible) return null;
  const unknown =
    c.expectedCompleteness == null ||
    c.extractionFidelity == null ||
    c.reliability == null;
  const raw =
    weights.completeness * knownOrZero(c.expectedCompleteness) +
    weights.fidelity * knownOrZero(c.extractionFidelity) +
    weights.reliability * knownOrZero(c.reliability) +
    weights.zeroInstall * c.zeroInstallScore +
    weights.continuity * knownOrZero(c.businessContinuity) +
    weights.automation * knownOrZero(c.automationLevel) +
    weights.cost * (1 - knownOrZero(c.executionCost)) +
    weights.effort * (1 - knownOrZero(c.customerEffort));
  // Penalize unknown evidence so untested providers cannot outrank measured ones.
  return unknown ? raw * 0.5 : raw;
}

export type ExecutionPlan = {
  selected: ExecutionProviderId | null;
  alternatives: ExecutionProviderId[];
  rejected: Array<{ id: ExecutionProviderId; reasons: HardConstraint[] }>;
  profile: ScoringProfile;
  residencyCell: string;
  fingerprint: string;
  notes: string[];
};

export function planExecution(
  candidates: readonly ProviderCandidate[],
  profile: ScoringProfile,
  residencyCell: string,
  weights: ScoringWeights = DEFAULT_WEIGHTS,
): ExecutionPlan {
  const rejected = candidates
    .filter((c) => !c.eligible)
    .map((c) => ({ id: c.id, reasons: c.rejectedReasons }));
  const eligible = candidates.filter((c) => c.eligible);
  const ranked = [...eligible]
    .map((c) => ({ c, score: scoreCandidate(c, weights) ?? -1 }))
    .sort((a, b) => b.score - a.score);
  const selected = ranked[0]?.c.id ?? null;
  const alternatives = ranked.slice(1).map((r) => r.c.id);
  const notes: string[] = [];
  if (!selected) notes.push("NO_ELIGIBLE_PROVIDER");
  if (ranked[0] && (ranked[0].c.expectedCompleteness == null || ranked[0].c.extractionFidelity == null)) {
    notes.push("SELECTED_HAS_UNKNOWN_EVIDENCE");
  }
  const fingerprint = [
    profile,
    residencyCell,
    selected ?? "NONE",
    ...alternatives,
    ...rejected.map((r) => `${r.id}:${r.reasons.join("+")}`),
  ].join("|");
  return { selected, alternatives, rejected, profile, residencyCell, fingerprint, notes };
}

/** Silent switch to broader permissions / different residency / new install is forbidden. */
export function mayAutoFallback(
  from: ProviderCandidate,
  to: ProviderCandidate,
  approvedResidency: string,
): { ok: true } | { ok: false; code: string } {
  if (!to.eligible) return { ok: false, code: "TARGET_INELIGIBLE" };
  if (to.residencyCell !== approvedResidency) return { ok: false, code: "RESIDENCY_CHANGE" };
  if (to.requiresBroaderPermissions && !from.requiresBroaderPermissions) {
    return { ok: false, code: "BROADER_PERMISSIONS" };
  }
  if (to.requiresInstall && !from.requiresInstall) return { ok: false, code: "NEW_INSTALL_REQUIRED" };
  return { ok: true };
}
