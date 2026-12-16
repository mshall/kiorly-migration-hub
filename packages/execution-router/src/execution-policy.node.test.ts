import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  planExecution,
  rejectIfHardFail,
  scoreCandidate,
  type ExecutionProviderId,
  type ProviderCandidate,
} from "./execution-router.core";
import {
  approvalProblem,
  assertDispatchAllowed,
  decideExecution,
  requiredChecks,
  type CandidateAssessment,
  type MetricEvidence,
  type PolicyCheck,
  type PolicyCheckStatus,
  type PolicyScope,
} from "./execution-policy.core";

const NOW = new Date("2026-12-16T08:00:00.000Z");
const SCOPE: PolicyScope = {
  sourceProduct: "synthetic-source",
  sourceVersion: "1",
  targetProduct: "synthetic-target",
  targetVersion: "1",
  market: "EG",
  role: "provider_owner",
  purpose: "migration",
  dataClass: "OPERATIONAL",
  policyVersion: "2026-12-16.1",
};

const metric = (value: number | null, over: Partial<MetricEvidence> = {}): MetricEvidence => ({
  value,
  unit: "ratio",
  sampleSize: 100,
  confidence: 0.9,
  capturedAt: "2026-12-15T00:00:00.000Z",
  maxAgeDays: 30,
  ...over,
});

const baseCandidate = (id: ExecutionProviderId, over: Partial<ProviderCandidate> = {}): ProviderCandidate => ({
  id,
  eligible: true,
  rejectedReasons: [],
  expectedCompleteness: 0.9,
  extractionFidelity: 0.9,
  reliability: 0.9,
  zeroInstallScore: 1,
  businessContinuity: 0.8,
  automationLevel: 0.5,
  executionCost: 0.2,
  customerEffort: 0.2,
  requiresInstall: false,
  requiresBroaderPermissions: false,
  residencyCell: "EG",
  ...over,
});

function approvedChecks(method: ExecutionProviderId): PolicyCheck[] {
  return requiredChecks(SCOPE, method).map((constraint) => ({
    constraint,
    status: "APPROVED",
    authority: "test-policy",
    expiresAt: "2027-01-01T00:00:00.000Z",
  })) as PolicyCheck[];
}

function assessment(
  method: ExecutionProviderId,
  o: {
    candidate?: Partial<ProviderCandidate>;
    metrics?: Partial<CandidateAssessment["metrics"]>;
    checks?: PolicyCheck[];
  } = {},
): CandidateAssessment {
  return {
    candidate: baseCandidate(method, o.candidate),
    checks: o.checks ?? approvedChecks(method),
    metrics: {
      expectedCompleteness: metric(0.9),
      extractionFidelity: metric(0.9),
      reliability: metric(0.9),
      executionCost: metric(0.2),
      customerEffort: metric(0.2),
      ...o.metrics,
    },
  };
}

function decide(
  assessments: readonly CandidateAssessment[],
  over: Partial<Parameters<typeof decideExecution>[0]> = {},
) {
  return decideExecution({
    scope: SCOPE,
    residencyCell: "EG",
    profile: "MINIMUM_COST",
    sourceSnapshotRef: "snap-1",
    mappingVersion: "mapping-1",
    permissionsDigest: "perm-1",
    now: NOW,
    assessments,
    ...over,
  });
}

