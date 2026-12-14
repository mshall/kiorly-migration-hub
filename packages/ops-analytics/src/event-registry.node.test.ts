import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  OPS_ANALYTICS_EVENTS,
  createInMemoryAnalyticsSink,
  isOpsAnalyticsEventName,
  listOpsAnalyticsEventNames,
} from "./event-registry.core";

describe("Ops analytics event registry", () => {
  it("registers mh.* event names without a live sink", () => {
    const names = listOpsAnalyticsEventNames();
    assert.ok(names.includes("mh.job.created"));
    assert.ok(names.includes("mh.cutover.rehearsal"));
    assert.ok(names.every((n) => n.startsWith("mh.")));
    assert.ok(OPS_ANALYTICS_EVENTS.every((e) => e.piiAllowed === false && e.sinkRequired === false));
    assert.equal(isOpsAnalyticsEventName("mh.job.created"), true);
    assert.equal(isOpsAnalyticsEventName("tele.live.phi"), false);
  });

  it("in-memory sink records events (FIXTURE_TESTED, no live sink)", () => {
    const sink = createInMemoryAnalyticsSink();
    sink.emit("mh.region.preferred", { region: "test-lab" });
    assert.equal(sink.liveSink, false);
    assert.equal(sink.evidenceLabel, "FIXTURE_TESTED");
    assert.equal(sink.list().length, 1);
    assert.equal(sink.list()[0].name, "mh.region.preferred");
  });
});
