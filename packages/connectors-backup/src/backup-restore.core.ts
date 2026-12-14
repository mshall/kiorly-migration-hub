/**
 * Backup quarantine + checksum + isolated restore planning stubs.
 */

import { createHash } from "node:crypto";
import type {
  BackupArtifact,
  ChecksumVerificationResult,
  IsolatedRestorePlanRequest,
  IsolatedRestorePlanResult,
  IsolatedRestorePlanStep,
  QuarantineSlot,
} from "./types";

const SHA256_HEX = /^[a-f0-9]{64}$/i;

export function createQuarantineSlot(input: {
  quarantineId: string;
  artifactId: string;
  isolatedPathHint: string;
  now?: Date;
}): QuarantineSlot {
  return {
    quarantineId: input.quarantineId,
    artifactId: input.artifactId,
    isolatedPathHint: input.isolatedPathHint,
    createdAt: (input.now ?? new Date()).toISOString(),
    status: "quarantined",
  };
}

/**
 * Verify declared checksum against provided bytes (fixture-friendly).
 * Does not execute SQL or touch production source systems.
 */
export function verifyBackupChecksum(
  artifact: BackupArtifact,
  bytes: Uint8Array | Buffer | string,
): ChecksumVerificationResult {
  if (!artifact.artifactId) {
    return { ok: false, artifactId: artifact.artifactId || "", reason: "artifact_id_required" };
  }
  if (!SHA256_HEX.test(artifact.declaredChecksumSha256)) {
    return { ok: false, artifactId: artifact.artifactId, reason: "declared_checksum_invalid" };
  }
  const hash = createHash("sha256");
  if (typeof bytes === "string") hash.update(bytes, "utf8");
  else hash.update(bytes);
  const actual = hash.digest("hex");
  if (actual.toLowerCase() !== artifact.declaredChecksumSha256.toLowerCase()) {
    return { ok: false, artifactId: artifact.artifactId, reason: "checksum_mismatch" };
  }
  return { ok: true, artifactId: artifact.artifactId, algorithm: "sha256", matched: true };
}

export function markQuarantineChecksumVerified(
  slot: QuarantineSlot,
  verification: ChecksumVerificationResult,
): QuarantineSlot {
  if (!verification.ok || verification.artifactId !== slot.artifactId) {
    return { ...slot, status: "rejected" };
  }
  return { ...slot, status: "checksum_verified" };
}

/**
 * Plan an isolated restore. Never allows arbitrary SQL in a privileged environment
 * or restore onto the production source system.
 */
export function planIsolatedRestore(req: IsolatedRestorePlanRequest): IsolatedRestorePlanResult {
  if (!req.authorizedRestoreConfirmed) {
    return { ok: false, reason: "authorized_restore_required", blockedOps: ["unauthorized_restore"] };
  }
  if (!req.artifact.sourceAuthorizationRef?.trim()) {
    return { ok: false, reason: "source_authorization_ref_required", blockedOps: [] };
  }
  if (req.quarantine.status !== "checksum_verified" && req.quarantine.status !== "quarantined") {
    return {
      ok: false,
      reason: "quarantine_not_usable",
      blockedOps: [`quarantine_status:${req.quarantine.status}`],
    };
  }
  if (req.quarantine.artifactId !== req.artifact.artifactId) {
    return { ok: false, reason: "quarantine_artifact_mismatch", blockedOps: [] };
  }

  const blockedOps: string[] = [];
  if (req.allowArbitrarySqlInPrivilegedEnv) {
    blockedOps.push("arbitrary_sql_privileged_env");
  }
  if (req.allowRestoreOntoProductionSource) {
    blockedOps.push("restore_onto_production_source");
  }
  if (blockedOps.length > 0) {
    return {
      ok: false,
      reason: "privileged_or_production_restore_prohibited",
      blockedOps,
    };
  }

  const steps: IsolatedRestorePlanStep[] = [
    { op: "verify_checksum", intent: "read" },
    { op: "mount_quarantine_readonly", intent: "isolate" },
    { op: "catalog_objects", intent: "read" },
    { op: "extract_snapshot_to_staging", intent: "isolate" },
  ];

  return {
    ok: true,
    steps,
    notes: [
      "restore_in_isolation_only",
      "no_arbitrary_sql_in_privileged_env",
      "no_production_source_touch",
      "checksum_required_before_extract",
    ],
    privilegedArbitrarySqlAllowed: false,
    productionSourceTouchAllowed: false,
  };
}

/** Hard rule helpers for tests / architecture. */
export function isArbitrarySqlInPrivilegedEnvAllowed(): false {
  return false;
}

export function isProductionSourceRestoreAllowed(): false {
  return false;
}

export function sha256HexOf(bytes: Uint8Array | Buffer | string): string {
  const hash = createHash("sha256");
  if (typeof bytes === "string") hash.update(bytes, "utf8");
  else hash.update(bytes);
  return hash.digest("hex");
}
