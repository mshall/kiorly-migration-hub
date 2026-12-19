/**
 * F01 + F02 + F05 + F06: the REAL served process (apps/migration-api/src/main.ts) driven only over
 * HTTP, killed with SIGKILL mid-journey and restarted on the same journal. No store.save shortcuts.
 * Synthetic data, loopback only, no AI. Label: FIXTURE_TESTED (file journal; not Postgres).
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { mintFixtureAuthToken } from "@kiorly/migration-security-policy";

const main = join(dirname(fileURLToPath(import.meta.url)), "../../apps/migration-api/src/main.ts");
const principal = (subject: string) => ({
  subject,
  tenantRef: "tenant-syn-a",
  scopes: ["mh.jobs.read", "mh.jobs.write", "mh.jobs.transition", "mh.cutover.rehearse", "mh.rollback.rehearse"],
  isPlatformSuperAdmin: false,
});

const freePort = () =>
  new Promise<number>((resolve) => {
    const s = createServer().listen(0, "127.0.0.1", () => {
      const p = (s.address() as { port: number }).port;
      s.close(() => resolve(p));
    });
  });

async function boot(dir: string, extra: Record<string, string> = {}) {
  const port = await freePort();
  const child = spawn(process.execPath, ["--import", "tsx", main], {
    env: { ...process.env, MH_API_PORT: String(port), MH_JOURNAL_DIR: dir, ...extra },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let err = "";
  child.stderr!.on("data", (d) => (err += d));
  const base = `http://127.0.0.1:${port}/api/v1/migration`;
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(`${base}/ready`)).ok) return { child, base, port };
    } catch { /* not listening yet */ }
    if (child.exitCode !== null) throw new Error(`server exited: ${err}`);
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`server did not start: ${err}`);
}
const kill = (c: ChildProcess) =>
  new Promise<void>((r) => {
    if (c.exitCode !== null || c.signalCode) return r();
    c.on("exit", () => r());
    c.kill("SIGKILL");
  });

const PATH = [
  "AUTHORIZATION_PENDING", "SOURCE_DISCOVERY", "COMPATIBILITY_ASSESSMENT", "SCOPE_DEFINED",
  "EXTRACTION_PLANNING", "CUSTOMER_APPROVED", "SOURCE_EXTRACTION", "SECURE_STAGING", "DATA_PROFILING",
  "SCHEMA_MAPPING", "TRANSFORMATION", "QUALITY_VALIDATION", "DRY_RUN", "RECONCILIATION",
  "PROVIDER_REVIEW", "CUTOVER_PLANNING", "INITIAL_IMPORT", "FINAL_RECONCILIATION", "CUTOVER_APPROVAL",
];