describe("F04 correction — executable execution policy", () => {
  it("pins the six hazards reproduced on the original cc2affd0 helpers", () => {
    const c = rejectIfHardFail({
      id: "NATIVE_EXPORT",
      checks: {},
      residencyCell: "AE",
      expectedCompleteness: 1,
      extractionFidelity: 1,
      reliability: 1,
      zeroInstallScore: 1,
      businessContinuity: 1,
      automationLevel: 1,
      executionCost: null,
      customerEffort: null,
      requiresInstall: false,
      requiresBroaderPermissions: false,
    });
    const plan = (v: ProviderCandidate, p: "MINIMUM_COST" = "MINIMUM_COST") => planExecution([v], p, "EG");
    assert.equal(c.eligible, true);
    assert.equal(plan(c).selected, "NATIVE_EXPORT");
    assert.equal(scoreCandidate(c), 1);
    assert.ok(Math.abs(scoreCandidate({ ...c, executionCost: 0.5, customerEffort: 0.5 })! - 0.95) < 1e-9);
    assert.equal(plan(c).fingerprint, plan({ ...c, extractionFidelity: 0.2 }).fingerprint);
    assert.equal(plan({ ...c, expectedCompleteness: null, extractionFidelity: null }).selected, "NATIVE_EXPORT");
  });

  it("blocks an empty check set instead of declaring the candidate eligible", () => {
    const c = rejectIfHardFail({
      id: "NATIVE_EXPORT",
      checks: {},
      residencyCell: "EG",
      expectedCompleteness: 1,
      extractionFidelity: 1,
      reliability: 1,
      zeroInstallScore: 1,
      businessContinuity: 1,
      automationLevel: 1,
      executionCost: 0.1,
      customerEffort: 0.1,
      requiresInstall: false,
      requiresBroaderPermissions: false,
    });
    const d = decide([assessment("NATIVE_EXPORT", { candidate: { ...c, eligible: true }, checks: [] })]);
    assert.equal(d.status, "BLOCKED");
    assert.equal(d.selected, null);
    assert.equal(d.outcomes[0]?.state, "BLOCKED");
    assert.ok(d.outcomes[0]?.reasons.includes("CHECK_MISSING:LEGAL_AUTHORIZATION"));
    assert.ok(d.outcomes[0]?.reasons.includes("CHECK_MISSING:USER_CONSENT"));
  });

  it("rejects a wrong residency before ranking even when the candidate declares itself eligible", () => {
    const d = decide([assessment("NATIVE_EXPORT", { candidate: { residencyCell: "AE" } })]);
    assert.equal(d.status, "BLOCKED");
    assert.equal(d.selected, null);
    assert.ok(d.outcomes[0]?.reasons.includes("RESIDENCY_MISMATCH"));
  });

  it("does not treat unknown cost/effort as free: it is assessment-only", () => {
    const d = decide([assessment("BROWSER_FILE_IMPORT", { metrics: { executionCost: metric(null), customerEffort: metric(null) } })]);
    assert.equal(d.status, "ASSESSMENT_ONLY");
    assert.equal(d.selected, null);
    assert.equal(d.outcomes[0]?.state, "NEEDS_ASSESSMENT");
    assert.ok(d.outcomes[0]?.reasons.includes("METRIC_UNKNOWN:executionCost"));
    assert.ok(d.outcomes[0]?.reasons.includes("METRIC_UNKNOWN:customerEffort"));
    assert.equal(d.outcomes[0]?.score, null);
  });

  it("treats unknown required fidelity as assessment-only", () => {
    const d = decide([assessment("BROWSER_FILE_IMPORT", { metrics: { extractionFidelity: metric(null) } })]);
    assert.equal(d.status, "ASSESSMENT_ONLY");
    assert.equal(d.selected, null);
    assert.ok(d.outcomes[0]?.reasons.includes("METRIC_UNKNOWN:extractionFidelity"));
  });

  it("canonical digest commits to normalized measures, not only the chosen id", () => {
    const high = decide([assessment("BROWSER_FILE_IMPORT", { metrics: { extractionFidelity: metric(0.95) } })]);
    const low = decide([assessment("BROWSER_FILE_IMPORT", { metrics: { extractionFidelity: metric(0.2) } })]);
    assert.equal(high.status, "EXECUTABLE");
    assert.equal(low.status, "EXECUTABLE");
    assert.notEqual(high.digest, low.digest);
    // changing weights/profile also changes the digest
    const otherProfile = decide([assessment("BROWSER_FILE_IMPORT", { metrics: { extractionFidelity: metric(0.95) } })], { profile: "MAXIMUM_ACCURACY" });
    assert.notEqual(high.digest, otherProfile.digest);
  });

  it("derives the required check set from scope and candidate method", () => {
    const clinical = requiredChecks({ ...SCOPE, dataClass: "CLINICAL" }, "CLOUD_BROWSER_RPA");
    assert.ok(clinical.includes("CLINICAL_INTEGRITY_MIN"));
    assert.ok(clinical.includes("CONNECTOR_SECURITY_CERT"));
    assert.ok(clinical.includes("VENDOR_RESTRICTION"));
    const financial = requiredChecks({ ...SCOPE, dataClass: "FINANCIAL" }, "BROWSER_FILE_IMPORT");
    assert.ok(financial.includes("FINANCIAL_INTEGRITY_MIN"));
    assert.ok(financial.includes("CONNECTOR_SECURITY_CERT"));
    assert.ok(!financial.includes("VENDOR_RESTRICTION"));
    const plain = requiredChecks(SCOPE, "BROWSER_FILE_IMPORT");
    assert.ok(!plain.includes("CLINICAL_INTEGRITY_MIN"));
    assert.ok(plain.includes("USER_CONSENT"));
    assert.ok(plain.includes("DPA"));
  });

  it("blocks missing, denied, expired and authority-less checks; accepts recorded NOT_APPLICABLE", () => {
    const method: ExecutionProviderId = "BROWSER_FILE_IMPORT";
    const checks = approvedChecks(method);
    // denied
    checks[0] = { ...checks[0]!, status: "DENIED" as PolicyCheckStatus };
    const denied = decide([assessment(method, { checks })]);
    assert.equal(denied.status, "BLOCKED");
    assert.ok(denied.outcomes[0]?.reasons.some((r) => r.startsWith("CHECK_DENIED:")));

    // expired
    const expiring = approvedChecks(method);
    expiring[0] = { ...expiring[0]!, expiresAt: "2026-12-16T00:00:00.000Z" };
    const expired = decide([assessment(method, { checks: expiring })]);
    assert.equal(expired.status, "BLOCKED");
    assert.ok(expired.outcomes[0]?.reasons.some((r) => r.startsWith("CHECK_EXPIRED:")));

    // not applicable without authority is rejected; with recorded authority is allowed
    const naNoAuth = approvedChecks(method);
    naNoAuth[0] = { constraint: naNoAuth[0]!.constraint, status: "NOT_APPLICABLE", authority: "" };
    assert.equal(decide([assessment(method, { checks: naNoAuth })]).status, "BLOCKED");
    const naWithAuth = approvedChecks(method);
    naWithAuth[0] = { ...naWithAuth[0]!, status: "NOT_APPLICABLE", authority: "privacy-counsel" };
    assert.equal(decide([assessment(method, { checks: naWithAuth })]).status, "EXECUTABLE");
  });

  it("blocks out-of-bounds, wrong-unit, no-sample, stale and low-confidence metrics", () => {
    const bad = (m: MetricEvidence) => decide([assessment("BROWSER_FILE_IMPORT", { metrics: { reliability: m } })]);
    assert.ok(bad(metric(1.2)).outcomes[0]?.reasons.includes("METRIC_OUT_OF_BOUNDS:reliability"));
    assert.ok(bad(metric(0.9, { unit: "percent" })).outcomes[0]?.reasons.includes("METRIC_BAD_UNIT:reliability"));
    assert.ok(bad(metric(0.9, { sampleSize: 0 })).outcomes[0]?.reasons.includes("METRIC_NO_SAMPLE:reliability"));
    assert.ok(bad(metric(0.9, { confidence: 1.5 })).outcomes[0]?.reasons.includes("METRIC_BAD_CONFIDENCE:reliability"));
    const stale = bad(metric(0.9, { capturedAt: "2026-01-01T00:00:00.000Z" }));
    assert.equal(stale.status, "BLOCKED");
    assert.ok(stale.outcomes[0]?.reasons.includes("METRIC_STALE:reliability"));
  });

  it("approval is bound to the canonical digest and expires; dispatch re-checks it", () => {
    const d = decide([assessment("BROWSER_FILE_IMPORT")]);
    assert.equal(d.status, "EXECUTABLE");
    assert.equal(approvalProblem(d, null, NOW), "APPROVAL_REQUIRED");
    assert.equal(approvalProblem(d, { digest: "other", expiresAt: "2027-01-01T00:00:00.000Z", approverRef: "u-approver" }, NOW), "APPROVAL_DIGEST_MISMATCH");
    assert.equal(approvalProblem(d, { digest: d.digest, expiresAt: "2026-12-15T00:00:00.000Z", approverRef: "u-approver" }, NOW), "APPROVAL_EXPIRED");
    const ok = { digest: d.digest, expiresAt: "2027-01-01T00:00:00.000Z", approverRef: "u-approver" };
    assert.equal(approvalProblem(d, ok, NOW), null);
    assert.deepEqual(assertDispatchAllowed(d, ok, NOW), { ok: true });
    // changed evidence produces a different digest; the old approval no longer fits
    const changed = decide([assessment("BROWSER_FILE_IMPORT", { metrics: { expectedCompleteness: metric(0.8) } })]);
    assert.notEqual(changed.digest, d.digest);
    assert.equal(approvalProblem(changed, ok, NOW), "APPROVAL_DIGEST_MISMATCH");
  });

  it("profiles choose different winners on accuracy/cost trade-offs with a deterministic tie-break", () => {
    const agent = assessment("WINDOWS_DESKTOP_AGENT", {
      candidate: { zeroInstallScore: 0, businessContinuity: 0.9, automationLevel: 0.9, requiresInstall: true, requiresBroaderPermissions: true, residencyCell: "EG" },
      metrics: { expectedCompleteness: metric(0.99), extractionFidelity: metric(0.99), reliability: metric(0.99), executionCost: metric(0.9), customerEffort: metric(0.8) },
    });
    const browser = assessment("BROWSER_FILE_IMPORT", {
      candidate: { zeroInstallScore: 1, businessContinuity: 0.7, automationLevel: 0.4, residencyCell: "EG" },
      metrics: { expectedCompleteness: metric(0.8), extractionFidelity: metric(0.8), reliability: metric(0.8), executionCost: metric(0.1), customerEffort: metric(0.2) },
    });
    const accuracy = decide([agent, browser], { profile: "MAXIMUM_ACCURACY" });
    assert.equal(accuracy.selected, "WINDOWS_DESKTOP_AGENT");
    const cost = decide([agent, browser], { profile: "MINIMUM_COST" });
    assert.equal(cost.selected, "BROWSER_FILE_IMPORT");
    // equal scores: deterministic alphabetical tie break
    const a = assessment("BROWSER_FILE_IMPORT");
    const b = assessment("WINDOWS_DESKTOP_AGENT", {
      candidate: { expectedCompleteness: 0.9, extractionFidelity: 0.9, reliability: 0.9, zeroInstallScore: 1, businessContinuity: 0.8, automationLevel: 0.5, executionCost: 0.2, customerEffort: 0.2, requiresInstall: false, requiresBroaderPermissions: false },
    });
    const tie = decide([b, a], { profile: "MINIMUM_COST" });
    assert.equal(tie.outcomes.filter((o) => o.state === "ELIGIBLE").length >= 1, true);
    assert.equal(tie.selected, "BROWSER_FILE_IMPORT");
  });
});
