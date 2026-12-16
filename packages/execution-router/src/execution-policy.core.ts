/**
 * F04 correction — executable execution policy for the Migration Hub router.
 *
 * The legacy `planExecution` helper ranks candidates as an exploration aid only. An executable plan
 * must be backed by a server-derived required-check set, fresh measured evidence, matching residency
 * and a canonical digest that an approval is bound to. Missing, stale, unknown, denied, expired or
 * authority-less evidence blocks execution. Unknown fidelity is assessment-only. No caller-supplied
 * provider assertion becomes operational evidence here.
 */
import { createHash } from "node:crypto";
import {
  DEFAULT_WEIGHTS,
  type ExecutionProviderId,
  type HardConstraint,
  type ProviderCandidate,
  type ScoringProfile,
  type ScoringWeights,
} from "./execution-router.core";

export type PolicyCheckStatus = "APPROVED" | "DENIED" | "UNKNOWN" | "EXPIRED" | "NOT_APPLICABLE";

export type PolicyCheck = {
  constraint: HardConstraint;
  status: PolicyCheckStatus;
  /** Recorded server-side authority for this decision (who/what asserted it). */
  authority: string;
  evidenceRef?: string;
  /** ISO instant; an APPROVED check whose expiry has passed blocks. */
  expiresAt?: string;
};

export type PolicyScope = {
  sourceProduct: string;
  sourceVersion: string;
  targetProduct: string;
  targetVersion: string;
  market: string;
  role: string;
  purpose: string;
  dataClass: string;
  policyVersion: string;
};

export type MetricEvidence = {
  /** Normalized 0..1 ratio; null = not measured (never treated as zero). */
  value: number | null;
  unit: string;
  sampleSize: number | null;
  confidence: number | null;
  capturedAt: string | null;
  maxAgeDays: number;
};

export type CandidateAssessment = {
  candidate: ProviderCandidate;
  checks: PolicyCheck[];
  metrics: {
    expectedCompleteness: MetricEvidence;
    extractionFidelity: MetricEvidence;
    reliability: MetricEvidence;
    executionCost: MetricEvidence;
    customerEffort: MetricEvidence;
  };
};

export type CandidateState = "ELIGIBLE" | "NEEDS_ASSESSMENT" | "BLOCKED";

export type CandidateOutcome = {
  id: ExecutionProviderId;
  state: CandidateState;
  reasons: string[];
  score: number | null;
};

export type ExecutionDecision = {
  status: "EXECUTABLE" | "ASSESSMENT_ONLY" | "BLOCKED";
  selected: ExecutionProviderId | null;
  alternatives: ExecutionProviderId[];
  outcomes: CandidateOutcome[];
  reasons: string[];
  digest: string;
  policyVersion: string;
  requestedResidency: string;
};

export type PlanApproval = {
  digest: string;
  expiresAt: string;
  approverRef: string;
};

const BASE_CHECKS: HardConstraint[] = [
  "LEGAL_AUTHORIZATION",
  "SOURCE_ACCESS",
  "CREDENTIALS",
  "REGIONAL_POLICY",
  "TENANT_ISOLATION",
  "DATA_CLASSIFICATION",
  "TARGET_COMPATIBILITY",
  "USER_CONSENT",
  "DPA",
];

const AUTOMATED_BROWSER_METHODS: ExecutionProviderId[] = [
  "CLOUD_BROWSER_RPA",
  "BROWSER_EXTENSION_RPA",
  "BROWSER_SCREEN_SHARE",
  "SECURE_REMOTE_DESKTOP",
];

/** Server-derived required checks — never accepted from a client. Deterministic and sorted. */
export function requiredChecks(scope: PolicyScope, method: ExecutionProviderId): HardConstraint[] {
  const set = new Set<HardConstraint>(BASE_CHECKS);
  if (scope.dataClass === "CLINICAL") set.add("CLINICAL_INTEGRITY_MIN");
  if (scope.dataClass === "FINANCIAL") set.add("FINANCIAL_INTEGRITY_MIN");
  if (scope.dataClass === "CLINICAL" || scope.dataClass === "FINANCIAL") set.add("CONNECTOR_SECURITY_CERT");
  if (
    AUTOMATED_BROWSER_METHODS.includes(method) ||
    method === "WINDOWS_DESKTOP_AGENT" ||
    method === "WINDOWS_PORTABLE_AGENT"
  ) {
    set.add("VENDOR_RESTRICTION");
  }
  return [...set].sort();
}

