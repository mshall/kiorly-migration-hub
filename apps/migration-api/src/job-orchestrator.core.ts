/**
 * Durable job orchestration façade — pure; persistence injected.
 * Products never host this; Hub owns job advancement.
 * Synthetic-only stores in Wave 4 — no PHI.
 */
import {
  type MhStage,
  validateTransition,
  MIGRATION_HUB_FLAG,
  assertMhJobAccess,
  resolveMhJobTenantId,
  type MhJobAccessSubject,
} from "@kiorly/migration-core";

export type JobRecord = {
  id: string;
  projectId: string;
  stage: MhStage;
  residencyCell: string;
  executionPlanFp: string | null;
  version: number;
  /** Tenant bound for object-level access — synthetic refs only. */
  tenantId: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
};

export type JobStore = {
  get(id: string): Promise<JobRecord | null>;
  save(
    job: JobRecord,
    event?: { from: MhStage; to: MhStage; actorRef: string; evidence?: unknown },
  ): Promise<JobRecord>;
  list(filter?: { tenantId?: string | null; projectId?: string }): Promise<JobRecord[]>;
  create(job: JobRecord): Promise<JobRecord>;
};

export type OrchestratorDeps = {
  store: JobStore;
  flagEnabled: (key: string) => boolean;
  /** Prevent dual-orchestrator races with Clinic façade. */
  clinicFacadeOwnsJob: (jobId: string) => Promise<boolean>;
};

export type CreateJobInput = {
  projectId: string;
  residencyCell: string;
  actor: MhJobAccessSubject;
  requestedTenantId?: string | null;
  stage?: MhStage;
  id?: string;
};

function nowIso(): string {
  return new Date().toISOString();
}

