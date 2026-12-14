import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { bulkApproveSafe, classifyRisk, suggestMappings } from "./mapping-studio.core";

describe("Mapping studio", () => {
  it("suggests matches and refuses bulk approve for clinical fields", () => {
    const suggestions = suggestMappings(
      ["patient_name", "diagnosis_code", "amount_due"],
      ["fullName", "diagnosisCode", "amountDue"],
    );
    assert.equal(suggestions.some((s) => s.sourceField === "patient_name"), true);
    assert.equal(classifyRisk("diagnosis_code"), "CLINICAL");
    const clinical = suggestions.find((s) => /diagnos/i.test(s.sourceField));
    assert.ok(clinical);
    assert.equal(clinical!.requiresExplicitApproval, true);
    const bulk = bulkApproveSafe(suggestions, "op1", "2026-12-15T00:00:00.000Z");
    assert.equal(bulk.every((e) => !/diagnos|amount/i.test(e.sourceField)), true);
  });
});
