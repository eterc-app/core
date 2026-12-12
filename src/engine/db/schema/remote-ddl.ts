import type {
  DatabaseDialect,
  IDatabaseAdapter,
} from "../../contracts/database";
import { prepareQuery, quoteIdentifier } from "../sql";

function quoteFor(dialect: DatabaseDialect, identifier: string): string {
  return quoteIdentifier(dialect, identifier);
}

function autoPk(dialect: DatabaseDialect): string {
  if (dialect === "postgres") return "BIGSERIAL PRIMARY KEY";
  if (dialect === "mysql") return "INT NOT NULL AUTO_INCREMENT PRIMARY KEY";
  return "INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT";
}

function integerType(dialect: DatabaseDialect): string {
  return dialect === "postgres" ? "BIGINT" : "INTEGER";
}

function realType(dialect: DatabaseDialect): string {
  return dialect === "postgres" ? "DOUBLE PRECISION" : "REAL";
}

interface TextColumnOptions {
  /** Long payloads keep TEXT on MySQL instead of a bounded VARCHAR. */
  long?: boolean;
  primaryKey?: boolean;
  unique?: boolean;
  notNull?: boolean;
  defaultValue?: string;
}

/**
 * Text column DDL that works on all supported dialects.
 *
 * MySQL cannot index TEXT columns without a prefix, and cannot apply a literal
 * default to TEXT. Indexable text therefore uses VARCHAR(255), while long
 * payload columns use TEXT with an expression default.
 */
