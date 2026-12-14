import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createMemoryJobStore } from "./job-orchestrator.core";
import { rehearseCutover, rehearseRollback, syntheticJob } from "./cutover-rehearsal.core";

describe("Hub cutover/rollback rehearsal surface", () => {
  it("rehearses GO_LIVE gates without live cutover", async () => {
    const store = createMemoryJobStore([
      syntheticJob({ id: "job-cut", stage: "CUTOVER_APPROVAL" }),
    ]);
    const r = await rehearseCutover(store, {
      jobId: "job-cut",
      authorizationStatus: "VERIFIED",
      reconciliationStatus: "VERIFIED",
      providerAccepted: true,
      validationEvidencePresent: true,
      freezeWindowActive: true,
    });
    assert.equal(r.ok, true);
    if (!r.ok) return;
    assert.equal(r.result.liveCutover, false);
    assert.equal(r.result.evidenceLabel, "FIXTURE_TESTED");
    assert.equal(r.result.checklist.canGoLive, true);
  });

  it("fails closed rehearsal when evidence is incomplete", async () => {
    const store = createMemoryJobStore([
      syntheticJob({ id: "job-cut-2", stage: "CUTOVER_APPROVAL" }),
    ]);
    const r = await rehearseCutover(store, { jobId: "job-cut-2" });
    assert.equal(r.ok, true);
    if (!r.ok) return;
    assert.equal(r.result.checklist.canGoLive, false);
    assert.ok(r.result.checklist.blockers.length >= 4);
  });

  it("rehearses soft rollback plan and forbids hard-delete inventory", async () => {
    const store = createMemoryJobStore([
      syntheticJob({ id: "job-rb", stage: "INITIAL_IMPORT" }),
    ]);
    const r = await rehearseRollback(store, {
      jobId: "job-rb",
      sourceSystemIntact: true,
      rollbackRequested: true,
      linkedJobIds: ["import-syn-1"],
    });
    assert.equal(r.ok, true);
    if (!r.ok) return;
    assert.equal(r.result.liveRollback, false);
    assert.equal(r.result.plan.eligible, true);
    assert.equal(r.result.plan.mode, "SOFT_ROLLBACK");
    assert.equal(r.result.hardDeleteForbidden, true);
    assert.ok(r.result.plan.prohibited.includes("hard_delete_patient_rows"));
    assert.ok(r.result.plan.steps.every((s) => !/\b(rm|drop|delete)\b/i.test(s) || s.includes("soft_delete")));
  });

  it("post-cutover rollback rehearsal requires explicit request", async () => {
    const store = createMemoryJobStore([syntheticJob({ id: "job-go", stage: "GO_LIVE" })]);
    const blocked = await rehearseRollback(store, {
      jobId: "job-go",
      sourceSystemIntact: true,
      rollbackRequested: false,
    });
    assert.equal(blocked.ok, true);
    if (!blocked.ok) return;
    assert.equal(blocked.result.plan.eligible, false);
    assert.ok(blocked.result.plan.blockers.includes("rollback_not_explicitly_requested"));

    const ok = await rehearseRollback(store, {
      jobId: "job-go",
      sourceSystemIntact: true,
      rollbackRequested: true,
      postCutoverActivity: { appointments: 0, encounters: 0, payments: 0, uploads: 0 },
    });
    assert.equal(ok.ok, true);
    if (!ok.ok) return;
    assert.equal(ok.result.plan.eligible, true);
    assert.equal(ok.result.plan.mode, "POST_CUTOVER_ROLLBACK");
  });
});
