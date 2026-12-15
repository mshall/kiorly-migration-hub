import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  AE_FOUNDATION,
  EG_FOUNDATION,
  SA_FOUNDATION,
  XX_SYNTHETIC,
  assertProcessingAllowed,
  registerCountryPack,
} from "./country-policy.core";
import {
  BUILTIN_RESIDENCY_PACKS,
  egResidencyFailClosed,
  evaluateResidencyCorridor,
  snapshotResidencyPolicy,
} from "./residency-policy.core";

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

  it("SA/AE GCC stubs fail closed (no approved cells; legal sign-off required)", () => {
    registerCountryPack(SA_FOUNDATION);
    registerCountryPack(AE_FOUNDATION);
    assert.deepEqual(assertProcessingAllowed("SA", "me-south-1"), {
      ok: false,
      code: "CELL_NOT_APPROVED",
    });
    assert.deepEqual(assertProcessingAllowed("AE", "me-central-1"), {
      ok: false,
      code: "CELL_NOT_APPROVED",
    });
  });
});

describe("Residency policy fail-closed helpers", () => {
  it("builtin packs cover EG + SA + AE + XX with honest evidence labels", () => {
    const codes = BUILTIN_RESIDENCY_PACKS.map((p) => p.countryCode).sort();
    assert.deepEqual(codes, ["AE", "EG", "SA", "XX"]);
    assert.equal(snapshotResidencyPolicy(EG_FOUNDATION).evidenceLabel, "FOUNDATION");
    assert.equal(snapshotResidencyPolicy(SA_FOUNDATION).evidenceLabel, "FOUNDATION");
    assert.equal(snapshotResidencyPolicy(AE_FOUNDATION).evidenceLabel, "FOUNDATION");
    assert.equal(snapshotResidencyPolicy(XX_SYNTHETIC).evidenceLabel, "FIXTURE_TESTED");
  });

  it("EG residency never claims live approval", () => {
    registerCountryPack(EG_FOUNDATION);
    const r = egResidencyFailClosed("eu-central-1");
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.code, "LEGAL_SIGN_OFF_REQUIRED");
  });

  it("XX synthetic allowed only in approved test-lab cell", () => {
    registerCountryPack(XX_SYNTHETIC);
    const ok = evaluateResidencyCorridor("XX", "test-lab");
    assert.equal(ok.ok, true);
    const bad = evaluateResidencyCorridor("XX", "eu-central-1");
    assert.equal(bad.ok, false);
    if (!bad.ok) assert.equal(bad.code, "CELL_NOT_APPROVED");
  });

  it("blocks cross-border when pack forbids transfer", () => {
    registerCountryPack(EG_FOUNDATION);
    const r = evaluateResidencyCorridor("EG", "eu-central-1", {
      transferOriginCell: "me-south-1",
    });
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.code, "CROSS_BORDER_FORBIDDEN");
  });

  it("unknown country fails closed with NO_PACK", () => {
    // QA not registered in this test process
    const r = evaluateResidencyCorridor("QA", "test-lab");
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.code, "NO_PACK");
  });
});
