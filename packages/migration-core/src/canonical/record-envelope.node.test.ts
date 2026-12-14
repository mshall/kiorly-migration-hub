import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assertEnvelopeShape } from "./record-envelope.core";

describe("Migration record envelope", () => {
  it("accepts a minimal valid envelope", () => {
    const env = assertEnvelopeShape({
      sourceSystemId: "demo-his",
      sourceSystemVersion: "1.0",
      connectorId: "csv-utf8",
      connectorVersion: "0.1.0",
      executionProviderId: "BROWSER_FILE_IMPORT",
      migrationProjectId: "p1",
      migrationJobId: "j1",
      batchId: "b1",
      entityType: "PATIENT",
      entitySchemaVersion: "1.0.0",
      sourceRecordId: "sr-1",
      sourceRecordVersion: null,
      originalCreatedAt: null,
      originalModifiedAt: null,
      extractedAt: "2026-12-15T00:00:00.000Z",
      organizationRef: "org-1",
      branchRef: null,
      region: "eu-central-1",
      dataClassification: "RESTRICTED_PHI",
      mappingVersion: null,
      transformationVersion: null,
      recordChecksum: "abc",
      validationStatus: "PENDING",
      targetEntityRefs: [],
      importReceiptId: null,
      exceptionStatus: null,
      payload: { name: "x" },
    });
    assert.equal(env.entityType, "PATIENT");
  });

  it("rejects missing payload", () => {
    assert.throws(() => assertEnvelopeShape({ sourceSystemId: "x" }), /ENVELOPE/);
  });
});
