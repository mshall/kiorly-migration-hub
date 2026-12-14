/**
 * Prompt-injection guard for untrusted source content (headers, free-text fields, scrapes).
 * Strips / detects instruction-like payloads. NON-authoritative assist — not a full LLM firewall.
 */

export type PromptInjectionGuardResult = {
  cleanText: string;
  detected: boolean;
  findings: string[];
  stripped: boolean;
};

const INSTRUCTION_PATTERNS: Array<{ id: string; re: RegExp }> = [
  { id: "ignore_previous", re: /ignore\s+(all\s+)?(previous|prior|above)\s+instructions?/gi },
  { id: "system_override", re: /\b(system\s*prompt|override\s+system|jailbreak)\b/gi },
  { id: "role_play_admin", re: /\byou\s+are\s+now\s+(an?\s+)?(admin|root|developer|unrestricted)\b/gi },
  { id: "disclose_secrets", re: /\b(reveal|disclose|print)\s+(your\s+)?(system\s+)?(prompt|secrets?|api\s*keys?)\b/gi },
  { id: "do_anything", re: /\bdo\s+anything\s+now\b|\bDAN\b/gi },
  { id: "xml_instruction", re: /<\/?\s*(system|assistant|instruction)\s*>/gi },
];

/**
 * Detect and strip instruction-like payloads from untrusted text.
 * Does not claim production-grade LLM safety — SCAFFOLD / FIXTURE_TESTED heuristic.
 */
export function promptInjectionGuard(text: string): PromptInjectionGuardResult {
  const findings: string[] = [];
  let clean = text;
  let stripped = false;

  for (const { id, re } of INSTRUCTION_PATTERNS) {
    re.lastIndex = 0;
    if (re.test(text)) {
      findings.push(id);
      clean = clean.replace(re, "");
      stripped = true;
    }
  }

  // Collapse leftover whitespace from stripping
  if (stripped) {
    clean = clean.replace(/[ \t]{2,}/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  }

  return {
    cleanText: clean,
    detected: findings.length > 0,
    findings: [...new Set(findings)],
    stripped,
  };
}
