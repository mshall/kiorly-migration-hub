import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MIGRATION_HUB_FLAG, type MhStage } from "@kiorly/migration-core";
import {
  createJob,
  createMemoryJobStore,
  getJob,
  listJobs,
  transitionJob,
  type JobRecord,
  type OrchestratorDeps,
} from "./job-orchestrator.core";

function baseJob(overrides: Partial<JobRecord> = {}): JobRecord {
  const ts = new Date().toISOString();
  return {
    id: "j1",
    projectId: "p1",
    stage: "REQUESTED",
    residencyCell: "test-lab",
    executionPlanFp: null,
    version: 1,
    tenantId: "tenant-syn-a",
    createdBy: "u1",
    createdAt: ts,
    updatedAt: ts,
    ...overrides,
  };
}

function deps(store = createMemoryJobStore(), clinicOwns = async () => false): OrchestratorDeps {
  return {
    store,
    flagEnabled: (k) => k === MIGRATION_HUB_FLAG,
    clinicFacadeOwnsJob: clinicOwns,
  };
}

describe("Hub job orchestrator", () => {
  it("blocks when Clinic façade owns the job", async () => {
    const store = createMemoryJobStore([baseJob()]);
    const result = await transitionJob(
      deps(store, async () => true),
      { jobId: "j1", to: "AUTHORIZATION_PENDING", actorRef: "u1" },
    );
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.code, "CLINIC_FACADE_OWNS_JOB");
  });

  it("advances when Hub owns the job", async () => {
    const store = createMemoryJobStore([baseJob({ id: "j2" })]);
    const result = await transitionJob(deps(store), {
      jobId: "j2",
      to: "AUTHORIZATION_PENDING" as MhStage,
      actorRef: "u1",
    });
    assert.equal(result.ok, true);
    if (result.ok) assert.equal(result.job.stage, "AUTHORIZATION_PENDING");
  });

  it("creates, lists, and gets synthetic jobs without PHI", async () => {
    const store = createMemoryJobStore();
    const d = deps(store);
    const actor = { userId: "u1", tenantId: "tenant-syn-a", isPlatformSuperAdmin: false };

    const created = await createJob(d, {
      projectId: "proj-1",
      residencyCell: "test-lab",
      actor,
      id: "job-syn-1",
    });
    assert.equal(created.ok, true);
    if (!created.ok) return;
    assert.equal(created.job.tenantId, "tenant-syn-a");
    assert.equal(created.job.stage, "REQUESTED");

    const listed = await listJobs(d, { actor });
    assert.equal(listed.ok, true);
    if (listed.ok) assert.equal(listed.jobs.length, 1);

    const got = await getJob(d, { jobId: "job-syn-1", actor });
    assert.equal(got.ok, true);
    if (got.ok) assert.equal(got.job.id, "job-syn-1");
  });

  it("rejects cross-tenant get (fail closed)", async () => {
    const store = createMemoryJobStore([baseJob({ id: "j-x", tenantId: "tenant-b" })]);
    const got = await getJob(deps(store), {
      jobId: "j-x",
      actor: { userId: "u1", tenantId: "tenant-a", isPlatformSuperAdmin: false },
    });
    assert.equal(got.ok, false);
    if (!got.ok) assert.equal(got.code, "CROSS_TENANT");
  });

  it("rejects tenant override on create for non-platform", async () => {
    const created = await createJob(deps(createMemoryJobStore()), {
      projectId: "p1",
      residencyCell: "test-lab",
      actor: { userId: "u1", tenantId: "tenant-a", isPlatformSuperAdmin: false },
      requestedTenantId: "tenant-b",
    });
    assert.equal(created.ok, false);
    if (!created.ok) assert.equal(created.code, "TENANT_OVERRIDE_REJECTED");
  });
});
