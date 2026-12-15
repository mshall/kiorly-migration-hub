import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { estimateCompatibilityAndCost } from "./compatibility-cost.core";

describe("Compatibility / cost estimate stub", () => {
  it("returns estimate with fixedPrice false and Switch-style disclaimer", () => {
    const r = estimateCompatibilityAndCost({
      countryCode: "XX",
      productId: "synthetic_future_product",
      branchCount: 1,
      estimatedRecords: null,
      connectorMaturity: "FIXTURE_TESTED",
      executionProvider: "BROWSER_FILE_IMPORT",
      requiresHumanAssist: true,
      requiresOcr: false,
      requiresCloudBrowser: false,
      countryPackStatus: "FOUNDATION",
      targetAdapterStatus: "FIXTURE_TESTED",
    });
    assert.equal(r.fixedPrice, false);
    assert.equal(r.evidenceLabel, "FIXTURE_TESTED");
    assert.match(r.disclaimer, /not a guaranteed fixed price/i);
    assert.equal(r.cost.confidence, "LOW");
    assert.ok(r.compatibilityScore != null && r.compatibilityScore < 0.7);
  });
});
