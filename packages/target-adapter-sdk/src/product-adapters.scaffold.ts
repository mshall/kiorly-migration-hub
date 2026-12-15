/**
 * Wave 4 product adapters — registration + domain validation (synthetic).
 * Real receivers live in product repos; Hub never writes product DBs.
 * certificationStatus: FIXTURE_TESTED for validate/preflight paths; COMMIT remains product-owned.
 */
import type { TargetAdapter, TargetProductManifest, AdapterResult } from "./target-adapter-sdk.core";
import { MH_TARGET_ADAPTER_CONTRACT_VERSION, registerTargetAdapter } from "./target-adapter-sdk.core";
import { validateBatchForProduct } from "./product-domain-validation.core";

function productAdapter(
  productId: TargetProductManifest["productId"],
  productName: string,
  entityTypes: string[],
): TargetAdapter {
  return {
    describeCapabilities(): TargetProductManifest {
      return {
        productId,
        productName,
        productVersion: "0.0.0",
        adapterVersion: "0.2.0-wave4",
        contractVersion: MH_TARGET_ADAPTER_CONTRACT_VERSION,
        supportedCountries: ["EG", "XX"],
        entityTypes,
        capabilities: ["PREFLIGHT", "VALIDATE_BATCH"],
        maxBatchSize: 500,
        certificationStatus: "FIXTURE_TESTED",
      };
    },
    preflight(input: { tenantRef: string; entityType: string }): AdapterResult<{ ready: boolean; blockers: string[] }> {
      if (!input.tenantRef) {
        return { ok: true, value: { ready: false, blockers: ["MISSING_TENANT_REF"] } };
      }
      if (!entityTypes.includes(input.entityType)) {
        return { ok: true, value: { ready: false, blockers: ["UNSUPPORTED_ENTITY_TYPE"] } };
      }
      // Receiver wire-up is product-owned — Hub can validate synthetically but not commit.
      return {
        ok: true,
        value: { ready: true, blockers: ["PRODUCT_RECEIVER_COMMIT_NOT_WIRED"] },
      };
    },
    validateBatch(input: { entityType: string; records: unknown[] }): AdapterResult<{ accepted: number; rejected: number }> {
      if (!entityTypes.includes(input.entityType)) {
        return { ok: false, code: "UNSUPPORTED", message: `entity ${input.entityType}` };
      }
      const result = validateBatchForProduct(productId, input.entityType, input.records);
      if (result.rejected > 0 && result.accepted === 0) {
        return {
          ok: false,
          code: "VALIDATION_FAILED",
          message: result.findings.map((f) => f.code).join(",") || "VALIDATION_FAILED",
        };
      }
      return { ok: true, value: { accepted: result.accepted, rejected: result.rejected } };
    },
    prepareImport(): AdapterResult<{ importTicket: string }> {
      return {
        ok: false,
        code: "UNSUPPORTED",
        message: "prepareImport is product-owned; Hub issues tickets only after receiver wiring",
      };
    },
  };
}

export function registerSixProductScaffolds(): void {
  registerTargetAdapter(productAdapter("clinic", "Kiorly Clinic", ["PATIENT", "APPOINTMENT", "ENCOUNTER", "INVOICE"]));
  registerTargetAdapter(productAdapter("pharmacy", "Kiorly Pharmacy", ["SKU", "BATCH", "INVENTORY", "SUPPLIER"]));
  registerTargetAdapter(productAdapter("laboratory", "Kiorly Laboratory", ["TEST", "ORDER", "RESULT", "SAMPLE"]));
  registerTargetAdapter(productAdapter("radiology", "Kiorly Radiology", ["STUDY", "SERIES", "REPORT", "DICOM"]));
  registerTargetAdapter(productAdapter("dental", "Kiorly Dental", ["PATIENT", "ODONTOGRAM", "TREATMENT_PLAN"]));
  registerTargetAdapter(productAdapter("nursing", "Kiorly Nursing", ["VISIT", "CARE_PLAN", "ASSESSMENT"]));
}