const PROFILE_WEIGHTS: Partial<Record<ScoringProfile, ScoringWeights>> = {
  MAXIMUM_ACCURACY: { completeness: 0.32, fidelity: 0.32, reliability: 0.15, zeroInstall: 0.05, continuity: 0.05, automation: 0.05, cost: 0.02, effort: 0.04 },
  MINIMUM_INSTALLATION: { completeness: 0.15, fidelity: 0.15, reliability: 0.1, zeroInstall: 0.35, continuity: 0.05, automation: 0.05, cost: 0.05, effort: 0.1 },
  MINIMUM_COST: { completeness: 0.15, fidelity: 0.15, reliability: 0.1, zeroInstall: 0.05, continuity: 0.05, automation: 0.02, cost: 0.28, effort: 0.2 },
  MAXIMUM_AUTOMATION: { completeness: 0.2, fidelity: 0.2, reliability: 0.1, zeroInstall: 0.05, continuity: 0.05, automation: 0.3, cost: 0.05, effort: 0.05 },
  CLINICAL_SAFETY: { completeness: 0.3, fidelity: 0.3, reliability: 0.2, zeroInstall: 0.02, continuity: 0.08, automation: 0.02, cost: 0.02, effort: 0.06 },
  FINANCIAL_RECONCILIATION: { completeness: 0.3, fidelity: 0.3, reliability: 0.2, zeroInstall: 0.02, continuity: 0.05, automation: 0.03, cost: 0.05, effort: 0.05 },
};

export function weightsForProfile(profile: ScoringProfile): ScoringWeights {
  return PROFILE_WEIGHTS[profile] ?? DEFAULT_WEIGHTS;
}

function normalizeWeights(w: ScoringWeights): ScoringWeights {
  const sum = Object.values(w).reduce((a, b) => a + b, 0);
  if (!(sum > 0) || !Number.isFinite(sum)) throw new Error("INVALID_WEIGHTS");
  const out = { ...w };
  for (const k of Object.keys(out) as (keyof ScoringWeights)[]) out[k] = out[k] / sum;
  return out;
}

function checkProblems(required: HardConstraint[], checks: PolicyCheck[], now: Date): string[] {
  const byKey = new Map(checks.map((c) => [c.constraint, c]));
  const reasons: string[] = [];
  for (const key of required) {
    const c = byKey.get(key);
    if (!c) {
      reasons.push(`CHECK_MISSING:${key}`);
      continue;
    }
    if (!c.authority || !c.authority.trim()) {
      reasons.push(`CHECK_NO_AUTHORITY:${key}`);
      continue;
    }
    if (c.status === "APPROVED") {
      if (c.expiresAt && Date.parse(c.expiresAt) <= now.getTime()) reasons.push(`CHECK_EXPIRED:${key}`);
      continue;
    }
    if (c.status === "NOT_APPLICABLE") continue;
    reasons.push(`CHECK_${c.status}:${key}`);
  }
  return reasons;
}

const METRIC_NAMES = ["expectedCompleteness", "extractionFidelity", "reliability", "executionCost", "customerEffort"] as const;

