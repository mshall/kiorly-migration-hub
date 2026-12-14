/**
 * OS-agnostic agent enrollment protocol types.
 * Shared by Windows agent and future portable / mac / linux adapters.
 * Pure types only — no OS bindings, no Clinic/vertical imports.
 */

/** Short-lived enrollment token issued after attended customer authorization. */
export type EnrollmentToken = {
  tokenId: string;
  tenantId: string;
  jobId: string;
  issuedAt: string;
  /** ISO-8601 expiry; tokens must be short-lived. */
  expiresAt: string;
  /** Max lifetime in seconds from issue (policy ceiling). */
  maxLifetimeSeconds: number;
  nonce: string;
  audience: "migration-agent";
};

/** Device identity bound to an enrolled agent instance. */
export type DeviceIdentity = {
  deviceId: string;
  platform: "windows" | "macos" | "linux" | "portable";
  machineFingerprint: string;
  agentVersion: string;
  /** Public key material identifier (thumbprint / kid) — never private keys. */
  publicKeyId: string;
};

/** Job-scoped authorization for extraction work. */
export type JobAuthorization = {
  jobId: string;
  tenantId: string;
  deviceId: string;
  enrollmentTokenId: string;
  grantedCapabilities: ExtractionCapability[];
  readOnlyConfirmed: boolean;
  attendedByCustomer: boolean;
  authorizedAt: string;
  expiresAt: string;
};

/** Read-only extraction scopes allowed for negotiation. */
export type ExtractionCapability =
  | "schema_discovery"
  | "read_only_file_export"
  | "read_only_db_export"
  | "local_log_upload"
  | "heartbeat"
  | "backup_restore_isolated";

/** Capabilities that must never be granted. */
export type ProhibitedCapability =
  | "remote_shell"
  | "arbitrary_exec"
  | "privilege_escalation"
  | "credential_harvest"
  | "write_source_system"
  | "unattended_install";

export type CapabilityNegotiationRequest = {
  device: DeviceIdentity;
  enrollmentToken: EnrollmentToken;
  requestedCapabilities: string[];
  readOnlyConfirmed: boolean;
  attendedByCustomer: boolean;
  /** Wall-clock now for expiry checks (injectable for tests). */
  now?: Date;
};

export type CapabilityNegotiationResult =
  | {
      ok: true;
      granted: ExtractionCapability[];
      authorization: JobAuthorization;
    }
  | {
      ok: false;
      reason: string;
      rejected: string[];
    };
