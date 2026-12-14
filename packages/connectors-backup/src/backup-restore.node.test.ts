import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createQuarantineSlot,
  isArbitrarySqlInPrivilegedEnvAllowed,
  isProductionSourceRestoreAllowed,
  markQuarantineChecksumVerified,
  planIsolatedRestore,
  sha256HexOf,
  verifyBackupChecksum,
} from "./index";

const FIXTURE_BYTES = "synthetic-backup-fixture-v1";

describe("connectors-backup isolated restore", () => {
  it("quarantines artifacts and verifies checksum stubs", () => {
    const checksum = sha256HexOf(FIXTURE_BYTES);
    const artifact = {
      artifactId: "bak-1",
      filename: "clinic.bak",
      format: "vendor_bak" as const,
      declaredChecksumSha256: checksum,
      byteLength: FIXTURE_BYTES.length,
      sourceAuthorizationRef: "authz-job-9",
    };
    const slot = createQuarantineSlot({
      quarantineId: "q-1",
      artifactId: artifact.artifactId,
      isolatedPathHint: "/quarantine/bak-1",
      now: new Date("2026-12-15T00:00:00.000Z"),
    });
    assert.equal(slot.status, "quarantined");
    const verified = verifyBackupChecksum(artifact, FIXTURE_BYTES);
    assert.equal(verified.ok, true);
    const next = markQuarantineChecksumVerified(slot, verified);
    assert.equal(next.status, "checksum_verified");

    const mismatch = verifyBackupChecksum(
      { ...artifact, declaredChecksumSha256: "0".repeat(64) },
      FIXTURE_BYTES,
    );
    assert.equal(mismatch.ok, false);
  });

  it("plans restore-in-isolation and rejects privileged arbitrary SQL", () => {
    const checksum = sha256HexOf(FIXTURE_BYTES);
    const artifact = {
      artifactId: "bak-2",
      filename: "dump.sql",
      format: "sql_dump" as const,
      declaredChecksumSha256: checksum,
      byteLength: FIXTURE_BYTES.length,
      sourceAuthorizationRef: "authz-job-10",
    };
    const quarantine = createQuarantineSlot({
      quarantineId: "q-2",
      artifactId: "bak-2",
      isolatedPathHint: "/quarantine/bak-2",
    });
    const verifiedSlot = markQuarantineChecksumVerified(
      quarantine,
      verifyBackupChecksum(artifact, FIXTURE_BYTES),
    );

    const plan = planIsolatedRestore({
      artifact,
      quarantine: verifiedSlot,
      authorizedRestoreConfirmed: true,
    });
    assert.equal(plan.ok, true);
    if (plan.ok) {
      assert.equal(plan.privilegedArbitrarySqlAllowed, false);
      assert.equal(plan.productionSourceTouchAllowed, false);
      assert.ok(plan.steps.some((s) => s.op === "mount_quarantine_readonly"));
    }

    const blocked = planIsolatedRestore({
      artifact,
      quarantine: verifiedSlot,
      authorizedRestoreConfirmed: true,
      allowArbitrarySqlInPrivilegedEnv: true,
    });
    assert.equal(blocked.ok, false);
    if (!blocked.ok) {
      assert.ok(blocked.blockedOps.includes("arbitrary_sql_privileged_env"));
    }

    const prod = planIsolatedRestore({
      artifact,
      quarantine: verifiedSlot,
      authorizedRestoreConfirmed: true,
      allowRestoreOntoProductionSource: true,
    });
    assert.equal(prod.ok, false);
    assert.equal(isArbitrarySqlInPrivilegedEnvAllowed(), false);
    assert.equal(isProductionSourceRestoreAllowed(), false);
  });
});
