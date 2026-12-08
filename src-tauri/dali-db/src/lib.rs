use chrono::Local;
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

pub const CURRENT_SCHEMA_VERSION: i32 = 2;
pub const SCHEMA_SQL: &str = include_str!("../../../src/repositories/schema.sql");

pub struct DbState {
    pub conn: Mutex<Connection>,
    pub snapshots_dir: PathBuf,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct TaskRecord {
    pub id: String,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub notes: Option<String>,
    #[serde(default)]
    pub scheduled_date: Option<String>,
    #[serde(default = "default_open_status")]
    pub status: String,
    #[serde(default)]
    pub sort_order: i64,
    #[serde(default)]
    pub created_at: String,
    #[serde(default)]
    pub updated_at: String,
    #[serde(default)]
    pub completed_at: Option<String>,
    #[serde(default)]
    pub source_task_id: Option<String>,
    #[serde(default)]
    pub rollover_count: i64,
    #[serde(default)]
    pub reminder_at: Option<String>,
    #[serde(default)]
    pub remind_before_minutes: Option<i64>,
    #[serde(default)]
    pub recurrence_rule_id: Option<String>,
    #[serde(default)]
    pub icon: Option<String>,
    #[serde(default)]
    pub priority: Option<String>,
    #[serde(default)]
    pub project_id: Option<String>,
    #[serde(default)]
    pub estimated_minutes: Option<i64>,
    #[serde(default)]
    pub actual_minutes: Option<i64>,
    #[serde(default)]
    pub board_stage: Option<String>,
    #[serde(default)]
    pub subtasks: Option<Vec<Value>>,
    #[serde(default)]
    pub source_routine_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct TaskEventRecord {
    pub id: String,
    pub task_id: String,
    pub event_type: String,
    #[serde(default)]
    pub from_date: Option<String>,
    #[serde(default)]
    pub to_date: Option<String>,
    #[serde(default)]
    pub created_at: String,
    #[serde(default)]
    pub metadata: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct RecurrenceRuleRecord {
    pub id: String,
    pub title: String,
    pub frequency: String,
    #[serde(default = "default_one")]
    pub interval: i64,
    #[serde(default)]
    pub weekdays: Vec<i64>,
    #[serde(default)]
    pub month_day: Option<i64>,
    #[serde(default)]
    pub start_date: String,
    #[serde(default)]
    pub end_date: Option<String>,
    #[serde(default = "default_true")]
    pub is_active: bool,
    #[serde(default)]
    pub reminder_at: Option<String>,
    #[serde(default)]
    pub remind_before_minutes: Option<i64>,
    #[serde(default)]
    pub project_id: Option<String>,
    #[serde(default)]
    pub priority: Option<String>,
    #[serde(default)]
    pub icon: Option<String>,
    #[serde(default)]
    pub estimated_minutes: Option<i64>,
    #[serde(default)]
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ProjectRecord {
    pub id: String,
    pub name: String,
    pub color: String,
    #[serde(default)]
    pub icon: Option<String>,
    #[serde(default = "default_area")]
    pub area: String,
    #[serde(default)]
    pub description: Option<String>,
    #[serde(default)]
    pub created_at: String,
    #[serde(default)]
    pub archived: Option<bool>,
    #[serde(default)]
    pub client_id: Option<String>,
    #[serde(default)]
    pub milestones: Option<Vec<Value>>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct InstallmentRecord {
    pub id: String,
    pub amount: f64,
    pub paid_date: String,
    #[serde(default)]
    pub note: Option<String>,
    #[serde(default)]
    pub method: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct BillingRecord {
    pub month: i64,
    pub year: i64,
    #[serde(default)]
    pub target_amount: f64,
    #[serde(default)]
    pub is_collection_incomplete: Option<bool>,
    #[serde(default)]
    pub remaining_amount: Option<f64>,
    #[serde(default)]
    pub installments: Vec<InstallmentRecord>,
    #[serde(default)]
    pub is_invoiced: Option<bool>,
    #[serde(default)]
    pub invoice_number: Option<String>,
    #[serde(default = "default_pending_status")]
    pub status: String,
    #[serde(default)]
    pub custom_notes: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ClientRecord {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub contact_person: Option<String>,
    #[serde(default)]
    pub email: Option<String>,
    #[serde(default)]
    pub phone: Option<String>,
    #[serde(default)]
    pub monthly_retainer: f64,
    #[serde(default)]
    pub is_variable_fee: Option<bool>,
    #[serde(default)]
    pub fee_tracking_started_at: Option<String>,
    #[serde(default = "default_currency")]
    pub currency: String,
    #[serde(default = "default_one")]
    pub billing_start_day: i64,
    #[serde(default = "default_ten")]
    pub billing_end_day: i64,
    #[serde(default = "default_active_status")]
    pub status: String,
    #[serde(default)]
    pub notes: Option<String>,
    #[serde(default)]
    pub created_at: String,
    #[serde(default)]
    pub hourly_rate: Option<f64>,
    #[serde(default)]
    pub billing_model: Option<String>,
    #[serde(default)]
    pub color: Option<String>,
    #[serde(default)]
    pub records: HashMap<String, BillingRecord>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ExpenseRecord {
    pub id: String,
    pub title: String,
    #[serde(default)]
    pub vendor: Option<String>,
    #[serde(default)]
    pub amount: f64,
    #[serde(default = "default_currency")]
    pub currency: String,
    #[serde(default = "default_other")]
    pub category: String,
    #[serde(default)]
    pub spent_at: String,
    #[serde(default)]
    pub note: Option<String>,
    #[serde(default)]
    pub created_at: String,
    #[serde(default)]
    pub is_recurring: Option<bool>,
    #[serde(default)]
    pub recurrence_cycle: Option<String>,
    #[serde(default)]
    pub next_renewal_date: Option<String>,
    #[serde(default)]
    pub vat_rate: Option<f64>,
    #[serde(default)]
    pub client_id: Option<String>,
    #[serde(default)]
    pub project_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct OneTimeIncomeRecord {
    pub id: String,
    pub title: String,
    #[serde(default)]
    pub source: Option<String>,
    #[serde(default)]
    pub amount: f64,
    #[serde(default = "default_currency")]
    pub currency: String,
    #[serde(default = "default_other")]
    pub category: String,
    #[serde(default)]
    pub received_at: String,
    #[serde(default)]
    pub note: Option<String>,
    #[serde(default)]
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct NoteRecord {
    pub id: String,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub content: String,
    #[serde(rename = "dateStr", default)]
    pub date_str: String,
    #[serde(rename = "updatedAt", default)]
    pub updated_at: i64,
    #[serde(default)]
    pub tags: Option<Vec<String>>,
    #[serde(default)]
    pub pinned: Option<bool>,
    #[serde(default)]
    pub project_id: Option<String>,
    #[serde(default)]
    pub client_id: Option<String>,
    #[serde(default)]
    pub is_template: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct HabitRecord {
    pub id: String,
    pub title: String,
    #[serde(default)]
    pub icon: String,
    #[serde(default)]
    pub category: Option<String>,
    #[serde(rename = "completedDates", default)]
    pub completed_dates: Vec<String>,
    #[serde(rename = "createdDate", default)]
    pub created_date: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct DayRoutineRecord {
    #[serde(rename = "dayNumber")]
    pub day_number: i64,
    #[serde(rename = "dayName")]
    pub day_name: String,
    #[serde(default)]
    pub tasks: Vec<Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct FocusSessionRecord {
    pub id: String,
    #[serde(default)]
    pub task_id: Option<String>,
    #[serde(default)]
    pub project_id: Option<String>,
    #[serde(default)]
    pub client_id: Option<String>,
    #[serde(default = "default_focus_mode")]
    pub mode: String,
    #[serde(default)]
    pub duration_minutes: i64,
    #[serde(default)]
    pub started_at: String,
    #[serde(default)]
    pub completed_at: String,
    #[serde(default)]
    pub billable: bool,
    #[serde(default)]
    pub billed_month: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct SpecialDayRecord {
    pub id: String,
    pub title: String,
    pub date: String,
    #[serde(default = "default_true")]
    pub recurring_yearly: bool,
    #[serde(default = "default_other")]
    pub category: String,
    #[serde(default)]
    pub person_or_tag: Option<String>,
    #[serde(default)]
    pub notes: Option<String>,
    #[serde(default)]
    pub color: Option<String>,
    #[serde(default)]
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct DbFullState {
    pub sqlite_migrated: bool,
    pub tasks: Vec<TaskRecord>,
    pub events: Vec<TaskEventRecord>,
    pub recurrence_rules: Vec<RecurrenceRuleRecord>,
    pub projects: Vec<ProjectRecord>,
    pub clients: Vec<ClientRecord>,
    pub expenses: Vec<ExpenseRecord>,
    pub incomes: Vec<OneTimeIncomeRecord>,
    pub notes: Vec<NoteRecord>,
    pub habits: Vec<HabitRecord>,
    pub routines: Vec<DayRoutineRecord>,
    pub focus_sessions: Vec<FocusSessionRecord>,
    #[serde(default)]
    pub special_days: Vec<SpecialDayRecord>,
    #[serde(default)]
    pub institution_contents: Vec<Value>,
    #[serde(default)]
    pub monthly_routines: Vec<Value>,
    #[serde(default)]
    pub receivables: Vec<Value>,
    #[serde(default)]
    pub workspace_packs: Vec<Value>,
    pub settings: Option<Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct MigrationPayload {
    #[serde(default)]
    pub tasks: Option<Vec<TaskRecord>>,
    #[serde(default)]
    pub events: Option<Vec<TaskEventRecord>>,
    #[serde(default)]
    pub recurrence_rules: Option<Vec<RecurrenceRuleRecord>>,
    #[serde(default)]
    pub projects: Option<Vec<ProjectRecord>>,
    #[serde(default)]
    pub clients: Option<Vec<ClientRecord>>,
    #[serde(default)]
    pub expenses: Option<Vec<ExpenseRecord>>,
    #[serde(default)]
    pub incomes: Option<Vec<OneTimeIncomeRecord>>,
    #[serde(default)]
    pub notes: Option<Vec<NoteRecord>>,
    #[serde(default)]
    pub habits: Option<Vec<HabitRecord>>,
    #[serde(default)]
    pub routines: Option<Vec<DayRoutineRecord>>,
    #[serde(default)]
    pub focus_sessions: Option<Vec<FocusSessionRecord>>,
    #[serde(default)]
    pub special_days: Option<Vec<SpecialDayRecord>>,
    #[serde(default)]
    pub institution_contents: Option<Vec<Value>>,
    #[serde(default)]
    pub monthly_routines: Option<Vec<Value>>,
    #[serde(default)]
    pub receivables: Option<Vec<Value>>,
    #[serde(default)]
    pub workspace_packs: Option<Vec<Value>>,
    #[serde(default)]
    pub settings: Option<Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SnapshotInfo {
    pub filename: String,
    pub created_at: String,
    pub size_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "action", rename_all = "snake_case")]
pub enum TaskMutation {
    Toggle { task_id: String, now_iso: String },
    Complete { task_id: String, now_iso: String },
    Reopen { task_id: String, now_iso: String },
}

fn default_open_status() -> String {
    "open".to_string()
}
fn default_pending_status() -> String {
    "pending".to_string()
}
fn default_active_status() -> String {
    "active".to_string()
}
fn default_currency() -> String {
    "TRY".to_string()
}
fn default_other() -> String {
    "other".to_string()
}
fn default_area() -> String {
    "İş".to_string()
}
fn default_focus_mode() -> String {
    "focus".to_string()
}
fn default_one() -> i64 {
    1
}
fn default_ten() -> i64 {
    10
}
fn default_true() -> bool {
    true
}

pub fn init_connection(db_path: &Path) -> Result<Connection, String> {
    if let Some(parent) = db_path.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let conn = Connection::open(db_path).map_err(|e| e.to_string())?;
    configure_connection(&conn)?;
    run_migrations(&conn)?;
    Ok(conn)
}

pub fn configure_connection(conn: &Connection) -> Result<(), String> {
    conn.pragma_update(None, "journal_mode", "WAL")
        .map_err(|e| e.to_string())?;
    conn.pragma_update(None, "foreign_keys", "ON")
        .map_err(|e| e.to_string())?;
    conn.pragma_update(None, "busy_timeout", 5000)
        .map_err(|e| e.to_string())?;
    Ok(())
}

fn ensure_column(conn: &Connection, table: &str, col: &str, col_def: &str) -> Result<(), String> {
    let mut stmt = conn
        .prepare(&format!("PRAGMA table_info({})", table))
        .map_err(|e| e.to_string())?;
    let cols = stmt
        .query_map([], |row| row.get::<_, String>(1))
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;
    if !cols.iter().any(|c| c == col) {
        conn.execute(&format!("ALTER TABLE {} ADD COLUMN {} {}", table, col, col_def), [])
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

pub fn run_migrations(conn: &Connection) -> Result<(), String> {
    let version: i32 = conn
        .pragma_query_value(None, "user_version", |row| row.get(0))
        .map_err(|e| e.to_string())?;

    conn.execute_batch(SCHEMA_SQL).map_err(|e| e.to_string())?;
    ensure_column(conn, "recurrence_rules", "remind_before_minutes", "INTEGER")?;
    ensure_column(conn, "recurrence_rules", "project_id", "TEXT")?;
    ensure_column(conn, "recurrence_rules", "priority", "TEXT")?;
    ensure_column(conn, "recurrence_rules", "icon", "TEXT")?;
    ensure_column(conn, "recurrence_rules", "estimated_minutes", "INTEGER")?;
    ensure_column(conn, "clients", "color", "TEXT")?;
    ensure_column(conn, "tasks", "source_routine_id", "TEXT")?;
    ensure_column(conn, "ai_messages", "sources_json", "TEXT NOT NULL DEFAULT '[]'")?;
    ensure_column(conn, "ai_conversations", "summary", "TEXT NOT NULL DEFAULT ''")?;
    ensure_column(conn, "ai_conversations", "summary_message_count", "INTEGER NOT NULL DEFAULT 0")?;
    ensure_column(conn, "ai_documents", "embedding_model", "TEXT NOT NULL DEFAULT ''")?;
    ensure_column(conn, "ai_documents", "source_ref", "TEXT NOT NULL DEFAULT ''")?;
    ensure_column(conn, "ai_documents", "chunk_index", "INTEGER NOT NULL DEFAULT 0")?;

    if version < CURRENT_SCHEMA_VERSION {
        conn.pragma_update(None, "user_version", CURRENT_SCHEMA_VERSION)
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn replace_tasks(tx: &rusqlite::Transaction<'_>, items: &[TaskRecord]) -> Result<(), String> {
    tx.execute("DELETE FROM tasks", []).map_err(|e| e.to_string())?;
    let mut stmt = tx
        .prepare(
            "INSERT INTO tasks (
                id, title, notes, scheduled_date, status, sort_order,
                created_at, updated_at, completed_at, source_task_id, rollover_count,
                reminder_at, remind_before_minutes, recurrence_rule_id, icon, priority,
                project_id, estimated_minutes, actual_minutes, board_stage, subtasks_json,
                source_routine_id
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22)",
        )
        .map_err(|e| e.to_string())?;

    for t in items {
        let subtasks_json = t
            .subtasks
            .as_ref()
            .map(serde_json::to_string)
            .transpose()
            .map_err(|e| e.to_string())?;
        let status = if t.status == "completed" {
            "completed"
        } else {
            "open"
        };
        let stage = t.board_stage.clone().unwrap_or_else(|| {
            if status == "completed" {
                "done".to_string()
            } else {
                "todo".to_string()
            }
        });
        stmt.execute(params![
            t.id,
            t.title,
            t.notes,
            t.scheduled_date,
            status,
            t.sort_order,
            t.created_at,
            t.updated_at,
            t.completed_at,
            t.source_task_id,
            t.rollover_count,
            t.reminder_at,
            t.remind_before_minutes.unwrap_or(0),
            t.recurrence_rule_id,
            t.icon,
            t.priority,
            t.project_id,
            t.estimated_minutes,
            t.actual_minutes.unwrap_or(0),
            stage,
            subtasks_json,
            t.source_routine_id
        ])
        .map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn replace_events(tx: &rusqlite::Transaction<'_>, items: &[TaskEventRecord]) -> Result<(), String> {
    tx.execute("DELETE FROM task_events", [])
        .map_err(|e| e.to_string())?;
    let mut stmt = tx
        .prepare(
            "INSERT INTO task_events (id, task_id, event_type, from_date, to_date, created_at, metadata)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        )
        .map_err(|e| e.to_string())?;
    for ev in items {
        stmt.execute(params![
            ev.id,
            ev.task_id,
            ev.event_type,
            ev.from_date,
            ev.to_date,
            ev.created_at,
            ev.metadata
        ])
        .map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn replace_recurrence_rules(
    tx: &rusqlite::Transaction<'_>,
    items: &[RecurrenceRuleRecord],
) -> Result<(), String> {
    tx.execute("DELETE FROM recurrence_rules", [])
        .map_err(|e| e.to_string())?;
    let mut stmt = tx
        .prepare(
            "INSERT INTO recurrence_rules (
                id, title, frequency, interval, weekdays_json, month_day,
                start_date, end_date, is_active, reminder_at,
                remind_before_minutes, project_id, priority, icon, estimated_minutes,
                created_at
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16)",
        )
        .map_err(|e| e.to_string())?;
    for r in items {
        let weekdays_json = serde_json::to_string(&r.weekdays).map_err(|e| e.to_string())?;
        stmt.execute(params![
            r.id,
            r.title,
            r.frequency,
            r.interval.max(1),
            weekdays_json,
            r.month_day,
            r.start_date,
            r.end_date,
            if r.is_active { 1 } else { 0 },
            r.reminder_at,
            r.remind_before_minutes,
            r.project_id,
            r.priority,
            r.icon,
            r.estimated_minutes,
            r.created_at
        ])
        .map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn replace_projects(tx: &rusqlite::Transaction<'_>, items: &[ProjectRecord]) -> Result<(), String> {
    tx.execute("DELETE FROM projects", [])
        .map_err(|e| e.to_string())?;
    let mut stmt = tx
        .prepare(
            "INSERT INTO projects (id, name, color, icon, area, description, created_at, archived, client_id, milestones_json)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
        )
        .map_err(|e| e.to_string())?;
    for p in items {
        let milestones_json = p
            .milestones
            .as_ref()
            .map(serde_json::to_string)
            .transpose()
            .map_err(|e| e.to_string())?;
        stmt.execute(params![
            p.id,
            p.name,
            p.color,
            p.icon,
            p.area,
            p.description,
            p.created_at,
            if p.archived.unwrap_or(false) { 1 } else { 0 },
            p.client_id,
            milestones_json
        ])
        .map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn replace_clients(tx: &rusqlite::Transaction<'_>, items: &[ClientRecord]) -> Result<(), String> {
    tx.execute("DELETE FROM payment_installments", [])
        .map_err(|e| e.to_string())?;
    tx.execute("DELETE FROM client_billing_records", [])
        .map_err(|e| e.to_string())?;
    tx.execute("DELETE FROM clients", [])
        .map_err(|e| e.to_string())?;

    let mut client_stmt = tx
        .prepare(
            "INSERT INTO clients (
                id, name, contact_person, email, phone, monthly_retainer,
                is_variable_fee, fee_tracking_started_at, currency, billing_start_day,
                billing_end_day, status, notes, created_at, hourly_rate, billing_model, color
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17)",
        )
        .map_err(|e| e.to_string())?;

    let mut rec_stmt = tx
        .prepare(
            "INSERT INTO client_billing_records (
                client_id, period_key, month, year, target_amount,
                is_collection_incomplete, remaining_amount, is_invoiced,
                invoice_number, status, custom_notes
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
        )
        .map_err(|e| e.to_string())?;

    let mut inst_stmt = tx
        .prepare(
            "INSERT INTO payment_installments (
                id, client_id, period_key, amount, paid_date, note, method, sort_index
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
        )
        .map_err(|e| e.to_string())?;

    for c in items {
        client_stmt
            .execute(params![
                c.id,
                c.name,
                c.contact_person,
                c.email,
                c.phone,
                c.monthly_retainer,
                if c.is_variable_fee.unwrap_or(false) {
                    1
                } else {
                    0
                },
                c.fee_tracking_started_at,
                c.currency,
                c.billing_start_day,
                c.billing_end_day,
                c.status,
                c.notes,
                c.created_at,
                c.hourly_rate,
                c.billing_model,
                c.color
            ])
            .map_err(|e| e.to_string())?;

        for (period_key, rec) in &c.records {
            rec_stmt
                .execute(params![
                    c.id,
                    period_key,
                    rec.month,
                    rec.year,
                    rec.target_amount,
                    if rec.is_collection_incomplete.unwrap_or(false) {
                        1
                    } else {
                        0
                    },
                    rec.remaining_amount,
                    if rec.is_invoiced.unwrap_or(false) { 1 } else { 0 },
                    rec.invoice_number,
                    rec.status,
                    rec.custom_notes
                ])
                .map_err(|e| e.to_string())?;

            for (idx, inst) in rec.installments.iter().enumerate() {
                inst_stmt
                    .execute(params![
                        inst.id,
                        c.id,
                        period_key,
                        inst.amount,
                        inst.paid_date,
                        inst.note,
                        inst.method,
                        idx as i64
                    ])
                    .map_err(|e| e.to_string())?;
            }
        }
    }
    Ok(())
}

fn replace_expenses(tx: &rusqlite::Transaction<'_>, items: &[ExpenseRecord]) -> Result<(), String> {
    tx.execute("DELETE FROM expenses", [])
        .map_err(|e| e.to_string())?;
    let mut stmt = tx
        .prepare(
            "INSERT INTO expenses (
                id, title, vendor, amount, currency, category, spent_at, note,
                created_at, is_recurring, recurrence_cycle, next_renewal_date,
                vat_rate, client_id, project_id
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15)",
        )
        .map_err(|e| e.to_string())?;
    for e in items {
        stmt.execute(params![
            e.id,
            e.title,
            e.vendor,
            e.amount,
            e.currency,
            e.category,
            e.spent_at,
            e.note,
            e.created_at,
            if e.is_recurring.unwrap_or(false) { 1 } else { 0 },
            e.recurrence_cycle,
            e.next_renewal_date,
            e.vat_rate,
            e.client_id,
            e.project_id
        ])
        .map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn replace_incomes(
    tx: &rusqlite::Transaction<'_>,
    items: &[OneTimeIncomeRecord],
) -> Result<(), String> {
    tx.execute("DELETE FROM one_time_incomes", [])
        .map_err(|e| e.to_string())?;
    let mut stmt = tx
        .prepare(
            "INSERT INTO one_time_incomes (id, title, source, amount, currency, category, received_at, note, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
        )
        .map_err(|e| e.to_string())?;
    for inc in items {
        stmt.execute(params![
            inc.id,
            inc.title,
            inc.source,
            inc.amount,
            inc.currency,
            inc.category,
            inc.received_at,
            inc.note,
            inc.created_at
        ])
        .map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn replace_notes(tx: &rusqlite::Transaction<'_>, items: &[NoteRecord]) -> Result<(), String> {
    tx.execute("DELETE FROM notes", []).map_err(|e| e.to_string())?;
    let mut stmt = tx
        .prepare(
            "INSERT INTO notes (id, title, content, date_str, updated_at, tags_json, pinned, project_id, client_id, is_template)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
        )
        .map_err(|e| e.to_string())?;
    for n in items {
        let tags_json = n
            .tags
            .as_ref()
            .map(serde_json::to_string)
            .transpose()
            .map_err(|e| e.to_string())?;
        stmt.execute(params![
            n.id,
            n.title,
            n.content,
            n.date_str,
            n.updated_at,
            tags_json,
            if n.pinned.unwrap_or(false) { 1 } else { 0 },
            n.project_id,
            n.client_id,
            if n.is_template.unwrap_or(false) { 1 } else { 0 }
        ])
        .map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn replace_habits(tx: &rusqlite::Transaction<'_>, items: &[HabitRecord]) -> Result<(), String> {
    tx.execute("DELETE FROM habits", [])
        .map_err(|e| e.to_string())?;
    let mut stmt = tx
        .prepare(
            "INSERT INTO habits (id, title, icon, category, completed_dates_json, created_date)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        )
        .map_err(|e| e.to_string())?;
    for h in items {
        let dates_json = serde_json::to_string(&h.completed_dates).map_err(|e| e.to_string())?;
        stmt.execute(params![
            h.id,
            h.title,
            h.icon,
            h.category,
            dates_json,
            h.created_date
        ])
        .map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn replace_routines(
    tx: &rusqlite::Transaction<'_>,
    items: &[DayRoutineRecord],
) -> Result<(), String> {
    tx.execute("DELETE FROM weekly_routines", [])
        .map_err(|e| e.to_string())?;
    let mut stmt = tx
        .prepare(
            "INSERT INTO weekly_routines (day_number, day_name, tasks_json)
             VALUES (?1, ?2, ?3)",
        )
        .map_err(|e| e.to_string())?;
    for r in items {
        let tasks_json = serde_json::to_string(&r.tasks).map_err(|e| e.to_string())?;
        stmt.execute(params![r.day_number, r.day_name, tasks_json])
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn replace_focus_sessions(
    tx: &rusqlite::Transaction<'_>,
    items: &[FocusSessionRecord],
) -> Result<(), String> {
    tx.execute("DELETE FROM focus_sessions", [])
        .map_err(|e| e.to_string())?;
    let mut stmt = tx
        .prepare(
            "INSERT INTO focus_sessions (
                id, task_id, project_id, client_id, mode, duration_minutes,
                started_at, completed_at, billable, billed_month
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
        )
        .map_err(|e| e.to_string())?;
    for s in items {
        stmt.execute(params![
            s.id,
            s.task_id,
            s.project_id,
            s.client_id,
            s.mode,
            s.duration_minutes,
            s.started_at,
            s.completed_at,
            if s.billable { 1 } else { 0 },
            s.billed_month
        ])
        .map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn replace_special_days(
    tx: &rusqlite::Transaction<'_>,
    items: &[SpecialDayRecord],
) -> Result<(), String> {
    tx.execute("DELETE FROM special_days", [])
        .map_err(|e| e.to_string())?;
    let mut stmt = tx
        .prepare(
            "INSERT INTO special_days (
                id, title, date, recurring_yearly, category,
                person_or_tag, notes, color, created_at
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
        )
        .map_err(|e| e.to_string())?;
    for s in items {
        stmt.execute(params![
            s.id,
            s.title,
            s.date,
            if s.recurring_yearly { 1 } else { 0 },
            s.category,
            s.person_or_tag,
            s.notes,
            s.color,
            s.created_at
        ])
        .map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn upsert_setting(tx: &rusqlite::Transaction<'_>, key: &str, value: &str) -> Result<(), String> {
    let now = Local::now().to_rfc3339();
    tx.execute(
        "INSERT INTO app_settings (key, value, updated_at) VALUES (?1, ?2, ?3)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
        params![key, value, now],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

pub fn save_collection(
    conn: &mut Connection,
    collection: &str,
    payload_json: &str,
) -> Result<(), String> {
    let tx = conn.transaction().map_err(|e| e.to_string())?;

    match collection {
        "tasks" | "dali_tasks" => {
            let items: Vec<TaskRecord> =
                serde_json::from_str(payload_json).map_err(|e| e.to_string())?;
            replace_tasks(&tx, &items)?;
        }
        "events" | "dali_task_events" => {
            let items: Vec<TaskEventRecord> =
                serde_json::from_str(payload_json).map_err(|e| e.to_string())?;
            replace_events(&tx, &items)?;
        }
        "recurrence_rules" | "dali_recurrence_rules" => {
            let items: Vec<RecurrenceRuleRecord> =
                serde_json::from_str(payload_json).map_err(|e| e.to_string())?;
            replace_recurrence_rules(&tx, &items)?;
        }
        "projects" | "dali_projects" => {
            let items: Vec<ProjectRecord> =
                serde_json::from_str(payload_json).map_err(|e| e.to_string())?;
            replace_projects(&tx, &items)?;
        }
        "clients" | "dali_clients" => {
            let items: Vec<ClientRecord> =
                serde_json::from_str(payload_json).map_err(|e| e.to_string())?;
            replace_clients(&tx, &items)?;
        }
        "expenses" | "dali_expenses" => {
            let items: Vec<ExpenseRecord> =
                serde_json::from_str(payload_json).map_err(|e| e.to_string())?;
            replace_expenses(&tx, &items)?;
        }
        "incomes" | "dali_one_time_incomes" => {
            let items: Vec<OneTimeIncomeRecord> =
                serde_json::from_str(payload_json).map_err(|e| e.to_string())?;
            replace_incomes(&tx, &items)?;
        }
        "notes" | "dali_notes_collection" => {
            let items: Vec<NoteRecord> =
                serde_json::from_str(payload_json).map_err(|e| e.to_string())?;
            replace_notes(&tx, &items)?;
        }
        "habits" | "dali_habits" => {
            let items: Vec<HabitRecord> =
                serde_json::from_str(payload_json).map_err(|e| e.to_string())?;
            replace_habits(&tx, &items)?;
        }
        "routines" | "dali_weekly_routines" => {
            let items: Vec<DayRoutineRecord> =
                serde_json::from_str(payload_json).map_err(|e| e.to_string())?;
            replace_routines(&tx, &items)?;
        }
        "focus_sessions" | "dali_focus_session_records" => {
            let items: Vec<FocusSessionRecord> =
                serde_json::from_str(payload_json).map_err(|e| e.to_string())?;
            replace_focus_sessions(&tx, &items)?;
        }
        "special_days" | "dali_special_days" => {
            let items: Vec<SpecialDayRecord> =
                serde_json::from_str(payload_json).map_err(|e| e.to_string())?;
            replace_special_days(&tx, &items)?;
        }
        "institution_contents" | "dali_institution_contents" => {
            let items: Vec<Value> = serde_json::from_str(payload_json).map_err(|e| e.to_string())?;
            upsert_setting(&tx, "institution_contents", &serde_json::to_string(&items).map_err(|e| e.to_string())?)?;
        }
        "monthly_routines" | "dali_monthly_routines" => {
            let items: Vec<Value> = serde_json::from_str(payload_json).map_err(|e| e.to_string())?;
            upsert_setting(&tx, "monthly_routines", &serde_json::to_string(&items).map_err(|e| e.to_string())?)?;
        }
        "receivables" | "dali_receivables" => {
            let items: Vec<Value> = serde_json::from_str(payload_json).map_err(|e| e.to_string())?;
            upsert_setting(&tx, "receivables", &serde_json::to_string(&items).map_err(|e| e.to_string())?)?;
        }
        "workspace_packs" | "dali_workspace_packs" => {
            let items: Vec<Value> = serde_json::from_str(payload_json).map_err(|e| e.to_string())?;
            upsert_setting(&tx, "workspace_packs", &serde_json::to_string(&items).map_err(|e| e.to_string())?)?;
        }
        "settings" | "dali_settings" => {
            let _: Value = serde_json::from_str(payload_json).map_err(|e| e.to_string())?;
            upsert_setting(&tx, "app_settings", payload_json)?;
        }
        other => {
            return Err(format!("Bilinmeyen koleksiyon: {}", other));
        }
    }

    tx.commit().map_err(|e| e.to_string())?;
    Ok(())
}

pub fn migrate_legacy_json(
    conn: &mut Connection,
    payload: &MigrationPayload,
) -> Result<bool, String> {
    let tx = conn.transaction().map_err(|e| e.to_string())?;

    let already_migrated: Option<String> = tx
        .query_row(
            "SELECT value FROM app_settings WHERE key = 'sqlite_migrated'",
            [],
            |row| row.get(0),
        )
        .ok();

    if already_migrated.as_deref() == Some("true") {
        return Ok(false);
    }

    if let Some(tasks) = &payload.tasks {
        replace_tasks(&tx, tasks)?;
    }
    if let Some(events) = &payload.events {
        replace_events(&tx, events)?;
    }
    if let Some(rules) = &payload.recurrence_rules {
        replace_recurrence_rules(&tx, rules)?;
    }
    if let Some(projects) = &payload.projects {
        replace_projects(&tx, projects)?;
    }
    if let Some(clients) = &payload.clients {
        replace_clients(&tx, clients)?;
    }
    if let Some(expenses) = &payload.expenses {
        replace_expenses(&tx, expenses)?;
    }
    if let Some(incomes) = &payload.incomes {
        replace_incomes(&tx, incomes)?;
    }
    if let Some(notes) = &payload.notes {
        replace_notes(&tx, notes)?;
    }
    if let Some(habits) = &payload.habits {
        replace_habits(&tx, habits)?;
    }
    if let Some(routines) = &payload.routines {
        replace_routines(&tx, routines)?;
    }
    if let Some(sessions) = &payload.focus_sessions {
        replace_focus_sessions(&tx, sessions)?;
    }
    if let Some(special_days) = &payload.special_days {
        replace_special_days(&tx, special_days)?;
    }
    if let Some(institution_contents) = &payload.institution_contents {
        upsert_setting(&tx, "institution_contents", &serde_json::to_string(institution_contents).map_err(|e| e.to_string())?)?;
    }
    if let Some(monthly_routines) = &payload.monthly_routines {
        upsert_setting(&tx, "monthly_routines", &serde_json::to_string(monthly_routines).map_err(|e| e.to_string())?)?;
    }
    if let Some(receivables) = &payload.receivables {
        upsert_setting(&tx, "receivables", &serde_json::to_string(receivables).map_err(|e| e.to_string())?)?;
    }
    if let Some(workspace_packs) = &payload.workspace_packs {
        upsert_setting(&tx, "workspace_packs", &serde_json::to_string(workspace_packs).map_err(|e| e.to_string())?)?;
    }
    if let Some(settings) = &payload.settings {
        let serialized = serde_json::to_string(settings).map_err(|e| e.to_string())?;
        upsert_setting(&tx, "app_settings", &serialized)?;
    }

    upsert_setting(&tx, "sqlite_migrated", "true")?;
    tx.commit().map_err(|e| e.to_string())?;
    Ok(true)
}

pub fn get_full_state(conn: &Connection) -> Result<DbFullState, String> {
    let sqlite_migrated: bool = conn
        .query_row(
            "SELECT value FROM app_settings WHERE key = 'sqlite_migrated'",
            [],
            |row| row.get::<_, String>(0),
        )
        .map(|v| v == "true")
        .unwrap_or(false);

    let settings: Option<Value> = conn
        .query_row(
            "SELECT value FROM app_settings WHERE key = 'app_settings'",
            [],
            |row| row.get::<_, String>(0),
        )
        .ok()
        .and_then(|raw| serde_json::from_str(&raw).ok());
    let institution_contents: Vec<Value> = conn
        .query_row("SELECT value FROM app_settings WHERE key = 'institution_contents'", [], |row| row.get::<_, String>(0))
        .ok()
        .and_then(|raw| serde_json::from_str(&raw).ok())
        .unwrap_or_default();
    let monthly_routines: Vec<Value> = conn
        .query_row("SELECT value FROM app_settings WHERE key = 'monthly_routines'", [], |row| row.get::<_, String>(0))
        .ok()
        .and_then(|raw| serde_json::from_str(&raw).ok())
        .unwrap_or_default();
    let receivables: Vec<Value> = conn
        .query_row("SELECT value FROM app_settings WHERE key = 'receivables'", [], |row| row.get::<_, String>(0))
        .ok()
        .and_then(|raw| serde_json::from_str(&raw).ok())
        .unwrap_or_default();
    let workspace_packs: Vec<Value> = conn
        .query_row("SELECT value FROM app_settings WHERE key = 'workspace_packs'", [], |row| row.get::<_, String>(0))
        .ok()
        .and_then(|raw| serde_json::from_str(&raw).ok())
        .unwrap_or_default();

    let mut stmt = conn
        .prepare(
            "SELECT id, title, notes, scheduled_date, status, sort_order,
                    created_at, updated_at, completed_at, source_task_id, rollover_count,
                    reminder_at, remind_before_minutes, recurrence_rule_id, icon, priority,
                    project_id, estimated_minutes, actual_minutes, board_stage, subtasks_json,
                    source_routine_id
             FROM tasks
             ORDER BY CASE WHEN scheduled_date IS NULL OR scheduled_date = '' THEN 1 ELSE 0 END, scheduled_date ASC, sort_order ASC, created_at ASC",
        )
        .map_err(|e| e.to_string())?;

    let tasks = stmt
        .query_map([], |row| {
            let subtasks_raw: Option<String> = row.get(20)?;
            let subtasks = subtasks_raw.and_then(|s| serde_json::from_str(&s).ok());
            Ok(TaskRecord {
                id: row.get(0)?,
                title: row.get(1)?,
                notes: row.get(2)?,
                scheduled_date: row.get(3)?,
                status: row.get(4)?,
                sort_order: row.get(5)?,
                created_at: row.get(6)?,
                updated_at: row.get(7)?,
                completed_at: row.get(8)?,
                source_task_id: row.get(9)?,
                rollover_count: row.get(10)?,
                reminder_at: row.get(11)?,
                remind_before_minutes: row.get(12)?,
                recurrence_rule_id: row.get(13)?,
                icon: row.get(14)?,
                priority: row.get(15)?,
                project_id: row.get(16)?,
                estimated_minutes: row.get(17)?,
                actual_minutes: row.get(18)?,
                board_stage: row.get(19)?,
                subtasks,
                source_routine_id: row.get(21)?,
            })
        })
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;

    let mut stmt = conn
        .prepare(
            "SELECT id, task_id, event_type, from_date, to_date, created_at, metadata
             FROM task_events ORDER BY created_at ASC",
        )
        .map_err(|e| e.to_string())?;
    let events = stmt
        .query_map([], |row| {
            Ok(TaskEventRecord {
                id: row.get(0)?,
                task_id: row.get(1)?,
                event_type: row.get(2)?,
                from_date: row.get(3)?,
                to_date: row.get(4)?,
                created_at: row.get(5)?,
                metadata: row.get(6)?,
            })
        })
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;

    let mut stmt = conn
        .prepare(
            "SELECT id, title, frequency, interval, weekdays_json, month_day,
                    start_date, end_date, is_active, reminder_at,
                    remind_before_minutes, project_id, priority, icon, estimated_minutes,
                    created_at
             FROM recurrence_rules ORDER BY created_at ASC",
        )
        .map_err(|e| e.to_string())?;
    let recurrence_rules = stmt
        .query_map([], |row| {
            let wd_raw: Option<String> = row.get(4)?;
            let weekdays = wd_raw
                .and_then(|s| serde_json::from_str(&s).ok())
                .unwrap_or_default();
            let active_int: i64 = row.get(8)?;
            Ok(RecurrenceRuleRecord {
                id: row.get(0)?,
                title: row.get(1)?,
                frequency: row.get(2)?,
                interval: row.get(3)?,
                weekdays,
                month_day: row.get(5)?,
                start_date: row.get(6)?,
                end_date: row.get(7)?,
                is_active: active_int != 0,
                reminder_at: row.get(9)?,
                remind_before_minutes: row.get(10)?,
                project_id: row.get(11)?,
                priority: row.get(12)?,
                icon: row.get(13)?,
                estimated_minutes: row.get(14)?,
                created_at: row.get(15)?,
            })
        })
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;

    let mut stmt = conn
        .prepare(
            "SELECT id, name, color, icon, area, description, created_at, archived, client_id, milestones_json
             FROM projects ORDER BY created_at ASC",
        )
        .map_err(|e| e.to_string())?;
    let projects = stmt
        .query_map([], |row| {
            let archived_int: i64 = row.get(7)?;
            let ms_raw: Option<String> = row.get(9)?;
            let milestones = ms_raw.and_then(|s| serde_json::from_str(&s).ok());
            Ok(ProjectRecord {
                id: row.get(0)?,
                name: row.get(1)?,
                color: row.get(2)?,
                icon: row.get(3)?,
                area: row.get(4)?,
                description: row.get(5)?,
                created_at: row.get(6)?,
                archived: Some(archived_int != 0),
                client_id: row.get(8)?,
                milestones,
            })
        })
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;

    let mut inst_map: HashMap<(String, String), Vec<InstallmentRecord>> = HashMap::new();
    {
        let mut inst_stmt = conn
            .prepare(
                "SELECT id, client_id, period_key, amount, paid_date, note, method
                 FROM payment_installments ORDER BY sort_index ASC",
            )
            .map_err(|e| e.to_string())?;
        let mut rows = inst_stmt.query([]).map_err(|e| e.to_string())?;
        while let Some(row) = rows.next().map_err(|e| e.to_string())? {
            let client_id: String = row.get(1).map_err(|e| e.to_string())?;
            let period_key: String = row.get(2).map_err(|e| e.to_string())?;
            let inst = InstallmentRecord {
                id: row.get(0).map_err(|e| e.to_string())?,
                amount: row.get(3).map_err(|e| e.to_string())?,
                paid_date: row.get(4).map_err(|e| e.to_string())?,
                note: row.get(5).map_err(|e| e.to_string())?,
                method: row.get(6).map_err(|e| e.to_string())?,
            };
            inst_map
                .entry((client_id, period_key))
                .or_default()
                .push(inst);
        }
    }

    let mut rec_map: HashMap<String, HashMap<String, BillingRecord>> = HashMap::new();
    {
        let mut rec_stmt = conn
            .prepare(
                "SELECT client_id, period_key, month, year, target_amount,
                        is_collection_incomplete, remaining_amount, is_invoiced,
                        invoice_number, status, custom_notes
                 FROM client_billing_records",
            )
            .map_err(|e| e.to_string())?;
        let mut rows = rec_stmt.query([]).map_err(|e| e.to_string())?;
        while let Some(row) = rows.next().map_err(|e| e.to_string())? {
            let client_id: String = row.get(0).map_err(|e| e.to_string())?;
            let period_key: String = row.get(1).map_err(|e| e.to_string())?;
            let incomplete_int: i64 = row.get(5).map_err(|e| e.to_string())?;
            let invoiced_int: i64 = row.get(7).map_err(|e| e.to_string())?;
            let installments = inst_map
                .remove(&(client_id.clone(), period_key.clone()))
                .unwrap_or_default();
            let rec = BillingRecord {
                month: row.get(2).map_err(|e| e.to_string())?,
                year: row.get(3).map_err(|e| e.to_string())?,
                target_amount: row.get(4).map_err(|e| e.to_string())?,
                is_collection_incomplete: Some(incomplete_int != 0),
                remaining_amount: row.get(6).map_err(|e| e.to_string())?,
                installments,
                is_invoiced: Some(invoiced_int != 0),
                invoice_number: row.get(8).map_err(|e| e.to_string())?,
                status: row.get(9).map_err(|e| e.to_string())?,
                custom_notes: row.get(10).map_err(|e| e.to_string())?,
            };
            rec_map.entry(client_id).or_default().insert(period_key, rec);
        }
    }

    let mut client_stmt = conn
        .prepare(
            "SELECT id, name, contact_person, email, phone, monthly_retainer,
                    is_variable_fee, fee_tracking_started_at, currency, billing_start_day,
                    billing_end_day, status, notes, created_at, hourly_rate, billing_model, color
             FROM clients ORDER BY created_at ASC",
        )
        .map_err(|e| e.to_string())?;
    let clients = client_stmt
        .query_map([], |row| {
            let id: String = row.get(0)?;
            let var_int: i64 = row.get(6)?;
            let records = rec_map.remove(&id).unwrap_or_default();
            Ok(ClientRecord {
                id,
                name: row.get(1)?,
                contact_person: row.get(2)?,
                email: row.get(3)?,
                phone: row.get(4)?,
                monthly_retainer: row.get(5)?,
                is_variable_fee: Some(var_int != 0),
                fee_tracking_started_at: row.get(7)?,
                currency: row.get(8)?,
                billing_start_day: row.get(9)?,
                billing_end_day: row.get(10)?,
                status: row.get(11)?,
                notes: row.get(12)?,
                created_at: row.get(13)?,
                hourly_rate: row.get(14)?,
                billing_model: row.get(15)?,
                color: row.get(16)?,
                records,
            })
        })
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;

    let mut exp_stmt = conn
        .prepare(
            "SELECT id, title, vendor, amount, currency, category, spent_at, note,
                    created_at, is_recurring, recurrence_cycle, next_renewal_date,
                    vat_rate, client_id, project_id
             FROM expenses ORDER BY spent_at DESC",
        )
        .map_err(|e| e.to_string())?;
    let expenses = exp_stmt
        .query_map([], |row| {
            let rec_int: i64 = row.get(9)?;
            Ok(ExpenseRecord {
                id: row.get(0)?,
                title: row.get(1)?,
                vendor: row.get(2)?,
                amount: row.get(3)?,
                currency: row.get(4)?,
                category: row.get(5)?,
                spent_at: row.get(6)?,
                note: row.get(7)?,
                created_at: row.get(8)?,
                is_recurring: Some(rec_int != 0),
                recurrence_cycle: row.get(10)?,
                next_renewal_date: row.get(11)?,
                vat_rate: row.get(12)?,
                client_id: row.get(13)?,
                project_id: row.get(14)?,
            })
        })
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;

    let mut inc_stmt = conn
        .prepare(
            "SELECT id, title, source, amount, currency, category, received_at, note, created_at
             FROM one_time_incomes ORDER BY received_at DESC",
        )
        .map_err(|e| e.to_string())?;
    let incomes = inc_stmt
        .query_map([], |row| {
            Ok(OneTimeIncomeRecord {
                id: row.get(0)?,
                title: row.get(1)?,
                source: row.get(2)?,
                amount: row.get(3)?,
                currency: row.get(4)?,
                category: row.get(5)?,
                received_at: row.get(6)?,
                note: row.get(7)?,
                created_at: row.get(8)?,
            })
        })
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;

    let mut note_stmt = conn
        .prepare(
            "SELECT id, title, content, date_str, updated_at, tags_json, pinned, project_id, client_id, is_template
             FROM notes ORDER BY updated_at DESC",
        )
        .map_err(|e| e.to_string())?;
    let notes = note_stmt
        .query_map([], |row| {
            let tags_raw: Option<String> = row.get(5)?;
            let tags = tags_raw.and_then(|s| serde_json::from_str(&s).ok());
            let pinned_int: i64 = row.get(6)?;
            let tpl_int: i64 = row.get(9)?;
            Ok(NoteRecord {
                id: row.get(0)?,
                title: row.get(1)?,
                content: row.get(2)?,
                date_str: row.get(3)?,
                updated_at: row.get(4)?,
                tags,
                pinned: Some(pinned_int != 0),
                project_id: row.get(7)?,
                client_id: row.get(8)?,
                is_template: Some(tpl_int != 0),
            })
        })
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;

    let mut habit_stmt = conn
        .prepare(
            "SELECT id, title, icon, category, completed_dates_json, created_date
             FROM habits ORDER BY created_date ASC",
        )
        .map_err(|e| e.to_string())?;
    let habits = habit_stmt
        .query_map([], |row| {
            let dates_raw: String = row.get(4)?;
            let completed_dates = serde_json::from_str(&dates_raw).unwrap_or_default();
            Ok(HabitRecord {
                id: row.get(0)?,
                title: row.get(1)?,
                icon: row.get(2)?,
                category: row.get(3)?,
                completed_dates,
                created_date: row.get(5)?,
            })
        })
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;

    let mut routine_stmt = conn
        .prepare("SELECT day_number, day_name, tasks_json FROM weekly_routines ORDER BY day_number ASC")
        .map_err(|e| e.to_string())?;
    let routines = routine_stmt
        .query_map([], |row| {
            let tasks_raw: String = row.get(2)?;
            let tasks = serde_json::from_str(&tasks_raw).unwrap_or_default();
            Ok(DayRoutineRecord {
                day_number: row.get(0)?,
                day_name: row.get(1)?,
                tasks,
            })
        })
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;

    let mut focus_stmt = conn
        .prepare(
            "SELECT id, task_id, project_id, client_id, mode, duration_minutes,
                    started_at, completed_at, billable, billed_month
             FROM focus_sessions ORDER BY completed_at DESC",
        )
        .map_err(|e| e.to_string())?;
    let focus_sessions = focus_stmt
        .query_map([], |row| {
            let billable_int: i64 = row.get(8)?;
            Ok(FocusSessionRecord {
                id: row.get(0)?,
                task_id: row.get(1)?,
                project_id: row.get(2)?,
                client_id: row.get(3)?,
                mode: row.get(4)?,
                duration_minutes: row.get(5)?,
                started_at: row.get(6)?,
                completed_at: row.get(7)?,
                billable: billable_int != 0,
                billed_month: row.get(9)?,
            })
        })
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;

    let mut sd_stmt = conn
        .prepare(
            "SELECT id, title, date, recurring_yearly, category,
                    person_or_tag, notes, color, created_at
             FROM special_days ORDER BY date ASC",
        )
        .map_err(|e| e.to_string())?;
    let special_days = sd_stmt
        .query_map([], |row| {
            let rec_int: i64 = row.get(3)?;
            Ok(SpecialDayRecord {
                id: row.get(0)?,
                title: row.get(1)?,
                date: row.get(2)?,
                recurring_yearly: rec_int != 0,
                category: row.get(4)?,
                person_or_tag: row.get(5)?,
                notes: row.get(6)?,
                color: row.get(7)?,
                created_at: row.get(8)?,
            })
        })
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;

    Ok(DbFullState {
        sqlite_migrated,
        tasks,
        events,
        recurrence_rules,
        projects,
        clients,
        expenses,
        incomes,
        notes,
        habits,
        routines,
        focus_sessions,
        special_days,
        institution_contents,
        monthly_routines,
        receivables,
        workspace_packs,
        settings,
    })
}

pub fn mutate_task(conn: &mut Connection, mutation: TaskMutation) -> Result<TaskRecord, String> {
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    let (task_id, now_iso, target_status) = match mutation {
        TaskMutation::Toggle { task_id, now_iso } => {
            let current: String = tx
                .query_row("SELECT status FROM tasks WHERE id = ?1", [&task_id], |r| r.get(0))
                .map_err(|e| e.to_string())?;
            let next = if current == "completed" {
                "open".to_string()
            } else {
                "completed".to_string()
            };
            (task_id, now_iso, next)
        }
        TaskMutation::Complete { task_id, now_iso } => {
            (task_id, now_iso, "completed".to_string())
        }
        TaskMutation::Reopen { task_id, now_iso } => (task_id, now_iso, "open".to_string()),
    };

    let completed_at: Option<String> = if target_status == "completed" {
        Some(now_iso.clone())
    } else {
        None
    };
    let board_stage = if target_status == "completed" {
        "done"
    } else {
        "todo"
    };

    let updated = tx
        .execute(
            "UPDATE tasks SET status = ?1, completed_at = ?2, updated_at = ?3, board_stage = ?4 WHERE id = ?5",
            params![target_status, completed_at, now_iso, board_stage, task_id],
        )
        .map_err(|e| e.to_string())?;

    if updated == 0 {
        return Err(format!("Görev bulunamadı: {}", task_id));
    }

    let event_type = if target_status == "completed" {
        "completed"
    } else {
        "reopened"
    };
    let event_id = format!("evt-{}-{}", task_id, Local::now().timestamp_millis());
    tx.execute(
        "INSERT INTO task_events (id, task_id, event_type, from_date, to_date, created_at, metadata)
         VALUES (?1, ?2, ?3, NULL, NULL, ?4, ?5)",
        params![event_id, task_id, event_type, now_iso, "sqlite_mutate_task"],
    )
    .map_err(|e| e.to_string())?;

    tx.commit().map_err(|e| e.to_string())?;

    let state = get_full_state(conn)?;
    state
        .tasks
        .into_iter()
        .find(|t| t.id == task_id)
        .ok_or_else(|| "Güncellenen görev okunamadı".to_string())
}

pub fn create_snapshot(
    conn: &Connection,
    snapshots_dir: &Path,
    force: bool,
) -> Result<Option<SnapshotInfo>, String> {
    fs::create_dir_all(snapshots_dir).map_err(|e| e.to_string())?;
    let today = Local::now().format("%Y-%m-%d").to_string();

    if !force {
        if let Ok(entries) = fs::read_dir(snapshots_dir) {
            for entry in entries.flatten() {
                if let Some(name) = entry.file_name().to_str() {
                    if name.starts_with(&format!("dali-daily-{today}")) && name.ends_with(".db") {
                        return Ok(None);
                    }
                }
            }
        }
    }

    let filename = if force {
        format!("dali-manual-{}.db", Local::now().format("%Y-%m-%d_%H%M%S"))
    } else {
        format!("dali-daily-{}.db", today)
    };
    let target_path = snapshots_dir.join(&filename);
    if target_path.exists() {
        let _ = fs::remove_file(&target_path);
    }

    {
        let mut dst = Connection::open(&target_path).map_err(|e| e.to_string())?;
        let backup =
            rusqlite::backup::Backup::new(conn, &mut dst).map_err(|e| e.to_string())?;
        backup
            .run_to_completion(100, std::time::Duration::from_millis(10), None)
            .map_err(|e| e.to_string())?;
    }

    prune_old_snapshots(snapshots_dir, 7)?;

    let size_bytes = fs::metadata(&target_path).map(|m| m.len()).unwrap_or(0);
    Ok(Some(SnapshotInfo {
        filename,
        created_at: Local::now().to_rfc3339(),
        size_bytes,
    }))
}

fn prune_old_snapshots(snapshots_dir: &Path, keep_count: usize) -> Result<(), String> {
    let mut files: Vec<PathBuf> = fs::read_dir(snapshots_dir)
        .map_err(|e| e.to_string())?
        .filter_map(|e| e.ok().map(|entry| entry.path()))
        .filter(|p| {
            p.extension().and_then(|ext| ext.to_str()) == Some("db")
                && p.file_name()
                    .and_then(|n| n.to_str())
                    .map(|n| n.starts_with("dali-"))
                    .unwrap_or(false)
        })
        .collect();

    files.sort_by(|a, b| {
        let ma = fs::metadata(a).and_then(|m| m.modified()).ok();
        let mb = fs::metadata(b).and_then(|m| m.modified()).ok();
        mb.cmp(&ma).then_with(|| b.cmp(a))
    });

    for old in files.into_iter().skip(keep_count) {
        let _ = fs::remove_file(old);
    }
    Ok(())
}

pub fn list_snapshots(snapshots_dir: &Path) -> Result<Vec<SnapshotInfo>, String> {
    if !snapshots_dir.exists() {
        return Ok(Vec::new());
    }
    let mut items = Vec::new();
    for entry in fs::read_dir(snapshots_dir).map_err(|e| e.to_string())?.flatten() {
        let path = entry.path();
        if path.extension().and_then(|s| s.to_str()) != Some("db") {
            continue;
        }
        let filename = match path.file_name().and_then(|s| s.to_str()) {
            Some(name) => name.to_string(),
            None => continue,
        };
        let meta = entry.metadata().map_err(|e| e.to_string())?;
        let created_at = meta
            .modified()
            .ok()
            .map(|t| {
                let dt: chrono::DateTime<Local> = t.into();
                dt.to_rfc3339()
            })
            .unwrap_or_default();
        items.push(SnapshotInfo {
            filename,
            created_at,
            size_bytes: meta.len(),
        });
    }
    items.sort_by(|a, b| b.created_at.cmp(&a.created_at).then_with(|| b.filename.cmp(&a.filename)));
    Ok(items)
}

pub fn restore_snapshot(
    conn: &mut Connection,
    snapshots_dir: &Path,
    filename: &str,
) -> Result<DbFullState, String> {
    if filename.is_empty()
        || filename.contains("..")
        || filename.contains('/')
        || filename.contains('\\')
        || !filename.ends_with(".db")
    {
        return Err("Geçersiz snapshot dosya adı".to_string());
    }
    let src_path = snapshots_dir.join(filename);
    if !src_path.exists() {
        return Err("Snapshot dosyası bulunamadı".to_string());
    }

    let src_conn = Connection::open(&src_path).map_err(|e| e.to_string())?;
    let integrity: String = src_conn
        .pragma_query_value(None, "integrity_check", |r| r.get(0))
        .map_err(|e| e.to_string())?;
    if integrity != "ok" {
        return Err(format!("Snapshot dosyası bozuk: {}", integrity));
    }

    {
        let backup =
            rusqlite::backup::Backup::new(&src_conn, conn).map_err(|e| e.to_string())?;
        backup
            .run_to_completion(100, std::time::Duration::from_millis(10), None)
            .map_err(|e| e.to_string())?;
    }

    run_migrations(conn)?;
    get_full_state(conn)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn temp_dir_for_test(name: &str) -> PathBuf {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let dir = std::env::temp_dir().join(format!("dali-db-test-{}-{}", name, nanos));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn initializes_schema_and_is_idempotent() {
        let dir = temp_dir_for_test("schema");
        let db_path = dir.join("dali.db");
        let conn = init_connection(&db_path).expect("init_connection should succeed");

        let version: i32 = conn
            .pragma_query_value(None, "user_version", |r| r.get(0))
            .unwrap();
        assert_eq!(version, CURRENT_SCHEMA_VERSION);

        run_migrations(&conn).expect("idempotent migration should succeed");

        let count: i64 = conn
            .query_row(
                "SELECT count(*) FROM sqlite_master WHERE type='table' AND name IN ('tasks', 'clients', 'focus_sessions', 'app_settings')",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(count, 4);

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn migrates_legacy_ai_documents_without_losing_existing_rows() {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch("CREATE TABLE ai_documents (id TEXT PRIMARY KEY, source_type TEXT NOT NULL, source_id TEXT NOT NULL, title TEXT NOT NULL DEFAULT '', content TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL DEFAULT '', embedding_json TEXT, UNIQUE(source_type, source_id)); INSERT INTO ai_documents (id, source_type, source_id, title, content) VALUES ('legacy', 'notes', 'note-1', 'Eski not', 'İçerik korunmalı'); PRAGMA user_version=1;").unwrap();

        run_migrations(&conn).unwrap();

        let (source_ref, chunk_index, content): (String, i64, String) = conn.query_row(
            "SELECT source_ref, chunk_index, content FROM ai_documents WHERE id='legacy'", [],
            |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
        ).unwrap();
        assert_eq!(source_ref, "");
        assert_eq!(chunk_index, 0);
        assert_eq!(content, "İçerik korunmalı");
        let version: i32 = conn.pragma_query_value(None, "user_version", |row| row.get(0)).unwrap();
        assert_eq!(version, CURRENT_SCHEMA_VERSION);
    }

    #[test]
    fn migrates_legacy_json_once_and_round_trips_collections() {
        let dir = temp_dir_for_test("migrate");
        let mut conn = init_connection(&dir.join("dali.db")).unwrap();

        let payload = MigrationPayload {
            tasks: Some(vec![
                TaskRecord {
                    id: "t1".into(),
                    title: "Tasarım incelemesi".into(),
                    scheduled_date: Some("2026-11-28".into()),
                    status: "open".into(),
                    estimated_minutes: Some(45),
                    ..Default::default()
                },
                TaskRecord {
                    id: "t2".into(),
                    title: "Backlog görevi".into(),
                    scheduled_date: None,
                    status: "open".into(),
                    ..Default::default()
                },
            ]),
            clients: Some(vec![ClientRecord {
                id: "c1".into(),
                name: "Acme Studio".into(),
                monthly_retainer: 25000.0,
                currency: "TRY".into(),
                status: "active".into(),
                records: HashMap::from([(
                    "2026-11".into(),
                    BillingRecord {
                        month: 11,
                        year: 2026,
                        target_amount: 25000.0,
                        status: "partial".into(),
                        installments: vec![InstallmentRecord {
                            id: "inst-1".into(),
                            amount: 10000.0,
                            paid_date: "2026-11-10".into(),
                            note: Some("İlk taksit".into()),
                            method: Some("Havale".into()),
                        }],
                        ..Default::default()
                    },
                )]),
                ..Default::default()
            }]),
            settings: Some(serde_json::json!({ "theme": "midnight", "time_format": "24h" })),
            ..Default::default()
        };

        assert!(migrate_legacy_json(&mut conn, &payload).unwrap());
        assert!(!migrate_legacy_json(&mut conn, &MigrationPayload::default()).unwrap());

        let state = get_full_state(&conn).unwrap();
        assert!(state.sqlite_migrated);
        assert_eq!(state.tasks.len(), 2);
        let t1 = state.tasks.iter().find(|t| t.id == "t1").unwrap();
        let t2 = state.tasks.iter().find(|t| t.id == "t2").unwrap();
        assert_eq!(t1.estimated_minutes, Some(45));
        assert_eq!(t2.scheduled_date, None);
        assert_eq!(state.clients.len(), 1);
        assert_eq!(
            state.clients[0].records["2026-11"].installments[0].amount,
            10000.0
        );
        assert_eq!(state.settings.unwrap()["theme"], "midnight");

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn rolls_back_transaction_on_invalid_collection_json() {
        let dir = temp_dir_for_test("rollback");
        let mut conn = init_connection(&dir.join("dali.db")).unwrap();

        save_collection(
            &mut conn,
            "tasks",
            r#"[{"id":"keep-1","title":"Korunan","status":"open","created_at":"2026-11-28","updated_at":"2026-11-28"}]"#,
        )
        .unwrap();

        let err = save_collection(&mut conn, "tasks", "{invalid-json");
        assert!(err.is_err());

        let state = get_full_state(&conn).unwrap();
        assert_eq!(state.tasks.len(), 1);
        assert_eq!(state.tasks[0].id, "keep-1");

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn creates_prunes_and_restores_snapshots() {
        let dir = temp_dir_for_test("snapshots");
        let snaps = dir.join("snapshots");
        let mut conn = init_connection(&dir.join("dali.db")).unwrap();

        save_collection(
            &mut conn,
            "tasks",
            r#"[{"id":"snap-1","title":"İlk durum","status":"open","created_at":"2026-11-28","updated_at":"2026-11-28"}]"#,
        )
        .unwrap();

        let snap = create_snapshot(&conn, &snaps, true)
            .unwrap()
            .expect("forced snapshot should be created");

        save_collection(&mut conn, "tasks", "[]").unwrap();
        assert_eq!(get_full_state(&conn).unwrap().tasks.len(), 0);

        let restored = restore_snapshot(&mut conn, &snaps, &snap.filename).unwrap();
        assert_eq!(restored.tasks.len(), 1);
        assert_eq!(restored.tasks[0].id, "snap-1");

        let listed = list_snapshots(&snaps).unwrap();
        assert_eq!(listed.len(), 1);

        let _ = fs::remove_dir_all(&dir);
    }
}
