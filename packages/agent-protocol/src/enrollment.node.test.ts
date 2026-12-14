import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildShortLivedEnrollmentToken,
  isArbitraryExecAllowed,
  isPrivilegeEscalationAllowed,
  isRemoteShellAllowed,
  negotiateCapabilities,
  PROHIBITED_CAPABILITIES,
  validateDeviceIdentity,
  validateEnrollmentToken,
} from "./index";

const NOW = new Date("2026-12-15T00:00:00.000Z");

function token(overrides: Partial<Parameters<typeof buildShortLivedEnrollmentToken>[0]> = {}) {
  return buildShortLivedEnrollmentToken({
    tokenId: "tok-1",
    tenantId: "tenant-a",
    jobId: "job-1",
    nonce: "n-1",
    issuedAt: NOW,
    lifetimeSeconds: 900,
    ...overrides,
  });
}

const device = {
  deviceId: "dev-1",
  platform: "portable" as const,
  machineFingerprint: "fp-abc",
  agentVersion: "0.1.0",
  publicKeyId: "kid-1",
};

describe("agent-protocol enrollment", () => {
  it("validates short-lived enrollment tokens", () => {
    const t = token();
    assert.equal(validateEnrollmentToken(t, NOW).ok, true);
    const expired = token({ issuedAt: new Date("2026-12-14T00:00:00.000Z") });
    assert.equal(validateEnrollmentToken(expired, NOW).ok, false);
  });

  it("rejects tokens exceeding absolute lifetime ceiling", () => {
    const issued = NOW;
    const bad = {
      ...token({ lifetimeSeconds: 900 }),
      maxLifetimeSeconds: 7200,
      expiresAt: new Date(issued.getTime() + 7200 * 1000).toISOString(),
    };
    const r = validateEnrollmentToken(bad, NOW);
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.reason, "enrollment_token_lifetime_invalid");
  });

  it("validates device identity platforms", () => {
    assert.equal(validateDeviceIdentity(device).ok, true);
    assert.equal(
      validateDeviceIdentity({ ...device, platform: "android" as never }).ok,
      false,
    );
  });

  it("grants read-only extraction capabilities under attended enrollment", () => {
    const r = negotiateCapabilities({
      device,
      enrollmentToken: token(),
      requestedCapabilities: ["schema_discovery", "read_only_db_export", "heartbeat"],
      readOnlyConfirmed: true,
      attendedByCustomer: true,
      now: NOW,
    });
    assert.equal(r.ok, true);
    if (r.ok) {
      assert.deepEqual(r.granted, ["schema_discovery", "read_only_db_export", "heartbeat"]);
      assert.equal(r.authorization.jobId, "job-1");
      assert.equal(r.authorization.readOnlyConfirmed, true);
    }
  });

  it("rejects remote_shell, arbitrary_exec, and privilege_escalation", () => {
    for (const cap of ["remote_shell", "arbitrary_exec", "privilege_escalation"] as const) {
      const r = negotiateCapabilities({
        device,
        enrollmentToken: token(),
        requestedCapabilities: ["heartbeat", cap],
        readOnlyConfirmed: true,
        attendedByCustomer: true,
        now: NOW,
      });
      assert.equal(r.ok, false);
      if (!r.ok) {
        assert.equal(r.reason, "prohibited_capability_requested");
        assert.ok(r.rejected.includes(cap));
      }
    }
    assert.equal(isRemoteShellAllowed(), false);
    assert.equal(isArbitraryExecAllowed(), false);
    assert.equal(isPrivilegeEscalationAllowed(), false);
    assert.ok(PROHIBITED_CAPABILITIES.includes("remote_shell"));
  });

  it("rejects unattended or non-read-only negotiation", () => {
    const unattended = negotiateCapabilities({
      device,
      enrollmentToken: token(),
      requestedCapabilities: ["heartbeat"],
      readOnlyConfirmed: true,
      attendedByCustomer: false,
      now: NOW,
    });
    assert.equal(unattended.ok, false);
    const writable = negotiateCapabilities({
      device,
      enrollmentToken: token(),
      requestedCapabilities: ["heartbeat"],
      readOnlyConfirmed: false,
      attendedByCustomer: true,
      now: NOW,
    });
    assert.equal(writable.ok, false);
  });
});
