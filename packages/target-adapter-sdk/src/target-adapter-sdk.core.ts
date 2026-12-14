/**
 * Target Product Adapter SDK — products register without modifying core orchestration.
 */

export const MH_TARGET_ADAPTER_CONTRACT_VERSION = "1.0.0" as const;

export type TargetProductId =
  | "clinic"
  | "pharmacy"
  | "laboratory"
  | "radiology"
  | "dental"
  | "nursing"
  | "synthetic_future_product";

export type TargetCapability =
  | "PREFLIGHT"
  | "VALIDATE_BATCH"
  | "PREVIEW_BATCH"
  | "COMMIT_BATCH"
  | "RECONCILE"
  | "DELTA"
  | "CUTOVER"
  | "ROLLBACK_PLAN"
  | "EXPORT";

export type TargetProductManifest = {
  productId: TargetProductId;
  productName: string;
  productVersion: string;
  adapterVersion: string;
  contractVersion: typeof MH_TARGET_ADAPTER_CONTRACT_VERSION;
  supportedCountries: string[];
  entityTypes: string[];
  capabilities: TargetCapability[];
  maxBatchSize: number;
  certificationStatus: "SCAFFOLD" | "FIXTURE_TESTED" | "SANDBOX_QUALIFIED" | "AUTHORIZED_LIVE";
};

export type AdapterResult<T> =
  | { ok: true; value: T }
  | { ok: false; code: "UNSUPPORTED" | "VALIDATION_FAILED" | "UNAUTHORIZED" | "BUSY"; message: string };

export interface TargetAdapter {
  describeCapabilities(): TargetProductManifest;
  preflight(input: { tenantRef: string; entityType: string }): AdapterResult<{ ready: boolean; blockers: string[] }>;
  validateBatch(input: { entityType: string; records: unknown[] }): AdapterResult<{ accepted: number; rejected: number }>;
  /** Materialization is async / product-owned — Hub never writes product DBs. */
  prepareImport(input: { jobId: string; entityType: string }): AdapterResult<{ importTicket: string }>;
}

const registry = new Map<TargetProductId, TargetAdapter>();

export function registerTargetAdapter(adapter: TargetAdapter): void {
  const m = adapter.describeCapabilities();
  registry.set(m.productId, adapter);
}

export function listTargetProducts(): TargetProductManifest[] {
  return [...registry.values()].map((a) => a.describeCapabilities());
}

export function getTargetAdapter(productId: TargetProductId): TargetAdapter | undefined {
  return registry.get(productId);
}

/** Synthetic 7th product — proves extensibility without core changes. */
export class SyntheticFutureProductAdapter implements TargetAdapter {
  describeCapabilities(): TargetProductManifest {
    return {
      productId: "synthetic_future_product",
      productName: "Synthetic Future Product",
      productVersion: "0.0.1",
      adapterVersion: "0.1.0",
      contractVersion: MH_TARGET_ADAPTER_CONTRACT_VERSION,
      supportedCountries: ["XX"],
      entityTypes: ["SYNTHETIC_ENTITY"],
      capabilities: ["PREFLIGHT", "VALIDATE_BATCH", "PREVIEW_BATCH"],
      maxBatchSize: 1000,
      certificationStatus: "FIXTURE_TESTED",
    };
  }
  preflight(): AdapterResult<{ ready: boolean; blockers: string[] }> {
    return { ok: true, value: { ready: true, blockers: [] } };
  }
  validateBatch(input: { entityType: string; records: unknown[] }): AdapterResult<{ accepted: number; rejected: number }> {
    if (input.entityType !== "SYNTHETIC_ENTITY") {
      return { ok: false, code: "UNSUPPORTED", message: "entity" };
    }
    return { ok: true, value: { accepted: input.records.length, rejected: 0 } };
  }
  prepareImport(input: { jobId: string }): AdapterResult<{ importTicket: string }> {
    return { ok: true, value: { importTicket: `syn-${input.jobId}` } };
  }
}
