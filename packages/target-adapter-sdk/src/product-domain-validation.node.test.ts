import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  validateBatchForProduct,
  validateClinicalIntegrity,
  validateFinancialIntegrity,
  validateImagingIntegrity,
  validateInventoryIntegrity,
} from "./product-domain-validation.core";

describe("product-domain-validation", () => {
  it("blocks non-authoritative clinical values", () => {
    const r = validateClinicalIntegrity([
      { externalId: "p1", inventedDiagnosis: true },
      { externalId: "p2" },
    ]);
    assert.equal(r.accepted, 1);
    assert.equal(r.rejected, 1);
    assert.equal(r.findings[0]?.code, "NON_AUTHORITATIVE_CLINICAL");
  });

  it("enforces currency identity and integer minors", () => {
    const r = validateFinancialIntegrity([
      { currency: "EGP", amountMinor: 12150 },
      { currency: "egp", amountMinor: 10 },
      { currency: "EGP", amountMinor: 10.5 },
    ]);
    assert.equal(r.accepted, 1);
    assert.equal(r.rejected, 2);
    assert.ok(r.findings.some((f) => f.code === "CURRENCY_IDENTITY_VIOLATION"));
    assert.ok(r.findings.some((f) => f.code === "FRACTIONAL_MINOR"));
  });

  it("rejects negative inventory qty", () => {
    const r = validateInventoryIntegrity([{ sku: "A", qty: -1 }, { sku: "B", qty: 2 }]);
    assert.equal(r.accepted, 1);
    assert.equal(r.rejected, 1);
  });

  it("requires study UID and blocks invented reports", () => {
    const r = validateImagingIntegrity([
      { studyInstanceUid: "1.2.3.4.5" },
      { studyInstanceUid: "1.2.3.4.6", inventedReportText: true },
    ]);
    assert.equal(r.accepted, 1);
    assert.equal(r.rejected, 1);
  });

  it("routes clinic invoice to financial validator", () => {
    const r = validateBatchForProduct("clinic", "INVOICE", [{ currency: "EGP", amountMinor: 100 }]);
    assert.equal(r.accepted, 1);
  });
});
