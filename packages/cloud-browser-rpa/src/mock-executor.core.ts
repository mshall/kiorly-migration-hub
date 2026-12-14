/**
 * Mock Playwright-oriented executor — records intended actions without launching browsers.
 * Evidence: FIXTURE_TESTED (no real Chromium/Playwright dependency required).
 */
import type { BrowserAction } from "@kiorly/migration-security-policy";
import type { BrowserActionExecutor, EphemeralBrowserSession } from "./session.core";

export type RecordedIntent = {
  sessionId: string;
  jobId: string;
  action: BrowserAction;
  at: string;
};

export class MockBrowserExecutor implements BrowserActionExecutor {
  readonly intents: RecordedIntent[] = [];

  async execute(
    session: EphemeralBrowserSession,
    action: BrowserAction,
  ): Promise<{ recorded: boolean; detail?: string }> {
    this.intents.push({
      sessionId: session.sessionId,
      jobId: session.jobId,
      action,
      at: new Date().toISOString(),
    });
    return { recorded: true, detail: "mock_no_browser" };
  }

  clear(): void {
    this.intents.length = 0;
  }
}
