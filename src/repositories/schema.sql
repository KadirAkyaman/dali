-- Dali SQLite Schema (v1)

CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  notes TEXT,
  scheduled_date TEXT, -- YYYY-MM-DD or NULL for Backlog
  status TEXT NOT NULL CHECK(status IN ('open', 'completed')),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  completed_at TEXT,
  source_task_id TEXT,
  rollover_count INTEGER NOT NULL DEFAULT 0,
  reminder_at TEXT,
  remind_before_minutes INTEGER NOT NULL DEFAULT 0,
  recurrence_rule_id TEXT,
  icon TEXT,
  priority TEXT,
  project_id TEXT,
  estimated_minutes INTEGER,
  actual_minutes INTEGER NOT NULL DEFAULT 0,
  board_stage TEXT NOT NULL DEFAULT 'todo',
  subtasks_json TEXT
);

CREATE INDEX IF NOT EXISTS idx_tasks_scheduled_date ON tasks(scheduled_date);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
CREATE INDEX IF NOT EXISTS idx_tasks_project_id ON tasks(project_id);

CREATE TABLE IF NOT EXISTS task_events (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  from_date TEXT,
  to_date TEXT,
  created_at TEXT NOT NULL,
  metadata TEXT
);

CREATE INDEX IF NOT EXISTS idx_task_events_task_id ON task_events(task_id);

CREATE TABLE IF NOT EXISTS recurrence_rules (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  frequency TEXT NOT NULL,
  interval INTEGER NOT NULL DEFAULT 1,
  weekdays_json TEXT,
  month_day INTEGER,
  start_date TEXT NOT NULL,
  end_date TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  reminder_at TEXT,
  remind_before_minutes INTEGER,
  project_id TEXT,
  priority TEXT,
  icon TEXT,
  estimated_minutes INTEGER,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  color TEXT NOT NULL,
  icon TEXT,
  area TEXT NOT NULL,
  description TEXT,
  created_at TEXT NOT NULL,
  archived INTEGER NOT NULL DEFAULT 0,
  client_id TEXT,
  milestones_json TEXT
);

CREATE TABLE IF NOT EXISTS clients (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  contact_person TEXT,
  email TEXT,
  phone TEXT,
  monthly_retainer REAL NOT NULL DEFAULT 0,
  is_variable_fee INTEGER NOT NULL DEFAULT 0,
  fee_tracking_started_at TEXT,
  currency TEXT NOT NULL DEFAULT 'TRY',
  billing_start_day INTEGER NOT NULL DEFAULT 1,
  billing_end_day INTEGER NOT NULL DEFAULT 10,
  status TEXT NOT NULL DEFAULT 'active',
  notes TEXT,
  created_at TEXT NOT NULL,
  hourly_rate REAL,
  billing_model TEXT
);

CREATE TABLE IF NOT EXISTS client_billing_records (
  client_id TEXT NOT NULL,
  period_key TEXT NOT NULL,
  month INTEGER NOT NULL,
  year INTEGER NOT NULL,
  target_amount REAL NOT NULL DEFAULT 0,
  is_collection_incomplete INTEGER NOT NULL DEFAULT 0,
  remaining_amount REAL,
  is_invoiced INTEGER NOT NULL DEFAULT 0,
  invoice_number TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  custom_notes TEXT,
  PRIMARY KEY (client_id, period_key),
  FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS payment_installments (
  id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL,
  period_key TEXT NOT NULL,
  amount REAL NOT NULL,
  paid_date TEXT NOT NULL,
  note TEXT,
  method TEXT,
  sort_index INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (client_id, period_key) REFERENCES client_billing_records(client_id, period_key) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS expenses (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  vendor TEXT,
  amount REAL NOT NULL,
  currency TEXT NOT NULL DEFAULT 'TRY',
  category TEXT NOT NULL,
  spent_at TEXT NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL,
  is_recurring INTEGER NOT NULL DEFAULT 0,
  recurrence_cycle TEXT,
  next_renewal_date TEXT,
  vat_rate REAL,
  client_id TEXT,
  project_id TEXT
);

CREATE TABLE IF NOT EXISTS one_time_incomes (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  source TEXT,
  amount REAL NOT NULL,
  currency TEXT NOT NULL DEFAULT 'TRY',
  category TEXT NOT NULL,
  received_at TEXT NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notes (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  date_str TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  tags_json TEXT,
  pinned INTEGER NOT NULL DEFAULT 0,
  project_id TEXT,
  client_id TEXT,
  is_template INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_notes_date ON notes(date_str);

CREATE TABLE IF NOT EXISTS habits (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  icon TEXT NOT NULL,
  category TEXT,
  completed_dates_json TEXT NOT NULL,
  created_date TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS weekly_routines (
  day_number INTEGER PRIMARY KEY,
  day_name TEXT NOT NULL,
  tasks_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS focus_sessions (
  id TEXT PRIMARY KEY,
  task_id TEXT,
  project_id TEXT,
  client_id TEXT,
  mode TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL,
  started_at TEXT NOT NULL,
  completed_at TEXT NOT NULL,
  billable INTEGER NOT NULL DEFAULT 0,
  billed_month TEXT
);

CREATE INDEX IF NOT EXISTS idx_focus_sessions_completed ON focus_sessions(completed_at);

CREATE TABLE IF NOT EXISTS special_days (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  date TEXT NOT NULL,
  recurring_yearly INTEGER NOT NULL DEFAULT 1,
  category TEXT NOT NULL,
  person_or_tag TEXT,
  notes TEXT,
  color TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ai_conversations (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL DEFAULT 'Yeni sohbet',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  summary_message_count INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS ai_messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES ai_conversations(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
  content TEXT NOT NULL,
  created_at TEXT NOT NULL,
  sources_json TEXT NOT NULL DEFAULT '[]'
);

CREATE INDEX IF NOT EXISTS idx_ai_messages_conversation_created
  ON ai_messages(conversation_id, created_at);

CREATE TABLE IF NOT EXISTS ai_documents (
  id TEXT PRIMARY KEY,
  source_type TEXT NOT NULL,
  source_id TEXT NOT NULL,
  source_ref TEXT NOT NULL DEFAULT '',
  chunk_index INTEGER NOT NULL DEFAULT 0,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  embedding_json TEXT NOT NULL,
  embedding_model TEXT NOT NULL DEFAULT '',
  UNIQUE(source_type, source_id)
);

CREATE INDEX IF NOT EXISTS idx_ai_documents_source_type
  ON ai_documents(source_type);

CREATE TABLE IF NOT EXISTS ai_memories (
  id TEXT PRIMARY KEY,
  content TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'user',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ai_memories_updated
  ON ai_memories(updated_at DESC);
