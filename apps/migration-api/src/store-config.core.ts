/**
 * Select the Hub job store from the environment. Fail closed: production-like runs must be
 * durable; a memory store is only for local fixtures and says so.
 */
import { createDurableJobStore, createMemoryJobStore, type JobStore } from "./job-journal.core";

export type StoreSelection = { store: JobStore; kind: "durable_journal" | "memory_fixture" };

export function createStoreFromEnv(env: Record<string, string | undefined>): StoreSelection {
  const dir = (env.MH_JOURNAL_DIR ?? "").trim();
  if (dir) return { store: createDurableJobStore({ dir }), kind: "durable_journal" };
  const strict =
    env.NODE_ENV === "production" || env.MH_REQUIRE_DURABLE === "1" || env.MH_ENV === "test-aws";
  if (strict) {
    throw new Error("MH_JOURNAL_DIR is required: refusing to serve jobs from a memory store");
  }
  return { store: createMemoryJobStore(), kind: "memory_fixture" };
}
