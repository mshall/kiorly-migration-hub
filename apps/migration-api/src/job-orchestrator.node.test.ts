import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MIGRATION_HUB_FLAG, type MhStage } from "@kiorly/migration-core";
import { transitionJob, type JobRecord, type JobStore } from "./job-orchestrator.core";

function memoryStore(initial: JobRecord): JobStore {
  let job = initial;
  return {
    async get(id) {
      return id === job.id ? job : null;
    },
    async save(next) {
      job = next;
      return job;
    },
  };
}

describe("Hub job orchestrator", () => {
  it("blocks when Clinic façade owns the job", async () => {
    const job: JobRecord = {
      id: "j1",
      projectId: "p1",
      stage: "REQUESTED",
      residencyCell: "test-lab",
      executionPlanFp: null,
      version: 1,
    };
    const result = await transitionJob(
      {
        store: memoryStore(job),
        flagEnabled: (k) => k === MIGRATION_HUB_FLAG,
        clinicFacadeOwnsJob: async () => true,
      },
      { jobId: "j1", to: "AUTHORIZATION_PENDING", actorRef: "u1" },
    );
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.code, "CLINIC_FACADE_OWNS_JOB");
  });

  it("advances when Hub owns the job", async () => {
    const job: JobRecord = {
      id: "j2",
      projectId: "p1",
      stage: "REQUESTED",
      residencyCell: "test-lab",
      executionPlanFp: null,
      version: 1,
    };
    const result = await transitionJob(
      {
        store: memoryStore(job),
        flagEnabled: (k) => k === MIGRATION_HUB_FLAG,
        clinicFacadeOwnsJob: async () => false,
      },
      { jobId: "j2", to: "AUTHORIZATION_PENDING" as MhStage, actorRef: "u1" },
    );
    assert.equal(result.ok, true);
    if (result.ok) assert.equal(result.job.stage, "AUTHORIZATION_PENDING");
  });
});
