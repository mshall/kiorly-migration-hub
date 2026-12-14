/**
 * Read-only database connector contracts.
 * Hard rule: never modify source schema or permissions.
 */

export type DatabaseEngine = "mssql" | "access" | "sqlite" | "postgres";

export type DatabaseCapability =
  | "schema_discovery"
  | "read_only_extract"
  | "row_estimate"
  | "table_list"
  | "fixture_plan";

export type DatabaseConnectorCapabilities = {
  engine: DatabaseEngine;
  capabilities: DatabaseCapability[];
  readOnly: true;
  /** Explicit denial of schema/permission mutation. */
  mayModifySourceSchema: false;
  mayModifySourcePermissions: false;
  mayExecuteArbitrarySql: false;
  evidenceLabel: "SCAFFOLD" | "FIXTURE_TESTED";
};

export type ExtractionPlanRequest = {
  engine: DatabaseEngine;
  /** Logical database / catalog name (no connection string secrets). */
  catalog: string;
  /** Tables/views requested for extraction (empty = plan discovery only). */
  tables: string[];
  authorizedAccessConfirmed: boolean;
  readOnlyConfirmed: boolean;
  /** If true, planner may include WRITE/DDL intents — must be rejected. */
  allowSchemaMutation?: boolean;
  allowPermissionChange?: boolean;
  allowArbitrarySql?: boolean;
};

export type ExtractionPlanStep = {
  op: "list_tables" | "describe_table" | "select_snapshot" | "estimate_rows";
  target: string;
  /** Only SELECT / INFORMATION_SCHEMA style intents — never DML/DDL. */
  intent: "read";
};

export type ExtractionPlanResult =
  | {
      ok: true;
      engine: DatabaseEngine;
      steps: ExtractionPlanStep[];
      notes: string[];
      mayModifySourceSchema: false;
    }
  | {
      ok: false;
      reason: string;
      blockedOps: string[];
    };
