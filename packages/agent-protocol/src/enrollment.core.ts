/**
 * Pure validation for enrollment tokens, device identity, and capability negotiation.
 */

import type {
  CapabilityNegotiationRequest,
  CapabilityNegotiationResult,
  DeviceIdentity,
  EnrollmentToken,
  ExtractionCapability,
  JobAuthorization,
  ProhibitedCapability,
} from "./types";

/** Default max enrollment token lifetime: 15 minutes. */
export const DEFAULT_ENROLLMENT_MAX_LIFETIME_SECONDS = 15 * 60;

/** Absolute policy ceiling — never issue longer than 1 hour. */
export const ENROLLMENT_ABSOLUTE_MAX_LIFETIME_SECONDS = 60 * 60;

export const ALLOWED_EXTRACTION_CAPABILITIES: readonly ExtractionCapability[] = [
  "schema_discovery",
  "read_only_file_export",
  "read_only_db_export",
  "local_log_upload",
  "heartbeat",
  "backup_restore_isolated",
] as const;

export const PROHIBITED_CAPABILITIES: readonly ProhibitedCapability[] = [
  "remote_shell",
  "arbitrary_exec",
  "privilege_escalation",
  "credential_harvest",
  "write_source_system",
  "unattended_install",
] as const;

const ALLOWED_SET = new Set<string>(ALLOWED_EXTRACTION_CAPABILITIES);
const PROHIBITED_SET = new Set<string>(PROHIBITED_CAPABILITIES);

function normalizeCapability(raw: string): string {
  return (raw || "").trim().toLowerCase().replace(/[\s-]+/g, "_");
}

export type EnrollmentTokenValidation =
  | { ok: true; token: EnrollmentToken }
  | { ok: false; reason: string };

export function validateEnrollmentToken(
  token: EnrollmentToken,
  now: Date = new Date(),
): EnrollmentTokenValidation {
  if (!token.tokenId || !token.tenantId || !token.jobId || !token.nonce) {
    return { ok: false, reason: "enrollment_token_fields_required" };
  }
  if (token.audience !== "migration-agent") {
    return { ok: false, reason: "enrollment_token_audience_invalid" };
  }
  if (
    !Number.isFinite(token.maxLifetimeSeconds) ||
    token.maxLifetimeSeconds <= 0 ||
    token.maxLifetimeSeconds > ENROLLMENT_ABSOLUTE_MAX_LIFETIME_SECONDS
  ) {
    return { ok: false, reason: "enrollment_token_lifetime_invalid" };
  }
  const issued = Date.parse(token.issuedAt);
  const expires = Date.parse(token.expiresAt);
  if (!Number.isFinite(issued) || !Number.isFinite(expires)) {
    return { ok: false, reason: "enrollment_token_timestamps_invalid" };
  }
  if (expires <= issued) {
    return { ok: false, reason: "enrollment_token_expiry_before_issue" };
  }
  const lifetimeMs = expires - issued;
  if (lifetimeMs > token.maxLifetimeSeconds * 1000) {
    return { ok: false, reason: "enrollment_token_exceeds_max_lifetime" };
  }
  if (now.getTime() >= expires) {
    return { ok: false, reason: "enrollment_token_expired" };
  }
  if (now.getTime() < issued - 5_000) {
    return { ok: false, reason: "enrollment_token_not_yet_valid" };
  }
  return { ok: true, token };
}

export type DeviceIdentityValidation =
  | { ok: true; device: DeviceIdentity }
  | { ok: false; reason: string };

export function validateDeviceIdentity(device: DeviceIdentity): DeviceIdentityValidation {
  if (!device.deviceId || !device.machineFingerprint || !device.publicKeyId) {
    return { ok: false, reason: "device_identity_fields_required" };
  }
  const platforms = new Set(["windows", "macos", "linux", "portable"]);
  if (!platforms.has(device.platform)) {
    return { ok: false, reason: "device_platform_unsupported" };
  }
  if (!device.agentVersion.trim()) {
    return { ok: false, reason: "device_agent_version_required" };
  }
  return { ok: true, device };
}

