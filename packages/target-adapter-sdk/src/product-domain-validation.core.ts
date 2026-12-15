/**
 * Wave 4 — product-domain integrity validators (synthetic fixtures only).
 * Hub never invents clinical values or writes product DBs.
 * Evidence: FIXTURE_TESTED. Live receivers remain product-owned (SCAFFOLD wire-up).
 */

export type IntegrityDomain = "clinical" | "financial" | "inventory" | "imaging" | "identity";

export type DomainFinding = {
  domain: IntegrityDomain;
  code: string;
  severity: "BLOCKER" | "WARNING";
  message: string;
};

export type DomainValidationResult = {
  accepted: number;
  rejected: number;
  findings: DomainFinding[];
};

type RecordShape = Record<string, unknown>;

function isObj(v: unknown): v is RecordShape {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Reject invented clinical codes / free-text diagnoses as authoritative. */
export function validateClinicalIntegrity(records: unknown[]): DomainValidationResult {
  const findings: DomainFinding[] = [];
  let accepted = 0;
  let rejected = 0;
  for (const raw of records) {
    if (!isObj(raw)) {
      rejected += 1;
      findings.push({
        domain: "clinical",
        code: "NOT_OBJECT",
        severity: "BLOCKER",
        message: "Record must be an object",
      });
      continue;
    }
    if (raw.inventedDiagnosis === true || raw.aiAuthoredClinical === true) {
      rejected += 1;
      findings.push({
        domain: "clinical",
        code: "NON_AUTHORITATIVE_CLINICAL",
        severity: "BLOCKER",
        message: "AI/non-authoritative clinical values cannot be committed",
      });
      continue;
    }
    if (typeof raw.externalId !== "string" || raw.externalId.length === 0) {
      rejected += 1;
      findings.push({
        domain: "identity",
        code: "MISSING_EXTERNAL_ID",
        severity: "BLOCKER",
        message: "externalId required for reconciliation",
      });
      continue;
    }
    accepted += 1;
  }
  return { accepted, rejected, findings };
}

/** Currency must be explicit; amounts must be integer minor units. */
export function validateFinancialIntegrity(records: unknown[]): DomainValidationResult {
  const findings: DomainFinding[] = [];
  let accepted = 0;
  let rejected = 0;
  for (const raw of records) {
    if (!isObj(raw)) {
      rejected += 1;
      findings.push({
        domain: "financial",
        code: "NOT_OBJECT",
        severity: "BLOCKER",
        message: "Record must be an object",
      });
      continue;
    }
    const currency = raw.currency;
    const amountMinor = raw.amountMinor;
    if (typeof currency !== "string" || !/^[A-Z]{3}$/.test(currency)) {
      rejected += 1;
      findings.push({
        domain: "financial",
        code: "CURRENCY_IDENTITY_VIOLATION",
        severity: "BLOCKER",
        message: "currency must be ISO-4217 alpha-3",
      });
      continue;
    }
    if (typeof amountMinor !== "number" || !Number.isInteger(amountMinor)) {
      rejected += 1;
      findings.push({
        domain: "financial",
        code: "FRACTIONAL_MINOR",
        severity: "BLOCKER",
        message: "amountMinor must be integer minor units",
      });
      continue;
    }
    accepted += 1;
  }
  return { accepted, rejected, findings };
}

/** Inventory qty non-negative; SKU required. */
export function validateInventoryIntegrity(records: unknown[]): DomainValidationResult {
  const findings: DomainFinding[] = [];
  let accepted = 0;
  let rejected = 0;
  for (const raw of records) {
    if (!isObj(raw)) {
      rejected += 1;
      findings.push({
        domain: "inventory",
        code: "NOT_OBJECT",
        severity: "BLOCKER",
        message: "Record must be an object",
      });
      continue;
    }
    if (typeof raw.sku !== "string" || raw.sku.length === 0) {
      rejected += 1;
      findings.push({
        domain: "inventory",
        code: "MISSING_SKU",
        severity: "BLOCKER",
        message: "sku required",
      });
      continue;
    }
    if (typeof raw.qty !== "number" || !Number.isFinite(raw.qty) || raw.qty < 0) {
      rejected += 1;
      findings.push({
        domain: "inventory",
        code: "INVALID_QTY",
        severity: "BLOCKER",
        message: "qty must be finite and >= 0",
      });
      continue;
    }
    accepted += 1;
  }
  return { accepted, rejected, findings };
}

/** Radiology: study UID required; never invent report text. */
export function validateImagingIntegrity(records: unknown[]): DomainValidationResult {
  const findings: DomainFinding[] = [];
  let accepted = 0;
  let rejected = 0;
  for (const raw of records) {
    if (!isObj(raw)) {
      rejected += 1;
      findings.push({
        domain: "imaging",
        code: "NOT_OBJECT",
        severity: "BLOCKER",
        message: "Record must be an object",
      });
      continue;
    }
    if (typeof raw.studyInstanceUid !== "string" || raw.studyInstanceUid.length < 5) {
      rejected += 1;
      findings.push({
        domain: "imaging",
        code: "MISSING_STUDY_UID",
        severity: "BLOCKER",
        message: "studyInstanceUid required",
      });
      continue;
    }
    if (raw.inventedReportText === true) {
      rejected += 1;
      findings.push({
        domain: "imaging",
        code: "NON_AUTHORITATIVE_REPORT",
        severity: "BLOCKER",
        message: "Invented report text cannot be migrated as clinical truth",
      });
      continue;
    }
    accepted += 1;
  }
  return { accepted, rejected, findings };
}

export function validateBatchForProduct(
  productId: string,
  entityType: string,
  records: unknown[],
): DomainValidationResult {
  const et = entityType.toUpperCase();
  if (["INVOICE", "PAYMENT", "CHARGE"].includes(et) || productId === "clinic" && et === "INVOICE") {
    return validateFinancialIntegrity(records);
  }
  if (["SKU", "BATCH", "INVENTORY"].includes(et) || productId === "pharmacy") {
    if (["SKU", "BATCH", "INVENTORY", "SUPPLIER"].includes(et)) {
      return validateInventoryIntegrity(records);
    }
  }
  if (productId === "radiology" || ["STUDY", "SERIES", "DICOM", "REPORT"].includes(et)) {
    if (["STUDY", "SERIES", "DICOM"].includes(et)) {
      return validateImagingIntegrity(records);
    }
  }
  // Default clinical/identity path for patient-facing entities
  return validateClinicalIntegrity(records);
}
