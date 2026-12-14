/**
 * Execution Provider SDK — where/how extraction runs (independent of connectors & targets).
 */

export const MH_EXECUTION_PROVIDER_CONTRACT_VERSION = "1.0.0" as const;

export type ExecutionLocation =
  | "CUSTOMER_BROWSER"
  | "CUSTOMER_WORKSTATION"
  | "CUSTOMER_LOCAL_SERVER"
  | "KIORLY_REGIONAL_CLOUD"
  | "APPROVED_PARTNER"
  | "ENTERPRISE_PRIVATE";

export type ExecutionProviderManifest = {
  providerId: string;
  version: string;
  contractVersion: typeof MH_EXECUTION_PROVIDER_CONTRACT_VERSION;
  displayName: string;
  locations: ExecutionLocation[];
  requiresInstall: boolean;
  supportedOs: Array<"windows" | "macos" | "linux" | "browser">;
  residencyLimitations: string[];
  evidenceStatus: "SCAFFOLD" | "FIXTURE_TESTED" | "SANDBOX_QUALIFIED" | "AUTHORIZED_LIVE";
  maxConcurrentSessions: number | null;
};

export type ProviderSession = {
  sessionId: string;
  jobId: string;
  tenantRef: string;
  providerId: string;
  residencyCell: string;
  startedAt: string;
  checkpointId: string | null;
};

export type ProviderResult<T> =
  | { ok: true; value: T }
  | { ok: false; code: "UNAUTHORIZED" | "PREREQUISITE" | "UNSUPPORTED" | "FAILED"; message: string };

export interface ExecutionProvider {
  describe(): ExecutionProviderManifest;
  assessAvailability(input: { sourceHints: Record<string, unknown> }): ProviderResult<{ available: boolean; blockers: string[] }>;
  validatePrerequisites(input: { jobId: string }): ProviderResult<{ ready: boolean }>;
  initSession(input: {
    jobId: string;
    tenantRef: string;
    residencyCell: string;
  }): ProviderResult<ProviderSession>;
  reportHealth(sessionId: string): ProviderResult<{ healthy: boolean }>;
  terminateSession(sessionId: string): ProviderResult<{ cleaned: boolean }>;
}

const providers = new Map<string, ExecutionProvider>();

export function registerExecutionProvider(p: ExecutionProvider): void {
  providers.set(p.describe().providerId, p);
}

export function listExecutionProviders(): ExecutionProviderManifest[] {
  return [...providers.values()].map((p) => p.describe());
}

export function getExecutionProvider(id: string): ExecutionProvider | undefined {
  return providers.get(id);
}

/** Browser file import — zero-install default path. */
export class BrowserFileImportProvider implements ExecutionProvider {
  describe(): ExecutionProviderManifest {
    return {
      providerId: "BROWSER_FILE_IMPORT",
      version: "0.1.0",
      contractVersion: MH_EXECUTION_PROVIDER_CONTRACT_VERSION,
      displayName: "Browser file import",
      locations: ["CUSTOMER_BROWSER"],
      requiresInstall: false,
      supportedOs: ["browser"],
      residencyLimitations: [],
      evidenceStatus: "FIXTURE_TESTED",
      maxConcurrentSessions: null,
    };
  }
  assessAvailability(): ProviderResult<{ available: boolean; blockers: string[] }> {
    return { ok: true, value: { available: true, blockers: [] } };
  }
  validatePrerequisites(): ProviderResult<{ ready: boolean }> {
    return { ok: true, value: { ready: true } };
  }
  initSession(input: { jobId: string; tenantRef: string; residencyCell: string }): ProviderResult<ProviderSession> {
    return {
      ok: true,
      value: {
        sessionId: `bfs-${input.jobId}`,
        jobId: input.jobId,
        tenantRef: input.tenantRef,
        providerId: "BROWSER_FILE_IMPORT",
        residencyCell: input.residencyCell,
        startedAt: new Date().toISOString(),
        checkpointId: null,
      },
    };
  }
  reportHealth(): ProviderResult<{ healthy: boolean }> {
    return { ok: true, value: { healthy: true } };
  }
  terminateSession(): ProviderResult<{ cleaned: boolean }> {
    return { ok: true, value: { cleaned: true } };
  }
}
