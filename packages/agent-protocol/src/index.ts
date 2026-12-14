export type {
  EnrollmentToken,
  DeviceIdentity,
  JobAuthorization,
  ExtractionCapability,
  ProhibitedCapability,
  CapabilityNegotiationRequest,
  CapabilityNegotiationResult,
} from "./types";

export {
  DEFAULT_ENROLLMENT_MAX_LIFETIME_SECONDS,
  ENROLLMENT_ABSOLUTE_MAX_LIFETIME_SECONDS,
  ALLOWED_EXTRACTION_CAPABILITIES,
  PROHIBITED_CAPABILITIES,
  validateEnrollmentToken,
  validateDeviceIdentity,
  negotiateCapabilities,
  isRemoteShellAllowed,
  isArbitraryExecAllowed,
  isPrivilegeEscalationAllowed,
  buildShortLivedEnrollmentToken,
} from "./enrollment.core";

export type {
  EnrollmentTokenValidation,
  DeviceIdentityValidation,
} from "./enrollment.core";
