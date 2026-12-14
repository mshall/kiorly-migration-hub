import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MIGRATION_HUB_FLAG, MIGRATION_HUB_CLINIC_FLAG_ALIAS } from "@kiorly/migration-core";
import { SyntheticFutureProductAdapter, registerTargetAdapter, listTargetProducts } from "@kiorly/migration-target-adapter-sdk";
import { XX_SYNTHETIC, registerCountryPack, assertProcessingAllowed } from "@kiorly/migration-country-policy-sdk";
import { BrowserFileImportProvider, registerExecutionProvider, listExecutionProviders } from "@kiorly/migration-execution-provider-sdk";

describe("Migration API independence proofs", () => {
  it("uses platform flag, not Clinic-only ownership", () => {
    assert.equal(MIGRATION_HUB_FLAG, "migration.hub.enabled");
    assert.equal(MIGRATION_HUB_CLINIC_FLAG_ALIAS, "clinic.migration_hub_v1");
  });

  it("registers 7th product + synthetic country + browser provider without Clinic", () => {
    registerTargetAdapter(new SyntheticFutureProductAdapter());
    registerCountryPack(XX_SYNTHETIC);
    registerExecutionProvider(new BrowserFileImportProvider());
    assert.equal(listTargetProducts().some((p) => p.productId === "synthetic_future_product"), true);
    assert.equal(assertProcessingAllowed("XX", "test-lab").ok, true);
    assert.equal(listExecutionProviders().some((p) => p.providerId === "BROWSER_FILE_IMPORT"), true);
  });
});