function textColumn(
  dialect: DatabaseDialect,
  options: TextColumnOptions = {},
): string {
  const long = options.long === true;
  const type = dialect === "mysql" && !long ? "VARCHAR(255)" : "TEXT";
  let sql = type;
  if (options.notNull) sql += " NOT NULL";
  if (options.primaryKey) sql += " PRIMARY KEY";
  if (options.unique) sql += " UNIQUE";
  if (options.defaultValue !== undefined) {
    const escaped = options.defaultValue.replace(/'/g, "''");
    sql +=
      dialect === "mysql" && type === "TEXT"
        ? ` DEFAULT ('${escaped}')`
        : ` DEFAULT '${escaped}'`;
  }
  return sql;
}

async function indexExistsMySQL(
  adapter: IDatabaseAdapter,
  name: string,
): Promise<boolean> {
  const rows = await adapter.query<{ name: string }>(
    "SELECT index_name AS name FROM information_schema.statistics WHERE table_schema = DATABASE() AND index_name = ? LIMIT 1",
    [name],
  );
  return rows.length > 0;
}

async function createIndex(
  adapter: IDatabaseAdapter,
  name: string,
  table: string,
  columns: string[],
  unique = false,
): Promise<void> {
  const dialect = adapter.dialect;
  if (dialect === "mysql" && (await indexExistsMySQL(adapter, name))) return;
  const prefix = unique ? "CREATE UNIQUE INDEX" : "CREATE INDEX";
  const exists = dialect === "mysql" ? "" : " IF NOT EXISTS";
  try {
    await adapter.execute(
      `${prefix}${exists} ${quoteFor(dialect, name)} ON ${quoteFor(
        dialect,
        table,
      )} (${columns.map((column) => quoteFor(dialect, column)).join(", ")})`,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (dialect === "mysql" && /duplicate key name|already exists/i.test(message)) {
      return;
    }
    throw error;
  }
}

function baseTables(dialect: DatabaseDialect): string[] {
  const q = (identifier: string) => quoteFor(dialect, identifier);
  const int = integerType(dialect);
  const real = realType(dialect);
  const text = (options: TextColumnOptions = {}) => textColumn(dialect, options);
  return [
    `CREATE TABLE IF NOT EXISTS ${q("eterc_user_levels")} (
      ${q("id")} ${autoPk(dialect)},
      ${q("level_title")} ${text({ notNull: true, defaultValue: "" })}
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("eterc_users")} (
      ${q("id")} ${autoPk(dialect)},
      ${q("code")} ${text()},
      ${q("user_level_id")} ${int} NOT NULL DEFAULT 0
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("eterc_administrators")} (
      ${q("id")} ${autoPk(dialect)},
      ${q("username")} ${text()},
      ${q("email")} ${text()},
      ${q("first_name")} ${text({ notNull: true, defaultValue: "" })},
      ${q("last_name")} ${text({ notNull: true, defaultValue: "" })},
      ${q("title")} ${text({ notNull: true, defaultValue: "" })},
      ${q("password")} ${text()},
      ${q("eterc_user_id")} ${int},
      ${q("active")} ${int} NOT NULL DEFAULT 0,
      ${q("failed_login_attempts")} ${int} NOT NULL DEFAULT 0,
      ${q("last_failed_attempt")} ${int} NOT NULL DEFAULT 0,
      ${q("login_blocked_until")} ${int} NOT NULL DEFAULT 0,
      ${q("failed_login_ip")} ${text({ notNull: true, defaultValue: "" })}
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("eterc_tokens")} (
      ${q("id")} ${autoPk(dialect)},
      ${q("token")} ${text()},
      ${q("user_id")} ${int} NOT NULL DEFAULT 0,
      ${q("expiry_date")} ${int},
      ${q("code")} ${text({ defaultValue: "0" })}
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("login_attempts")} (
      ${q("id")} ${autoPk(dialect)},
      ${q("target_table")} ${text({ notNull: true })},
      ${q("identifier")} ${text({ notNull: true })},
      ${q("ip_address")} ${text({ notNull: true, defaultValue: "" })},
      ${q("attempted_at")} ${int} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("password_resets")} (
      ${q("id")} ${autoPk(dialect)},
      ${q("target_table")} ${text({ notNull: true })},
      ${q("identifier")} ${text({ notNull: true })},
      ${q("token")} ${text({ notNull: true })},
      ${q("expiry_date")} ${int} NOT NULL,
      ${q("used")} ${int} NOT NULL DEFAULT 0,
      ${q("created_at")} ${int} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("password_reset_attempts")} (
      ${q("id")} ${autoPk(dialect)},
      ${q("target_table")} ${text({ notNull: true })},
      ${q("identifier")} ${text({ notNull: true })},
      ${q("ip_address")} ${text({ notNull: true, defaultValue: "" })},
      ${q("attempted_at")} ${int} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("eterc_email_verifications")} (
      ${q("id")} ${autoPk(dialect)},
      ${q("target_table")} ${text({ notNull: true })},
      ${q("target_id")} ${int} NOT NULL,
      ${q("email")} ${text({ notNull: true })},
      ${q("token")} ${text({ notNull: true })},
      ${q("expiry_date")} ${int} NOT NULL,
      ${q("used")} ${int} NOT NULL DEFAULT 0,
      ${q("created_at")} ${int} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("eterc_signup_attempts")} (
      ${q("id")} ${autoPk(dialect)},
      ${q("email")} ${text({ notNull: true })},
      ${q("ip_address")} ${text({ notNull: true, defaultValue: "" })},
      ${q("attempted_at")} ${int} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("eterc_account_requests")} (
      ${q("id")} ${autoPk(dialect)},
      ${q("username")} ${text({ notNull: true })},
      ${q("email")} ${text({ notNull: true })},
      ${q("name")} ${text({ notNull: true, defaultValue: "" })},
      ${q("message")} ${text({ long: true, notNull: true, defaultValue: "" })},
      ${q("status")} ${text({ notNull: true, defaultValue: "pending_email" })},
      ${q("verified_at")} ${int},
      ${q("decided_at")} ${int},
      ${q("decided_by")} ${int},
      ${q("ip_address")} ${text({ notNull: true, defaultValue: "" })},
      ${q("created_at")} ${int} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_migrations")} (
      ${q("id")} ${text({ primaryKey: true, notNull: true })},
      ${q("applied_at")} ${int} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_collections")} (
      ${q("id")} ${autoPk(dialect)},
      ${q("name")} ${text({ notNull: true, unique: true })},
      ${q("label")} ${text({ notNull: true, defaultValue: "" })},
      ${q("icon")} ${text({ notNull: true, defaultValue: "table" })},
      ${q("color")} ${text({ notNull: true, defaultValue: "" })},
      ${q("display_template")} ${text({ long: true, notNull: true, defaultValue: "" })},
      ${q("ordering_mode")} ${text({ notNull: true, defaultValue: "" })},
      ${q("default_order")} ${text({ long: true, notNull: true, defaultValue: "[]" })},
      ${q("note")} ${text({ long: true, notNull: true, defaultValue: "" })},
      ${q("primary_key")} ${text({ notNull: true, defaultValue: "id" })},
      ${q("singleton")} ${int} NOT NULL DEFAULT 0,
      ${q("hidden")} ${int} NOT NULL DEFAULT 0,
      ${q("system")} ${int} NOT NULL DEFAULT 0,
      ${q("settings")} ${text({ long: true, notNull: true, defaultValue: "{}" })},
      ${q("created_at")} ${int} NOT NULL,
      ${q("updated_at")} ${int} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_fields")} (
      ${q("id")} ${autoPk(dialect)},
      ${q("collection_id")} ${int} NOT NULL,
      ${q("name")} ${text({ notNull: true })},
      ${q("label")} ${text({ notNull: true, defaultValue: "" })},
      ${q("type")} ${text({ notNull: true, defaultValue: "string" })},
      ${q("interface")} ${text({ notNull: true, defaultValue: "input" })},
      ${q("options")} ${text({ long: true, notNull: true, defaultValue: "{}" })},
      ${q("required")} ${int} NOT NULL DEFAULT 0,
      ${q("unique")} ${int} NOT NULL DEFAULT 0,
      ${q("hidden")} ${int} NOT NULL DEFAULT 0,
      ${q("readonly")} ${int} NOT NULL DEFAULT 0,
      ${q("clear_hidden_value_on_save")} ${int} NOT NULL DEFAULT 0,
      ${q("group")} ${text()},
      ${q("validation")} ${text({
        long: true,
        notNull: true,
        defaultValue: '{"match":"all","conditions":[]}',
      })},
      ${q("validation_message")} ${text({ long: true, notNull: true, defaultValue: "" })},
      ${q("conditions")} ${text({ long: true, notNull: true, defaultValue: "[]" })},
      ${q("display_options")} ${text({ long: true, notNull: true, defaultValue: "{}" })},
      ${q("sort")} ${int} NOT NULL DEFAULT 0,
      ${q("created_at")} ${int} NOT NULL,
      ${q("updated_at")} ${int} NOT NULL,
      UNIQUE(${q("collection_id")}, ${q("name")})
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("eterc_roles")} (
      ${q("id")} ${autoPk(dialect)},
      ${q("user_level_id")} ${int} NOT NULL UNIQUE,
      ${q("name")} ${text({ notNull: true, unique: true })},
      ${q("slug")} ${text({ notNull: true, unique: true })},
      ${q("description")} ${text({ long: true, notNull: true, defaultValue: "" })},
      ${q("app_access")} ${int} NOT NULL DEFAULT 1,
      ${q("api_access")} ${int} NOT NULL DEFAULT 1,
      ${q("admin_access")} ${int} NOT NULL DEFAULT 0,
      ${q("is_system")} ${int} NOT NULL DEFAULT 0,
      ${q("parent_role_id")} ${int},
      ${q("created_at")} ${int} NOT NULL,
      ${q("updated_at")} ${int} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("eterc_permissions")} (
      ${q("id")} ${autoPk(dialect)},
      ${q("role_id")} ${int} NOT NULL,
      ${q("collection")} ${text({ notNull: true })},
      ${q("action")} ${text({ notNull: true })},
      ${q("fields")} ${text({ long: true, notNull: true, defaultValue: '["*"]' })},
      ${q("filter")} ${text({
        long: true,
        notNull: true,
        defaultValue: '{"match":"all","conditions":[]}',
      })},
      ${q("validation")} ${text({
        long: true,
        notNull: true,
        defaultValue: '{"match":"all","conditions":[]}',
      })},
      ${q("presets")} ${text({ long: true, notNull: true, defaultValue: "[]" })},
      ${q("created_at")} ${int} NOT NULL,
      ${q("updated_at")} ${int} NOT NULL,
      UNIQUE(${q("role_id")}, ${q("collection")}, ${q("action")})
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("eterc_api_keys")} (
      ${q("id")} ${autoPk(dialect)},
      ${q("name")} ${text({ notNull: true })},
      ${q("key_prefix")} ${text({ notNull: true, unique: true })},
      ${q("key_hash")} ${text({ notNull: true })},
      ${q("role_id")} ${int} NOT NULL,
      ${q("user_id")} ${int},
      ${q("active")} ${int} NOT NULL DEFAULT 1,
      ${q("expires_at")} ${int},
      ${q("last_used_at")} ${int},
      ${q("created_at")} ${int} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("eterc_identities")} (
      ${q("id")} ${autoPk(dialect)},
      ${q("user_id")} ${int} NOT NULL,
      ${q("provider")} ${text({ notNull: true })},
      ${q("subject")} ${text({ notNull: true })},
      ${q("email")} ${text({ notNull: true, defaultValue: "" })},
      ${q("name")} ${text({ notNull: true, defaultValue: "" })},
      ${q("created_at")} ${int} NOT NULL,
      UNIQUE(${q("provider")}, ${q("subject")})
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_media_assets")} (
      ${q("id")} ${text({ primaryKey: true, notNull: true })},
      ${q("status")} ${text({ notNull: true, defaultValue: "pending" })},
      ${q("provider")} ${text({ notNull: true })},
      ${q("bucket")} ${text()},
      ${q("object_key")} ${text({ long: true, notNull: true })},
      ${q("original_name")} ${text({ long: true, notNull: true })},
      ${q("title")} ${text({ long: true, notNull: true, defaultValue: "" })},
      ${q("alt")} ${text({ long: true, notNull: true, defaultValue: "" })},
      ${q("mime")} ${text({ notNull: true })},
      ${q("extension")} ${text({ notNull: true, defaultValue: "" })},
      ${q("size")} ${int} NOT NULL DEFAULT 0,
      ${q("checksum")} ${text()},
      ${q("width")} ${int},
      ${q("height")} ${int},
      ${q("kind")} ${text({ notNull: true })},
      ${q("folder")} ${text({ notNull: true, defaultValue: "" })},
      ${q("visibility")} ${text({ notNull: true, defaultValue: "public" })},
      ${q("uploaded_by")} ${int},
      ${q("error")} ${text({ long: true })},
      ${q("expires_at")} ${int},
      ${q("created_at")} ${int} NOT NULL,
      ${q("updated_at")} ${int} NOT NULL,
      ${q("deleted_at")} ${int},
      UNIQUE(${q("provider")}, ${q("object_key")})
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_media_variants")} (
      ${q("id")} ${text({ primaryKey: true, notNull: true })},
      ${q("asset_id")} ${text({ notNull: true })},
      ${q("name")} ${text({ notNull: true })},
      ${q("object_key")} ${text({ long: true, notNull: true })},
      ${q("mime")} ${text({ notNull: true })},
      ${q("width")} ${int},
      ${q("height")} ${int},
      ${q("bytes")} ${int} NOT NULL DEFAULT 0,
      UNIQUE(${q("asset_id")}, ${q("name")})
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_media_audit")} (
      ${q("id")} ${text({ primaryKey: true, notNull: true })},
      ${q("asset_id")} ${text()},
      ${q("user_id")} ${int},
      ${q("action")} ${text({ notNull: true })},
      ${q("ip")} ${text()},
      ${q("detail")} ${text({ long: true })},
      ${q("created_at")} ${int} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_flows")} (
      ${q("id")} ${text({ primaryKey: true, notNull: true })},
      ${q("name")} ${text({ notNull: true })},
      ${q("description")} ${text({ long: true, notNull: true, defaultValue: "" })},
      ${q("icon")} ${text({ notNull: true, defaultValue: "zap" })},
      ${q("color")} ${text({ notNull: true, defaultValue: "var(--foreground)" })},
      ${q("status")} ${text({ notNull: true, defaultValue: "inactive" })},
      ${q("trigger")} ${text({ notNull: true, defaultValue: "manual" })},
      ${q("options")} ${text({ long: true, notNull: true, defaultValue: "{}" })},
      ${q("accountability")} ${text({ long: true })},
      ${q("operation")} ${text()},
      ${q("revision")} ${int} NOT NULL DEFAULT 1,
      ${q("secret_hash")} ${text()},
      ${q("secret_prefix")} ${text()},
      ${q("next_run_at")} ${int},
      ${q("last_run_at")} ${int},
      ${q("created_at")} ${int} NOT NULL,
      ${q("updated_at")} ${int} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_flow_operations")} (
      ${q("id")} ${text({ primaryKey: true, notNull: true })},
      ${q("flow_id")} ${text({ notNull: true })},
      ${q("name")} ${text({ notNull: true })},
      ${q("key")} ${text({ notNull: true })},
      ${q("type")} ${text({ notNull: true })},
      ${q("options")} ${text({ long: true, notNull: true, defaultValue: "{}" })},
      ${q("position_x")} ${real} NOT NULL DEFAULT 0,
      ${q("position_y")} ${real} NOT NULL DEFAULT 0,
      ${q("resolve")} ${text({ long: true })},
      ${q("reject")} ${text({ long: true })},
      ${q("created_at")} ${int} NOT NULL,
      ${q("updated_at")} ${int} NOT NULL,
      UNIQUE(${q("flow_id")}, ${q("key")}),
      FOREIGN KEY (${q("flow_id")}) REFERENCES ${q("cms_flows")}(${q("id")}) ON DELETE CASCADE
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_flow_runs")} (
      ${q("id")} ${text({ primaryKey: true, notNull: true })},
      ${q("flow_id")} ${text({ notNull: true })},
      ${q("trigger")} ${text({ notNull: true })},
      ${q("status")} ${text({ notNull: true, defaultValue: "running" })},
      ${q("started_at")} ${int} NOT NULL,
      ${q("finished_at")} ${int},
      ${q("duration_ms")} ${int},
      ${q("input")} ${text({ long: true, notNull: true, defaultValue: "null" })},
      ${q("output")} ${text({ long: true, notNull: true, defaultValue: "null" })},
      ${q("error")} ${text({ long: true })},
      ${q("principal")} ${text({ long: true, notNull: true, defaultValue: "{}" })},
      ${q("accountability")} ${text({ long: true })},
      ${q("parent_run_id")} ${text()},
      ${q("waiting_at")} ${int},
      ${q("resumed_at")} ${int},
      ${q("created_at")} ${int} NOT NULL,
      FOREIGN KEY (${q("flow_id")}) REFERENCES ${q("cms_flows")}(${q("id")}) ON DELETE CASCADE
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_flow_run_steps")} (
      ${q("id")} ${text({ primaryKey: true, notNull: true })},
      ${q("run_id")} ${text({ notNull: true })},
      ${q("operation_id")} ${text()},
      ${q("key")} ${text({ notNull: true, defaultValue: "" })},
      ${q("type")} ${text({ notNull: true, defaultValue: "" })},
      ${q("path")} ${text({ notNull: true, defaultValue: "root" })},
      ${q("status")} ${text({ notNull: true, defaultValue: "success" })},
      ${q("started_at")} ${int} NOT NULL,
      ${q("finished_at")} ${int} NOT NULL,
      ${q("duration_ms")} ${int} NOT NULL DEFAULT 0,
      ${q("input")} ${text({ long: true, notNull: true, defaultValue: "null" })},
      ${q("output")} ${text({ long: true, notNull: true, defaultValue: "null" })},
      ${q("error")} ${text({ long: true })},
      ${q("sort")} ${int} NOT NULL DEFAULT 0,
      FOREIGN KEY (${q("run_id")}) REFERENCES ${q("cms_flow_runs")}(${q("id")}) ON DELETE CASCADE
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_flow_jobs")} (
      ${q("id")} ${text({ primaryKey: true, notNull: true })},
      ${q("flow_id")} ${text({ notNull: true })},
      ${q("trigger")} ${text({ notNull: true })},
      ${q("payload")} ${text({ long: true, notNull: true, defaultValue: "{}" })},
      ${q("status")} ${text({ notNull: true, defaultValue: "pending" })},
      ${q("attempts")} ${int} NOT NULL DEFAULT 0,
      ${q("max_attempts")} ${int} NOT NULL DEFAULT 3,
      ${q("run_at")} ${int} NOT NULL,
      ${q("locked_at")} ${int},
      ${q("locked_by")} ${text()},
      ${q("error")} ${text({ long: true })},
      ${q("created_at")} ${int} NOT NULL,
      ${q("updated_at")} ${int} NOT NULL,
      FOREIGN KEY (${q("flow_id")}) REFERENCES ${q("cms_flows")}(${q("id")}) ON DELETE CASCADE
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_flow_wait_states")} (
      ${q("id")} ${text({ primaryKey: true, notNull: true })},
      ${q("run_id")} ${text({ notNull: true })},
      ${q("flow_id")} ${text({ notNull: true })},
      ${q("operation_id")} ${text()},
      ${q("operation_key")} ${text({ notNull: true, defaultValue: "" })},
      ${q("next_resolve")} ${text()},
      ${q("next_reject")} ${text()},
      ${q("outputs")} ${text({ long: true, notNull: true, defaultValue: "{}" })},
      ${q("last")} ${text({ long: true, notNull: true, defaultValue: "null" })},
      ${q("trigger_payload")} ${text({ long: true, notNull: true, defaultValue: "{}" })},
      ${q("path")} ${text({ notNull: true, defaultValue: "resolve" })},
      ${q("resume_at")} ${int},
      ${q("created_at")} ${int} NOT NULL,
      ${q("resumed_at")} ${int},
      FOREIGN KEY (${q("run_id")}) REFERENCES ${q("cms_flow_runs")}(${q("id")}) ON DELETE CASCADE
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_flow_tasks")} (
      ${q("id")} ${text({ primaryKey: true, notNull: true })},
      ${q("run_id")} ${text({ notNull: true })},
      ${q("flow_id")} ${text({ notNull: true })},
      ${q("operation_id")} ${text()},
      ${q("task_key")} ${text({ notNull: true, defaultValue: "" })},
      ${q("title")} ${text({ notNull: true })},
      ${q("description")} ${text({ long: true, notNull: true, defaultValue: "" })},
      ${q("collection")} ${text()},
      ${q("record_key")} ${text()},
      ${q("assignee_kind")} ${text({ notNull: true, defaultValue: "role" })},
      ${q("assignee_id")} ${int},
      ${q("assignee_role_id")} ${int},
      ${q("status")} ${text({ notNull: true, defaultValue: "pending" })},
      ${q("decision")} ${text()},
      ${q("comment")} ${text({ long: true })},
      ${q("due_at")} ${int},
      ${q("reminder_at")} ${int},
      ${q("reminder_sent_at")} ${int},
      ${q("escalated_at")} ${int},
      ${q("created_by")} ${int},
      ${q("created_at")} ${int} NOT NULL,
      ${q("updated_at")} ${int} NOT NULL,
      ${q("completed_at")} ${int},
      FOREIGN KEY (${q("run_id")}) REFERENCES ${q("cms_flow_runs")}(${q("id")}) ON DELETE CASCADE
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_notifications")} (
      ${q("id")} ${text({ primaryKey: true, notNull: true })},
      ${q("recipient_kind")} ${text({ notNull: true, defaultValue: "user" })},
      ${q("recipient_id")} ${int},
      ${q("role_id")} ${int},
      ${q("title")} ${text({ notNull: true })},
      ${q("body")} ${text({ long: true, notNull: true, defaultValue: "" })},
      ${q("url")} ${text()},
      ${q("kind")} ${text({ notNull: true, defaultValue: "info" })},
      ${q("read_at")} ${int},
      ${q("actor_kind")} ${text()},
      ${q("actor_id")} ${int},
      ${q("created_at")} ${int} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_comments")} (
      ${q("id")} ${text({ primaryKey: true, notNull: true })},
      ${q("collection")} ${text()},
      ${q("record_key")} ${text()},
      ${q("task_id")} ${text()},
      ${q("body")} ${text({ long: true, notNull: true })},
      ${q("visibility")} ${text({ notNull: true, defaultValue: "internal" })},
      ${q("author_kind")} ${text({ notNull: true, defaultValue: "user" })},
      ${q("author_id")} ${int},
      ${q("author_name")} ${text({ notNull: true, defaultValue: "" })},
      ${q("created_at")} ${int} NOT NULL,
      ${q("updated_at")} ${int} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_sequences")} (
      ${q("id")} ${autoPk(dialect)},
      ${q("collection")} ${text({ notNull: true })},
      ${q("field")} ${text({ notNull: true })},
      ${q("scope_key")} ${text({ notNull: true, defaultValue: "" })},
      ${q("next_value")} ${int} NOT NULL DEFAULT 1,
      ${q("updated_at")} ${int} NOT NULL,
      UNIQUE(${q("collection")}, ${q("field")}, ${q("scope_key")})
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_revisions")} (
      ${q("id")} ${text({ primaryKey: true, notNull: true })},
      ${q("collection")} ${text({ notNull: true })},
      ${q("record_key")} ${text({ notNull: true })},
      ${q("action")} ${text({ notNull: true })},
      ${q("before")} ${text({ long: true })},
      ${q("after")} ${text({ long: true })},
      ${q("actor_user_id")} ${int},
      ${q("created_at")} ${int} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_recycle_bin")} (
      ${q("id")} ${text({ primaryKey: true, notNull: true })},
      ${q("collection")} ${text({ notNull: true })},
      ${q("record_key")} ${text({ notNull: true })},
      ${q("row_data")} ${text({ long: true, notNull: true })},
      ${q("deleted_by")} ${int},
      ${q("deleted_at")} ${int} NOT NULL,
      ${q("restored_at")} ${int},
      ${q("restored_by")} ${int}
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_audit_log")} (
      ${q("id")} ${text({ primaryKey: true, notNull: true })},
      ${q("actor_kind")} ${text({ notNull: true, defaultValue: "system" })},
      ${q("actor_id")} ${int},
      ${q("action")} ${text({ notNull: true })},
      ${q("subject")} ${text()},
      ${q("detail")} ${text({ long: true })},
      ${q("ip")} ${text()},
      ${q("created_at")} ${int} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_apps")} (
      ${q("id")} ${text({ primaryKey: true, notNull: true })},
      ${q("name")} ${text({ notNull: true })},
      ${q("slug")} ${text({ notNull: true, unique: true })},
      ${q("description")} ${text({ long: true, notNull: true, defaultValue: "" })},
      ${q("icon")} ${text({ notNull: true, defaultValue: "layout-grid" })},
      ${q("color")} ${text({ notNull: true, defaultValue: "" })},
      ${q("type")} ${text({ notNull: true, defaultValue: "app" })},
      ${q("status")} ${text({ notNull: true, defaultValue: "active" })},
      ${q("settings")} ${text({ long: true, notNull: true, defaultValue: "{}" })},
      ${q("created_by")} ${int},
      ${q("created_at")} ${int} NOT NULL,
      ${q("updated_at")} ${int} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_app_pages")} (
      ${q("id")} ${text({ primaryKey: true, notNull: true })},
      ${q("app_id")} ${text({ notNull: true })},
      ${q("name")} ${text({ notNull: true })},
      ${q("slug")} ${text({ notNull: true })},
      ${q("type")} ${text({ notNull: true, defaultValue: "page" })},
      ${q("collection")} ${text()},
      ${q("audience")} ${text({ notNull: true, defaultValue: "staff" })},
      ${q("layout")} ${text({ long: true, notNull: true, defaultValue: "{}" })},
      ${q("published_layout")} ${text({ long: true })},
      ${q("settings")} ${text({ long: true, notNull: true, defaultValue: "{}" })},
      ${q("status")} ${text({ notNull: true, defaultValue: "draft" })},
      ${q("revision")} ${int} NOT NULL DEFAULT 1,
      ${q("sort")} ${int} NOT NULL DEFAULT 0,
      ${q("created_by")} ${int},
      ${q("created_at")} ${int} NOT NULL,
      ${q("updated_at")} ${int} NOT NULL,
      UNIQUE(${q("app_id")}, ${q("slug")})
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_app_menu")} (
      ${q("id")} ${text({ primaryKey: true, notNull: true })},
      ${q("app_id")} ${text({ notNull: true })},
      ${q("parent_id")} ${text()},
      ${q("label")} ${text({ notNull: true })},
      ${q("icon")} ${text()},
      ${q("page_id")} ${text()},
      ${q("url")} ${text({ long: true })},
      ${q("sort")} ${int} NOT NULL DEFAULT 0,
      ${q("roles")} ${text({ long: true, notNull: true, defaultValue: "[]" })},
      ${q("visible")} ${int} NOT NULL DEFAULT 1
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_app_role_access")} (
      ${q("id")} ${autoPk(dialect)},
      ${q("app_id")} ${text({ notNull: true })},
      ${q("role_id")} ${int} NOT NULL,
      ${q("access")} ${text({ notNull: true, defaultValue: "view" })},
      ${q("page_ids")} ${text({ long: true, notNull: true, defaultValue: "[]" })},
      ${q("created_at")} ${int} NOT NULL,
      ${q("updated_at")} ${int} NOT NULL,
      UNIQUE(${q("app_id")}, ${q("role_id")})
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_app_queries")} (
      ${q("id")} ${text({ primaryKey: true, notNull: true })},
      ${q("app_id")} ${text({ notNull: true })},
      ${q("page_id")} ${text()},
      ${q("name")} ${text({ notNull: true })},
      ${q("type")} ${text({ notNull: true, defaultValue: "collection" })},
      ${q("config")} ${text({ long: true, notNull: true, defaultValue: "{}" })},
      ${q("run_on")} ${text({ notNull: true, defaultValue: "page_load" })},
      ${q("cache_ttl")} ${int} NOT NULL DEFAULT 0,
      ${q("roles")} ${text({ long: true, notNull: true, defaultValue: "[]" })},
      ${q("created_at")} ${int} NOT NULL,
      ${q("updated_at")} ${int} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_app_page_revisions")} (
      ${q("id")} ${text({ primaryKey: true, notNull: true })},
      ${q("app_id")} ${text({ notNull: true })},
      ${q("page_id")} ${text({ notNull: true })},
      ${q("revision")} ${int} NOT NULL,
      ${q("name")} ${text({ notNull: true })},
      ${q("slug")} ${text({ notNull: true })},
      ${q("type")} ${text({ notNull: true })},
      ${q("collection")} ${text()},
      ${q("audience")} ${text({ notNull: true, defaultValue: "staff" })},
      ${q("layout")} ${text({ long: true, notNull: true, defaultValue: "{}" })},
      ${q("settings")} ${text({ long: true, notNull: true, defaultValue: "{}" })},
      ${q("status")} ${text({ notNull: true, defaultValue: "draft" })},
      ${q("created_by")} ${int},
      ${q("created_at")} ${int} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_app_versions")} (
      ${q("id")} ${text({ primaryKey: true, notNull: true })},
      ${q("app_id")} ${text({ notNull: true })},
      ${q("version")} ${int} NOT NULL,
      ${q("name")} ${text({ notNull: true, defaultValue: "" })},
      ${q("manifest")} ${text({ long: true, notNull: true })},
      ${q("created_by")} ${int},
      ${q("created_at")} ${int} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_app_shares")} (
      ${q("id")} ${text({ primaryKey: true, notNull: true })},
      ${q("app_id")} ${text({ notNull: true })},
      ${q("page_id")} ${text({ notNull: true })},
      ${q("token")} ${text({ notNull: true, unique: true })},
      ${q("public_fields")} ${text({ long: true, notNull: true, defaultValue: "[]" })},
      ${q("expires_at")} ${int},
      ${q("revoked_at")} ${int},
      ${q("access_mode")} ${text({ notNull: true, defaultValue: "token" })},
      ${q("sso_groups")} ${text({ long: true, notNull: true, defaultValue: "[]" })},
      ${q("sso_domains")} ${text({ long: true, notNull: true, defaultValue: "[]" })},
      ${q("created_by")} ${int},
      ${q("created_at")} ${int} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_app_share_views")} (
      ${q("id")} ${text({ primaryKey: true, notNull: true })},
      ${q("share_id")} ${text({ notNull: true })},
      ${q("app_id")} ${text({ notNull: true })},
      ${q("page_id")} ${text({ notNull: true })},
      ${q("status")} ${text({ notNull: true, defaultValue: "ok" })},
      ${q("ip")} ${text({ notNull: true, defaultValue: "" })},
      ${q("user_agent")} ${text({ long: true, notNull: true, defaultValue: "" })},
      ${q("subject")} ${text({ notNull: true, defaultValue: "" })},
      ${q("created_at")} ${int} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_app_share_sessions")} (
      ${q("id")} ${text({ primaryKey: true, notNull: true })},
      ${q("share_id")} ${text({ notNull: true })},
      ${q("provider")} ${text({ notNull: true, defaultValue: "oidc" })},
      ${q("subject")} ${text({ notNull: true })},
      ${q("email")} ${text({ notNull: true, defaultValue: "" })},
      ${q("name")} ${text({ notNull: true, defaultValue: "" })},
      ${q("groups")} ${text({ long: true, notNull: true, defaultValue: "[]" })},
      ${q("ip")} ${text({ notNull: true, defaultValue: "" })},
      ${q("user_agent")} ${text({ long: true, notNull: true, defaultValue: "" })},
      ${q("created_at")} ${int} NOT NULL,
      ${q("expires_at")} ${int} NOT NULL,
      ${q("revoked_at")} ${int}
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_sso_settings")} (
      ${q("id")} ${text({ primaryKey: true, notNull: true })},
      ${q("issuer")} ${text({ notNull: true, defaultValue: "" })},
      ${q("client_id")} ${text({ notNull: true, defaultValue: "" })},
      ${q("client_secret")} ${text({ long: true, notNull: true, defaultValue: "" })},
      ${q("scopes")} ${text({ notNull: true, defaultValue: "openid email profile groups" })},
      ${q("group_claim")} ${text({ notNull: true, defaultValue: "groups" })},
      ${q("enabled")} ${int} NOT NULL DEFAULT 0,
      ${q("updated_by")} ${int},
      ${q("updated_at")} ${int} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_app_share_states")} (
      ${q("state")} ${text({ primaryKey: true, notNull: true })},
      ${q("share_id")} ${text({ notNull: true })},
      ${q("provider")} ${text({ notNull: true, defaultValue: "oidc" })},
      ${q("verifier")} ${text({ notNull: true })},
      ${q("nonce")} ${text({ notNull: true, defaultValue: "" })},
      ${q("redirect_uri")} ${text({ long: true, notNull: true })},
      ${q("return_to")} ${text({ long: true, notNull: true, defaultValue: "" })},
      ${q("created_at")} ${int} NOT NULL,
      ${q("expires_at")} ${int} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_app_datasources")} (
      ${q("id")} ${text({ primaryKey: true, notNull: true })},
      ${q("app_id")} ${text({ notNull: true })},
      ${q("name")} ${text({ notNull: true })},
      ${q("kind")} ${text({ notNull: true, defaultValue: "http" })},
      ${q("base_url")} ${text({ notNull: true, defaultValue: "" })},
      ${q("allowed_hosts")} ${text({ long: true, notNull: true, defaultValue: "[]" })},
      ${q("headers")} ${text({ long: true, notNull: true, defaultValue: "" })},
      ${q("created_by")} ${int},
      ${q("created_at")} ${int} NOT NULL,
      ${q("updated_at")} ${int} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_app_datasource_secrets")} (
      ${q("id")} ${text({ primaryKey: true, notNull: true })},
      ${q("datasource_id")} ${text({ notNull: true })},
      ${q("version")} ${int} NOT NULL,
      ${q("headers")} ${text({ long: true, notNull: true })},
      ${q("fingerprint")} ${text({ notNull: true, defaultValue: "" })},
      ${q("created_by")} ${int},
      ${q("created_at")} ${int} NOT NULL,
      ${q("retired_at")} ${int}
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_app_logic")} (
      ${q("id")} ${text({ primaryKey: true, notNull: true })},
      ${q("app_id")} ${text({ notNull: true })},
      ${q("name")} ${text({ notNull: true })},
      ${q("body")} ${text({ long: true, notNull: true, defaultValue: "" })},
      ${q("enabled")} ${int} NOT NULL DEFAULT 1,
      ${q("sort")} ${int} NOT NULL DEFAULT 0,
      ${q("created_at")} ${int} NOT NULL,
      ${q("updated_at")} ${int} NOT NULL,
      UNIQUE(${q("app_id")}, ${q("name")})
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_principal_links")} (
      ${q("id")} ${autoPk(dialect)},
      ${q("principal_kind")} ${text({ notNull: true })},
      ${q("principal_id")} ${int} NOT NULL,
      ${q("collection")} ${text({ notNull: true })},
      ${q("record_key")} ${text({ notNull: true })},
      ${q("created_at")} ${int} NOT NULL,
      UNIQUE(${q("principal_kind")}, ${q("principal_id")}, ${q("collection")}, ${q("record_key")})
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_saved_views")} (
      ${q("id")} ${text({ primaryKey: true, notNull: true })},
      ${q("app_id")} ${text()},
      ${q("collection")} ${text({ notNull: true })},
      ${q("name")} ${text({ notNull: true })},
      ${q("filters")} ${text({ long: true, notNull: true, defaultValue: "{}" })},
      ${q("sort")} ${text({ long: true, notNull: true, defaultValue: "null" })},
      ${q("columns")} ${text({ long: true, notNull: true, defaultValue: "[]" })},
      ${q("layout")} ${text({ notNull: true, defaultValue: "table" })},
      ${q("visibility")} ${text({ notNull: true, defaultValue: "private" })},
      ${q("role_id")} ${int},
      ${q("user_id")} ${int},
      ${q("created_at")} ${int} NOT NULL,
      ${q("updated_at")} ${int} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_imports")} (
      ${q("id")} ${text({ primaryKey: true, notNull: true })},
      ${q("collection")} ${text({ notNull: true })},
      ${q("filename")} ${text({ notNull: true, defaultValue: "" })},
      ${q("status")} ${text({ notNull: true, defaultValue: "parsed" })},
      ${q("payload")} ${text({ long: true, notNull: true, defaultValue: "{}" })},
      ${q("created_by")} ${int},
      ${q("created_at")} ${int} NOT NULL,
      ${q("updated_at")} ${int} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_forms")} (
      ${q("id")} ${text({ primaryKey: true, notNull: true })},
      ${q("collection")} ${text({ notNull: true })},
      ${q("name")} ${text({ notNull: true })},
      ${q("status")} ${text({ notNull: true, defaultValue: "active" })},
      ${q("fields")} ${text({ long: true, notNull: true, defaultValue: "[]" })},
      ${q("settings")} ${text({ long: true, notNull: true, defaultValue: "{}" })},
      ${q("token_prefix")} ${text({ notNull: true, defaultValue: "" })},
      ${q("token_hash")} ${text({ notNull: true, unique: true })},
      ${q("created_by")} ${int},
      ${q("created_at")} ${int} NOT NULL,
      ${q("updated_at")} ${int} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_form_submissions")} (
      ${q("id")} ${text({ primaryKey: true, notNull: true })},
      ${q("form_id")} ${text({ notNull: true })},
      ${q("collection")} ${text({ notNull: true })},
      ${q("record_key")} ${text()},
      ${q("status")} ${text({ notNull: true, defaultValue: "created" })},
      ${q("payload")} ${text({ long: true })},
      ${q("ip")} ${text()},
      ${q("created_at")} ${int} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_form_attempts")} (
      ${q("id")} ${text({ primaryKey: true, notNull: true })},
      ${q("form_id")} ${text({ notNull: true })},
      ${q("ip")} ${text({ notNull: true, defaultValue: "" })},
      ${q("accepted")} ${int} NOT NULL DEFAULT 0,
      ${q("created_at")} ${int} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_portal_users")} (
      ${q("id")} ${autoPk(dialect)},
      ${q("email")} ${text({ notNull: true, unique: true })},
      ${q("password_hash")} ${text({ notNull: true })},
      ${q("name")} ${text({ notNull: true, defaultValue: "" })},
      ${q("status")} ${text({ notNull: true, defaultValue: "active" })},
      ${q("role_id")} ${int} NOT NULL,
      ${q("email_verified_at")} ${int},
      ${q("last_login_at")} ${int},
      ${q("failed_login_count")} ${int} NOT NULL DEFAULT 0,
      ${q("locked_until")} ${int},
      ${q("created_at")} ${int} NOT NULL,
      ${q("updated_at")} ${int} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_portal_app_access")} (
      ${q("id")} ${autoPk(dialect)},
      ${q("user_id")} ${int} NOT NULL,
      ${q("app_id")} ${text({ notNull: true })},
      ${q("role_id")} ${int} NOT NULL,
      ${q("access")} ${text({ notNull: true, defaultValue: "view" })},
      ${q("created_at")} ${int} NOT NULL,
      ${q("updated_at")} ${int} NOT NULL,
      UNIQUE(${q("user_id")}, ${q("app_id")})
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_portal_sessions")} (
      ${q("id")} ${text({ primaryKey: true, notNull: true })},
      ${q("user_id")} ${int} NOT NULL,
      ${q("app_id")} ${text()},
      ${q("ip")} ${text({ notNull: true, defaultValue: "" })},
      ${q("user_agent")} ${text({ notNull: true, defaultValue: "" })},
      ${q("expires_at")} ${int} NOT NULL,
      ${q("revoked_at")} ${int},
      ${q("created_at")} ${int} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_portal_invites")} (
      ${q("id")} ${text({ primaryKey: true, notNull: true })},
      ${q("user_id")} ${int} NOT NULL,
      ${q("email")} ${text({ notNull: true })},
      ${q("role_id")} ${int} NOT NULL,
      ${q("app_ids")} ${text({ long: true })},
      ${q("expires_at")} ${int} NOT NULL,
      ${q("accepted_at")} ${int},
      ${q("revoked_at")} ${int},
      ${q("created_by")} ${int},
      ${q("created_at")} ${int} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_portal_password_resets")} (
      ${q("id")} ${text({ primaryKey: true, notNull: true })},
      ${q("user_id")} ${int} NOT NULL,
      ${q("expires_at")} ${int} NOT NULL,
      ${q("used_at")} ${int},
      ${q("created_at")} ${int} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_portal_login_attempts")} (
      ${q("id")} ${autoPk(dialect)},
      ${q("email")} ${text({ notNull: true, defaultValue: "" })},
      ${q("ip")} ${text({ notNull: true, defaultValue: "" })},
      ${q("successful")} ${int} NOT NULL DEFAULT 0,
      ${q("created_at")} ${int} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_reports")} (
      ${q("id")} ${text({ primaryKey: true, notNull: true })},
      ${q("name")} ${text({ notNull: true })},
      ${q("slug")} ${text({ notNull: true, unique: true })},
      ${q("collection")} ${text({ notNull: true })},
      ${q("type")} ${text({ notNull: true, defaultValue: "table" })},
      ${q("config")} ${text({ long: true, notNull: true, defaultValue: "{}" })},
      ${q("roles")} ${text({ long: true, notNull: true, defaultValue: "[]" })},
      ${q("status")} ${text({ notNull: true, defaultValue: "active" })},
      ${q("created_at")} ${int} NOT NULL,
      ${q("updated_at")} ${int} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_print_formats")} (
      ${q("id")} ${text({ primaryKey: true, notNull: true })},
      ${q("name")} ${text({ notNull: true })},
      ${q("slug")} ${text({ notNull: true, unique: true })},
      ${q("collection")} ${text({ notNull: true })},
      ${q("body")} ${text({ long: true, notNull: true, defaultValue: "" })},
      ${q("css")} ${text({ long: true, notNull: true, defaultValue: "" })},
      ${q("settings")} ${text({ long: true, notNull: true, defaultValue: "{}" })},
      ${q("status")} ${text({ notNull: true, defaultValue: "active" })},
      ${q("created_at")} ${int} NOT NULL,
      ${q("updated_at")} ${int} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_site_settings")} (
      ${q("id")} ${int} NOT NULL PRIMARY KEY,
      ${q("site_name")} ${text({ notNull: true, defaultValue: "Website" })},
      ${q("logo")} ${text({ notNull: true, defaultValue: "" })},
      ${q("theme")} ${text({ long: true, notNull: true, defaultValue: "{}" })},
      ${q("navigation")} ${text({ long: true, notNull: true, defaultValue: "[]" })},
      ${q("footer")} ${text({ long: true, notNull: true, defaultValue: "{}" })},
      ${q("seo")} ${text({ long: true, notNull: true, defaultValue: "{}" })},
      ${q("updated_at")} ${int} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_site_pages")} (
      ${q("id")} ${text({ primaryKey: true, notNull: true })},
      ${q("title")} ${text({ notNull: true })},
      ${q("path")} ${text({ notNull: true, unique: true })},
      ${q("status")} ${text({ notNull: true, defaultValue: "draft" })},
      ${q("blocks")} ${text({ long: true, notNull: true, defaultValue: "[]" })},
      ${q("published_blocks")} ${text({ long: true })},
      ${q("seo")} ${text({ long: true, notNull: true, defaultValue: "{}" })},
      ${q("settings")} ${text({ long: true, notNull: true, defaultValue: "{}" })},
      ${q("publish_at")} ${int},
      ${q("published_at")} ${int},
      ${q("revision")} ${int} NOT NULL DEFAULT 1,
      ${q("created_by")} ${int},
      ${q("created_at")} ${int} NOT NULL,
      ${q("updated_at")} ${int} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_site_revisions")} (
      ${q("id")} ${text({ primaryKey: true, notNull: true })},
      ${q("page_id")} ${text({ notNull: true })},
      ${q("revision")} ${int} NOT NULL,
      ${q("title")} ${text({ notNull: true })},
      ${q("blocks")} ${text({ long: true, notNull: true })},
      ${q("seo")} ${text({ long: true, notNull: true, defaultValue: "{}" })},
      ${q("settings")} ${text({ long: true, notNull: true, defaultValue: "{}" })},
      ${q("created_by")} ${int},
      ${q("created_at")} ${int} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_site_redirects")} (
      ${q("id")} ${text({ primaryKey: true, notNull: true })},
      ${q("from_path")} ${text({ notNull: true, unique: true })},
      ${q("to_path")} ${text({ notNull: true })},
      ${q("status_code")} ${int} NOT NULL DEFAULT 301,
      ${q("created_at")} ${int} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_site_preview_tokens")} (
      ${q("id")} ${text({ primaryKey: true, notNull: true })},
      ${q("page_id")} ${text({ notNull: true })},
      ${q("expires_at")} ${int} NOT NULL,
      ${q("revoked_at")} ${int},
      ${q("created_by")} ${int},
      ${q("created_at")} ${int} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS ${q("cms_translations")} (
      ${q("id")} ${text({ primaryKey: true, notNull: true })},
      ${q("locale")} ${text({ notNull: true })},
      ${q("namespace")} ${text({ notNull: true, defaultValue: "portal" })},
      ${q("key")} ${text({ notNull: true })},
      ${q("value")} ${text({ long: true, notNull: true })},
      ${q("updated_at")} ${int} NOT NULL,
      UNIQUE(${q("locale")}, ${q("namespace")}, ${q("key")})
    )`,
  ];
}

async function indexes(adapter: IDatabaseAdapter): Promise<void> {
  await createIndex(adapter, "eterc_tokens_token_idx", "eterc_tokens", ["token"]);
  await createIndex(adapter, "login_attempts_target_table_idx", "login_attempts", ["target_table"]);
  await createIndex(adapter, "login_attempts_identifier_idx", "login_attempts", ["identifier"]);
  await createIndex(adapter, "password_resets_token_idx", "password_resets", ["token"]);
  await createIndex(adapter, "password_reset_attempts_lookup_idx", "password_reset_attempts", [
    "target_table",
    "identifier",
    "attempted_at",
  ]);
  await createIndex(adapter, "password_reset_attempts_ip_idx", "password_reset_attempts", [
    "ip_address",
    "attempted_at",
  ]);
  await createIndex(adapter, "eterc_email_verifications_token_idx", "eterc_email_verifications", [
    "token",
  ]);
  await createIndex(
    adapter,
    "eterc_email_verifications_target_idx",
    "eterc_email_verifications",
    ["target_table", "target_id", "created_at"]
  );
  await createIndex(adapter, "eterc_signup_attempts_email_idx", "eterc_signup_attempts", [
    "email",
    "attempted_at",
  ]);
  await createIndex(adapter, "eterc_signup_attempts_ip_idx", "eterc_signup_attempts", [
    "ip_address",
    "attempted_at",
  ]);
  await createIndex(adapter, "eterc_account_requests_status_idx", "eterc_account_requests", [
    "status",
    "created_at",
  ]);
  await createIndex(adapter, "eterc_account_requests_email_idx", "eterc_account_requests", [
    "email",
  ]);
  await createIndex(adapter, "cms_fields_collection_idx", "cms_fields", ["collection_id"]);
  await createIndex(adapter, "eterc_permissions_role_idx", "eterc_permissions", ["role_id"]);
  await createIndex(adapter, "eterc_api_keys_prefix_idx", "eterc_api_keys", ["key_prefix"]);
  await createIndex(adapter, "eterc_identities_user_idx", "eterc_identities", ["user_id"]);
  await createIndex(adapter, "eterc_roles_parent_idx", "eterc_roles", ["parent_role_id"]);
  await createIndex(adapter, "cms_media_assets_status_idx", "cms_media_assets", ["status", "created_at"]);
  await createIndex(adapter, "cms_media_assets_folder_idx", "cms_media_assets", ["folder", "status"]);
  await createIndex(adapter, "cms_media_assets_checksum_idx", "cms_media_assets", ["checksum"]);
  await createIndex(adapter, "cms_media_assets_user_idx", "cms_media_assets", ["uploaded_by"]);
  await createIndex(adapter, "cms_media_variants_asset_idx", "cms_media_variants", ["asset_id"]);
  await createIndex(adapter, "cms_media_audit_asset_idx", "cms_media_audit", ["asset_id"]);
  await createIndex(adapter, "cms_flows_status_trigger_idx", "cms_flows", ["status", "trigger"]);
  await createIndex(adapter, "cms_flows_next_run_idx", "cms_flows", ["status", "next_run_at"]);
  await createIndex(adapter, "cms_flow_operations_flow_idx", "cms_flow_operations", ["flow_id"]);
  await createIndex(adapter, "cms_flow_runs_flow_started_idx", "cms_flow_runs", ["flow_id", "started_at"]);
  await createIndex(adapter, "cms_flow_runs_status_idx", "cms_flow_runs", ["status"]);
  await createIndex(adapter, "cms_flow_run_steps_run_idx", "cms_flow_run_steps", ["run_id", "sort"]);
  await createIndex(adapter, "cms_flow_jobs_claim_idx", "cms_flow_jobs", ["status", "run_at"]);
  await createIndex(adapter, "cms_flow_tasks_assignee_idx", "cms_flow_tasks", ["assignee_kind", "assignee_id", "status"]);
  await createIndex(adapter, "cms_flow_tasks_role_idx", "cms_flow_tasks", ["assignee_role_id", "status"]);
  await createIndex(adapter, "cms_flow_tasks_run_idx", "cms_flow_tasks", ["run_id", "status"]);
  await createIndex(adapter, "cms_flow_wait_due_idx", "cms_flow_wait_states", ["resume_at", "resumed_at"]);
  await createIndex(adapter, "cms_notifications_recipient_idx", "cms_notifications", ["recipient_kind", "recipient_id", "read_at"]);
  await createIndex(adapter, "cms_comments_record_idx", "cms_comments", ["collection", "record_key", "created_at"]);
  await createIndex(adapter, "cms_sequences_lookup_idx", "cms_sequences", ["collection", "field", "scope_key"]);
  await createIndex(adapter, "cms_revisions_record_idx", "cms_revisions", ["collection", "record_key", "created_at"]);
  await createIndex(adapter, "cms_recycle_bin_collection_idx", "cms_recycle_bin", ["collection", "deleted_at"]);
  await createIndex(adapter, "cms_audit_log_created_idx", "cms_audit_log", ["created_at"]);
  await createIndex(adapter, "cms_app_pages_app_idx", "cms_app_pages", ["app_id", "sort"]);
  await createIndex(adapter, "cms_app_menu_app_idx", "cms_app_menu", ["app_id", "sort"]);
  await createIndex(adapter, "cms_app_queries_app_idx", "cms_app_queries", ["app_id", "page_id"]);
  await createIndex(adapter, "cms_app_page_revisions_page_idx", "cms_app_page_revisions", ["page_id", "revision"]);
  await createIndex(adapter, "cms_app_versions_app_idx", "cms_app_versions", ["app_id", "version"]);
  await createIndex(adapter, "cms_app_shares_app_idx", "cms_app_shares", ["app_id", "page_id"]);
  await createIndex(adapter, "cms_app_share_views_lookup_idx", "cms_app_share_views", ["share_id", "ip", "created_at"]);
  await createIndex(adapter, "cms_app_share_sessions_lookup_idx", "cms_app_share_sessions", ["share_id", "subject", "expires_at"]);
  await createIndex(adapter, "cms_app_share_states_expiry_idx", "cms_app_share_states", ["expires_at"]);
  await createIndex(adapter, "cms_app_datasources_app_idx", "cms_app_datasources", ["app_id", "name"]);
  await createIndex(adapter, "cms_app_datasource_secrets_idx", "cms_app_datasource_secrets", ["datasource_id", "version"]);
  await createIndex(adapter, "cms_app_logic_app_idx", "cms_app_logic", ["app_id", "sort"]);
  await createIndex(adapter, "cms_principal_links_lookup_idx", "cms_principal_links", ["principal_kind", "principal_id"]);
  await createIndex(adapter, "cms_saved_views_collection_idx", "cms_saved_views", ["collection", "visibility"]);
  await createIndex(adapter, "cms_imports_created_idx", "cms_imports", ["created_at"]);
  await createIndex(adapter, "cms_forms_collection_idx", "cms_forms", ["collection", "status"]);
  await createIndex(adapter, "cms_form_submissions_form_idx", "cms_form_submissions", ["form_id", "created_at"]);
  await createIndex(adapter, "cms_form_attempts_lookup_idx", "cms_form_attempts", ["form_id", "ip", "created_at"]);
  await createIndex(adapter, "cms_portal_sessions_user_idx", "cms_portal_sessions", ["user_id", "expires_at"]);
  await createIndex(adapter, "cms_portal_app_access_user_idx", "cms_portal_app_access", ["user_id", "app_id"]);
  await createIndex(adapter, "cms_portal_invites_email_idx", "cms_portal_invites", ["email", "expires_at"]);
  await createIndex(adapter, "cms_portal_resets_user_idx", "cms_portal_password_resets", ["user_id", "expires_at"]);
  await createIndex(adapter, "cms_portal_login_attempts_lookup_idx", "cms_portal_login_attempts", ["email", "ip", "created_at"]);
  await createIndex(adapter, "cms_reports_collection_idx", "cms_reports", ["collection", "status"]);
  await createIndex(adapter, "cms_print_formats_collection_idx", "cms_print_formats", ["collection", "status"]);
  await createIndex(adapter, "cms_site_pages_status_idx", "cms_site_pages", ["status", "publish_at"]);
  await createIndex(adapter, "cms_site_revisions_page_idx", "cms_site_revisions", ["page_id", "revision"]);
  await createIndex(adapter, "cms_site_preview_page_idx", "cms_site_preview_tokens", ["page_id", "expires_at"]);
  await createIndex(adapter, "cms_translations_locale_idx", "cms_translations", ["locale", "namespace"]);
}

export function remoteSchemaStatements(dialect: DatabaseDialect): string[] {
  return baseTables(dialect);
}

async function columnExists(
  adapter: IDatabaseAdapter,
  table: string,
  column: string,
): Promise<boolean> {
  if (adapter.dialect === "postgres") {
    const prepared = prepareQuery(
      `SELECT 1 AS found FROM information_schema.columns
        WHERE table_schema = current_schema() AND table_name = ? AND column_name = ?
        LIMIT 1`,
      [table, column],
      adapter.dialect,
    );
    const rows = await adapter.query(prepared.sql, prepared.params);
    return rows.length > 0;
  }
  if (adapter.dialect === "mysql") {
    const prepared = prepareQuery(
      `SELECT 1 AS found FROM information_schema.columns
        WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?
        LIMIT 1`,
      [table, column],
      adapter.dialect,
    );
    const rows = await adapter.query(prepared.sql, prepared.params);
    return rows.length > 0;
  }
  return true;
}

async function ensureRemoteColumn(
  adapter: IDatabaseAdapter,
  table: string,
  column: string,
  definition: string,
): Promise<void> {
  if (await columnExists(adapter, table, column)) return;
  await adapter.execute(
    `ALTER TABLE ${quoteFor(adapter.dialect, table)}
       ADD COLUMN ${quoteFor(adapter.dialect, column)} ${definition}`,
  );
}

/**
 * Backfill columns for databases created before the column existed.
 * `CREATE TABLE IF NOT EXISTS` does not alter an existing table.
 */
async function migrateRemoteColumns(adapter: IDatabaseAdapter): Promise<void> {
  const dialect = adapter.dialect;
  const shortText = (defaultValue: string) =>
    dialect === "mysql"
      ? `VARCHAR(255) NOT NULL DEFAULT '${defaultValue.replace(/'/g, "''")}'`
      : `TEXT NOT NULL DEFAULT '${defaultValue.replace(/'/g, "''")}'`;
  const longText = (defaultValue: string) => {
    const escaped = defaultValue.replace(/'/g, "''");
    if (dialect === "mysql") {
      return `TEXT NOT NULL DEFAULT ('${escaped}')`;
    }
    return `TEXT NOT NULL DEFAULT '${escaped}'`;
  };

  await ensureRemoteColumn(adapter, "cms_app_shares", "access_mode", shortText("token"));
  await ensureRemoteColumn(adapter, "cms_app_shares", "sso_groups", longText("[]"));
  await ensureRemoteColumn(adapter, "cms_app_shares", "sso_domains", longText("[]"));
  await ensureRemoteColumn(
    adapter,
    "cms_app_share_states",
    "nonce",
    shortText(""),
  );
}

export async function applyRemoteSchema(
  adapter: IDatabaseAdapter,
): Promise<void> {
  for (const statement of baseTables(adapter.dialect)) {
    await adapter.execute(statement);
  }
  await indexes(adapter);
  await migrateRemoteColumns(adapter);
}

