/**
 * Hub-owned job journal: one deterministic state machine, two backends.
 *  - memory (unit fixtures)
 *  - durable append-only file journal (restart-safe, cross-process CAS)
 *
 * Provides what F01/F02 need: durable state, compare-and-set on `version`, lease tokens with
 * monotonic fencing, idempotency keys and a transactional outbox. Synthetic data only.
 * Evidence label for this module: FIXTURE_TESTED (not a Postgres store; see HUB handover).
 */
import { createHash } from "node:crypto";
import {
  closeSync,
  existsSync,
  fsyncSync,
  mkdirSync,
  openSync,
  readSync,
  statSync,
  unlinkSync,
  writeSync,
} from "node:fs";
import { join } from "node:path";
import type { MhStage } from "@kiorly/migration-core";

export type JobRecord = {
  id: string;
  projectId: string;
  stage: MhStage;
  residencyCell: string;
  executionPlanFp: string | null;
  version: number;
  tenantId: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
};

export type StageEvent = { from: MhStage; to: MhStage; actorRef: string; evidence?: unknown };
export type Lease = { jobId: string; ownerId: string; token: number; expiresAtMs: number };
export type Fence = { ownerId: string; token: number };
export type SaveOptions = {
  /** Compare-and-set: stored version must equal this. */
  expectedVersion?: number;
  /** Required when the job has an unexpired lease. */
  fence?: Fence;
  /** Same key replays the original result without a second write. */
  idempotencyKey?: string;
  /** Wall clock (ms) used for lease expiry; recorded for deterministic replay. */
  nowMs?: number;
};
export type OutboxEntry = {
  seq: number;
  jobId: string;
  kind: "STAGE_CHANGED";
  payload: { from: MhStage; to: MhStage; version: number; actorRef: string };
  status: "PENDING" | "ACKED";
};

export type StoreErrorCode =
  | "DUPLICATE_JOB"
  | "NOT_FOUND"
  | "VERSION_CONFLICT"
  | "LEASE_HELD"
  | "FENCE_REJECTED"
  | "LEASE_NOT_HELD";

export class JobStoreError extends Error {
  constructor(public readonly code: StoreErrorCode, detail = "") {
    super(detail ? `${code}:${detail}` : code);
    this.name = "JobStoreError";
  }
}

export type JobStore = {
  get(id: string): Promise<JobRecord | null>;
  save(job: JobRecord, event?: StageEvent, opts?: SaveOptions): Promise<JobRecord>;
  list(filter?: { tenantId?: string | null; projectId?: string }): Promise<JobRecord[]>;
  create(job: JobRecord): Promise<JobRecord>;
  /** Result of an earlier save with the same idempotency key, if any. */
  getIdempotent(jobId: string, key: string): Promise<JobRecord | null>;
  acquireLease(jobId: string, ownerId: string, ttlMs: number, nowMs?: number): Promise<Lease>;
  releaseLease(jobId: string, fence: Fence): Promise<void>;
  getLease(jobId: string, nowMs?: number): Promise<Lease | null>;
  listOutbox(status?: "PENDING" | "ACKED"): Promise<OutboxEntry[]>;
  ackOutbox(seq: number): Promise<void>;
};

type Op =
  | { t: "create"; job: JobRecord }
  | {
      t: "save";
      job: JobRecord;
      event?: StageEvent;
      expectedVersion?: number;
      fence?: Fence;
      idem?: string;
      nowMs: number;
    }
  | { t: "lease"; jobId: string; ownerId: string; token: number; expiresAtMs: number }
  | { t: "release"; jobId: string; ownerId: string; token: number }
  | { t: "ack"; seq: number };

type State = {
  jobs: Map<string, JobRecord>;
  leases: Map<string, Lease>;
  lastToken: Map<string, number>;
  idem: Map<string, JobRecord>;
  outbox: OutboxEntry[];
};

function emptyState(): State {
  return { jobs: new Map(), leases: new Map(), lastToken: new Map(), idem: new Map(), outbox: [] };
}

function activeLease(s: State, jobId: string, nowMs: number): Lease | null {
  const l = s.leases.get(jobId);
  return l && l.expiresAtMs > nowMs ? l : null;
}

