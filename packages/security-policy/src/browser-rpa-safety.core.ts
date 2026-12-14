/**
 * Cloud Browser RPA action policy — AI may propose; this layer must approve.
 */

export type BrowserAction =
  | { type: "NAVIGATE"; url: string }
  | { type: "CLICK"; selector: string }
  | { type: "EXTRACT_DOM"; selector: string }
  | { type: "EXTRACT_TABLE"; selector: string }
  | { type: "DOWNLOAD_APPROVED_REPORT"; selector: string }
  | { type: "TYPE"; selector: string; value: string; isCredential?: boolean }
  | { type: "DESTRUCTIVE"; name: string }
  | { type: "FINANCIAL_TRANSACTION"; name: string }
  | { type: "MODIFY_PATIENT_RECORD"; name: string }
  | { type: "ADMIN_CHANGE"; name: string };

export type ActionDecision =
  | { allowed: true }
  | { allowed: false; reason: string };

const BLOCKED_TYPES = new Set([
  "DESTRUCTIVE",
  "FINANCIAL_TRANSACTION",
  "MODIFY_PATIENT_RECORD",
  "ADMIN_CHANGE",
]);

export function evaluateBrowserAction(
  action: BrowserAction,
  ctx: { approvedOrigins: string[]; allowCredentialEntry: boolean },
): ActionDecision {
  if (BLOCKED_TYPES.has(action.type)) {
    return { allowed: false, reason: `blocked_action:${action.type}` };
  }
  if (action.type === "NAVIGATE") {
    try {
      const host = new URL(action.url).origin;
      if (!ctx.approvedOrigins.includes(host)) {
        return { allowed: false, reason: "origin_not_approved" };
      }
    } catch {
      return { allowed: false, reason: "invalid_url" };
    }
  }
  if (action.type === "TYPE" && action.isCredential && !ctx.allowCredentialEntry) {
    return { allowed: false, reason: "credential_entry_not_in_interactive_auth" };
  }
  return { allowed: true };
}

/** Block cloud metadata / SSRF targets. */
export function isForbiddenEgressHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (h === "169.254.169.254" || h === "metadata.google.internal") return true;
  if (h.endsWith(".internal") || h === "localhost" || h === "127.0.0.1") return true;
  return false;
}
