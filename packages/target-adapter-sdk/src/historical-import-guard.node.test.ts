import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { guardHistoricalImport, type HistoricalImportReport } from "./historical-import-guard.core";

/** Synthetic 20,000-row receiver: deterministic, no product code. */
function syntheticReceiver(total: number): HistoricalImportReport {
  let imported = 0, rejected = 0, quarantined = 0;
  for (let i = 0; i < total; i++) {
    if (i % 100 === 99) rejected++; // blank local number
    else if (i % 200 === 150) rejected++; // repeats the previous number
    else if (i % 333 === 0) quarantined++; // ambiguous duplicate held for review
    else imported++;
  }
  return { sourceRecords: total, imported, rejected, quarantined, accountsActivated: 0, marketingAudiencesCreated: 0, personsLinked: 0, attachmentsInSource: 4_200, attachmentsKept: 4_000, orphanAttachments: 200 };
}

describe("historical import guard", () => {
  it("passes a reconciled 20,000-row import with zero activations", () => {
    const r = syntheticReceiver(20_000);
    const v = guardHistoricalImport(r);
    assert.equal(v.ok, true, JSON.stringify(v.findings));
    assert.equal(r.imported + r.rejected + (r.quarantined ?? 0), 20_000);
  });

  it("blocks any activation, marketing audience or automatic link", () => {
    const base = syntheticReceiver(1_000);
    for (const [k, code] of [["accountsActivated", "IMPORT_ACTIVATED_ACCOUNTS"], ["marketingAudiencesCreated", "IMPORT_CREATED_MARKETING_AUDIENCE"], ["personsLinked", "IMPORT_LINKED_PERSONS"]] as const) {
      const v = guardHistoricalImport({ ...base, [k]: 1 });
      assert.equal(v.ok, false);
      assert.ok(v.findings.some((f) => f.code === code && f.severity === "BLOCKER"));
    }
  });

  it("blocks unexplained differences in rows and attachments and invalid counts", () => {
    const base = syntheticReceiver(1_000);
    assert.ok(guardHistoricalImport({ ...base, imported: base.imported - 1 }).findings.some((f) => f.code === "COUNTS_DO_NOT_RECONCILE"));
    assert.ok(guardHistoricalImport({ ...base, attachmentsKept: 3_999 }).findings.some((f) => f.code === "ATTACHMENTS_DO_NOT_RECONCILE"));
    assert.ok(guardHistoricalImport({ ...base, imported: -1 }).findings.some((f) => f.code === "COUNT_INVALID"));
    assert.ok(guardHistoricalImport({ ...base, imported: 1.5 }).findings.some((f) => f.code === "COUNT_INVALID"));
  });
});