/** Validate an op against current state. Returns a result or throws; never mutates. */
function check(s: State, op: Op): JobRecord | null {
  switch (op.t) {
    case "create":
      if (s.jobs.has(op.job.id)) throw new JobStoreError("DUPLICATE_JOB", op.job.id);
      return null;
    case "save": {
      if (op.idem && s.idem.has(`${op.job.id}:${op.idem}`)) return s.idem.get(`${op.job.id}:${op.idem}`)!;
      const cur = s.jobs.get(op.job.id);
      if (!cur) throw new JobStoreError("NOT_FOUND", op.job.id);
      if (op.expectedVersion !== undefined && cur.version !== op.expectedVersion) {
        throw new JobStoreError("VERSION_CONFLICT", `${cur.version}!=${op.expectedVersion}`);
      }
      const lease = activeLease(s, op.job.id, op.nowMs);
      if (lease) {
        if (!op.fence) throw new JobStoreError("LEASE_HELD", lease.ownerId);
        if (op.fence.ownerId !== lease.ownerId || op.fence.token !== lease.token) {
          throw new JobStoreError("FENCE_REJECTED", `token ${op.fence.token} != ${lease.token}`);
        }
      } else if (op.fence) {
        // A fence for an expired or released lease is always stale.
        throw new JobStoreError("FENCE_REJECTED", "no_active_lease");
      }
      return null;
    }
    default:
      return null;
  }
}

function apply(s: State, op: Op): void {
  switch (op.t) {
    case "create":
      s.jobs.set(op.job.id, { ...op.job });
      return;
    case "save": {
      const saved = { ...op.job };
      s.jobs.set(saved.id, saved);
      if (op.idem) s.idem.set(`${saved.id}:${op.idem}`, saved);
      if (op.event) {
        s.outbox.push({
          seq: s.outbox.length + 1,
          jobId: saved.id,
          kind: "STAGE_CHANGED",
          payload: {
            from: op.event.from,
            to: op.event.to,
            version: saved.version,
            actorRef: op.event.actorRef,
          },
          status: "PENDING",
        });
      }
      return;
    }
    case "lease":
      s.leases.set(op.jobId, {
        jobId: op.jobId,
        ownerId: op.ownerId,
        token: op.token,
        expiresAtMs: op.expiresAtMs,
      });
      s.lastToken.set(op.jobId, op.token);
      return;
    case "release": {
      const l = s.leases.get(op.jobId);
      if (l && l.token === op.token && l.ownerId === op.ownerId) s.leases.delete(op.jobId);
      return;
    }
    case "ack": {
      const e = s.outbox.find((x) => x.seq === op.seq);
      if (e) e.status = "ACKED";
      return;
    }
  }
}

/** Read-side helpers shared by both backends. */
function view(getState: () => Promise<State>, mutate: (build: (s: State) => Op | { op: Op; result: unknown }) => Promise<unknown>): JobStore {
  return {
    async get(id) {
      const j = (await getState()).jobs.get(id);
      return j ? { ...j } : null;
    },
    async list(filter) {
      let rows = [...(await getState()).jobs.values()];
      if (filter && "tenantId" in filter) {
        const t = filter.tenantId ?? null;
        rows = rows.filter((j) => j.tenantId === t);
      }
      if (filter?.projectId) rows = rows.filter((j) => j.projectId === filter.projectId);
      return rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
    },
    async create(job) {
      await mutate(() => ({ op: { t: "create", job }, result: null }));
      return { ...job };
    },
    async save(job, event, opts = {}) {
      const out = await mutate(() => ({
        op: {
          t: "save",
          job,
          event,
          expectedVersion: opts.expectedVersion,
          fence: opts.fence,
          idem: opts.idempotencyKey,
          nowMs: opts.nowMs ?? Date.now(),
        },
        result: null,
      }));
      return (out as JobRecord | null) ?? { ...job };
    },
    async getIdempotent(jobId, key) {
      const j = (await getState()).idem.get(`${jobId}:${key}`);
      return j ? { ...j } : null;
    },
    async acquireLease(jobId, ownerId, ttlMs, nowMs = Date.now()) {
      const out = await mutate((s) => {
        if (!s.jobs.has(jobId)) throw new JobStoreError("NOT_FOUND", jobId);
        const cur = activeLease(s, jobId, nowMs);
        if (cur && cur.ownerId !== ownerId) throw new JobStoreError("LEASE_HELD", cur.ownerId);
        const token = (s.lastToken.get(jobId) ?? 0) + 1;
        const lease: Lease = { jobId, ownerId, token, expiresAtMs: nowMs + ttlMs };
        return { op: { t: "lease", ...lease }, result: lease };
      });
      return out as Lease;
    },
    async releaseLease(jobId, fence) {
      await mutate((s) => {
        const l = s.leases.get(jobId);
        if (!l || l.ownerId !== fence.ownerId || l.token !== fence.token) {
          throw new JobStoreError("LEASE_NOT_HELD", jobId);
        }
        return { op: { t: "release", jobId, ownerId: fence.ownerId, token: fence.token }, result: null };
      });
    },
    async getLease(jobId, nowMs = Date.now()) {
      const l = activeLease(await getState(), jobId, nowMs);
      return l ? { ...l } : null;
    },
    async listOutbox(status) {
      const rows = (await getState()).outbox;
      return rows.filter((r) => !status || r.status === status).map((r) => ({ ...r }));
    },
    async ackOutbox(seq) {
      await mutate((s) => {
        if (!s.outbox.some((e) => e.seq === seq)) throw new JobStoreError("NOT_FOUND", `outbox:${seq}`);
        return { op: { t: "ack", seq }, result: null };
      });
    },
  };
}

