import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { preferRegion, type RegionCandidate } from "./regional-routing.core";

describe("Regional execution routing stub", () => {
  it("prefers approved high-affinity region without live cloud", () => {
    const candidates: RegionCandidate[] = [
      {
        regionId: "me-south-1",
        affinityScore: 0.9,
        residencyApproved: false,
        latencyHintMs: 40,
        liveCloudReachable: false,
      },
      {
        regionId: "eu-central-1",
        affinityScore: 0.7,
        residencyApproved: true,
        latencyHintMs: 80,
        liveCloudReachable: false,
      },
      {
        regionId: "test-lab",
        affinityScore: 0.5,
        residencyApproved: true,
        latencyHintMs: 10,
        liveCloudReachable: false,
      },
    ];
    const result = preferRegion(candidates);
    assert.equal(result.liveCloud, false);
    assert.equal(result.evidenceLabel, "FIXTURE_TESTED");
    assert.equal(result.preferred, "eu-central-1");
    assert.ok(result.rejected.some((r) => r.regionId === "me-south-1"));
    assert.ok(result.notes.includes("NO_LIVE_CLOUD_ROUTING"));
  });

  it("returns no preferred when nothing is residency-approved", () => {
    const result = preferRegion([
      {
        regionId: "unknown",
        affinityScore: 1,
        residencyApproved: false,
        latencyHintMs: 1,
        liveCloudReachable: false,
      },
    ]);
    assert.equal(result.preferred, null);
    assert.ok(result.notes.includes("NO_ELIGIBLE_REGION"));
  });
});
