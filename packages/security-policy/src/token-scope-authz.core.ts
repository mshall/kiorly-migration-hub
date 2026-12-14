/**
 * Shared Migration Hub authz stub — token + scope gate (Wave 4).
 * Fail-closed; no Clinic Nest ownership, no live IdP.
 * Fixture tokens only: `Bearer mh.<base64url(JSON principal)>`.
 */

export type MhAuthzPrincipal = {
  subject: string;
  tenantRef: string | null;
  scopes: readonly string[];
  isPlatformSuperAdmin: boolean;
};

export type MhAuthzFailureCode =
  | "MISSING_TOKEN"
  | "INVALID_TOKEN"
  | "SCOPE_DENIED"
  | "FAIL_CLOSED";

export type MhAuthzResult =
  | { ok: true; principal: MhAuthzPrincipal }
  | { ok: false; code: MhAuthzFailureCode; detail: string };

const KNOWN_SCOPES = new Set([
  "mh.jobs.read",
  "mh.jobs.write",
  "mh.jobs.transition",
  "mh.cutover.rehearse",
  "mh.rollback.rehearse",
  "mh.admin",
]);

export const MH_AUTHZ_SCOPES = [...KNOWN_SCOPES] as const;
export type MhAuthzScope = (typeof MH_AUTHZ_SCOPES)[number];

function b64urlDecode(input: string): string {
  const pad = input.length % 4 === 0 ? "" : "=".repeat(4 - (input.length % 4));
  const b64 = input.replace(/-/g, "+").replace(/_/g, "/") + pad;
  return Buffer.from(b64, "base64").toString("utf8");
}

function b64urlEncode(input: string): string {
  return Buffer.from(input, "utf8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

/** Build a fixture Bearer token for unit tests (never production). */
export function mintFixtureAuthToken(principal: MhAuthzPrincipal): string {
  return `Bearer mh.${b64urlEncode(JSON.stringify(principal))}`;
}

function parsePrincipal(raw: unknown): MhAuthzPrincipal | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const subject = typeof o.subject === "string" ? o.subject.trim() : "";
  if (!subject) return null;
  const tenantRef =
    o.tenantRef == null || o.tenantRef === ""
      ? null
      : typeof o.tenantRef === "string"
        ? o.tenantRef.trim() || null
        : null;
  const scopes = Array.isArray(o.scopes)
    ? o.scopes.filter((s): s is string => typeof s === "string").map((s) => s.trim()).filter(Boolean)
    : [];
  const isPlatformSuperAdmin = o.isPlatformSuperAdmin === true;
  return { subject, tenantRef, scopes, isPlatformSuperAdmin };
}

/**
 * Authorize a request from the Authorization header.
 * Missing/invalid tokens fail closed. Platform admin satisfies any required scope.
 * Does not consult Clinic ownership — Hub-owned gate only.
 */
export function authorizeRequest(input: {
  authorizationHeader?: string | null;
  requiredScopes: readonly string[];
}): MhAuthzResult {
  const header = (input.authorizationHeader || "").trim();
  if (!header) {
    return { ok: false, code: "MISSING_TOKEN", detail: "authorization_header_required" };
  }

  const match = /^Bearer\s+(.+)$/i.exec(header);
  if (!match) {
    return { ok: false, code: "INVALID_TOKEN", detail: "expected_bearer_scheme" };
  }

  const token = match[1].trim();
  if (!token.startsWith("mh.")) {
    // Opaque / foreign tokens are rejected until real IdP wiring (EXTERNAL_BLOCKED).
    return { ok: false, code: "FAIL_CLOSED", detail: "unsupported_token_format" };
  }

  let principal: MhAuthzPrincipal | null = null;
  try {
    principal = parsePrincipal(JSON.parse(b64urlDecode(token.slice(3))));
  } catch {
    return { ok: false, code: "INVALID_TOKEN", detail: "token_payload_unreadable" };
  }
  if (!principal) {
    return { ok: false, code: "INVALID_TOKEN", detail: "token_principal_incomplete" };
  }

  if (principal.isPlatformSuperAdmin) {
    return { ok: true, principal };
  }

  const have = new Set(principal.scopes);
  if (have.has("mh.admin")) {
    return { ok: true, principal };
  }

  const missing = input.requiredScopes.filter((s) => !have.has(s));
  if (missing.length > 0) {
    return {
      ok: false,
      code: "SCOPE_DENIED",
      detail: `missing_scopes:${missing.join(",")}`,
    };
  }

  return { ok: true, principal };
}

/** True when every listed scope is known to the Hub stub catalogue. */
export function isKnownMhScope(scope: string): boolean {
  return KNOWN_SCOPES.has(scope);
}
