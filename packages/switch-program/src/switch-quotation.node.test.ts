import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { estimateSwitchCost } from "./switch-quotation.core";

describe("Switch quotation", () => {
  it("keeps unknown volume at LOW confidence and never omits disclaimer", () => {
    const q = estimateSwitchCost({
      countryCode: "EG",
      productId: "clinic",
      branchCount: 2,
      estimatedRecords: null,
      connectorMaturity: "UNKNOWN",
      executionProvider: "BROWSER_FILE_IMPORT",
      requiresHumanAssist: true,
      requiresOcr: false,
      requiresCloudBrowser: false,
    });
    assert.equal(q.confidence, "LOW");
    assert.match(q.disclaimer, /Estimate only/);
    assert.ok(q.totalInternal > 0);
  });

  it("raises confidence only with certified maturity and known volume (still not a fixed-price contract)", () => {
    const base = {
      countryCode: "XX",
      productId: "synthetic_future_product",
      branchCount: 1,
      estimatedRecords: 10_000,
      executionProvider: "BROWSER_FILE_IMPORT" as const,
      requiresHumanAssist: false,
      requiresOcr: false,
      requiresCloudBrowser: false,
    };
    const medium = estimateSwitchCost({ ...base, connectorMaturity: "CERTIFIED_FOR_SCOPE" });
    assert.equal(medium.confidence, "MEDIUM");
    assert.match(medium.disclaimer, /not a guaranteed fixed price/i);

    const high = estimateSwitchCost({ ...base, connectorMaturity: "AUTHORIZED_LIVE" });
    // Confidence may be HIGH from maturity input — quotation still carries estimate disclaimer only.
    assert.equal(high.confidence, "HIGH");
    assert.match(high.disclaimer, /Estimate only/);
  });
});
