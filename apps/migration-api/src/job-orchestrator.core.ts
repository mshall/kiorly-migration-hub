/**
 * Durable job orchestration façade — pure; persistence injected.
 * Products never host this; Hub owns job advancement.
 */
import {
  type MhStage,
  validateTransition,
  MIGRATION_HUB_FLAG,
} from "@kiorly/migration-core";

export type JobRecord = {
  id: string;
  projectId: string;
  stage: MhStage;
  residencyCell: string;
  executionPlanFp: string | null;
  version: number;
};

export type JobStore = {
  get(id: string): Promise<JobRecord | null>;
  save(job: JobRecord, event: { from: MhStage; to: MhStage; actorRef: string; evidence?: unknown }): Promise<JobRecord>;
};

export type OrchestratorDeps = {
  store: JobStore;
  flagEnabled: (key: string) => boolean;
  /** Prevent dual-orchestrator races with Clinic façade. */
  clinicFacadeOwnsJob: (jobId: string) => Promise<boolean>;
};

export async function transitionJob(
  deps: OrchestratorDeps,
  input: { jobId: string; to: MhStage; actorRef: string; evidence?: unknown },
): Promise<{ ok: true; job: JobRecord } | { ok: false; code: string }> {
  if (!deps.flagEnabled(MIGRATION_HUB_FLAG)) {
    return { ok: false, code: "FLAG_OFF" };
  }
  if (await deps.clinicFacadeOwnsJob(input.jobId)) {
    return { ok: false, code: "CLINIC_FACADE_OWNS_JOB" };
  }
  const job = await deps.store.get(input.jobId);
  if (!job) return { ok: false, code: "NOT_FOUND" };
  const check = validateTransition(job.stage, input.to);
  if (!check.ok) return { ok: false, code: "ILLEGAL_TRANSITION" };
  const next: JobRecord = {
    ...job,
    stage: input.to,
    version: job.version + 1,
  };
  const saved = await deps.store.save(next, {
    from: job.stage,
    to: input.to,
    actorRef: input.actorRef,
    evidence: input.evidence,
  });
  return { ok: true, job: saved };
}
