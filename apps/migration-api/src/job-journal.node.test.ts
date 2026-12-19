import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { spawn } from "node:child_process";
import { appendFileSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  createDurableJobStore,
  createMemoryJobStore,
  JobStoreError,
  type JobRecord,
  type JobStore,
} from "./job-journal.core";
import { transitionJob } from "./job-orchestrator.core";

const worker = join(dirname(fileURLToPath(import.meta.url)), "../test-support/journal-worker.mjs");

function job(id: string, over: Partial<JobRecord> = {}): JobRecord {
  const ts = new Date().toISOString();
  return {
    id, projectId: "p", stage: "REQUESTED", residencyCell: "test-lab", executionPlanFp: null,
    version: 1, tenantId: "t", createdBy: "u", createdAt: ts, updatedAt: ts, ...over,
  };
}
const tmp = () => mkdtempSync(join(tmpdir(), "mh-journal-"));

function runChild(args: string[]): Promise<{ out: string; child: ReturnType<typeof spawn> }> {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ["--import", "tsx", worker, ...args], { stdio: ["ignore", "pipe", "inherit"] });
    let out = "";
    child.stdout!.on("data", (d) => {
      out += d;
      if (/CREATED|WON|LOST/.test(out)) resolve({ out, child });
    });
  });
}
const exited = (c: ReturnType<typeof spawn>) => new Promise<void>((r) => (c.exitCode !== null || c.signalCode ? r() : c.on("exit", () => r())));

for (const [name, make] of [
  ["memory", () => createMemoryJobStore()],
  ["durable", () => createDurableJobStore({ dir: tmp() })],
] as Array<[string, () => JobStore]>) {
  describe(`job journal rules (${name})`, () => {
    it("rejects a duplicate create and a stale expectedVersion (CAS)", async () => {
      const s = make();
      await s.create(job("a"));
      await assert.rejects(s.create(job("a")), (e: unknown) => (e as JobStoreError).code === "DUPLICATE_JOB");
      await s.save(job("a", { version: 2, stage: "AUTHORIZATION_PENDING" }), undefined, { expectedVersion: 1 });
      await assert.rejects(
        s.save(job("a", { version: 2, stage: "SOURCE_DISCOVERY" }), undefined, { expectedVersion: 1 }),
        (e: unknown) => (e as JobStoreError).code === "VERSION_CONFLICT",
      );
      assert.equal((await s.get("a"))!.stage, "AUTHORIZATION_PENDING");
    });

    it("fences: a stale lease token is rejected after a new owner takes over", async () => {
      const s = make();
      await s.create(job("f"));
      const l1 = await s.acquireLease("f", "worker-1", 1000, 10_000);
      assert.equal(l1.token, 1);
      await assert.rejects(s.acquireLease("f", "worker-2", 1000, 10_500), (e: unknown) => (e as JobStoreError).code === "LEASE_HELD");
      // write without a fence while a lease is active is refused
      await assert.rejects(
        s.save(job("f", { version: 2, stage: "AUTHORIZATION_PENDING" }), undefined, { expectedVersion: 1, nowMs: 10_500 }),
        (e: unknown) => (e as JobStoreError).code === "LEASE_HELD",
      );
      // lease expires; worker-2 takes over with a higher token
      const l2 = await s.acquireLease("f", "worker-2", 1000, 12_000);
      assert.equal(l2.token, 2);
      // the zombie worker-1 (token 1) must not write
      await assert.rejects(
        s.save(job("f", { version: 2, stage: "AUTHORIZATION_PENDING" }), undefined,
          { expectedVersion: 1, fence: { ownerId: "worker-1", token: 1 }, nowMs: 12_100 }),
        (e: unknown) => (e as JobStoreError).code === "FENCE_REJECTED",
      );
      const ok = await s.save(job("f", { version: 2, stage: "AUTHORIZATION_PENDING" }), undefined,
        { expectedVersion: 1, fence: { ownerId: "worker-2", token: 2 }, nowMs: 12_100 });
      assert.equal(ok.version, 2);
    });

    it("idempotency key replays the first result and writes one outbox row", async () => {
      const s = make();
      await s.create(job("i"));
      const ev = { from: "REQUESTED", to: "AUTHORIZATION_PENDING", actorRef: "u" } as const;
      const next = job("i", { version: 2, stage: "AUTHORIZATION_PENDING" });
      await s.save(next, ev, { expectedVersion: 1, idempotencyKey: "k1" });
      const again = await s.save(next, ev, { expectedVersion: 1, idempotencyKey: "k1" });
      assert.equal(again.version, 2);
      assert.equal((await s.listOutbox()).length, 1);
      await s.ackOutbox(1);
      assert.equal((await s.listOutbox("PENDING")).length, 0);
    });
  });
}

