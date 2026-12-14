import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  PROFILE_IDS,
  assertProdExternallyBlocked,
  listDeploymentProfiles,
  loadDeploymentProfile,
} from "./profiles.core";

describe("Enterprise deployment profiles", () => {
  it("loads dev / kx-test / pilot as SCAFFOLD and prod as EXTERNAL_BLOCKED", () => {
    assert.deepEqual(PROFILE_IDS, ["dev", "kx-test", "pilot", "prod"]);
    const all = listDeploymentProfiles();
    assert.equal(all.length, 4);
    assert.equal(loadDeploymentProfile("dev").status, "SCAFFOLD");
    assert.equal(loadDeploymentProfile("kx-test").status, "SCAFFOLD");
    assert.equal(loadDeploymentProfile("pilot").status, "SCAFFOLD");
    assert.equal(loadDeploymentProfile("prod").status, "EXTERNAL_BLOCKED");
    assert.equal(loadDeploymentProfile("prod").allowed, false);
    assert.deepEqual(assertProdExternallyBlocked(), { ok: true });
  });

  it("never enables live cutover or live connectors in any profile", () => {
    for (const id of PROFILE_IDS) {
      const p = loadDeploymentProfile(id);
      assert.equal(p.liveCutover, false);
      assert.equal(p.liveConnectors, false);
    }
  });
});
