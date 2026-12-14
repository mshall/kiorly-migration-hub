import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  BrowserFileImportProvider,
  listExecutionProviders,
  registerExecutionProvider,
} from "./execution-provider-sdk.core";

describe("Execution Provider SDK", () => {
  it("registers browser file provider without touching other providers", () => {
    registerExecutionProvider(new BrowserFileImportProvider());
    const list = listExecutionProviders();
    assert.equal(list.some((p) => p.providerId === "BROWSER_FILE_IMPORT"), true);
    assert.equal(list.find((p) => p.providerId === "BROWSER_FILE_IMPORT")?.requiresInstall, false);
  });
});
