/**
 * Visual mapping studio — pure engine (UI binds later).
 * Critical clinical/financial mappings require explicit verification.
 */

export type FieldRisk = "LOW" | "CLINICAL" | "FINANCIAL" | "IDENTITY";

export type MappingSuggestion = {
  sourceField: string;
  targetField: string;
  confidence: number;
  risk: FieldRisk;
  requiresExplicitApproval: boolean;
};

export type MappingEdge = {
  sourceField: string;
  targetField: string;
  transformId: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
};

export type MappingPlan = {
  version: string;
  edges: MappingEdge[];
  unmappedSource: string[];
  unmappedTarget: string[];
};

const CLINICAL = /diagnos|allerg|medicat|dose|prescription|vital|result|procedure/i;
const FINANCIAL = /amount|price|balance|invoice|payment|tax|currency|cost/i;
const IDENTITY = /national.?id|passport|ssn|mrn|patient.?id|phone|email/i;

export function classifyRisk(field: string): FieldRisk {
  if (CLINICAL.test(field)) return "CLINICAL";
  if (FINANCIAL.test(field)) return "FINANCIAL";
  if (IDENTITY.test(field)) return "IDENTITY";
  return "LOW";
}

export function suggestMappings(sourceFields: string[], targetFields: string[]): MappingSuggestion[] {
  const out: MappingSuggestion[] = [];
  const targets = new Set(targetFields.map((t) => t.toLowerCase()));
  for (const s of sourceFields) {
    const sl = s.toLowerCase().replace(/[^a-z0-9]/g, "");
    let best: { t: string; conf: number } | null = null;
    for (const t of targetFields) {
      const tl = t.toLowerCase().replace(/[^a-z0-9]/g, "");
      let conf = 0;
      if (sl === tl) conf = 0.95;
      else if (sl.includes(tl) || tl.includes(sl)) conf = 0.7;
      else if (sl.slice(0, 4) === tl.slice(0, 4) && sl.length > 3) conf = 0.45;
      if (!best || conf > best.conf) best = { t, conf };
    }
    if (best && best.conf >= 0.45 && targets.has(best.t.toLowerCase())) {
      const risk = classifyRisk(s) === "LOW" ? classifyRisk(best.t) : classifyRisk(s);
      out.push({
        sourceField: s,
        targetField: best.t,
        confidence: best.conf,
        risk,
        requiresExplicitApproval: risk !== "LOW" || best.conf < 0.85,
      });
    }
  }
  return out;
}

export function buildPlan(
  sourceFields: string[],
  targetFields: string[],
  approved: Array<{ sourceField: string; targetField: string; transformId?: string | null; approvedBy: string }>,
  nowIso: string,
): MappingPlan {
  const edges: MappingEdge[] = approved.map((a) => ({
    sourceField: a.sourceField,
    targetField: a.targetField,
    transformId: a.transformId ?? null,
    approvedBy: a.approvedBy,
    approvedAt: nowIso,
  }));
  const mappedS = new Set(edges.map((e) => e.sourceField));
  const mappedT = new Set(edges.map((e) => e.targetField));
  return {
    version: "1",
    edges,
    unmappedSource: sourceFields.filter((s) => !mappedS.has(s)),
    unmappedTarget: targetFields.filter((t) => !mappedT.has(t)),
  };
}

/** Bulk approve only LOW-risk high-confidence suggestions. */
export function bulkApproveSafe(
  suggestions: MappingSuggestion[],
  approvedBy: string,
  nowIso: string,
): MappingEdge[] {
  return suggestions
    .filter((s) => !s.requiresExplicitApproval && s.risk === "LOW" && s.confidence >= 0.85)
    .map((s) => ({
      sourceField: s.sourceField,
      targetField: s.targetField,
      transformId: null,
      approvedBy,
      approvedAt: nowIso,
    }));
}
