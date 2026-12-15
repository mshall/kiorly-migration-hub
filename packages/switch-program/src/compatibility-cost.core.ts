/**
 * Migration compatibility / cost estimate stub — not a fixed price.
 * Aligns with Switch quotation disclaimer style.
 */
import { estimateSwitchCost, type QuotationInput, type CostBreakdown } from "./switch-quotation.core";

export type CompatibilityDimension =
  | "CONNECTOR_MATURITY"
  | "EXECUTION_PROVIDER"
  | "COUNTRY_PACK"
  | "TARGET_ADAPTER"
  | "DATA_VOLUME"
  | "HUMAN_ASSIST";

export type CompatibilityFinding = {
  dimension: CompatibilityDimension;
  score: number | null;
  note: string;
};

export type CompatibilityCostEstimate = {
  compatibilityScore: number | null;
  findings: CompatibilityFinding[];
  cost: CostBreakdown;
  fixedPrice: false;
  disclaimer: string;
  evidenceLabel: "FIXTURE_TESTED";
};

const DISCLAIMER =
  "Estimate only — not a guaranteed fixed price. Compatibility score is fixture/heuristic evidence, not a commercial commitment.";

export type CompatibilityCostInput = QuotationInput & {
  countryPackStatus: "MISSING" | "FOUNDATION" | "LEGAL_REVIEW" | "AUTHORIZED_LIVE";
  targetAdapterStatus: "MISSING" | "SCAFFOLD" | "FIXTURE_TESTED" | "AUTHORIZED_LIVE";
};

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n));
}

/**
 * Combine Switch cost estimate with a coarse compatibility score.
 * Unknown volume / foundation packs keep confidence and score low.
 */
export function estimateCompatibilityAndCost(input: CompatibilityCostInput): CompatibilityCostEstimate {
  const cost = estimateSwitchCost(input);
  const findings: CompatibilityFinding[] = [];

  const maturityScore =
    input.connectorMaturity === "AUTHORIZED_LIVE"
      ? 1
      : input.connectorMaturity === "CERTIFIED_FOR_SCOPE"
        ? 0.75
        : input.connectorMaturity === "FIXTURE_TESTED"
          ? 0.45
          : null;
  findings.push({
    dimension: "CONNECTOR_MATURITY",
    score: maturityScore,
    note: `connector:${input.connectorMaturity}`,
  });

  const countryScore =
    input.countryPackStatus === "AUTHORIZED_LIVE"
      ? 1
      : input.countryPackStatus === "LEGAL_REVIEW"
        ? 0.4
        : input.countryPackStatus === "FOUNDATION"
          ? 0.2
          : null;
  findings.push({
    dimension: "COUNTRY_PACK",
    score: countryScore,
    note: `country_pack:${input.countryPackStatus}`,
  });

  const adapterScore =
    input.targetAdapterStatus === "AUTHORIZED_LIVE"
      ? 1
      : input.targetAdapterStatus === "FIXTURE_TESTED"
        ? 0.6
        : input.targetAdapterStatus === "SCAFFOLD"
          ? 0.25
          : null;
  findings.push({
    dimension: "TARGET_ADAPTER",
    score: adapterScore,
    note: `adapter:${input.targetAdapterStatus}`,
  });

  const volumeScore = input.estimatedRecords == null ? null : clamp01(1 - Math.min(1, input.estimatedRecords / 5_000_000));
  findings.push({
    dimension: "DATA_VOLUME",
    score: volumeScore,
    note: input.estimatedRecords == null ? "volume_unknown" : `records:${input.estimatedRecords}`,
  });

  findings.push({
    dimension: "EXECUTION_PROVIDER",
    score: 0.5,
    note: `provider:${input.executionProvider}`,
  });

  findings.push({
    dimension: "HUMAN_ASSIST",
    score: input.requiresHumanAssist ? 0.35 : 0.7,
    note: input.requiresHumanAssist ? "human_assist_required" : "low_human_assist",
  });

  const known = findings.map((f) => f.score).filter((s): s is number => s != null);
  const compatibilityScore =
    known.length === 0 ? null : clamp01(known.reduce((a, b) => a + b, 0) / findings.length);

  return {
    compatibilityScore,
    findings,
    cost: { ...cost, disclaimer: DISCLAIMER },
    fixedPrice: false,
    disclaimer: DISCLAIMER,
    evidenceLabel: "FIXTURE_TESTED",
  };
}
