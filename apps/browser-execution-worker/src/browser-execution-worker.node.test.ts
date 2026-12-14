import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createServer } from "node:http";
import { InMemoryBrowserSessionStore, MockBrowserExecutor } from "@kiorly/migration-cloud-browser-rpa";

/**
 * Lightweight HTTP fixture mirroring main.ts routes — avoids binding a long-lived port in unit tests.
 */
function createWorkerApp() {
  const mock = new MockBrowserExecutor();
  const store = new InMemoryBrowserSessionStore({ executor: mock });

  const server = createServer(async (req, res) => {
    const url = req.url ?? "/";
    const method = req.method ?? "GET";

    if (method === "GET" && (url === "/health" || url === "/health/live")) {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          status: "ok",
          service: "kiorly-browser-execution-worker",
          evidence: "SCAFFOLD",
          playwright: "not_launched",
        }),
      );
      return;
    }

    if (method === "POST" && url === "/sessions") {
      const chunks: Buffer[] = [];
      for await (const c of req) chunks.push(c as Buffer);
      const raw = Buffer.concat(chunks).toString("utf8");
      let body: {
        jobId?: string;
        tenantRef?: string;
        residencyCell?: string;
        approvedOrigins?: string[];
      };
      try {
        body = raw ? JSON.parse(raw) : {};
      } catch {
        res.writeHead(400, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: "invalid_json" }));
        return;
      }
      if (!body.jobId || !body.tenantRef || !body.residencyCell || !Array.isArray(body.approvedOrigins)) {
        res.writeHead(400, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: "invalid_body" }));
        return;
      }
      const result = store.createSession({
        jobId: body.jobId,
        tenantRef: body.tenantRef,
        residencyCell: body.residencyCell,
        approvedOrigins: body.approvedOrigins,
      });
      if (!result.ok) {
        res.writeHead(500, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: result.code }));
        return;
      }
      res.writeHead(201, { "content-type": "application/json" });
      res.end(JSON.stringify({ session: result.value, executor: "mock_record_only" }));
      return;
    }

    res.writeHead(404, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: "not_found" }));
  });

  return { server, store, mock };
}

async function listen(server: ReturnType<typeof createServer>): Promise<{ port: number; close: () => Promise<void> }> {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  assert.ok(addr && typeof addr === "object");
  return {
    port: addr.port,
    close: () =>
      new Promise((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}

describe("browser-execution-worker HTTP", () => {
  it("GET /health returns ok without Playwright", async () => {
    const { server } = createWorkerApp();
    const { port, close } = await listen(server);
    try {
      const res = await fetch(`http://127.0.0.1:${port}/health`);
      assert.equal(res.status, 200);
      const body = (await res.json()) as { status: string; playwright: string; evidence: string };
      assert.equal(body.status, "ok");
      assert.equal(body.playwright, "not_launched");
      assert.equal(body.evidence, "SCAFFOLD");
    } finally {
      await close();
    }
  });

  it("POST /sessions creates ephemeral session", async () => {
    const { server } = createWorkerApp();
    const { port, close } = await listen(server);
    try {
      const res = await fetch(`http://127.0.0.1:${port}/sessions`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          jobId: "job-http-1",
          tenantRef: "tenant-synth",
          residencyCell: "eu-central-1",
          approvedOrigins: ["https://legacy.example"],
        }),
      });
      assert.equal(res.status, 201);
      const body = (await res.json()) as {
        session: { jobId: string; status: string; sessionId: string };
        executor: string;
      };
      assert.equal(body.session.jobId, "job-http-1");
      assert.equal(body.session.status, "ACTIVE");
      assert.ok(body.session.sessionId.startsWith("cbr-"));
      assert.equal(body.executor, "mock_record_only");
    } finally {
      await close();
    }
  });

  it("POST /sessions rejects incomplete body", async () => {
    const { server } = createWorkerApp();
    const { port, close } = await listen(server);
    try {
      const res = await fetch(`http://127.0.0.1:${port}/sessions`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jobId: "only" }),
      });
      assert.equal(res.status, 400);
    } finally {
      await close();
    }
  });
});
