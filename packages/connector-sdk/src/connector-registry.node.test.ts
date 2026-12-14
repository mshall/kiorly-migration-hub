import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  advanceConnectorLifecycle,
  claimsVersionSupport,
  registerConnector,
} from "./connector-registry.core";

describe("Connector registry lifecycle", () => {
  it("requires evidence to advance and does not claim other versions", () => {
    registerConnector({
      connectorId: "demo-access-mdb",
      vendor: "Demo",
      product: "Access Clinic",
      sourceVersion: "2003",
      connectorVersion: "0.1.0",
      countries: ["EG"],
      languages: ["ar", "en"],
      supportedEntities: ["PATIENT"],
      supportedExecutionProviders: ["WINDOWS_DESKTOP_AGENT"],
      lifecycle: "DEVELOPMENT",
      lastTestedAt: null,
      evidenceRefs: [],
      expectedCompleteness: null,
      measuredFidelity: null,
    });
    assert.equal(advanceConnectorLifecycle("demo-access-mdb", "FIXTURE_TESTED", "").ok, false);
    const advanced = advanceConnectorLifecycle("demo-access-mdb", "FIXTURE_TESTED", "test://fixture-1");
    assert.equal(advanced.ok, true);
    if (!advanced.ok) return;
    assert.equal(claimsVersionSupport(advanced.manifest, "2003"), false);
    assert.equal(claimsVersionSupport(advanced.manifest, "2010"), false);
  });
});
