/**
 * Generic migration record envelope — not a mega healthcare schema.
 * Domain payloads live in versioned entity schemas referenced by entityType + schemaVersion.
 */

export type DataClassification =
  | "PUBLIC"
  | "INTERNAL"
  | "CONFIDENTIAL"
  | "RESTRICTED_PHI"
  | "RESTRICTED_FINANCIAL";

export type ValidationStatus =
  | "PENDING"
  | "PASSED"
  | "FAILED"
  | "QUARANTINED"
  | "EXCLUDED";

export type MigrationRecordEnvelope<TPayload = unknown> = {
  sourceSystemId: string;
  sourceSystemVersion: string | null;
  connectorId: string;
  connectorVersion: string;
  executionProviderId: string;
  migrationProjectId: string;
  migrationJobId: string;
  batchId: string;
  entityType: string;
  entitySchemaVersion: string;
  sourceRecordId: string;
  sourceRecordVersion: string | null;
  originalCreatedAt: string | null;
  originalModifiedAt: string | null;
  extractedAt: string;
  organizationRef: string;
  branchRef: string | null;
  region: string;
  dataClassification: DataClassification;
  mappingVersion: string | null;
  transformationVersion: string | null;
  recordChecksum: string;
  validationStatus: ValidationStatus;
  targetEntityRefs: string[];
  importReceiptId: string | null;
  exceptionStatus: string | null;
  /** Domain-specific payload — validated against registered schema, not Hub core. */
  payload: TPayload;
};

export function assertEnvelopeShape(raw: unknown): MigrationRecordEnvelope {
  if (!raw || typeof raw !== "object") throw new Error("ENVELOPE_NOT_OBJECT");
  const r = raw as Record<string, unknown>;
  for (const key of [
    "sourceSystemId",
    "connectorId",
    "connectorVersion",
    "executionProviderId",
    "migrationProjectId",
    "migrationJobId",
    "batchId",
    "entityType",
    "entitySchemaVersion",
    "sourceRecordId",
    "extractedAt",
    "organizationRef",
    "region",
    "dataClassification",
    "recordChecksum",
    "validationStatus",
  ] as const) {
    if (typeof r[key] !== "string" || !r[key]) throw new Error(`ENVELOPE_MISSING_${key}`);
  }
  if (!("payload" in r)) throw new Error("ENVELOPE_MISSING_payload");
  return r as MigrationRecordEnvelope;
}
