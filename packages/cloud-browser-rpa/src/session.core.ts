/**
 * Ephemeral Cloud Browser RPA session model (in-memory).
 * Does not launch real Playwright browsers — use MockBrowserExecutor for FIXTURE_TESTED paths.
 * AI may propose actions; evaluateBrowserAction + isForbiddenEgressHost must approve.
 */
import {
  evaluateBrowserAction,
  isForbiddenEgressHost,
  type BrowserAction,
  type ActionDecision,
} from "@kiorly/migration-security-policy";
import { MockBrowserExecutor } from "./mock-executor.core";

export type SessionStatus = "ACTIVE" | "PAUSED" | "TERMINATED" | "EXPIRED";

export type EphemeralBrowserSession = {
  sessionId: string;
  jobId: string;
  tenantRef: string;
  residencyCell: string;
  approvedOrigins: string[];
  expiresAt: string;
  status: SessionStatus;
  createdAt: string;
  lastActivityAt: string;
  allowCredentialEntry: boolean;
};

export type CreateSessionInput = {
  jobId: string;
  tenantRef: string;
  residencyCell: string;
  approvedOrigins: string[];
  /** TTL in ms from now; default 15 minutes. */
  ttlMs?: number;
  allowCredentialEntry?: boolean;
  now?: Date;
};

export type SessionResult<T> =
  | { ok: true; value: T }
  | { ok: false; code: "NOT_FOUND" | "INVALID_STATE" | "EXPIRED" | "POLICY_DENIED" | "FORBIDDEN_EGRESS"; message: string };

export type IntendedActionRecord = {
  sessionId: string;
  action: BrowserAction;
  decision: ActionDecision;
  recordedAt: string;
};

/** Executor interface — real Playwright optional; mock records intents. */
export interface BrowserActionExecutor {
  execute(session: EphemeralBrowserSession, action: BrowserAction): Promise<{ recorded: boolean; detail?: string }>;
}

const DEFAULT_TTL_MS = 15 * 60 * 1000;
const DEFAULT_IDLE_MS = 5 * 60 * 1000;

let seq = 0;

function nextSessionId(jobId: string): string {
  seq += 1;
  return `cbr-${jobId}-${seq}`;
}

export class InMemoryBrowserSessionStore {
  private readonly sessions = new Map<string, EphemeralBrowserSession>();
  private readonly intendedActions: IntendedActionRecord[] = [];
  private readonly executor: BrowserActionExecutor;
  private readonly idleTimeoutMs: number;

  constructor(opts?: { executor?: BrowserActionExecutor; idleTimeoutMs?: number }) {
    this.executor = opts?.executor ?? new MockBrowserExecutor();
    this.idleTimeoutMs = opts?.idleTimeoutMs ?? DEFAULT_IDLE_MS;
  }

  createSession(input: CreateSessionInput): SessionResult<EphemeralBrowserSession> {
    const now = input.now ?? new Date();
    const ttl = input.ttlMs ?? DEFAULT_TTL_MS;
    const session: EphemeralBrowserSession = {
      sessionId: nextSessionId(input.jobId),
      jobId: input.jobId,
      tenantRef: input.tenantRef,
      residencyCell: input.residencyCell,
      approvedOrigins: [...input.approvedOrigins],
      expiresAt: new Date(now.getTime() + ttl).toISOString(),
      status: "ACTIVE",
      createdAt: now.toISOString(),
      lastActivityAt: now.toISOString(),
      allowCredentialEntry: input.allowCredentialEntry ?? false,
    };
    this.sessions.set(session.sessionId, session);
    return { ok: true, value: { ...session } };
  }

  getSession(sessionId: string): EphemeralBrowserSession | undefined {
    const s = this.sessions.get(sessionId);
    return s ? { ...s } : undefined;
  }

  listSessions(): EphemeralBrowserSession[] {
    return [...this.sessions.values()].map((s) => ({ ...s }));
  }

  pause(sessionId: string, now = new Date()): SessionResult<EphemeralBrowserSession> {
    return this.transition(sessionId, "PAUSED", ["ACTIVE"], now);
  }

