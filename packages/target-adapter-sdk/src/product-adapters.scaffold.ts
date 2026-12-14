/**
 * Scaffold adapters for the six current products — registration only.
 * Real receivers live in product repos; Hub never writes product DBs.
 */
import type { TargetAdapter, TargetProductManifest, AdapterResult } from "./target-adapter-sdk.core";
import { MH_TARGET_ADAPTER_CONTRACT_VERSION, registerTargetAdapter } from "./target-adapter-sdk.core";

function scaffold(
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
        adapterVersion: "0.1.0-scaffold",
        contractVersion: MH_TARGET_ADAPTER_CONTRACT_VERSION,
        supportedCountries: ["EG", "XX"],
        entityTypes,
        capabilities: ["PREFLIGHT", "VALIDATE_BATCH"],
        maxBatchSize: 500,
        certificationStatus: "SCAFFOLD",
      };
    },
    preflight(): AdapterResult<{ ready: boolean; blockers: string[] }> {
      return { ok: true, value: { ready: false, blockers: ["PRODUCT_RECEIVER_NOT_WIRED"] } };
    },
    validateBatch(): AdapterResult<{ accepted: number; rejected: number }> {
      return { ok: false, code: "UNSUPPORTED", message: "scaffold" };
    },
    prepareImport(): AdapterResult<{ importTicket: string }> {
      return { ok: false, code: "UNSUPPORTED", message: "scaffold" };
    },
  };
}

export function registerSixProductScaffolds(): void {
  registerTargetAdapter(scaffold("clinic", "Kiorly Clinic", ["PATIENT", "APPOINTMENT", "ENCOUNTER", "INVOICE"]));
  registerTargetAdapter(scaffold("pharmacy", "Kiorly Pharmacy", ["SKU", "BATCH", "INVENTORY", "SUPPLIER"]));
  registerTargetAdapter(scaffold("laboratory", "Kiorly Laboratory", ["TEST", "ORDER", "RESULT", "SAMPLE"]));
  registerTargetAdapter(scaffold("radiology", "Kiorly Radiology", ["STUDY", "SERIES", "REPORT", "DICOM"]));
  registerTargetAdapter(scaffold("dental", "Kiorly Dental", ["PATIENT", "ODONTOGRAM", "TREATMENT_PLAN"]));
  registerTargetAdapter(scaffold("nursing", "Kiorly Nursing", ["VISIT", "CARE_PLAN", "ASSESSMENT"]));
}