describe("durable journal survives process loss (F01)", () => {
  it("reopening the directory restores jobs, leases and outbox", async () => {
    const dir = tmp();
    const a = createDurableJobStore({ dir });
    await a.create(job("r1"));
    await a.acquireLease("r1", "w1", 60_000, Date.now());
    await a.save(job("r1", { version: 2, stage: "AUTHORIZATION_PENDING" }),
      { from: "REQUESTED", to: "AUTHORIZATION_PENDING", actorRef: "u" }, { expectedVersion: 1, fence: { ownerId: "w1", token: 1 } });
    const b = createDurableJobStore({ dir }); // a brand-new store object = restarted process
    assert.equal((await b.get("r1"))!.stage, "AUTHORIZATION_PENDING");
    assert.equal((await b.getLease("r1"))!.token, 1);
    assert.equal((await b.listOutbox("PENDING")).length, 1);
  });

  it("a torn final line is ignored and the next write overwrites it", async () => {
    const dir = tmp();
    const a = createDurableJobStore({ dir });
    await a.create(job("t1"));
    appendFileSync(a.journalPath, 'deadbeefdeadbeef {"t":"create","job":{"id":"half'); // crash mid-write
    const b = createDurableJobStore({ dir });
    assert.equal((await b.list()).length, 1);
    await b.create(job("t2"));
    const c = createDurableJobStore({ dir });
    assert.deepEqual((await c.list()).map((j) => j.id).sort(), ["t1", "t2"]);
    assert.equal(readFileSync(a.journalPath, "utf8").includes("half"), false);
  });

  it("kill -9 of a real process after commit loses nothing", async () => {
    const dir = tmp();
    const { out, child } = await runChild(["create-then-hang", dir, "k9"]);
    assert.match(out, /CREATED/);
    child.kill("SIGKILL");
    await exited(child);
    const after = createDurableJobStore({ dir });
    assert.equal((await after.get("k9"))!.id, "k9");
  });

  it("two OS processes racing the same version: exactly one wins", async () => {
    const dir = tmp();
    await createDurableJobStore({ dir }).create(job("race"));
    const runs = await Promise.all([
      runChild(["race-save", dir, "race", "AUTHORIZATION_PENDING"]),
      runChild(["race-save", dir, "race", "AUTHORIZATION_PENDING"]),
      runChild(["race-save", dir, "race", "AUTHORIZATION_PENDING"]),
    ]);
    const outs = runs.map((r) => r.out.trim());
    assert.equal(outs.filter((o) => o === "WON").length, 1, outs.join(","));
    assert.equal((await createDurableJobStore({ dir }).get("race"))!.version, 2);
  });
});

describe("orchestrator uses CAS, fence and idempotency", () => {
  it("transition with a stale expectedVersion or zombie fence is refused", async () => {
    const store = createMemoryJobStore([job("o1")]);
    const deps = { store, flagEnabled: () => true, clinicFacadeOwnsJob: async () => false };
    const stale = await transitionJob(deps, { jobId: "o1", to: "AUTHORIZATION_PENDING", actorRef: "u", expectedVersion: 7 });
    assert.deepEqual(stale, { ok: false, code: "VERSION_CONFLICT" });
    const lease = await store.acquireLease("o1", "w1", 60_000);
    const noFence = await transitionJob(deps, { jobId: "o1", to: "AUTHORIZATION_PENDING", actorRef: "u" });
    assert.deepEqual(noFence, { ok: false, code: "LEASE_HELD" });
    const zombie = await transitionJob(deps, { jobId: "o1", to: "AUTHORIZATION_PENDING", actorRef: "u", fence: { ownerId: "w1", token: lease.token + 5 } });
    assert.deepEqual(zombie, { ok: false, code: "FENCE_REJECTED" });
    const good = await transitionJob(deps, { jobId: "o1", to: "AUTHORIZATION_PENDING", actorRef: "u", fence: { ownerId: "w1", token: lease.token }, idempotencyKey: "x" });
    assert.equal(good.ok, true);
    const retry = await transitionJob(deps, { jobId: "o1", to: "AUTHORIZATION_PENDING", actorRef: "u", fence: { ownerId: "w1", token: lease.token }, idempotencyKey: "x" });
    assert.equal(retry.ok && retry.job.version, 2);
    assert.equal((await store.listOutbox()).length, 1);
  });
});
