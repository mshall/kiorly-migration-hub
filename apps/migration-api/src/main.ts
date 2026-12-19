/**
 * Independent Migration Hub API entry — Wave 4 HTTP surface.
 * Nest remains optional; this binary proves deployable independence with job routes.
 */
import { createServer } from "node:http";
import { createHttpHandler, bootstrapRegistries } from "./http-app";
import { createStoreFromEnv } from "./store-config.core";

bootstrapRegistries();

const port = Number(process.env.MH_API_PORT ?? 3040);
const { store, kind: storeKind } = createStoreFromEnv(process.env);
const handler = createHttpHandler({ store, storeKind });

const server = createServer((req, res) => {
  void handler(req, res);
});

server.listen(port, "127.0.0.1", () => {
  // eslint-disable-next-line no-console
  console.log(`Migration Hub API listening on http://127.0.0.1:${port}/api/v1/migration`);
});

export { server, store };
