/**
 * Independent Migration Hub API entry — Wave 0 skeleton.
 * Full Nest wiring lands in Wave 1; this binary proves deployable independence.
 */
import { createServer } from "node:http";
import { MIGRATION_HUB_FLAG } from "@kiorly/migration-core";
import { listTargetProducts, registerTargetAdapter, SyntheticFutureProductAdapter } from "@kiorly/migration-target-adapter-sdk";
import { EG_FOUNDATION, XX_SYNTHETIC, registerCountryPack } from "@kiorly/migration-country-policy-sdk";
import { BrowserFileImportProvider, registerExecutionProvider, listExecutionProviders } from "@kiorly/migration-execution-provider-sdk";

registerTargetAdapter(new SyntheticFutureProductAdapter());
registerCountryPack(EG_FOUNDATION);
registerCountryPack(XX_SYNTHETIC);
registerExecutionProvider(new BrowserFileImportProvider());

const port = Number(process.env.MH_API_PORT ?? 3040);

const server = createServer((req, res) => {
  const url = req.url ?? "/";
  if (url === "/health/live" || url === "/api/v1/migration/health/live") {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ status: "ok", service: "kiorly-migration-hub" }));
    return;
  }
  if (url === "/api/v1/migration/ready" || url === "/health/ready") {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(
      JSON.stringify({
        status: "ok",
        service: "kiorly-migration-hub",
        flag: MIGRATION_HUB_FLAG,
        database: process.env.MH_DATABASE_URL ? "configured" : "not_configured",
        products: listTargetProducts().map((p) => p.productId),
        executionProviders: listExecutionProviders().map((p) => p.providerId),
      }),
    );
    return;
  }
  res.writeHead(404, { "content-type": "application/json" });
  res.end(JSON.stringify({ error: "not_found" }));
});

server.listen(port, "127.0.0.1", () => {
  // eslint-disable-next-line no-console
  console.log(`Migration Hub API listening on http://127.0.0.1:${port}/api/v1/migration`);
});