function newId(): string {
  return `mhjob_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

/** In-memory JobStore for Hub API stub / unit fixtures (no Prisma required). */
export function createMemoryJobStore(seed: JobRecord[] = []): JobStore {
  const map = new Map<string, JobRecord>(seed.map((j) => [j.id, { ...j }]));
  return {
    async get(id) {
      return map.get(id) ?? null;
    },
    async save(job) {
      map.set(job.id, { ...job });
      return map.get(job.id)!;
    },
    async list(filter) {
      let rows = [...map.values()];
      if (filter && "tenantId" in filter) {
        const t = filter.tenantId ?? null;
        rows = rows.filter((j) => j.tenantId === t);
      }
      if (filter?.projectId) {
        rows = rows.filter((j) => j.projectId === filter.projectId);
      }
      return rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    },
    async create(job) {
      if (map.has(job.id)) throw new Error(`duplicate_job:${job.id}`);
      map.set(job.id, { ...job });
      return map.get(job.id)!;
    },
  };
}

export async function createJob(
  deps: OrchestratorDeps,
  input: CreateJobInput,
): Promise<{ ok: true; job: JobRecord } | { ok: false; code: string }> {
  if (!deps.flagEnabled(MIGRATION_HUB_FLAG)) {
    return { ok: false, code: "FLAG_OFF" };
  }
  const projectId = (input.projectId || "").trim();
  const residencyCell = (input.residencyCell || "").trim();
  if (!projectId || !residencyCell) {
    return { ok: false, code: "INVALID_INPUT" };
  }

  const tenant = resolveMhJobTenantId({
    isPlatformSuperAdmin: input.actor.isPlatformSuperAdmin,
    jwtTenantId: input.actor.tenantId,
    requestedTenantId: input.requestedTenantId,
  });
  if (tenant.rejectedOverride && !input.actor.isPlatformSuperAdmin) {
    return { ok: false, code: "TENANT_OVERRIDE_REJECTED" };
  }

  const ts = nowIso();
  const job: JobRecord = {
    id: (input.id || "").trim() || newId(),
    projectId,
    stage: input.stage ?? "REQUESTED",
    residencyCell,
    executionPlanFp: null,
    version: 1,
    tenantId: tenant.tenantId,
    createdBy: input.actor.userId,
    createdAt: ts,
    updatedAt: ts,
  };

  if (await deps.clinicFacadeOwnsJob(job.id)) {
    return { ok: false, code: "CLINIC_FACADE_OWNS_JOB" };
  }

  const saved = await deps.store.create(job);
  return { ok: true, job: saved };
}

export async function getJob(
  deps: OrchestratorDeps,
  input: { jobId: string; actor: MhJobAccessSubject },
): Promise<{ ok: true; job: JobRecord } | { ok: false; code: string }> {
  if (!deps.flagEnabled(MIGRATION_HUB_FLAG)) {
    return { ok: false, code: "FLAG_OFF" };
  }
  if (await deps.clinicFacadeOwnsJob(input.jobId)) {
    return { ok: false, code: "CLINIC_FACADE_OWNS_JOB" };
  }
  const job = await deps.store.get(input.jobId);
  if (!job) return { ok: false, code: "NOT_FOUND" };
  const access = assertMhJobAccess(input.actor, {
    id: job.id,
    tenantId: job.tenantId,
    createdBy: job.createdBy,
  });
  if (!access.ok) return { ok: false, code: access.reason };
  return { ok: true, job };
}

export async function listJobs(
  deps: OrchestratorDeps,
  input: { actor: MhJobAccessSubject; projectId?: string },
): Promise<{ ok: true; jobs: JobRecord[] } | { ok: false; code: string }> {
  if (!deps.flagEnabled(MIGRATION_HUB_FLAG)) {
    return { ok: false, code: "FLAG_OFF" };
  }

  let jobs: JobRecord[];
  if (input.actor.isPlatformSuperAdmin) {
    jobs = await deps.store.list(
      input.projectId ? { projectId: input.projectId } : undefined,
    );
  } else {
    const tenantId = (input.actor.tenantId || "").trim() || null;
    if (!tenantId) {
      // Unscoped non-platform: only jobs they created (filter after list of null-tenant).
      const all = await deps.store.list({ tenantId: null, projectId: input.projectId });
      jobs = all.filter((j) => j.createdBy === input.actor.userId);
    } else {
      jobs = await deps.store.list({ tenantId, projectId: input.projectId });
    }
  }

  // Never surface jobs still owned by Clinic façade.
  const visible: JobRecord[] = [];
  for (const job of jobs) {
    if (await deps.clinicFacadeOwnsJob(job.id)) continue;
    visible.push(job);
  }
  return { ok: true, jobs: visible };
}

export async function transitionJob(
  deps: OrchestratorDeps,
  input: { jobId: string; to: MhStage; actorRef: string; evidence?: unknown; actor?: MhJobAccessSubject },
): Promise<{ ok: true; job: JobRecord } | { ok: false; code: string }> {
  if (!deps.flagEnabled(MIGRATION_HUB_FLAG)) {
    return { ok: false, code: "FLAG_OFF" };
  }
  if (await deps.clinicFacadeOwnsJob(input.jobId)) {
    return { ok: false, code: "CLINIC_FACADE_OWNS_JOB" };
  }
  const job = await deps.store.get(input.jobId);
  if (!job) return { ok: false, code: "NOT_FOUND" };

  if (input.actor) {
    const access = assertMhJobAccess(input.actor, {
      id: job.id,
      tenantId: job.tenantId,
      createdBy: job.createdBy,
    });
    if (!access.ok) return { ok: false, code: access.reason };
  }

  const check = validateTransition(job.stage, input.to);
  if (!check.ok) return { ok: false, code: "ILLEGAL_TRANSITION" };
  const next: JobRecord = {
    ...job,
    stage: input.to,
    version: job.version + 1,
    updatedAt: nowIso(),
  };
  const saved = await deps.store.save(next, {
    from: job.stage,
    to: input.to,
    actorRef: input.actorRef,
    evidence: input.evidence,
  });
  return { ok: true, job: saved };
}
