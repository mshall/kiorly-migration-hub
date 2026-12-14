import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { listTargetProducts, registerTargetAdapter, SyntheticFutureProductAdapter } from "./target-adapter-sdk.core";
import { registerSixProductScaffolds } from "./product-adapters.scaffold";

describe("Six + synthetic product registration", () => {
  it("registers six scaffolds and seventh synthetic without core lifecycle edits", () => {
    registerSixProductScaffolds();
    registerTargetAdapter(new SyntheticFutureProductAdapter());
    const ids = listTargetProducts().map((p) => p.productId).sort();
    for (const id of ["clinic", "pharmacy", "laboratory", "radiology", "dental", "nursing", "synthetic_future_product"]) {
      assert.equal(ids.includes(id), true, id);
    }
    assert.equal(listTargetProducts().find((p) => p.productId === "clinic")?.certificationStatus, "SCAFFOLD");
    assert.equal(
      listTargetProducts().find((p) => p.productId === "synthetic_future_product")?.certificationStatus,
      "FIXTURE_TESTED",
    );
  });
});
