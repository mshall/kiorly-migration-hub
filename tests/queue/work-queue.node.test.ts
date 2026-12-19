import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

type Entry = { id: string; status: string; started: boolean; dependsOn?: string[]; evidence?: string; sha256?: string; sizeBytes?: number; lines?: number };
const queue = JSON.parse(readFileSync("_docs/WORK_QUEUE.json", "utf8")) as { queue: Entry[] };

describe("work queue schema and supplement hashes", () => {
  it("ids are unique, dependencies exist earlier in the queue, supplements are not started early", () => {
    const seen = new Set<string>();
    for (const e of queue.queue) {
      assert.ok(e.id && e.status && typeof e.started === "boolean", e.id);
      assert.equal(seen.has(e.id), false, `duplicate ${e.id}`);
      for (const d of e.dependsOn ?? []) assert.ok(seen.has(d), `${e.id} depends on ${d} which is not queued before it`);
      seen.add(e.id);
    }
    assert.deepEqual(queue.queue.map((e) => e.id), ["MH-PARENT-2026-12-16", "MH-SUP01", "MH-SUP02"]);
    for (const e of queue.queue.slice(1)) assert.equal(e.started, false, e.id);
    assert.notEqual(queue.queue[0].status, "COMPLETED");
  });

  it("stored supplement files match their recorded sha256, size and line count", () => {
    for (const e of queue.queue.filter((x) => x.sha256)) {
      const buf = readFileSync(e.evidence!);
      assert.equal(createHash("sha256").update(buf).digest("hex"), e.sha256, e.id);
      assert.equal(buf.length, e.sizeBytes, `${e.id} size`);
      assert.equal(buf.toString("utf8").split("\n").length - 1, e.lines, `${e.id} lines`);
    }
  });
});
