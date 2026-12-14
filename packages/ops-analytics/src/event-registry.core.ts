/**
 * Operational analytics event names registry — FIXTURE_TESTED registry only.
 * No live telemetry sink in this wave.
 */

export type OpsAnalyticsEventName =
  | "mh.job.created"
  | "mh.job.transitioned"
  | "mh.job.listed"
  | "mh.authz.denied"
  | "mh.cutover.rehearsal"
  | "mh.rollback.rehearsal"
  | "mh.connector.draft_validated"
  | "mh.connector.ai_draft_generated"
  | "mh.switch.quotation_estimated"
  | "mh.compatibility.estimated"
  | "mh.residency.blocked"
  | "mh.region.preferred";

export type OpsAnalyticsEventDef = {
  name: OpsAnalyticsEventName;
  description: string;
  piiAllowed: false;
  sinkRequired: false;
};

export const OPS_ANALYTICS_EVENTS: readonly OpsAnalyticsEventDef[] = [
  { name: "mh.job.created", description: "Synthetic job created", piiAllowed: false, sinkRequired: false },
  { name: "mh.job.transitioned", description: "Job stage transition", piiAllowed: false, sinkRequired: false },
  { name: "mh.job.listed", description: "Job list requested", piiAllowed: false, sinkRequired: false },
  { name: "mh.authz.denied", description: "Authz gate denied", piiAllowed: false, sinkRequired: false },
  { name: "mh.cutover.rehearsal", description: "Cutover rehearsal executed", piiAllowed: false, sinkRequired: false },
  { name: "mh.rollback.rehearsal", description: "Rollback rehearsal executed", piiAllowed: false, sinkRequired: false },
  {
    name: "mh.connector.draft_validated",
    description: "Connector Studio validate-only",
    piiAllowed: false,
    sinkRequired: false,
  },
  {
    name: "mh.connector.ai_draft_generated",
    description: "AI connector factory draft",
    piiAllowed: false,
    sinkRequired: false,
  },
  {
    name: "mh.switch.quotation_estimated",
    description: "Switch quotation estimate",
    piiAllowed: false,
    sinkRequired: false,
  },
  {
    name: "mh.compatibility.estimated",
    description: "Compatibility/cost estimate",
    piiAllowed: false,
    sinkRequired: false,
  },
  { name: "mh.residency.blocked", description: "Residency fail-closed", piiAllowed: false, sinkRequired: false },
  { name: "mh.region.preferred", description: "Regional routing preference", piiAllowed: false, sinkRequired: false },
] as const;

const BY_NAME = new Map(OPS_ANALYTICS_EVENTS.map((e) => [e.name, e]));

export function isOpsAnalyticsEventName(name: string): name is OpsAnalyticsEventName {
  return BY_NAME.has(name as OpsAnalyticsEventName);
}

export function getOpsAnalyticsEvent(name: OpsAnalyticsEventName): OpsAnalyticsEventDef {
  return BY_NAME.get(name)!;
}

export function listOpsAnalyticsEventNames(): OpsAnalyticsEventName[] {
  return OPS_ANALYTICS_EVENTS.map((e) => e.name);
}

/**
 * Emit stub — records locally for fixtures; never ships to a live sink.
 */
export type EmittedOpsEvent = {
  name: OpsAnalyticsEventName;
  at: string;
  props: Record<string, string | number | boolean | null>;
};

export function createInMemoryAnalyticsSink() {
  const events: EmittedOpsEvent[] = [];
  return {
    emit(name: OpsAnalyticsEventName, props: EmittedOpsEvent["props"] = {}): EmittedOpsEvent {
      if (!isOpsAnalyticsEventName(name)) {
        throw new Error(`unknown_event:${name}`);
      }
      const row: EmittedOpsEvent = { name, at: new Date().toISOString(), props };
      events.push(row);
      return row;
    },
    list(): readonly EmittedOpsEvent[] {
      return events;
    },
    evidenceLabel: "FIXTURE_TESTED" as const,
    liveSink: false as const,
  };
}
