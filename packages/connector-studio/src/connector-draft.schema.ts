/**
 * Connector Studio draft schema — validate-only; never invents clinical values.
 */

export type ConnectorDraftEntity = {
  entityName: string;
  sourceFields: string[];
  /** Target field names only — never sample clinical cell values. */
  proposedTargetFields: string[];
};

export type ConnectorDraft = {
  draftId: string;
  vendor: string;
  product: string;
  sourceVersion: string;
  countries: string[];
  supportedEntities: ConnectorDraftEntity[];
  supportedExecutionProviders: string[];
  notes: string;
  /** Always false — drafts are never authoritative clinical truth. */
  inventsClinicalValues: false;
  authoritative: false;
  status: "DRAFT" | "VALIDATED_SCHEMA_ONLY";
};

export type DraftValidationIssue = {
  path: string;
  code: string;
  message: string;
};

export type DraftValidationResult =
  | { ok: true; draft: ConnectorDraft; status: "VALIDATED_SCHEMA_ONLY" }
  | { ok: false; issues: DraftValidationIssue[] };

const PROVIDER_ALLOW = new Set([
  "OFFICIAL_API",
  "NATIVE_EXPORT",
  "BROWSER_FILE_IMPORT",
  "AUTHORIZED_DATABASE",
  "AUTHORIZED_BACKUP",
  "CLOUD_BROWSER_RPA",
  "WINDOWS_DESKTOP_AGENT",
  "HUMAN_ASSISTED",
]);

function isNonEmptyString(v: unknown): v is string {
  return typeof v === "string" && v.trim().length > 0;
}

/**
 * Validate-only path: structural checks; does not execute connectors or invent PHI/clinical values.
 */
export function validateConnectorDraft(input: unknown): DraftValidationResult {
  const issues: DraftValidationIssue[] = [];
  if (!input || typeof input !== "object") {
    return { ok: false, issues: [{ path: "$", code: "NOT_OBJECT", message: "draft must be object" }] };
  }
  const o = input as Record<string, unknown>;

  if (!isNonEmptyString(o.draftId)) issues.push({ path: "draftId", code: "REQUIRED", message: "draftId required" });
  if (!isNonEmptyString(o.vendor)) issues.push({ path: "vendor", code: "REQUIRED", message: "vendor required" });
  if (!isNonEmptyString(o.product)) issues.push({ path: "product", code: "REQUIRED", message: "product required" });
  if (!isNonEmptyString(o.sourceVersion)) {
    issues.push({ path: "sourceVersion", code: "REQUIRED", message: "sourceVersion required" });
  }
  if (!Array.isArray(o.countries) || o.countries.length === 0 || !o.countries.every(isNonEmptyString)) {
    issues.push({ path: "countries", code: "REQUIRED", message: "countries must be non-empty string[]" });
  }
  if (!Array.isArray(o.supportedExecutionProviders) || o.supportedExecutionProviders.length === 0) {
    issues.push({
      path: "supportedExecutionProviders",
      code: "REQUIRED",
      message: "supportedExecutionProviders required",
    });
  } else {
    for (const [i, p] of o.supportedExecutionProviders.entries()) {
      if (!isNonEmptyString(p) || !PROVIDER_ALLOW.has(p)) {
        issues.push({
          path: `supportedExecutionProviders[${i}]`,
          code: "UNKNOWN_PROVIDER",
          message: `unsupported provider: ${String(p)}`,
        });
      }
    }
  }

  if (!Array.isArray(o.supportedEntities) || o.supportedEntities.length === 0) {
    issues.push({ path: "supportedEntities", code: "REQUIRED", message: "supportedEntities required" });
  } else {
    for (const [i, ent] of o.supportedEntities.entries()) {
      if (!ent || typeof ent !== "object") {
        issues.push({ path: `supportedEntities[${i}]`, code: "NOT_OBJECT", message: "entity must be object" });
        continue;
      }
      const e = ent as Record<string, unknown>;
      if (!isNonEmptyString(e.entityName)) {
        issues.push({ path: `supportedEntities[${i}].entityName`, code: "REQUIRED", message: "entityName required" });
      }
      if (!Array.isArray(e.sourceFields) || !e.sourceFields.every(isNonEmptyString)) {
        issues.push({
          path: `supportedEntities[${i}].sourceFields`,
          code: "INVALID",
          message: "sourceFields must be string[]",
        });
      }
      if (!Array.isArray(e.proposedTargetFields) || !e.proposedTargetFields.every(isNonEmptyString)) {
        issues.push({
          path: `supportedEntities[${i}].proposedTargetFields`,
          code: "INVALID",
          message: "proposedTargetFields must be string[]",
        });
      }
      // Reject accidental clinical sample payloads nested under entities.
      if ("sampleValues" in e || "clinicalValues" in e || "phiSamples" in e) {
        issues.push({
          path: `supportedEntities[${i}]`,
          code: "CLINICAL_VALUES_FORBIDDEN",
          message: "drafts must not include clinical/PHI sample values",
        });
      }
    }
  }

  if (o.inventsClinicalValues === true) {
    issues.push({
      path: "inventsClinicalValues",
      code: "CLINICAL_VALUES_FORBIDDEN",
      message: "inventsClinicalValues must be false",
    });
  }
  if (o.authoritative === true) {
    issues.push({
      path: "authoritative",
      code: "AUTHORITATIVE_FORBIDDEN",
      message: "drafts are never authoritative",
    });
  }

  if (issues.length > 0) return { ok: false, issues };

  const draft: ConnectorDraft = {
    draftId: String(o.draftId).trim(),
    vendor: String(o.vendor).trim(),
    product: String(o.product).trim(),
    sourceVersion: String(o.sourceVersion).trim(),
    countries: (o.countries as string[]).map((c) => c.trim()),
    supportedEntities: (o.supportedEntities as ConnectorDraftEntity[]).map((e) => ({
      entityName: e.entityName.trim(),
      sourceFields: e.sourceFields.map((f) => f.trim()),
      proposedTargetFields: e.proposedTargetFields.map((f) => f.trim()),
    })),
    supportedExecutionProviders: (o.supportedExecutionProviders as string[]).map((p) => p.trim()),
    notes: typeof o.notes === "string" ? o.notes : "",
    inventsClinicalValues: false,
    authoritative: false,
    status: "VALIDATED_SCHEMA_ONLY",
  };

  return { ok: true, draft, status: "VALIDATED_SCHEMA_ONLY" };
}
