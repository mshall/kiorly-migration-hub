/**
 * Cloud Browser execution worker — Wave 2 skeleton.
 * Accepts session create + health; does not launch Playwright browsers.
 */
import { createServer } from "node:http";
import { InMemoryBrowserSessionStore, MockBrowserExecutor } from "@kiorly/migration-cloud-browser-rpa";

const port = Number(process.env.MH_BROWSER_WORKER_PORT ?? 3041);
const mock = new MockBrowserExecutor();
const store = new InMemoryBrowserSessionStore({ executor: mock });

function readJson(req: import("node:http").IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch (e) {
        reject(e);
      }
    });
    req.on("error", reject);
  });
}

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
    try {
      const body = (await readJson(req)) as {
        jobId?: string;
        tenantRef?: string;
        residencyCell?: string;
        approvedOrigins?: string[];
        ttlMs?: number;
        allowCredentialEntry?: boolean;
      };
      if (!body.jobId || !body.tenantRef || !body.residencyCell || !Array.isArray(body.approvedOrigins)) {
        res.writeHead(400, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: "invalid_body", required: ["jobId", "tenantRef", "residencyCell", "approvedOrigins"] }));
        return;
      }
      const result = store.createSession({
        jobId: body.jobId,
        tenantRef: body.tenantRef,
        residencyCell: body.residencyCell,
        approvedOrigins: body.approvedOrigins,
        ttlMs: body.ttlMs,
        allowCredentialEntry: body.allowCredentialEntry,
      });
      if (!result.ok) {
        res.writeHead(500, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: result.code, message: result.message }));
        return;
      }
      res.writeHead(201, { "content-type": "application/json" });
      res.end(JSON.stringify({ session: result.value, executor: "mock_record_only" }));
      return;
    } catch {
      res.writeHead(400, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: "invalid_json" }));
      return;
    }
  }

  res.writeHead(404, { "content-type": "application/json" });
  res.end(JSON.stringify({ error: "not_found" }));
});

server.listen(port, "127.0.0.1", () => {
  // eslint-disable-next-line no-console
  console.log(`Browser execution worker listening on http://127.0.0.1:${port}`);
});

export { server, store, mock };
