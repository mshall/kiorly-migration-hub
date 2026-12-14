/**
 * Migration Hub HTTP app — Express-free Node http handler.
 * Authenticated-ready routes; synthetic jobs only; no PHI.
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import { MIGRATION_HUB_FLAG } from "@kiorly/migration-core";
import { listTargetProducts, registerTargetAdapter, SyntheticFutureProductAdapter } from "@kiorly/migration-target-adapter-sdk";
import { EG_FOUNDATION, XX_SYNTHETIC, registerCountryPack } from "@kiorly/migration-country-policy-sdk";
import { BrowserFileImportProvider, registerExecutionProvider, listExecutionProviders } from "@kiorly/migration-execution-provider-sdk";
import { authorizeRequest, type MhAuthzPrincipal } from "@kiorly/migration-security-policy";
import {
  createJob,
  getJob,
  listJobs,
  transitionJob,
  type JobStore,
  type OrchestratorDeps,
} from "./job-orchestrator.core";
import { rehearseCutover, rehearseRollback } from "./cutover-rehearsal.core";
import type { MhStage } from "@kiorly/migration-core";

let bootstrapped = false;
export function bootstrapRegistries(): void {
  if (bootstrapped) return;
  registerTargetAdapter(new SyntheticFutureProductAdapter());
  registerCountryPack(EG_FOUNDATION);
  registerCountryPack(XX_SYNTHETIC);
  registerExecutionProvider(new BrowserFileImportProvider());
  bootstrapped = true;
}

export type HttpAppDeps = {
  store: JobStore;
  clinicFacadeOwnsJob?: (jobId: string) => Promise<boolean>;
  flagEnabled?: (key: string) => boolean;
};

function json(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

function readJson(req: IncomingMessage): Promise<unknown> {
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

function toActor(principal: MhAuthzPrincipal) {
  return {
    userId: principal.subject,
    tenantId: principal.tenantRef,
    isPlatformSuperAdmin: principal.isPlatformSuperAdmin,
  };
}

function requireAuth(
  req: IncomingMessage,
  res: ServerResponse,
  requiredScopes: readonly string[],
): MhAuthzPrincipal | null {
  const result = authorizeRequest({
    authorizationHeader: req.headers.authorization,
    requiredScopes,
  });
  if (!result.ok) {
    json(res, result.code === "SCOPE_DENIED" ? 403 : 401, {
      error: result.code.toLowerCase(),
      detail: result.detail,
    });
    return null;
  }
  return result.principal;
}

function matchJobPath(url: string): { jobId: string; rest: string } | null {
  const m = /^\/api\/v1\/migration\/jobs\/([^/]+)(?:\/(.*))?$/.exec(url);
  if (!m) return null;
  return { jobId: decodeURIComponent(m[1]), rest: m[2] ?? "" };
}

export function createHttpHandler(appDeps: HttpAppDeps) {
  bootstrapRegistries();
  const deps: OrchestratorDeps = {
    store: appDeps.store,
    flagEnabled: appDeps.flagEnabled ?? ((k) => k === MIGRATION_HUB_FLAG),
    clinicFacadeOwnsJob: appDeps.clinicFacadeOwnsJob ?? (async () => false),
  };

  return async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const url = (req.url ?? "/").split("?")[0];
    const method = req.method ?? "GET";

    if (method === "GET" && (url === "/health/live" || url === "/api/v1/migration/health/live")) {
      json(res, 200, { status: "ok", service: "kiorly-migration-hub" });
      return;
    }

    if (method === "GET" && (url === "/api/v1/migration/ready" || url === "/health/ready")) {
      json(res, 200, {
        status: "ok",
        service: "kiorly-migration-hub",
        flag: MIGRATION_HUB_FLAG,
        database: process.env.MH_DATABASE_URL ? "configured" : "not_configured",
        products: listTargetProducts().map((p) => p.productId),
        executionProviders: listExecutionProviders().map((p) => p.providerId),
        jobsApi: "FIXTURE_TESTED",
        authz: "FIXTURE_TESTED",
      });
      return;
    }

    if (method === "POST" && url === "/api/v1/migration/jobs") {
      const principal = requireAuth(req, res, ["mh.jobs.write"]);
      if (!principal) return;
      try {
        const body = (await readJson(req)) as {
          projectId?: string;
          residencyCell?: string;
          requestedTenantId?: string | null;
          id?: string;
        };
        const result = await createJob(deps, {
          projectId: body.projectId ?? "",
          residencyCell: body.residencyCell ?? "",
          actor: toActor(principal),
          requestedTenantId: body.requestedTenantId,
          id: body.id,
        });
        if (!result.ok) {
          json(res, result.code === "INVALID_INPUT" ? 400 : 409, { error: result.code });
          return;
        }
        json(res, 201, { job: result.job, phi: false });
        return;
      } catch {
        json(res, 400, { error: "invalid_json" });
        return;
      }
    }

    if (method === "GET" && url === "/api/v1/migration/jobs") {
      const principal = requireAuth(req, res, ["mh.jobs.read"]);
      if (!principal) return;
      const q = new URL(req.url ?? "/", "http://127.0.0.1");
      const projectId = q.searchParams.get("projectId") ?? undefined;
      const result = await listJobs(deps, { actor: toActor(principal), projectId });
      if (!result.ok) {
        json(res, 403, { error: result.code });
        return;
      }
      json(res, 200, { jobs: result.jobs, count: result.jobs.length, phi: false });
      return;
    }

    const jobPath = matchJobPath(url);
    if (jobPath) {
      if (method === "GET" && jobPath.rest === "") {
        const principal = requireAuth(req, res, ["mh.jobs.read"]);
        if (!principal) return;
        const result = await getJob(deps, { jobId: jobPath.jobId, actor: toActor(principal) });
        if (!result.ok) {
          json(res, result.code === "NOT_FOUND" ? 404 : 403, { error: result.code });
          return;
        }
        json(res, 200, { job: result.job, phi: false });
        return;
      }

      if (method === "POST" && jobPath.rest === "transition") {
        const principal = requireAuth(req, res, ["mh.jobs.transition"]);
        if (!principal) return;
        try {
          const body = (await readJson(req)) as { to?: string; evidence?: unknown };
          if (!body.to) {
            json(res, 400, { error: "to_required" });
            return;
          }
          const result = await transitionJob(deps, {
            jobId: jobPath.jobId,
            to: body.to as MhStage,
            actorRef: principal.subject,
            evidence: body.evidence,
            actor: toActor(principal),
          });
          if (!result.ok) {
            const status =
              result.code === "NOT_FOUND" ? 404 : result.code === "ILLEGAL_TRANSITION" ? 409 : 403;
            json(res, status, { error: result.code });
            return;
          }
          json(res, 200, { job: result.job, phi: false });
          return;
        } catch {
          json(res, 400, { error: "invalid_json" });
          return;
        }
      }

      if (method === "POST" && jobPath.rest === "cutover/rehearse") {
        const principal = requireAuth(req, res, ["mh.cutover.rehearse"]);
        if (!principal) return;
        const access = await getJob(deps, { jobId: jobPath.jobId, actor: toActor(principal) });
        if (!access.ok) {
          json(res, access.code === "NOT_FOUND" ? 404 : 403, { error: access.code });
          return;
        }
        try {
          const body = (await readJson(req)) as Record<string, unknown>;
          const result = await rehearseCutover(deps.store, {
            jobId: jobPath.jobId,
            stageOverride: typeof body.stageOverride === "string" ? body.stageOverride : undefined,
            authorizationStatus: body.authorizationStatus as string | undefined,
            reconciliationStatus: body.reconciliationStatus as string | undefined,
            providerAccepted: body.providerAccepted as boolean | undefined,
            validationEvidencePresent: body.validationEvidencePresent as boolean | undefined,
            freezeWindowActive: body.freezeWindowActive as boolean | undefined,
          });
          if (!result.ok) {
            json(res, 404, { error: result.code });
            return;
          }
          json(res, 200, result.result);
          return;
        } catch {
          json(res, 400, { error: "invalid_json" });
          return;
        }
      }

      if (method === "POST" && jobPath.rest === "rollback/rehearse") {
        const principal = requireAuth(req, res, ["mh.rollback.rehearse"]);
        if (!principal) return;
        const access = await getJob(deps, { jobId: jobPath.jobId, actor: toActor(principal) });
        if (!access.ok) {
          json(res, access.code === "NOT_FOUND" ? 404 : 403, { error: access.code });
          return;
        }
        try {
          const body = (await readJson(req)) as Record<string, unknown>;
          const result = await rehearseRollback(deps.store, {
            jobId: jobPath.jobId,
            stageOverride: typeof body.stageOverride === "string" ? body.stageOverride : undefined,
            sourceSystemIntact: body.sourceSystemIntact as boolean | undefined,
            linkedJobIds: body.linkedJobIds as string[] | undefined,
            postCutoverActivity: body.postCutoverActivity as RollbackPlanInputActivity | undefined,
            rollbackRequested: body.rollbackRequested as boolean | undefined,
          });
          if (!result.ok) {
            json(res, 404, { error: result.code });
            return;
          }
          json(res, 200, result.result);
          return;
        } catch {
          json(res, 400, { error: "invalid_json" });
          return;
        }
      }
    }

    json(res, 404, { error: "not_found" });
  };
}

type RollbackPlanInputActivity = {
  appointments?: number;
  encounters?: number;
  payments?: number;
  uploads?: number;
};