function metricProblems(name: (typeof METRIC_NAMES)[number], m: MetricEvidence, now: Date): string[] {
  const reasons: string[] = [];
  if (m.value == null) {
    reasons.push(`METRIC_UNKNOWN:${name}`);
    return reasons;
  }
  if (!Number.isFinite(m.value) || m.value < 0 || m.value > 1) reasons.push(`METRIC_OUT_OF_BOUNDS:${name}`);
  if (m.unit !== "ratio") reasons.push(`METRIC_BAD_UNIT:${name}`);
  if (m.sampleSize == null || !Number.isFinite(m.sampleSize) || m.sampleSize <= 0) reasons.push(`METRIC_NO_SAMPLE:${name}`);
  if (m.confidence == null || !Number.isFinite(m.confidence) || m.confidence < 0 || m.confidence > 1) reasons.push(`METRIC_BAD_CONFIDENCE:${name}`);
  if (!m.capturedAt || Number.isNaN(Date.parse(m.capturedAt))) reasons.push(`METRIC_NO_TIMESTAMP:${name}`);
  else if (now.getTime() - Date.parse(m.capturedAt) > m.maxAgeDays * 86_400_000) reasons.push(`METRIC_STALE:${name}`);
  return reasons;
}

function weighedScore(assessment: CandidateAssessment, weights: ScoringWeights): number {
  const m = assessment.metrics;
  const c = assessment.candidate;
  const v = (x: MetricEvidence) => x.value ?? 0;
  return (
    weights.completeness * v(m.expectedCompleteness) +
    weights.fidelity * v(m.extractionFidelity) +
    weights.reliability * v(m.reliability) +
    weights.zeroInstall * c.zeroInstallScore +
    weights.continuity * (c.businessContinuity ?? 0) +
    weights.automation * (c.automationLevel ?? 0) +
    weights.cost * (1 - v(m.executionCost)) +
    weights.effort * (1 - v(m.customerEffort))
  );
}

function sortedChecks(checks: PolicyCheck[]) {
  return [...checks]
    .sort((a, b) => a.constraint.localeCompare(b.constraint))
    .map((c) => ({ constraint: c.constraint, status: c.status, authority: c.authority, evidenceRef: c.evidenceRef ?? null, expiresAt: c.expiresAt ?? null }));
}

function metricDigest(m: MetricEvidence) {
  return { value: m.value, unit: m.unit, sampleSize: m.sampleSize, confidence: m.confidence, capturedAt: m.capturedAt, maxAgeDays: m.maxAgeDays };
}

export type DecideExecutionInput = {
  scope: PolicyScope;
  residencyCell: string;
  profile: ScoringProfile;
  weights?: ScoringWeights;
  sourceSnapshotRef: string;
  mappingVersion: string;
  permissionsDigest: string;
  now: Date;
  assessments: readonly CandidateAssessment[];
};

/**
 * Decide whether one executable plan exists. The digest commits to the scope, source snapshot,
 * mapping, candidate evidence, normalized measures, profile, weights, permissions, residency,
 * policy version and selected plan. Any later change yields a different digest and needs approval.
 */
