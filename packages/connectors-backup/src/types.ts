/**
 * Authorized backup restore-in-isolation model.
 * Restores run in quarantine only — never arbitrary SQL in a privileged env.
 */

export type BackupFormat = "sql_dump" | "vendor_bak" | "filesystem_archive" | "unknown";

export type BackupArtifact = {
  artifactId: string;
  filename: string;
  format: BackupFormat;
  /** Declared checksum (hex). */
  declaredChecksumSha256: string;
  byteLength: number;
  sourceAuthorizationRef: string;
};

export type QuarantineSlot = {
  quarantineId: string;
  artifactId: string;
  isolatedPathHint: string;
  createdAt: string;
  status: "quarantined" | "checksum_verified" | "rejected" | "expired";
};

export type ChecksumVerificationResult =
  | { ok: true; artifactId: string; algorithm: "sha256"; matched: true }
  | { ok: false; artifactId: string; reason: string };

export type IsolatedRestorePlanRequest = {
  artifact: BackupArtifact;
  quarantine: QuarantineSlot;
  authorizedRestoreConfirmed: boolean;
  /** Must remain false — privileged arbitrary SQL is prohibited. */
  allowArbitrarySqlInPrivilegedEnv?: boolean;
  /** Must remain false — restore must stay isolated/quarantined. */
  allowRestoreOntoProductionSource?: boolean;
  now?: Date;
};

export type IsolatedRestorePlanStep =
  | { op: "verify_checksum"; intent: "read" }
  | { op: "mount_quarantine_readonly"; intent: "isolate" }
  | { op: "catalog_objects"; intent: "read" }
  | { op: "extract_snapshot_to_staging"; intent: "isolate" };

export type IsolatedRestorePlanResult =
  | {
      ok: true;
      steps: IsolatedRestorePlanStep[];
      notes: string[];
      privilegedArbitrarySqlAllowed: false;
      productionSourceTouchAllowed: false;
    }
  | {
      ok: false;
      reason: string;
      blockedOps: string[];
    };
