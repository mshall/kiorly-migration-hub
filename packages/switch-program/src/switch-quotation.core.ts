/**
 * Kiorly Switch quotation — estimates only; never guaranteed fixed cost.
 */

export type QuotationInput = {
  countryCode: string;
  productId: string;
  branchCount: number;
  estimatedRecords: number | null;
  connectorMaturity: "UNKNOWN" | "FIXTURE_TESTED" | "CERTIFIED_FOR_SCOPE" | "AUTHORIZED_LIVE";
  executionProvider: string;
  requiresHumanAssist: boolean;
  requiresOcr: boolean;
  requiresCloudBrowser: boolean;
};

export type CostBreakdown = {
  infrastructure: number;
  cloudBrowser: number;
  ocr: number;
  storage: number;
  humanReview: number;
  specialist: number;
  cutoverSupport: number;
  totalInternal: number;
  confidence: "LOW" | "MEDIUM" | "HIGH";
  disclaimer: string;
};

const DISCLAIMER =
  "Estimate only — not a guaranteed fixed price. Confidence reflects connector evidence.";

export function estimateSwitchCost(input: QuotationInput): CostBreakdown {
  const branches = Math.max(1, input.branchCount);
  const records = input.estimatedRecords ?? 0;
  const unknownVolume = input.estimatedRecords === null;

  let infrastructure = 25 * branches;
  let cloudBrowser = input.requiresCloudBrowser ? 40 * branches : 0;
  let ocr = input.requiresOcr ? 30 * branches : 0;
  let storage = unknownVolume ? 20 : Math.min(200, Math.ceil(records / 50_000) * 5);
  let humanReview = input.requiresHumanAssist ? 150 * branches : 40 * branches;
  let specialist = input.connectorMaturity === "UNKNOWN" || input.connectorMaturity === "FIXTURE_TESTED" ? 200 : 50;
  let cutoverSupport = 75 * branches;

  if (input.executionProvider === "WINDOWS_DESKTOP_AGENT") specialist += 100;

  const totalInternal =
    infrastructure + cloudBrowser + ocr + storage + humanReview + specialist + cutoverSupport;

  let confidence: CostBreakdown["confidence"] = "LOW";
  if (input.connectorMaturity === "AUTHORIZED_LIVE" && !unknownVolume) confidence = "HIGH";
  else if (input.connectorMaturity === "CERTIFIED_FOR_SCOPE" && !unknownVolume) confidence = "MEDIUM";

  return {
    infrastructure,
    cloudBrowser,
    ocr,
    storage,
    humanReview,
    specialist,
    cutoverSupport,
    totalInternal,
    confidence,
    disclaimer: DISCLAIMER,
  };
}
