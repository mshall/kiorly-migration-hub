import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { evaluateBrowserAction, isForbiddenEgressHost } from "./browser-rpa-safety.core";

describe("Browser RPA safety", () => {
  it("blocks destructive and unapproved origins; allows approved extract", () => {
    const ctx = { approvedOrigins: ["https://legacy.example"], allowCredentialEntry: true };
    assert.equal(evaluateBrowserAction({ type: "DESTRUCTIVE", name: "delete" }, ctx).allowed, false);
    assert.equal(
      evaluateBrowserAction({ type: "NAVIGATE", url: "https://evil.example" }, ctx).allowed,
      false,
    );
    assert.equal(
      evaluateBrowserAction({ type: "EXTRACT_TABLE", selector: "table.data" }, ctx).allowed,
      true,
    );
    assert.equal(isForbiddenEgressHost("169.254.169.254"), true);
  });
});
