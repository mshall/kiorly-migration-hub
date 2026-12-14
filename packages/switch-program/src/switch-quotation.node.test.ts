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
});
