// Child process used by job-journal tests (real OS process, real kill -9 / concurrency).
import { createDurableJobStore } from "../src/job-journal.core.ts";
const [, , mode, dir, jobId, arg] = process.argv;
const store = createDurableJobStore({ dir });
const ts = new Date().toISOString();
const base = { projectId: "p", stage: "REQUESTED", residencyCell: "test-lab", executionPlanFp: null,
  tenantId: "t", createdBy: "u", createdAt: ts, updatedAt: ts };
if (mode === "create-then-hang") {
  await store.create({ ...base, id: jobId, version: 1 });
  console.log("CREATED");
  setInterval(() => {}, 1000); // wait to be killed with SIGKILL
} else if (mode === "race-save") {
  // Every racer read version 1 (fixed expectedVersion), like workers that all loaded the same row.
  const cur = await store.get(jobId);
  try {
    await store.save({ ...cur, stage: arg, version: 2 }, { from: cur.stage, to: arg, actorRef: "w" }, { expectedVersion: 1 });
    console.log("WON");
  } catch (e) { console.log("LOST:" + e.code); }
}