  resume(sessionId: string, now = new Date()): SessionResult<EphemeralBrowserSession> {
    return this.transition(sessionId, "ACTIVE", ["PAUSED"], now);
  }

  terminate(sessionId: string, now = new Date()): SessionResult<EphemeralBrowserSession> {
    return this.transition(sessionId, "TERMINATED", ["ACTIVE", "PAUSED", "EXPIRED"], now);
  }

  /**
   * Expire sessions past expiresAt or idle longer than idleTimeoutMs while ACTIVE.
   * Returns ids that transitioned to EXPIRED.
   */
  idleTimeout(now = new Date()): string[] {
    const expiredIds: string[] = [];
    for (const s of this.sessions.values()) {
      if (s.status === "TERMINATED" || s.status === "EXPIRED") continue;
      const pastHardExpiry = new Date(s.expiresAt).getTime() <= now.getTime();
      const idleMs = now.getTime() - new Date(s.lastActivityAt).getTime();
      const pastIdle = s.status === "ACTIVE" && idleMs >= this.idleTimeoutMs;
      if (pastHardExpiry || pastIdle) {
        s.status = "EXPIRED";
        s.lastActivityAt = now.toISOString();
        expiredIds.push(s.sessionId);
      }
    }
    return expiredIds;
  }

  /**
   * Policy-gated action dispatch. Blocks SSRF / metadata hosts before executor runs.
   * Never invents clinical values; only records/executes approved browser intents.
   */
  async proposeAction(
    sessionId: string,
    action: BrowserAction,
    now = new Date(),
  ): Promise<SessionResult<IntendedActionRecord>> {
    this.idleTimeout(now);
    const session = this.sessions.get(sessionId);
    if (!session) return { ok: false, code: "NOT_FOUND", message: "session_not_found" };
    if (session.status === "EXPIRED") {
      return { ok: false, code: "EXPIRED", message: "session_expired" };
    }
    if (session.status !== "ACTIVE") {
      return { ok: false, code: "INVALID_STATE", message: `session_${session.status.toLowerCase()}` };
    }

    if (action.type === "NAVIGATE") {
      try {
        const hostname = new URL(action.url).hostname;
        if (isForbiddenEgressHost(hostname)) {
          const record: IntendedActionRecord = {
            sessionId,
            action,
            decision: { allowed: false, reason: "forbidden_egress_host" },
            recordedAt: now.toISOString(),
          };
          this.intendedActions.push(record);
          return { ok: false, code: "FORBIDDEN_EGRESS", message: `forbidden_host:${hostname}` };
        }
      } catch {
        return { ok: false, code: "POLICY_DENIED", message: "invalid_url" };
      }
    }

    const decision = evaluateBrowserAction(action, {
      approvedOrigins: session.approvedOrigins,
      allowCredentialEntry: session.allowCredentialEntry,
    });

    const record: IntendedActionRecord = {
      sessionId,
      action,
      decision,
      recordedAt: now.toISOString(),
    };
    this.intendedActions.push(record);

    if (!decision.allowed) {
      return { ok: false, code: "POLICY_DENIED", message: decision.reason };
    }

    session.lastActivityAt = now.toISOString();
    await this.executor.execute(session, action);
    return { ok: true, value: record };
  }

  listIntendedActions(sessionId?: string): IntendedActionRecord[] {
    if (!sessionId) return [...this.intendedActions];
    return this.intendedActions.filter((a) => a.sessionId === sessionId);
  }

  private transition(
    sessionId: string,
    next: SessionStatus,
    from: SessionStatus[],
    now: Date,
  ): SessionResult<EphemeralBrowserSession> {
    this.idleTimeout(now);
    const session = this.sessions.get(sessionId);
    if (!session) return { ok: false, code: "NOT_FOUND", message: "session_not_found" };
    if (session.status === "EXPIRED" && next !== "TERMINATED") {
      return { ok: false, code: "EXPIRED", message: "session_expired" };
    }
    if (!from.includes(session.status)) {
      return { ok: false, code: "INVALID_STATE", message: `cannot_${next.toLowerCase()}_from_${session.status}` };
    }
    session.status = next;
    session.lastActivityAt = now.toISOString();
    return { ok: true, value: { ...session } };
  }
}
