import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  MESSAGE_KEYS,
  assertCatalogueParity,
  hasMessage,
  listLocales,
  t,
} from "./catalogue.core";

describe("i18n catalogue stub", () => {
  it("exposes en + ar with matching keys (FIXTURE_TESTED)", () => {
    assert.deepEqual(listLocales(), ["en", "ar"]);
    assert.deepEqual(assertCatalogueParity(), { ok: true });
    assert.ok(MESSAGE_KEYS.length >= 8);
    assert.equal(hasMessage("en", "switch.quotation.disclaimer"), true);
    assert.equal(hasMessage("ar", "switch.quotation.disclaimer"), true);
  });

  it("returns Switch disclaimer strings without inventing legal copy", () => {
    const en = t("en", "switch.quotation.disclaimer");
    const ar = t("ar", "switch.quotation.disclaimer");
    assert.match(en, /Estimate only/i);
    assert.ok(ar.length > 0);
    assert.equal(t("en", "migration.cutover.live_forbidden").includes("Live cutover"), true);
  });
});
