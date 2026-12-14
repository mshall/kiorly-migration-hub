/**
 * Read-only database connector stubs.
 * Unit tests must not require live DB connections.
 */

import type {
  DatabaseConnectorCapabilities,
  DatabaseEngine,
  ExtractionPlanRequest,
  ExtractionPlanResult,
  ExtractionPlanStep,
} from "./types";

const ENGINES: readonly DatabaseEngine[] = ["mssql", "access", "sqlite", "postgres"];

const CAPS: Record<DatabaseEngine, DatabaseConnectorCapabilities> = {
  mssql: {
    engine: "mssql",
    capabilities: ["schema_discovery", "read_only_extract", "row_estimate", "table_list", "fixture_plan"],
    readOnly: true,
    mayModifySourceSchema: false,
    mayModifySourcePermissions: false,
    mayExecuteArbitrarySql: false,
    evidenceLabel: "FIXTURE_TESTED",
  },
  access: {
    engine: "access",
    capabilities: ["schema_discovery", "read_only_extract", "table_list", "fixture_plan"],
    readOnly: true,
    mayModifySourceSchema: false,
    mayModifySourcePermissions: false,
    mayExecuteArbitrarySql: false,
    evidenceLabel: "FIXTURE_TESTED",
  },
  sqlite: {
    engine: "sqlite",
    capabilities: ["schema_discovery", "read_only_extract", "row_estimate", "table_list", "fixture_plan"],
    readOnly: true,
    mayModifySourceSchema: false,
    mayModifySourcePermissions: false,
    mayExecuteArbitrarySql: false,
    evidenceLabel: "FIXTURE_TESTED",
  },
  postgres: {
    engine: "postgres",
    capabilities: ["schema_discovery", "read_only_extract", "row_estimate", "table_list", "fixture_plan"],
    readOnly: true,
    mayModifySourceSchema: false,
    mayModifySourcePermissions: false,
    mayExecuteArbitrarySql: false,
    evidenceLabel: "FIXTURE_TESTED",
  },
};

export function listSupportedEngines(): DatabaseEngine[] {
  return [...ENGINES];
}

export function describeCapabilities(engine: DatabaseEngine): DatabaseConnectorCapabilities {
  const caps = CAPS[engine];
  if (!caps) {
    throw new Error(`unsupported_engine:${String(engine)}`);
  }
  return { ...caps, capabilities: [...caps.capabilities] };
}

/**
 * Build a read-only extraction plan. Never emits DDL/DML/GRANT/REVOKE steps.
 * Does not open a live database connection.
 */
export function planExtraction(req: ExtractionPlanRequest): ExtractionPlanResult {
  if (!ENGINES.includes(req.engine)) {
    return { ok: false, reason: "unsupported_engine", blockedOps: [] };
  }
  if (!req.catalog?.trim()) {
    return { ok: false, reason: "catalog_required", blockedOps: [] };
  }
  if (!req.authorizedAccessConfirmed) {
    return { ok: false, reason: "authorized_access_required", blockedOps: ["unauthorized_access"] };
  }
  if (!req.readOnlyConfirmed) {
    return { ok: false, reason: "read_only_required", blockedOps: ["write_source"] };
  }

  const blockedOps: string[] = [];
  if (req.allowSchemaMutation) blockedOps.push("modify_source_schema");
  if (req.allowPermissionChange) blockedOps.push("modify_source_permissions");
  if (req.allowArbitrarySql) blockedOps.push("arbitrary_sql_exec");
  if (blockedOps.length > 0) {
    return {
      ok: false,
      reason: "source_mutation_or_arbitrary_sql_prohibited",
      blockedOps,
    };
  }

  const steps: ExtractionPlanStep[] = [
    { op: "list_tables", target: req.catalog, intent: "read" },
  ];

  const tables = req.tables.length > 0 ? req.tables : ["*"];
  for (const table of tables) {
    steps.push({ op: "describe_table", target: table, intent: "read" });
    steps.push({ op: "estimate_rows", target: table, intent: "read" });
    if (table !== "*") {
      steps.push({ op: "select_snapshot", target: table, intent: "read" });
    }
  }

  return {
    ok: true,
    engine: req.engine,
    steps,
    notes: [
      "plan_only_no_live_connection",
      "never_modify_source_schema",
      "never_modify_source_permissions",
      "never_execute_arbitrary_sql",
    ],
    mayModifySourceSchema: false,
  };
}

/** Assert hard rule surface for architecture / unit tests. */
export function assertsNeverMutatesSource(caps: DatabaseConnectorCapabilities): void {
  if (caps.mayModifySourceSchema !== false) {
    throw new Error("mayModifySourceSchema_must_be_false");
  }
  if (caps.mayModifySourcePermissions !== false) {
    throw new Error("mayModifySourcePermissions_must_be_false");
  }
  if (caps.mayExecuteArbitrarySql !== false) {
    throw new Error("mayExecuteArbitrarySql_must_be_false");
  }
  if (caps.readOnly !== true) {
    throw new Error("readOnly_must_be_true");
  }
}
