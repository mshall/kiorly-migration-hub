import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const script = join(root, "scripts/mh-prisma.mjs");

describe("Hub Prisma migrate scripts", () => {
  it("validate succeeds without MH_DATABASE_URL", () => {
    const r = spawnSync(process.execPath, [script, "validate"], {
      cwd: root,
      encoding: "utf8",
      env: { ...process.env, MH_DATABASE_URL: "" },
    });
    assert.equal(r.status, 0, r.stderr || r.stdout);
    assert.match(r.stdout, /schema validate: OK/);
    assert.match(r.stdout, /FIXTURE_TESTED/);
  });

  it("dry-run reports IMPLEMENTED_UNVERIFIED when no DB", () => {
    const r = spawnSync(process.execPath, [script, "dry-run"], {
      cwd: root,
      encoding: "utf8",
      env: { ...process.env, MH_DATABASE_URL: "" },
    });
    assert.equal(r.status, 0, r.stderr || r.stdout);
    assert.match(r.stdout, /IMPLEMENTED_UNVERIFIED/);
    assert.match(r.stdout, /no_MH_DATABASE_URL/);
  });

  it("migrate-deploy soft-exits unverified without credentials", () => {
    const r = spawnSync(process.execPath, [script, "migrate-deploy"], {
      cwd: root,
      encoding: "utf8",
      env: { ...process.env, MH_DATABASE_URL: "" },
    });
    assert.equal(r.status, 0, r.stderr || r.stdout);
    assert.match(r.stdout, /IMPLEMENTED_UNVERIFIED/);
  });
});
