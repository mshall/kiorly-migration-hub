import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { InMemoryBrowserSessionStore } from "./session.core";
import { MockBrowserExecutor } from "./mock-executor.core";

describe("Cloud Browser RPA session store", () => {
  it("createSession / pause / resume / terminate lifecycle", () => {
    const store = new InMemoryBrowserSessionStore();
    const t0 = new Date("2026-12-15T00:00:00.000Z");
    const created = store.createSession({
      jobId: "job-1",
      tenantRef: "tenant-synth",
      residencyCell: "eu-central-1",
      approvedOrigins: ["https://legacy.example"],
      now: t0,
      ttlMs: 60_000,
    });
    assert.equal(created.ok, true);
    if (!created.ok) return;
    assert.equal(created.value.status, "ACTIVE");
    assert.equal(created.value.jobId, "job-1");
    assert.equal(created.value.residencyCell, "eu-central-1");

    const paused = store.pause(created.value.sessionId, new Date(t0.getTime() + 1000));
    assert.equal(paused.ok, true);
    if (!paused.ok) return;
    assert.equal(paused.value.status, "PAUSED");

    const resumed = store.resume(created.value.sessionId, new Date(t0.getTime() + 2000));
    assert.equal(resumed.ok, true);
    if (!resumed.ok) return;
    assert.equal(resumed.value.status, "ACTIVE");

    const terminated = store.terminate(created.value.sessionId, new Date(t0.getTime() + 3000));
    assert.equal(terminated.ok, true);
    if (!terminated.ok) return;
    assert.equal(terminated.value.status, "TERMINATED");
  });

  it("idleTimeout expires idle ACTIVE sessions", () => {
    const store = new InMemoryBrowserSessionStore({ idleTimeoutMs: 1000 });
    const t0 = new Date("2026-12-15T00:00:00.000Z");
    const created = store.createSession({
      jobId: "job-idle",
      tenantRef: "t",
      residencyCell: "me-central-1",
      approvedOrigins: ["https://legacy.example"],
      now: t0,
      ttlMs: 60 * 60 * 1000,
    });
    assert.equal(created.ok, true);
    if (!created.ok) return;
    const expired = store.idleTimeout(new Date(t0.getTime() + 2000));
    assert.deepEqual(expired, [created.value.sessionId]);
    assert.equal(store.getSession(created.value.sessionId)?.status, "EXPIRED");
  });

  it("blocks SSRF metadata/localhost and records policy denial", async () => {
    const mock = new MockBrowserExecutor();
    const store = new InMemoryBrowserSessionStore({ executor: mock });
    const created = store.createSession({
      jobId: "job-ssrf",
      tenantRef: "t",
      residencyCell: "eu-central-1",
      approvedOrigins: ["https://legacy.example"],
    });
    assert.equal(created.ok, true);
    if (!created.ok) return;

    const meta = await store.proposeAction(created.value.sessionId, {
      type: "NAVIGATE",
      url: "http://169.254.169.254/latest/meta-data/",
    });
    assert.equal(meta.ok, false);
    if (meta.ok) return;
    assert.equal(meta.code, "FORBIDDEN_EGRESS");
    assert.equal(mock.intents.length, 0);

    const local = await store.proposeAction(created.value.sessionId, {
      type: "NAVIGATE",
      url: "http://localhost:8080/admin",
    });
    assert.equal(local.ok, false);
    if (local.ok) return;
    assert.equal(local.code, "FORBIDDEN_EGRESS");
  });

  it("allows approved extract via mock executor without launching Playwright", async () => {
    const mock = new MockBrowserExecutor();
    const store = new InMemoryBrowserSessionStore({ executor: mock });
    const created = store.createSession({
      jobId: "job-ok",
      tenantRef: "t",
      residencyCell: "eu-central-1",
      approvedOrigins: ["https://legacy.example"],
    });
    assert.equal(created.ok, true);
    if (!created.ok) return;

    const nav = await store.proposeAction(created.value.sessionId, {
      type: "NAVIGATE",
      url: "https://legacy.example/patients",
    });
    assert.equal(nav.ok, true);

    const extract = await store.proposeAction(created.value.sessionId, {
      type: "EXTRACT_TABLE",
      selector: "table.patients",
    });
    assert.equal(extract.ok, true);
    assert.equal(mock.intents.length, 2);
    assert.equal(mock.intents[1]?.action.type, "EXTRACT_TABLE");

    const destructive = await store.proposeAction(created.value.sessionId, {
      type: "DESTRUCTIVE",
      name: "delete_all",
    });
    assert.equal(destructive.ok, false);
    if (destructive.ok) return;
    assert.equal(destructive.code, "POLICY_DENIED");
    assert.equal(mock.intents.length, 2);
  });

  it("rejects actions while paused", async () => {
    const store = new InMemoryBrowserSessionStore();
    const created = store.createSession({
      jobId: "job-pause",
      tenantRef: "t",
      residencyCell: "eu-central-1",
      approvedOrigins: ["https://legacy.example"],
    });
    assert.equal(created.ok, true);
    if (!created.ok) return;
    store.pause(created.value.sessionId);
    const r = await store.proposeAction(created.value.sessionId, {
      type: "CLICK",
      selector: "#x",
    });
    assert.equal(r.ok, false);
    if (r.ok) return;
    assert.equal(r.code, "INVALID_STATE");
  });
});