export function decideExecution(input: DecideExecutionInput): ExecutionDecision {
  const weights = normalizeWeights(input.weights ?? weightsForProfile(input.profile));
  const outcomes: CandidateOutcome[] = [];
  const requiredByCandidate = new Map<ExecutionProviderId, HardConstraint[]>();

  for (const a of input.assessments) {
    const reasons: string[] = [];
    const required = requiredChecks(input.scope, a.candidate.id);
    requiredByCandidate.set(a.candidate.id, required);
    if (!a.candidate.eligible) reasons.push("CANDIDATE_MARKED_INELIGIBLE");
    if (a.candidate.residencyCell !== input.residencyCell) reasons.push("RESIDENCY_MISMATCH");
    reasons.push(...checkProblems(required, a.checks, input.now));
    for (const name of METRIC_NAMES) {
      const mp = metricProblems(name, a.metrics[name], input.now);
      if (mp.length) reasons.push(...mp);
    }
    const unknownOnly = reasons.length > 0 && reasons.every((r) => r.startsWith("METRIC_UNKNOWN:"));
    const state: CandidateState = reasons.length === 0 ? "ELIGIBLE" : unknownOnly ? "NEEDS_ASSESSMENT" : "BLOCKED";
    outcomes.push({
      id: a.candidate.id,
      state,
      reasons,
      score: state === "ELIGIBLE" ? weighedScore(a, weights) : null,
    });
  }

  const eligible = outcomes.filter((o) => o.state === "ELIGIBLE");
  eligible.sort((a, b) => (b.score ?? 0) - (a.score ?? 0) || a.id.localeCompare(b.id));
  const selected = eligible[0]?.id ?? null;
  const alternatives = eligible.slice(1).map((o) => o.id);

  let status: ExecutionDecision["status"];
  if (selected) status = "EXECUTABLE";
  else if (outcomes.some((o) => o.state === "NEEDS_ASSESSMENT")) status = "ASSESSMENT_ONLY";
  else status = "BLOCKED";

  const reasons: string[] = [];
  if (status === "BLOCKED") reasons.push("NO_EXECUTABLE_CANDIDATE");
  if (status === "ASSESSMENT_ONLY") reasons.push("ASSESSMENT_ONLY_UNKNOWN_EVIDENCE");

  const digestPayload = {
    scope: {
      sourceProduct: input.scope.sourceProduct,
      sourceVersion: input.scope.sourceVersion,
      targetProduct: input.scope.targetProduct,
      targetVersion: input.scope.targetVersion,
      market: input.scope.market,
      role: input.scope.role,
      purpose: input.scope.purpose,
      dataClass: input.scope.dataClass,
      policyVersion: input.scope.policyVersion,
    },
    residencyCell: input.residencyCell,
    profile: input.profile,
    weights,
    sourceSnapshotRef: input.sourceSnapshotRef,
    mappingVersion: input.mappingVersion,
    permissionsDigest: input.permissionsDigest,
    assessments: [...input.assessments]
      .sort((a, b) => a.candidate.id.localeCompare(b.candidate.id))
      .map((a) => ({
        id: a.candidate.id,
        eligible: a.candidate.eligible,
        requiredChecks: requiredByCandidate.get(a.candidate.id) ?? [],
        rejectedReasons: [...a.candidate.rejectedReasons].sort(),
        residencyCell: a.candidate.residencyCell,
        requiresInstall: a.candidate.requiresInstall,
        requiresBroaderPermissions: a.candidate.requiresBroaderPermissions,
        zeroInstallScore: a.candidate.zeroInstallScore,
        businessContinuity: a.candidate.businessContinuity ?? null,
        automationLevel: a.candidate.automationLevel ?? null,
        checks: sortedChecks(a.checks),
        metrics: {
          expectedCompleteness: metricDigest(a.metrics.expectedCompleteness),
          extractionFidelity: metricDigest(a.metrics.extractionFidelity),
          reliability: metricDigest(a.metrics.reliability),
          executionCost: metricDigest(a.metrics.executionCost),
          customerEffort: metricDigest(a.metrics.customerEffort),
        },
      })),
    status,
    selected,
    alternatives,
  };
  const digest = createHash("sha256").update(JSON.stringify(digestPayload)).digest("hex");

  return { status, selected, alternatives, outcomes, reasons, digest, policyVersion: input.scope.policyVersion, requestedResidency: input.residencyCell };
}

/** Null when the approval may be used for this exact decision; otherwise a reason code. */
export function approvalProblem(decision: ExecutionDecision, approval: PlanApproval | null | undefined, now: Date): string | null {
  if (decision.status !== "EXECUTABLE" || !decision.selected) return "PLAN_NOT_EXECUTABLE";
  if (!approval) return "APPROVAL_REQUIRED";
  if (approval.digest !== decision.digest) return "APPROVAL_DIGEST_MISMATCH";
  if (!approval.approverRef || !approval.approverRef.trim()) return "APPROVAL_NO_APPROVER";
  if (!approval.expiresAt || Date.parse(approval.expiresAt) <= now.getTime()) return "APPROVAL_EXPIRED";
  return null;
}

/** Revalidate immediately before dispatch / resume / fallback / commit. */
export function assertDispatchAllowed(
  decision: ExecutionDecision,
  approval: PlanApproval | null | undefined,
  now: Date,
): { ok: true } | { ok: false; code: string } {
  const problem = approvalProblem(decision, approval, now);
  return problem ? { ok: false, code: problem } : { ok: true };
}
