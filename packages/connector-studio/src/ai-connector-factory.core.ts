/**
 * AI-assisted connector factory stub — NON-AUTHORITATIVE drafts only.
 * Reuses prompt-injection guard; never invents clinical values.
 */
import { promptInjectionGuard } from "@kiorly/migration-intelligence";
import {
  type ConnectorDraft,
  validateConnectorDraft,
  type DraftValidationResult,
} from "./connector-draft.schema";

export const AI_CONNECTOR_FACTORY_DISCLAIMER =
  "NON_AUTHORITATIVE: AI-assisted connector drafts are schema suggestions only; never invent clinical values; human review required; not CERTIFIED_FOR_SCOPE or AUTHORIZED_LIVE.";

export type AiConnectorFactoryInput = {
  draftId: string;
  vendorHint: string;
  productHint: string;
  sourceVersionHint: string;
  countries: string[];
  /** Untrusted free text (scrapes, tickets) — guarded for prompt injection. */
  freeTextHints?: string;
  entityHints?: Array<{ entityName: string; sourceFields: string[]; proposedTargetFields: string[] }>;
  executionProviders?: string[];
};

export type AiConnectorFactoryResult = {
  authoritative: false;
  inventsClinicalValues: false;
  disclaimer: string;
  promptInjection: { detected: boolean; findings: string[] };
  validation: DraftValidationResult;
  draft: ConnectorDraft | null;
  evidenceLabel: "SCAFFOLD";
};

/**
 * Produce a NON-AUTHORITATIVE connector draft and run validate-only.
 * Does not call a live model; heuristic assembly from hints only.
 */
export function draftConnectorWithAssist(input: AiConnectorFactoryInput): AiConnectorFactoryResult {
  const guard = promptInjectionGuard(input.freeTextHints ?? "");
  const notesParts = [
    AI_CONNECTOR_FACTORY_DISCLAIMER,
    guard.detected ? `prompt_injection_stripped:${guard.findings.join(",")}` : "",
    guard.cleanText ? `hint:${guard.cleanText.slice(0, 200)}` : "",
  ].filter(Boolean);

  const candidate = {
    draftId: input.draftId,
    vendor: input.vendorHint,
    product: input.productHint,
    sourceVersion: input.sourceVersionHint,
    countries: input.countries,
    supportedEntities: input.entityHints ?? [
      {
        entityName: "SYNTHETIC_ENTITY",
        sourceFields: ["id", "name"],
        proposedTargetFields: ["externalId", "displayName"],
      },
    ],
    supportedExecutionProviders: input.executionProviders ?? ["BROWSER_FILE_IMPORT", "HUMAN_ASSISTED"],
    notes: notesParts.join(" | "),
    inventsClinicalValues: false as const,
    authoritative: false as const,
    status: "DRAFT" as const,
  };

  const validation = validateConnectorDraft(candidate);
  return {
    authoritative: false,
    inventsClinicalValues: false,
    disclaimer: AI_CONNECTOR_FACTORY_DISCLAIMER,
    promptInjection: { detected: guard.detected, findings: guard.findings },
    validation,
    draft: validation.ok ? validation.draft : null,
    evidenceLabel: "SCAFFOLD",
  };
}
