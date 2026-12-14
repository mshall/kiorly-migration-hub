import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  assertsNeverMutatesSource,
  describeCapabilities,
  listSupportedEngines,
  planExtraction,
} from "./index";

describe("connectors-database read-only stubs", () => {
  it("describes capabilities for mssql/access/sqlite/postgres", () => {
    assert.deepEqual(listSupportedEngines(), ["mssql", "access", "sqlite", "postgres"]);
    for (const engine of listSupportedEngines()) {
      const caps = describeCapabilities(engine);
      assert.equal(caps.engine, engine);
      assert.equal(caps.readOnly, true);
      assert.equal(caps.mayModifySourceSchema, false);
      assert.equal(caps.mayModifySourcePermissions, false);
      assert.equal(caps.mayExecuteArbitrarySql, false);
      assertsNeverMutatesSource(caps);
      assert.ok(caps.capabilities.includes("fixture_plan"));
    }
  });

  it("plans read-only extraction without a live DB connection", () => {
    const plan = planExtraction({
      engine: "sqlite",
      catalog: "fixture.db",
      tables: ["patients", "visits"],
      authorizedAccessConfirmed: true,
      readOnlyConfirmed: true,
    });
    assert.equal(plan.ok, true);
    if (plan.ok) {
      assert.equal(plan.mayModifySourceSchema, false);
      assert.ok(plan.steps.every((s) => s.intent === "read"));
      assert.ok(plan.steps.some((s) => s.op === "select_snapshot" && s.target === "patients"));
      assert.ok(plan.notes.includes("plan_only_no_live_connection"));
    }
  });

  it("rejects schema mutation, permission change, and arbitrary SQL flags", () => {
    const schema = planExtraction({
      engine: "postgres",
      catalog: "clinic",
      tables: ["patients"],
      authorizedAccessConfirmed: true,
      readOnlyConfirmed: true,
      allowSchemaMutation: true,
    });
    assert.equal(schema.ok, false);
    if (!schema.ok) assert.ok(schema.blockedOps.includes("modify_source_schema"));

    const perms = planExtraction({
      engine: "mssql",
      catalog: "clinic",
      tables: [],
      authorizedAccessConfirmed: true,
      readOnlyConfirmed: true,
      allowPermissionChange: true,
    });
    assert.equal(perms.ok, false);

    const arb = planExtraction({
      engine: "access",
      catalog: "legacy.mdb",
      tables: ["tblPatient"],
      authorizedAccessConfirmed: true,
      readOnlyConfirmed: true,
      allowArbitrarySql: true,
    });
    assert.equal(arb.ok, false);
    if (!arb.ok) assert.ok(arb.blockedOps.includes("arbitrary_sql_exec"));
  });

  it("requires authorized + read-only confirmation", () => {
    assert.equal(
      planExtraction({
        engine: "sqlite",
        catalog: "x",
        tables: [],
        authorizedAccessConfirmed: false,
        readOnlyConfirmed: true,
      }).ok,
      false,
    );
    assert.equal(
      planExtraction({
        engine: "sqlite",
        catalog: "x",
        tables: [],
        authorizedAccessConfirmed: true,
        readOnlyConfirmed: false,
      }).ok,
      false,
    );
  });
});
