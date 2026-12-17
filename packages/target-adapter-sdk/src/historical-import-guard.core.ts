/**
 * Passport scale (section 03): a historical import creates LOCAL records only.
 * The Hub never activates a patient account, never builds a marketing audience and never links a person; the product
 * receiver reports counts and this guard turns any violation or unreconciled difference into a BLOCKER.
 * Product-agnostic and pure (no product imports). Evidence: FIXTURE_TESTED.
 */
import type { DomainFinding } from "./product-domain-validation.core";

export type HistoricalImportReport = {
  sourceRecords: number;
  imported: number;
  /** Rows refused by the receiver (blank or duplicate local number, invalid). */
  rejected: number;
  /** Rows held for human review instead of being written (ambiguous, duplicate files). */
  quarantined?: number;
  accountsActivated: number;
  marketingAudiencesCreated: number;
  personsLinked: number;
  /** Attachments whose parent row is missing; they are reported, never silently dropped. */
  orphanAttachments?: number;
  attachmentsKept?: number;
  attachmentsInSource?: number;
};

export type HistoricalImportVerdict = { ok: boolean; findings: DomainFinding[] };

const blocker = (code: string, message: string): DomainFinding => ({ domain: "identity", code, severity: "BLOCKER", message });

export function guardHistoricalImport(r: HistoricalImportReport): HistoricalImportVerdict {
  const findings: DomainFinding[] = [];
  const ints: [string, number | undefined][] = [
    ["sourceRecords", r.sourceRecords], ["imported", r.imported], ["rejected", r.rejected], ["accountsActivated", r.accountsActivated],
    ["marketingAudiencesCreated", r.marketingAudiencesCreated], ["personsLinked", r.personsLinked],
  ];
  for (const [name, v] of ints) {
    if (!Number.isInteger(v) || (v as number) < 0) findings.push(blocker("COUNT_INVALID", `${name} must be a non-negative integer`));
  }
  if (findings.length) return { ok: false, findings };
  if (r.accountsActivated !== 0) findings.push(blocker("IMPORT_ACTIVATED_ACCOUNTS", "a historical import must not activate accounts"));
  if (r.marketingAudiencesCreated !== 0) findings.push(blocker("IMPORT_CREATED_MARKETING_AUDIENCE", "a historical import must not create marketing audiences"));
  if (r.personsLinked !== 0) findings.push(blocker("IMPORT_LINKED_PERSONS", "linking happens only through a verified patient claim"));
  const accounted = r.imported + r.rejected + (r.quarantined ?? 0);
  if (accounted !== r.sourceRecords) {
    findings.push(blocker("COUNTS_DO_NOT_RECONCILE", `source ${r.sourceRecords} differs from imported+rejected+quarantined ${accounted}`));
  }
  if (r.attachmentsInSource !== undefined) {
    const seen = (r.attachmentsKept ?? 0) + (r.orphanAttachments ?? 0);
    if (seen !== r.attachmentsInSource) findings.push(blocker("ATTACHMENTS_DO_NOT_RECONCILE", `attachments in source ${r.attachmentsInSource} differs from kept+orphan ${seen}`));
  }
  return { ok: findings.length === 0, findings };
}
