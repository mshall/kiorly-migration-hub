/**
 * Connector Registry — lifecycle evidence-gated; independent of target products.
 */

export type ConnectorLifecycle =
  | "DISCOVERED"
  | "DOCUMENTED"
  | "DEVELOPMENT"
  | "FIXTURE_TESTED"
  | "SANDBOX_QUALIFIED"
  | "SECURITY_REVIEWED"
  | "PARTNER_VERIFIED"
  | "CERTIFIED_FOR_SCOPE"
  | "AUTHORIZED_LIVE"
  | "DEGRADED"
  | "DEPRECATED"
  | "REVOKED";

export type ConnectorManifest = {
  connectorId: string;
  vendor: string;
  product: string;
  sourceVersion: string;
  connectorVersion: string;
  countries: string[];
  languages: string[];
  supportedEntities: string[];
  supportedExecutionProviders: string[];
  lifecycle: ConnectorLifecycle;
  lastTestedAt: string | null;
  evidenceRefs: string[];
  expectedCompleteness: number | null;
  measuredFidelity: number | null;
};

const registry = new Map<string, ConnectorManifest>();

const ADVANCE: Record<ConnectorLifecycle, ConnectorLifecycle[]> = {
  DISCOVERED: ["DOCUMENTED", "REVOKED"],
  DOCUMENTED: ["DEVELOPMENT", "REVOKED"],
  DEVELOPMENT: ["FIXTURE_TESTED", "REVOKED"],
  FIXTURE_TESTED: ["SANDBOX_QUALIFIED", "REVOKED"],
  SANDBOX_QUALIFIED: ["SECURITY_REVIEWED", "REVOKED"],
  SECURITY_REVIEWED: ["PARTNER_VERIFIED", "CERTIFIED_FOR_SCOPE", "REVOKED"],
  PARTNER_VERIFIED: ["CERTIFIED_FOR_SCOPE", "REVOKED"],
  CERTIFIED_FOR_SCOPE: ["AUTHORIZED_LIVE", "DEGRADED", "DEPRECATED", "REVOKED"],
  AUTHORIZED_LIVE: ["DEGRADED", "DEPRECATED", "REVOKED"],
  DEGRADED: ["AUTHORIZED_LIVE", "DEPRECATED", "REVOKED"],
  DEPRECATED: ["REVOKED"],
  REVOKED: [],
};

export function registerConnector(manifest: ConnectorManifest): void {
  registry.set(manifest.connectorId, manifest);
}

export function getConnector(id: string): ConnectorManifest | undefined {
  return registry.get(id);
}

export function listConnectors(): ConnectorManifest[] {
  return [...registry.values()];
}

export function advanceConnectorLifecycle(
  id: string,
  to: ConnectorLifecycle,
  evidenceRef: string,
): { ok: true; manifest: ConnectorManifest } | { ok: false; code: "NOT_FOUND" | "ILLEGAL_TRANSITION" | "EVIDENCE_REQUIRED" } {
  const cur = registry.get(id);
  if (!cur) return { ok: false, code: "NOT_FOUND" };
  if (!evidenceRef.trim()) return { ok: false, code: "EVIDENCE_REQUIRED" };
  if (!ADVANCE[cur.lifecycle].includes(to)) return { ok: false, code: "ILLEGAL_TRANSITION" };
  const next: ConnectorManifest = {
    ...cur,
    lifecycle: to,
    evidenceRefs: [...cur.evidenceRefs, evidenceRef],
    lastTestedAt: to === "FIXTURE_TESTED" || to === "CERTIFIED_FOR_SCOPE" ? new Date().toISOString() : cur.lastTestedAt,
  };
  registry.set(id, next);
  return { ok: true, manifest: next };
}

/** Must not auto-claim all versions after one test. */
export function claimsVersionSupport(manifest: ConnectorManifest, sourceVersion: string): boolean {
  return manifest.sourceVersion === sourceVersion &&
    (manifest.lifecycle === "CERTIFIED_FOR_SCOPE" || manifest.lifecycle === "AUTHORIZED_LIVE");
}
