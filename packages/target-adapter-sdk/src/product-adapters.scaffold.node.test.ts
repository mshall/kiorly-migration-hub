import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  getTargetAdapter,
  listTargetProducts,
  registerTargetAdapter,
  SyntheticFutureProductAdapter,
} from "./target-adapter-sdk.core";
import { registerSixProductScaffolds } from "./product-adapters.scaffold";

describe("Six + synthetic product registration", () => {
  it("registers six Wave-4 adapters and seventh synthetic without core lifecycle edits", () => {
    registerSixProductScaffolds();
    registerTargetAdapter(new SyntheticFutureProductAdapter());
    const ids = listTargetProducts().map((p) => p.productId).sort();
    for (const id of ["clinic", "pharmacy", "laboratory", "radiology", "dental", "nursing", "synthetic_future_product"]) {
      assert.equal(ids.includes(id), true, id);
    }
    assert.equal(listTargetProducts().find((p) => p.productId === "clinic")?.certificationStatus, "FIXTURE_TESTED");
    assert.equal(
      listTargetProducts().find((p) => p.productId === "synthetic_future_product")?.certificationStatus,
      "FIXTURE_TESTED",
    );
  });

  it("clinic adapter validates invoice financial integrity", () => {
    registerSixProductScaffolds();
    const clinic = getTargetAdapter("clinic");
    assert.ok(clinic);
    const ok = clinic.validateBatch({
      entityType: "INVOICE",
      records: [{ currency: "EGP", amountMinor: 12150 }],
    });
    assert.equal(ok.ok, true);
    if (ok.ok) assert.equal(ok.value.accepted, 1);

    const bad = clinic.validateBatch({
      entityType: "INVOICE",
      records: [{ currency: "egp", amountMinor: 1.5 }],
    });
    assert.equal(bad.ok, false);
  });

  it("preflight reports commit wire-up blocker while allowing synthetic validate", () => {
    registerSixProductScaffolds();
    const pharmacy = getTargetAdapter("pharmacy");
    assert.ok(pharmacy);
    const pf = pharmacy.preflight({ tenantRef: "tenant-xx", entityType: "SKU" });
    assert.equal(pf.ok, true);
    if (pf.ok) {
      assert.equal(pf.value.ready, true);
      assert.ok(pf.value.blockers.includes("PRODUCT_RECEIVER_COMMIT_NOT_WIRED"));
    }
  });
});
