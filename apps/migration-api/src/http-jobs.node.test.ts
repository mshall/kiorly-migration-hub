import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { mintFixtureAuthToken, type MhAuthzPrincipal } from "@kiorly/migration-security-policy";
import { createHttpHandler } from "./http-app";
import { createMemoryJobStore } from "./job-orchestrator.core";

const writer: MhAuthzPrincipal = {
  subject: "u-writer",
  tenantRef: "tenant-syn-a",
  scopes: [
    "mh.jobs.read",
    "mh.jobs.write",
    "mh.jobs.transition",
    "mh.cutover.rehearse",
    "mh.rollback.rehearse",
  ],
  isPlatformSuperAdmin: false,
};

async function withServer(
  handler: (req: IncomingMessage, res: ServerResponse) => void | Promise<void>,
  fn: (base: string) => Promise<void>,
): Promise<void> {
  const server = createServer((req, res) => {
    void handler(req, res);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  assert.ok(addr && typeof addr === "object");
  const base = `http://127.0.0.1:${addr.port}`;
  try {
    await fn(base);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())));
  }
}

describe("Migration API job HTTP routes", () => {
  it("create → list → get → transition synthetic job (auth required, no PHI)", async () => {
    const store = createMemoryJobStore();
    const handler = createHttpHandler({ store });
    await withServer(handler, async (base) => {
      const auth = mintFixtureAuthToken(writer);

      const created = await fetch(`${base}/api/v1/migration/jobs`, {
        method: "POST",
        headers: { authorization: auth, "content-type": "application/json" },
        body: JSON.stringify({
          projectId: "proj-syn",
          residencyCell: "test-lab",
          id: "http-job-1",
        }),
      });
      assert.equal(created.status, 201);
      const createdBody = (await created.json()) as { job: { id: string }; phi: boolean };
      assert.equal(createdBody.job.id, "http-job-1");
      assert.equal(createdBody.phi, false);

      const listed = await fetch(`${base}/api/v1/migration/jobs`, {
        headers: { authorization: auth },
      });
      assert.equal(listed.status, 200);
      const listBody = (await listed.json()) as { count: number };
      assert.equal(listBody.count, 1);

      const got = await fetch(`${base}/api/v1/migration/jobs/http-job-1`, {
        headers: { authorization: auth },
      });
      assert.equal(got.status, 200);

      const transitioned = await fetch(`${base}/api/v1/migration/jobs/http-job-1/transition`, {
        method: "POST",
        headers: { authorization: auth, "content-type": "application/json" },
        body: JSON.stringify({ to: "AUTHORIZATION_PENDING" }),
      });
      assert.equal(transitioned.status, 200);
      const tBody = (await transitioned.json()) as { job: { stage: string } };
      assert.equal(tBody.job.stage, "AUTHORIZATION_PENDING");
    });
  });

  it("rejects unauthenticated job create", async () => {
    const handler = createHttpHandler({ store: createMemoryJobStore() });
    await withServer(handler, async (base) => {
      const res = await fetch(`${base}/api/v1/migration/jobs`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ projectId: "p", residencyCell: "test-lab" }),
      });
      assert.equal(res.status, 401);
    });
  });

  it("cutover and rollback rehearse endpoints stay non-live", async () => {
    const store = createMemoryJobStore();
    const handler = createHttpHandler({ store });
    await withServer(handler, async (base) => {
      const auth = mintFixtureAuthToken(writer);
      await fetch(`${base}/api/v1/migration/jobs`, {
        method: "POST",
        headers: { authorization: auth, "content-type": "application/json" },
        body: JSON.stringify({
          projectId: "proj-syn",
          residencyCell: "test-lab",
          id: "http-job-rehearse",
        }),
      });

      // F05: caller-asserted evidence and stage overrides are rejected, never trusted.
      const forged = await fetch(`${base}/api/v1/migration/jobs/http-job-rehearse/cutover/rehearse`, {
        method: "POST",
        headers: { authorization: auth, "content-type": "application/json" },
        body: JSON.stringify({
          stageOverride: "CUTOVER_APPROVAL",
          authorizationStatus: "VERIFIED",
          reconciliationStatus: "VERIFIED",
          providerAccepted: true,
          validationEvidencePresent: true,
          freezeWindowActive: true,
        }),
      });
      assert.equal(forged.status, 400);
      const forgedBody = (await forged.json()) as { error: string; rejectedFields: string[] };
      assert.equal(forgedBody.error, "CALLER_EVIDENCE_REJECTED");
      assert.equal(forgedBody.rejectedFields.length, 6);

      const cut = await fetch(`${base}/api/v1/migration/jobs/http-job-rehearse/cutover/rehearse`, {
        method: "POST",
        headers: { authorization: auth, "content-type": "application/json" },
        body: "{}",
      });
      assert.equal(cut.status, 200);
      const cutBody = (await cut.json()) as {
        liveCutover: boolean;
        stage: string;
        satisfiesRealCommit: boolean;
        checklist: { canGoLive: boolean };
      };
      assert.equal(cutBody.liveCutover, false);
      assert.equal(cutBody.stage, "REQUESTED");
      assert.equal(cutBody.satisfiesRealCommit, false);
      assert.equal(cutBody.checklist.canGoLive, false);

      const rb = await fetch(`${base}/api/v1/migration/jobs/http-job-rehearse/rollback/rehearse`, {
        method: "POST",
        headers: { authorization: auth, "content-type": "application/json" },
        body: JSON.stringify({
          rollbackRequested: true,
        }),
      });
      assert.equal(rb.status, 200);
      const rbBody = (await rb.json()) as { liveRollback: boolean; hardDeleteForbidden: boolean };
      assert.equal(rbBody.liveRollback, false);
      assert.equal(rbBody.hardDeleteForbidden, true);
    });
  });
});