describe("served Hub process: durable journey over HTTP", () => {
  it("fails closed without a journal in TEST/production mode", async () => {
    const port = await freePort();
    const child = spawn(process.execPath, ["--import", "tsx", main], {
      env: { ...process.env, MH_API_PORT: String(port), MH_ENV: "test-aws", MH_JOURNAL_DIR: "" },
      stdio: ["ignore", "ignore", "pipe"],
    });
    let err = "";
    child.stderr!.on("data", (d) => (err += d));
    const code = await new Promise<number | null>((r) => child.on("exit", r));
    assert.notEqual(code, 0);
    assert.match(err, /MH_JOURNAL_DIR is required/);
  });

  it("survives SIGKILL mid-journey, fences a zombie worker, and derives rehearsal evidence server-side", async () => {
    const dir = mkdtempSync(join(tmpdir(), "mh-e2e-"));
    const auth = mintFixtureAuthToken(principal("u-worker-1"));
    const auth2 = mintFixtureAuthToken(principal("u-worker-2"));
    const h = (a: string) => ({ authorization: a, "content-type": "application/json" });

    let srv = await boot(dir);
    assert.equal(((await (await fetch(`${srv.base}/ready`)).json()) as { jobStore: string }).jobStore, "durable_journal");
    const created = await fetch(`${srv.base}/jobs`, {
      method: "POST", headers: h(auth),
      body: JSON.stringify({ projectId: "proj-syn", residencyCell: "test-lab", id: "e2e-1" }),
    });
    assert.equal(created.status, 201);

    // Worker 1 takes the lease and advances part of the journey.
    const l1 = ((await (await fetch(`${srv.base}/jobs/e2e-1/lease`, { method: "POST", headers: h(auth), body: "{}" })).json()) as { lease: { token: number } }).lease;
    let version = 1;
    const step = async (a: string, to: string, token: number, extra: object = {}) => {
      const r = await fetch(`${srv.base}/jobs/e2e-1/transition`, {
        method: "POST", headers: h(a),
        body: JSON.stringify({ to, expectedVersion: version, leaseToken: token, ...extra }),
      });
      if (r.status === 200) version += 1;
      return r;
    };
    for (const to of PATH.slice(0, 6)) assert.equal((await step(auth, to, l1.token)).status, 200, to);

    // Process loss (kill -9). Nothing is saved on shutdown; the journal is the only state.
    await kill(srv.child);
    srv = await boot(dir);
    const got = (await (await fetch(`${srv.base}/jobs/e2e-1`, { headers: h(auth) })).json()) as { job: { stage: string; version: number } };
    assert.equal(got.job.stage, "CUSTOMER_APPROVED");
    assert.equal(got.job.version, version);

    // Lease survived the restart: a second worker is refused (409), a no-token write is refused (409).
    const lease2 = await fetch(`${srv.base}/jobs/e2e-1/lease`, { method: "POST", headers: h(auth2), body: "{}" });
    assert.equal(lease2.status, 409);
    assert.equal(((await lease2.json()) as { error: string }).error, "LEASE_HELD");
    const noToken = await fetch(`${srv.base}/jobs/e2e-1/transition`, {
      method: "POST", headers: h(auth2), body: JSON.stringify({ to: "SOURCE_EXTRACTION" }),
    });
    assert.equal(noToken.status, 409);

    // Worker 1 releases; worker 2 acquires a higher token; worker 1's old token is a zombie.
    await fetch(`${srv.base}/jobs/e2e-1/lease/release`, { method: "POST", headers: h(auth), body: JSON.stringify({ leaseToken: l1.token }) });
    const l2 = ((await (await fetch(`${srv.base}/jobs/e2e-1/lease`, { method: "POST", headers: h(auth2), body: "{}" })).json()) as { lease: { token: number } }).lease;
    assert.ok(l2.token > l1.token);
    const zombie = await step(auth, "SOURCE_EXTRACTION", l1.token);
    assert.equal(zombie.status, 409);

    // Idempotent retry after a "lost ack": same key twice yields one stage change.
    const a1 = await step(auth2, "SOURCE_EXTRACTION", l2.token, { idempotencyKey: "k-1" });
    assert.equal(a1.status, 200);
    const replay = await fetch(`${srv.base}/jobs/e2e-1/transition`, {
      method: "POST", headers: h(auth2),
      body: JSON.stringify({ to: "SOURCE_EXTRACTION", leaseToken: l2.token, idempotencyKey: "k-1" }),
    });
    assert.equal(replay.status, 200);
    assert.equal(((await replay.json()) as { job: { version: number } }).job.version, version);

    for (const to of PATH.slice(7)) assert.equal((await step(auth2, to, l2.token)).status, 200, to);

    // F05: forged evidence is rejected; the honest rehearsal is derived from recorded history.
    const forged = await fetch(`${srv.base}/jobs/e2e-1/cutover/rehearse`, {
      method: "POST", headers: h(auth2), body: JSON.stringify({ freezeWindowActive: true, reconciliationStatus: "VERIFIED" }),
    });
    assert.equal(forged.status, 400);
    const reh = (await (await fetch(`${srv.base}/jobs/e2e-1/cutover/rehearse`, { method: "POST", headers: h(auth2), body: "{}" })).json()) as {
      stage: string; liveCutover: boolean; satisfiesRealCommit: boolean; derived: Record<string, unknown>;
      checklist: { canGoLive: boolean; blockers: string[] };
    };
    assert.equal(reh.stage, "CUTOVER_APPROVAL");
    assert.equal(reh.derived.reconciliationStatus, "VERIFIED");
    assert.equal(reh.derived.authorizationStatus, "VERIFIED");
    assert.equal(reh.checklist.canGoLive, false); // no recorded freeze window: unknown never becomes true
    assert.ok(reh.checklist.blockers.includes("freeze_window_required"));
    assert.equal(reh.liveCutover, false);
    assert.equal(reh.satisfiesRealCommit, false);
    await kill(srv.child);
  });
});
