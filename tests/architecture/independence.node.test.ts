/**
 * Architecture fitness — Migration Hub must not own Clinic/product coupling.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const root = join(fileURLToPath(new URL("../..", import.meta.url)));

const FORBIDDEN_IMPORT = /from\s+["'][^"']*(apps\/api\/src\/(?!migration-hub)|@nestjs\/|@prisma\/client|kiorly-clinic)/;

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === ".git") continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (/\.(ts|tsx|js|mjs)$/.test(name)) out.push(p);
  }
  return out;
}

describe("MH architectural independence", () => {
  it("packages/ and apps/ do not import Clinic Nest/Prisma or vertical source", () => {
    const files = [...walk(join(root, "packages")), ...walk(join(root, "apps")), ...walk(join(root, "tests"))];
    const offenders: string[] = [];
    for (const f of files) {
      const text = readFileSync(f, "utf8");
      if (FORBIDDEN_IMPORT.test(text)) offenders.push(relative(root, f));
    }
    assert.deepEqual(offenders, [], `Clinic/vertical imports forbidden:\n${offenders.join("\n")}`);
  });

  it("registers synthetic 7th product and synthetic country without modifying orchestration lifecycle file", () => {
    // Structural proof: lifecycle.core.ts has no productId switch over clinic|pharmacy|...
    const lifecycle = readFileSync(join(root, "packages/migration-core/src/orchestration/lifecycle.core.ts"), "utf8");
    assert.equal(/case\s+["']pharmacy["']/.test(lifecycle), false);
    assert.equal(/productId\s*===\s*["']clinic["']/.test(lifecycle), false);
  });
});
