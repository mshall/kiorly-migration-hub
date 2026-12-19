/**
 * Hub-owned cutover / rollback rehearsal surface.
 * Wraps product-agnostic cores; never executes live cutover or touches PHI.
 */
import {
  evaluateCutoverChecklist,
  buildRollbackPlan,
  assertNoHardDeleteInventory,
  type CutoverChecklistInput,
  type CutoverChecklistResult,
  type RollbackPlanInput,
  type RollbackPlanResult,
  type MhStage,
} from "@kiorly/migration-core";
import type { JobRecord, JobStore } from "./job-orchestrator.core";

export type CutoverRehearsalInput = Omit<CutoverChecklistInput, "currentStage"> & {
  jobId: string;
  /** Override stage for rehearsal; defaults to job.stage. */
  stageOverride?: MhStage | string;
};

export type CutoverRehearsalResult = {
  jobId: string;
  stage: string;
  checklist: CutoverChecklistResult;
  evidenceLabel: "FIXTURE_TESTED";
  liveCutover: false;
};

export type RollbackRehearsalInput = Omit<RollbackPlanInput, "stage"> & {
  jobId: string;
  stageOverride?: MhStage | string;
};

export type RollbackRehearsalResult = {
  jobId: string;
  stage: string;
  plan: RollbackPlanResult;
  hardDeleteForbidden: boolean;
  evidenceLabel: "FIXTURE_TESTED";
  liveRollback: false;
};

export async function rehearseCutover(
  store: JobStore,
  input: CutoverRehearsalInput,
): Promise<{ ok: true; result: CutoverRehearsalResult } | { ok: false; code: string }> {
  const job = await store.get(input.jobId);
  if (!job) return { ok: false, code: "NOT_FOUND" };

  const stage = input.stageOverride ?? job.stage;
  const checklist = evaluateCutoverChecklist({
    currentStage: stage,
    authorizationStatus: input.authorizationStatus,
    reconciliationStatus: input.reconciliationStatus,
    providerAccepted: input.providerAccepted,
    validationEvidencePresent: input.validationEvidencePresent,
    freezeWindowActive: input.freezeWindowActive,
  });

  return {
    ok: true,
    result: {
      jobId: job.id,
      stage: String(stage),
      checklist,
      evidenceLabel: "FIXTURE_TESTED",
      liveCutover: false,
    },
  };
}

export async function rehearseRollback(
  store: JobStore,
  input: RollbackRehearsalInput,
): Promise<{ ok: true; result: RollbackRehearsalResult } | { ok: false; code: string }> {
  const job = await store.get(input.jobId);
  if (!job) return { ok: false, code: "NOT_FOUND" };

  const stage = input.stageOverride ?? job.stage;
  const plan = buildRollbackPlan({
    stage,
    sourceSystemIntact: input.sourceSystemIntact,
    linkedJobIds: input.linkedJobIds,
    postCutoverActivity: input.postCutoverActivity,
    rollbackRequested: input.rollbackRequested,
  });

  return {
    ok: true,
    result: {
      jobId: job.id,
      stage: String(stage),
      plan,
      hardDeleteForbidden: assertNoHardDeleteInventory(plan.inventory),
      evidenceLabel: "FIXTURE_TESTED",
      liveRollback: false,
    },
  };
}

/** Synthetic job helper for rehearsal fixtures — no PHI fields. */
export function syntheticJob(partial: Partial<JobRecord> & Pick<JobRecord, "id" | "stage">): JobRecord {
  const ts = new Date().toISOString();
  return {
    projectId: "proj-syn-1",
    residencyCell: "test-lab",
    executionPlanFp: null,
    version: 1,
    tenantId: "tenant-syn-a",
    createdBy: "u-writer",
    createdAt: ts,
    updatedAt: ts,
    ...partial,
  };
}

/** Fields a caller must never assert: the Hub derives them from its own recorded history. */
const CALLER_ASSERTED = [
  "stageOverride",
  "authorizationStatus",
  "reconciliationStatus",
  "providerAccepted",
  "validationEvidencePresent",
  "freezeWindowActive",
  "sourceSystemIntact",
  "linkedJobIds",
  "postCutoverActivity",
] as const;

export function callerAssertedKeys(body: Record<string, unknown>): string[] {
  return CALLER_ASSERTED.filter((k) => k in body);
}

export type JournalRehearsalResult = CutoverRehearsalResult & {
  evidenceSource: "HUB_STAGE_HISTORY";
  /** A rehearsal receipt can never authorise a real commit (contract rule 03). */
  satisfiesRealCommit: false;
  derived: Record<string, unknown>;
};

/**
 * Evidence is derived from stages the job really passed through (outbox of committed stage
 * changes), not from request JSON. Anything the Hub has no record of stays unknown/false, so
 * `freezeWindowActive` (no recorded freeze window yet) keeps `canGoLive` false.
 */
export async function rehearseCutoverFromJournal(
  store: JobStore,
  job: JobRecord,
): Promise<JournalRehearsalResult> {
  const history = (await store.listOutbox()).filter((e) => e.jobId === job.id);
  const reached = new Set<string>(history.map((e) => e.payload.to));
  const derived = {
    authorizationStatus: reached.has("CUSTOMER_APPROVED") ? "VERIFIED" : "DRAFT",
    reconciliationStatus: reached.has("FINAL_RECONCILIATION") ? "VERIFIED" : "DRAFT",
    providerAccepted: reached.has("PROVIDER_REVIEW"),
    validationEvidencePresent: reached.has("QUALITY_VALIDATION"),
    freezeWindowActive: false,
  };
  const checklist = evaluateCutoverChecklist({ currentStage: job.stage, ...derived });
  return {
    jobId: job.id,
    stage: job.stage,
    checklist,
    evidenceLabel: "FIXTURE_TESTED",
    liveCutover: false,
    evidenceSource: "HUB_STAGE_HISTORY",
    satisfiesRealCommit: false,
    derived,
  };
}
