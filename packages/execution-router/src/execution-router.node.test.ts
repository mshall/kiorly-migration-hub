import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mayAutoFallback, planExecution, rejectIfHardFail, scoreCandidate } from "./execution-router.core";

describe("Intelligent Execution Router", () => {
  it("rejects hard constraint failures", () => {
    const c = rejectIfHardFail({
      id: "CLOUD_BROWSER_RPA",
      rejectedReasons: [],
      expectedCompleteness: 0.9,
      extractionFidelity: 0.9,
      reliability: 0.8,
      zeroInstallScore: 1,
      businessContinuity: 0.9,
      automationLevel: 0.9,
      executionCost: 0.4,
      customerEffort: 0.2,
      requiresInstall: false,
      requiresBroaderPermissions: false,
      residencyCell: "eu-central-1",
      checks: { LEGAL_AUTHORIZATION: true, USER_CONSENT: false, DPA: true },
    });
    assert.equal(c.eligible, false);
    assert.deepEqual(c.rejectedReasons, ["USER_CONSENT"]);
  });

  it("does not invent scores for untested providers above measured ones", () => {
    const measured = rejectIfHardFail({
      id: "BROWSER_FILE_IMPORT",
      expectedCompleteness: 0.95,
      extractionFidelity: 0.95,
      reliability: 0.9,
      zeroInstallScore: 1,
      businessContinuity: 0.8,
      automationLevel: 0.5,
      executionCost: 0.1,
      customerEffort: 0.3,
      requiresInstall: false,
      requiresBroaderPermissions: false,
      residencyCell: "eu-central-1",
      checks: { LEGAL_AUTHORIZATION: true, USER_CONSENT: true, DPA: true },
    });
    const untested = rejectIfHardFail({
      id: "WINDOWS_DESKTOP_AGENT",
      expectedCompleteness: null,
      extractionFidelity: null,
      reliability: null,
      zeroInstallScore: 0,
      businessContinuity: null,
      automationLevel: 0.9,
      executionCost: 0.2,
      customerEffort: 0.5,
      requiresInstall: true,
      requiresBroaderPermissions: true,
      residencyCell: "eu-central-1",
      checks: { LEGAL_AUTHORIZATION: true, USER_CONSENT: true, DPA: true },
    });
    const sm = scoreCandidate(measured)!;
    const su = scoreCandidate(untested)!;
    assert.ok(sm > su);
  });

  it("plans fingerprint and forbids silent broader fallback", () => {
    const browser = rejectIfHardFail({
      id: "BROWSER_FILE_IMPORT",
      expectedCompleteness: 0.9,
      extractionFidelity: 0.9,
      reliability: 0.9,
      zeroInstallScore: 1,
      businessContinuity: 0.8,
      automationLevel: 0.4,
      executionCost: 0.1,
      customerEffort: 0.2,
      requiresInstall: false,
      requiresBroaderPermissions: false,
      residencyCell: "eu-central-1",
      checks: { LEGAL_AUTHORIZATION: true, USER_CONSENT: true, DPA: true },
    });
    const agent = rejectIfHardFail({
      id: "WINDOWS_DESKTOP_AGENT",
      expectedCompleteness: 0.99,
      extractionFidelity: 0.99,
      reliability: 0.95,
      zeroInstallScore: 0,
      businessContinuity: 0.9,
      automationLevel: 0.9,
      executionCost: 0.3,
      customerEffort: 0.6,
      requiresInstall: true,
      requiresBroaderPermissions: true,
      residencyCell: "eu-central-1",
      checks: { LEGAL_AUTHORIZATION: true, USER_CONSENT: true, DPA: true },
    });
    const plan = planExecution([browser, agent], "MINIMUM_INSTALLATION", "eu-central-1");
    assert.equal(plan.selected, "BROWSER_FILE_IMPORT");
    assert.ok(plan.fingerprint.includes("BROWSER_FILE_IMPORT"));
    assert.deepEqual(mayAutoFallback(browser, agent, "eu-central-1"), {
      ok: false,
      code: "BROADER_PERMISSIONS",
    });
  });
});