function normalize(b: Op | { op: Op; result: unknown }): { op: Op; result: unknown } {
  return "op" in b && "result" in b ? (b as { op: Op; result: unknown }) : { op: b as Op, result: null };
}

/** In-memory backend (synchronous critical section per call; same rules as durable). */
export function createMemoryJobStore(seed: JobRecord[] = []): JobStore {
  const s = emptyState();
  for (const j of seed) s.jobs.set(j.id, { ...j });
  return view(
    async () => s,
    async (build) => {
      const { op, result } = normalize(build(s));
      const replay = check(s, op);
      if (replay) return replay;
      apply(s, op);
      return result;
    },
  );
}

// ---------- durable backend ----------

function lineFor(op: Op): string {
  const body = JSON.stringify(op);
  const crc = createHash("sha256").update(body).digest("hex").slice(0, 16);
  return `${crc} ${body}\n`;
}

function parseLine(line: string): Op | null {
  const i = line.indexOf(" ");
  if (i !== 16) return null;
  const body = line.slice(i + 1);
  const crc = createHash("sha256").update(body).digest("hex").slice(0, 16);
  if (crc !== line.slice(0, 16)) return null;
  try {
    return JSON.parse(body) as Op;
  } catch {
    return null;
  }
}

function sleepSync(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

export type DurableOptions = {
  dir: string;
  lockTimeoutMs?: number;
  /** Lock files older than this are treated as left by a killed process. */
  staleLockMs?: number;
};

/**
 * Append-only journal on disk. Every mutation: take an O_EXCL lock, replay any lines written by
 * other processes, validate (CAS / fence / idempotency), append one checksummed line, fsync,
 * release. A torn trailing line (crash mid-write) is ignored on replay and overwritten.
 */
export function createDurableJobStore(opts: DurableOptions): JobStore & { journalPath: string; close(): void } {
  mkdirSync(opts.dir, { recursive: true });
  const journalPath = join(opts.dir, "jobs.journal");
  const lockPath = join(opts.dir, "jobs.lock");
  const lockTimeout = opts.lockTimeoutMs ?? 10_000;
  const staleLock = opts.staleLockMs ?? 15_000;
  const state = emptyState();
  let offset = 0;

  function withLock<T>(fn: () => T): T {
    const start = Date.now();
    for (;;) {
      try {
        const fd = openSync(lockPath, "wx");
        closeSync(fd);
        break;
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
        try {
          if (Date.now() - statSync(lockPath).mtimeMs > staleLock) unlinkSync(lockPath);
        } catch {
          /* raced with another releaser */
        }
        if (Date.now() - start > lockTimeout) throw new Error("journal_lock_timeout");
        sleepSync(2);
      }
    }
    try {
      return fn();
    } finally {
      try {
        unlinkSync(lockPath);
      } catch {
        /* already gone */
      }
    }
  }

  /** Replay lines after `offset`. Must hold the lock for writes; reads tolerate torn tails. */
  function refresh(): void {
    if (!existsSync(journalPath)) return;
    const fd = openSync(journalPath, "r");
    try {
      const size = statSync(journalPath).size;
      if (size <= offset) return;
      const buf = Buffer.alloc(size - offset);
      readSync(fd, buf, 0, buf.length, offset);
      const text = buf.toString("utf8");
      let consumed = 0;
      for (;;) {
        const nl = text.indexOf("\n", consumed);
        if (nl < 0) break;
        const op = parseLine(text.slice(consumed, nl));
        if (!op) break; // corrupt or torn: stop; the next writer truncates from here
        apply(state, op);
        consumed = nl + 1;
      }
      offset += Buffer.byteLength(text.slice(0, consumed), "utf8");
    } finally {
      closeSync(fd);
    }
  }

  function append(op: Op): void {
    // Position at the verified offset so a torn tail is overwritten, never skipped.
    closeSync(openSync(journalPath, "a")); // create if missing
    const wfd = openSync(journalPath, "r+");
    try {
      const data = Buffer.from(lineFor(op), "utf8");
      writeSync(wfd, data, 0, data.length, offset);
      fsyncSync(wfd);
      offset += data.length;
    } finally {
      closeSync(wfd);
    }
  }

  const base = view(
    async () => {
      refresh();
      return state;
    },
    async (build) =>
      withLock(() => {
        refresh();
        const { op, result } = normalize(build(state));
        const replay = check(state, op);
        if (replay) return replay;
        append(op);
        apply(state, op);
        return result;
      }),
  );
  return Object.assign(base, { journalPath, close() {} });
}
