import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  SyntheticFutureProductAdapter,
  getTargetAdapter,
  listTargetProducts,
  registerTargetAdapter,
} from "./target-adapter-sdk.core";

describe("Target Adapter SDK — future product without core changes", () => {
  it("registers synthetic 7th product", () => {
    registerTargetAdapter(new SyntheticFutureProductAdapter());
    const products = listTargetProducts();
    assert.ok(products.some((p) => p.productId === "synthetic_future_product"));
    const a = getTargetAdapter("synthetic_future_product");
    assert.ok(a);
    const v = a!.validateBatch({ entityType: "SYNTHETIC_ENTITY", records: [{ id: 1 }] });
    assert.equal(v.ok, true);
  });
});
