/**
 * Enterprise deployment profile manifest loader — SCAFFOLD.
 * prod remains EXTERNAL_BLOCKED / not allowed.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export type DeploymentProfileId = "dev" | "kx-test" | "pilot" | "prod";

export type DeploymentProfile = {
  profileId: DeploymentProfileId;
  displayName: string;
  status: "SCAFFOLD" | "EXTERNAL_BLOCKED";
  evidenceLabel: "SCAFFOLD" | "EXTERNAL_BLOCKED";
  allowed: boolean;
  residencyCellDefault: string | null;
  authzMode: "fixture_tokens" | "live_idp";
  database: {
    required: boolean;
    urlEnv: string;
    migrateDeploy: boolean;
  };
  liveCutover: false;
  liveConnectors: false;
  blockers?: string[];
  notes: string;
};

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../../../deployment/profiles");

export const PROFILE_IDS: DeploymentProfileId[] = ["dev", "kx-test", "pilot", "prod"];

export function loadDeploymentProfile(id: DeploymentProfileId): DeploymentProfile {
  const raw = JSON.parse(readFileSync(join(ROOT, `${id}.json`), "utf8")) as DeploymentProfile;
  return raw;
}

export function listDeploymentProfiles(): DeploymentProfile[] {
  return PROFILE_IDS.map(loadDeploymentProfile);
}

/** Production must never be treated as activatable from Hub scaffolding. */
export function assertProdExternallyBlocked(): { ok: true } | { ok: false; detail: string } {
  const prod = loadDeploymentProfile("prod");
  if (prod.allowed) return { ok: false, detail: "prod_allowed_true" };
  if (prod.status !== "EXTERNAL_BLOCKED") return { ok: false, detail: "prod_status" };
  if (prod.liveCutover !== false) return { ok: false, detail: "prod_live_cutover" };
  return { ok: true };
}
