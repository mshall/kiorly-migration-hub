import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  EG_FOUNDATION,
  XX_SYNTHETIC,
  assertProcessingAllowed,
  registerCountryPack,
} from "./country-policy.core";

describe("Country policy SDK", () => {
  it("registers synthetic country without core changes; EG fails closed without live auth", () => {
    registerCountryPack(XX_SYNTHETIC);
    registerCountryPack(EG_FOUNDATION);
    assert.deepEqual(assertProcessingAllowed("XX", "test-lab"), { ok: true, pack: XX_SYNTHETIC });
    assert.deepEqual(assertProcessingAllowed("EG", "eu-central-1"), {
      ok: false,
      code: "LEGAL_SIGN_OFF_REQUIRED",
    });
  });
});
