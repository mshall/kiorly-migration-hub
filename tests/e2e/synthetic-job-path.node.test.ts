/**
 * Wave 9 — end-to-end synthetic job path (in-process).
 * Ties orchestrator + authz + one product validate + cutover rehearsal.
 * No live DB / browser / PHI.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MIGRATION_HUB_FLAG } from "@kiorly/migration-core";
import {
  authorizeRequest,
  mintFixtureAuthToken,
  type MhAuthzPrincipal,
} from "@kiorly/migration-security-policy";
import {
  SyntheticFutureProductAdapter,
  registerTargetAdapter,
  getTargetAdapter,
} from "@kiorly/migration-target-adapter-sdk";
import {
  createJob,
  createMemoryJobStore,
  transitionJob,
  type OrchestratorDeps,
} from "../../apps/migration-api/src/job-orchestrator.core.ts";
import { rehearseCutover } from "../../apps/migration-api/src/cutover-rehearsal.core.ts";

const principal: MhAuthzPrincipal = {
  subject: "u-e2e",
  tenantRef: "tenant-syn-e2e",
  scopes: ["mh.jobs.read", "mh.jobs.write", "mh.jobs.transition", "mh.cutover.rehearse"],
  isPlatformSuperAdmin: false,
};

describe("Wave 9 synthetic job path (orchestrator + authz + validate + cutover)", () => {
  it("runs in-process fixture path without live DB or browser", async () => {
    const authz = authorizeRequest({
      authorizationHeader: mintFixtureAuthToken(principal),
      requiredScopes: ["mh.jobs.write", "mh.jobs.transition", "mh.cutover.rehearse"],
    });
    assert.equal(authz.ok, true);
    if (!authz.ok) return;

    registerTargetAdapter(new SyntheticFutureProductAdapter());
    const adapter = getTargetAdapter("synthetic_future_product");
    assert.ok(adapter);

    const store = createMemoryJobStore();
    const deps: OrchestratorDeps = {
      store,
      flagEnabled: (k) => k === MIGRATION_HUB_FLAG,
      clinicFacadeOwnsJob: async () => false,
    };

    const created = await createJob(deps, {
      projectId: "proj-e2e-wave9",
      residencyCell: "test-lab",
      actor: {
        userId: authz.principal.subject,
        tenantId: authz.principal.tenantRef,
        isPlatformSuperAdmin: false,
      },
      id: "job-e2e-wave9",
    });
    assert.equal(created.ok, true);
    if (!created.ok) return;

    const advanced = await transitionJob(deps, {
      jobId: created.job.id,
      to: "AUTHORIZATION_PENDING",
      actorRef: authz.principal.subject,
      actor: {
        userId: authz.principal.subject,
        tenantId: authz.principal.tenantRef,
        isPlatformSuperAdmin: false,
      },
    });
    assert.equal(advanced.ok, true);

    const validated = adapter!.validateBatch({
      entityType: "SYNTHETIC_ENTITY",
      records: [{ id: "syn-1" }, { id: "syn-2" }],
    });
    assert.equal(validated.ok, true);
    if (validated.ok) {
      assert.equal(validated.value.accepted, 2);
      assert.equal(validated.value.rejected, 0);
    }

    // Jump store stage for cutover rehearsal (lifecycle rehearsal does not require full chain).
    const job = await store.get(created.job.id);
    assert.ok(job);
    await store.save({ ...job!, stage: "CUTOVER_APPROVAL", version: job!.version + 1 });

    const rehearsal = await rehearseCutover(store, {
      jobId: created.job.id,
      authorizationStatus: "VERIFIED",
      reconciliationStatus: "VERIFIED",
      providerAccepted: true,
      validationEvidencePresent: true,
      freezeWindowActive: true,
    });
    assert.equal(rehearsal.ok, true);
    if (!rehearsal.ok) return;
    assert.equal(rehearsal.result.liveCutover, false);
    assert.equal(rehearsal.result.evidenceLabel, "FIXTURE_TESTED");
    assert.equal(rehearsal.result.checklist.canGoLive, true);
  });
});