/**
 * Negotiate read-only extraction capabilities.
 * Always rejects remote_shell, arbitrary_exec, privilege_escalation (and siblings).
 */
export function negotiateCapabilities(
  req: CapabilityNegotiationRequest,
): CapabilityNegotiationResult {
  const now = req.now ?? new Date();
  const deviceCheck = validateDeviceIdentity(req.device);
  if (!deviceCheck.ok) {
    return { ok: false, reason: deviceCheck.reason, rejected: [] };
  }
  const tokenCheck = validateEnrollmentToken(req.enrollmentToken, now);
  if (!tokenCheck.ok) {
    return { ok: false, reason: tokenCheck.reason, rejected: [] };
  }
  if (!req.attendedByCustomer) {
    return {
      ok: false,
      reason: "customer_attendance_required",
      rejected: ["unattended_install"],
    };
  }
  if (!req.readOnlyConfirmed) {
    return {
      ok: false,
      reason: "read_only_required",
      rejected: ["write_source_system"],
    };
  }

  const rejected: string[] = [];
  const granted: ExtractionCapability[] = [];

  for (const raw of req.requestedCapabilities) {
    const cap = normalizeCapability(raw);
    if (PROHIBITED_SET.has(cap)) {
      rejected.push(cap);
      continue;
    }
    if (!ALLOWED_SET.has(cap)) {
      rejected.push(cap);
      continue;
    }
    if (!granted.includes(cap as ExtractionCapability)) {
      granted.push(cap as ExtractionCapability);
    }
  }

  if (rejected.some((c) => PROHIBITED_SET.has(c))) {
    return {
      ok: false,
      reason: "prohibited_capability_requested",
      rejected,
    };
  }
  if (rejected.length > 0) {
    return {
      ok: false,
      reason: "unknown_or_disallowed_capability",
      rejected,
    };
  }
  if (granted.length === 0) {
    return { ok: false, reason: "no_capabilities_granted", rejected: [] };
  }

  const authExpires = req.enrollmentToken.expiresAt;
  const authorization: JobAuthorization = {
    jobId: req.enrollmentToken.jobId,
    tenantId: req.enrollmentToken.tenantId,
    deviceId: req.device.deviceId,
    enrollmentTokenId: req.enrollmentToken.tokenId,
    grantedCapabilities: granted,
    readOnlyConfirmed: true,
    attendedByCustomer: true,
    authorizedAt: now.toISOString(),
    expiresAt: authExpires,
  };

  return { ok: true, granted, authorization };
}

/** Hard rule: remote shell is never allowed under this protocol. */
export function isRemoteShellAllowed(): false {
  return false;
}

/** Hard rule: arbitrary exec is never allowed under this protocol. */
export function isArbitraryExecAllowed(): false {
  return false;
}

/** Hard rule: privilege escalation is never allowed under this protocol. */
export function isPrivilegeEscalationAllowed(): false {
  return false;
}

export function buildShortLivedEnrollmentToken(input: {
  tokenId: string;
  tenantId: string;
  jobId: string;
  nonce: string;
  issuedAt?: Date;
  lifetimeSeconds?: number;
}): EnrollmentToken {
  const issuedAt = input.issuedAt ?? new Date();
  const lifetime = Math.min(
    input.lifetimeSeconds ?? DEFAULT_ENROLLMENT_MAX_LIFETIME_SECONDS,
    ENROLLMENT_ABSOLUTE_MAX_LIFETIME_SECONDS,
  );
  if (lifetime <= 0) {
    throw new Error("enrollment_token_lifetime_must_be_positive");
  }
  const expiresAt = new Date(issuedAt.getTime() + lifetime * 1000);
  return {
    tokenId: input.tokenId,
    tenantId: input.tenantId,
    jobId: input.jobId,
    issuedAt: issuedAt.toISOString(),
    expiresAt: expiresAt.toISOString(),
    maxLifetimeSeconds: lifetime,
    nonce: input.nonce,
    audience: "migration-agent",
  };
}
