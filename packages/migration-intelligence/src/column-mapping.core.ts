/**
 * NON-authoritative AI assist stubs for column mapping suggestions.
 * Never invents clinical cell values — only suggests source→target column pairs with confidence.
 * Evidence: SCAFFOLD / FIXTURE_TESTED (heuristic stub, not a live model).
 */

export type ColumnMappingSuggestion = {
  sourceColumn: string;
  targetColumn: string;
  confidence: number;
  method: "EXACT" | "NORMALIZED" | "TOKEN_OVERLAP" | "UNMAPPED";
  /** Always false for this stub — clinical values are never generated. */
  inventsClinicalValues: false;
};

export type SuggestColumnMappingsResult = {
  suggestions: ColumnMappingSuggestion[];
  authoritative: false;
  disclaimer: string;
};

const DISCLAIMER =
  "NON_AUTHORITATIVE: suggestions assist mapping review only; never invent clinical values; human/policy must approve.";

/** Heuristic synonyms only — maps column *names*, never invents cell/clinical values. */
const SYNONYMS: ReadonlyMap<string, string> = new Map(
  Object.entries({
    patient_name: "fullname",
    pat_nm: "fullname",
    name: "fullname",
    full_name: "fullname",
    dob: "dateofbirth",
    date_of_birth: "dateofbirth",
    birth_date: "dateofbirth",
    phone_number: "phone",
    mobile: "phone",
    tel: "phone",
    e_mail: "email",
  }),
);

function normalize(col: string): string {
  return col.trim().toLowerCase().replace(/[\s\-]+/g, "_");
}

function compact(col: string): string {
  return normalize(col).replace(/_/g, "");
}

function tokens(col: string): Set<string> {
  return new Set(
    normalize(col)
      .split(/[_\W]+/)
      .filter((t) => t.length > 1),
  );
}

function overlapScore(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let hit = 0;
  for (const t of a) if (b.has(t)) hit += 1;
  return hit / Math.max(a.size, b.size);
}

/**
 * Suggest column mappings. Returns confidence scores only — never fabricates patient/clinical values.
 */
export function suggestColumnMappings(
  sourceCols: string[],
  targetCols: string[],
): SuggestColumnMappingsResult {
  const usedTargets = new Set<string>();
  const suggestions: ColumnMappingSuggestion[] = [];

  for (const source of sourceCols) {
    const normSource = normalize(source);
    const compactSource = compact(source);
    const synonymTarget = SYNONYMS.get(normSource);
    let best: ColumnMappingSuggestion | null = null;

    for (const target of targetCols) {
      if (usedTargets.has(target)) continue;
      if (source === target) {
        best = {
          sourceColumn: source,
          targetColumn: target,
          confidence: 1,
          method: "EXACT",
          inventsClinicalValues: false,
        };
        break;
      }
      if (normSource === normalize(target) || compactSource === compact(target)) {
        best = {
          sourceColumn: source,
          targetColumn: target,
          confidence: 0.95,
          method: "NORMALIZED",
          inventsClinicalValues: false,
        };
        break;
      }
      if (synonymTarget && synonymTarget === compact(target)) {
        best = {
          sourceColumn: source,
          targetColumn: target,
          confidence: 0.88,
          method: "TOKEN_OVERLAP",
          inventsClinicalValues: false,
        };
        break;
      }
      const score = overlapScore(tokens(source), tokens(target));
      if (score >= 0.5 && (!best || score > best.confidence)) {
        best = {
          sourceColumn: source,
          targetColumn: target,
          confidence: Math.min(0.85, 0.5 + score * 0.35),
          method: "TOKEN_OVERLAP",
          inventsClinicalValues: false,
        };
      }
    }

    if (best && best.method !== "UNMAPPED") {
      usedTargets.add(best.targetColumn);
      suggestions.push(best);
    } else {
      suggestions.push({
        sourceColumn: source,
        targetColumn: "",
        confidence: 0,
        method: "UNMAPPED",
        inventsClinicalValues: false,
      });
    }
  }

  return {
    suggestions,
    authoritative: false,
    disclaimer: DISCLAIMER,
  };
}
