#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === ".git") continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (name.endsWith(".node.test.ts")) out.push(p);
  }
  return out;
}

const roots = ["packages", "apps", "tests", "scripts"];
const files = roots.flatMap((r) => {
  try {
    return walk(r);
  } catch {
    return [];
  }
});

if (files.length === 0) {
  console.error("No *.node.test.ts found");
  process.exit(1);
}

const r = spawnSync(process.execPath, ["--import", "tsx", "--test", ...files], {
  stdio: "inherit",
  env: process.env,
});
process.exit(r.status ?? 1);
