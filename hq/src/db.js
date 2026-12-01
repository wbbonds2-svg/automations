// Persistent storage: SQLite via Node's built-in node:sqlite (no native build step).
// The web server and the background worker are separate processes that share this
// database file. WAL mode lets them read and write concurrently.
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });

export const db = new DatabaseSync(config.dbPath);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA busy_timeout = 5000;');
db.exec('PRAGMA foreign_keys = ON;');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS agents (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'idle',
  status_detail TEXT,
  current_task_id INTEGER,
  paused INTEGER NOT NULL DEFAULT 0,
  config TEXT NOT NULL DEFAULT '{}',
  last_active_at TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  objective TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',          -- planning | active | on_hold | completed | cancelled
  owner_agent TEXT,
  agents TEXT NOT NULL DEFAULT '[]',
  milestones TEXT NOT NULL DEFAULT '[]',           -- [{title, done, due}]
  expected_value REAL,
  created_by TEXT NOT NULL DEFAULT 'owner',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  objective TEXT NOT NULL DEFAULT '',
  expected_value REAL NOT NULL DEFAULT 0,         -- estimated $ business value
  value_rationale TEXT,
  priority INTEGER NOT NULL DEFAULT 3,            -- 1 critical .. 5 low
  status TEXT NOT NULL DEFAULT 'queued',          -- proposed | queued | in_progress | blocked | awaiting_approval | completed | failed | cancelled
  assigned_agent TEXT,
  created_by TEXT NOT NULL DEFAULT 'owner',
  project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
  parent_task_id INTEGER REFERENCES tasks(id) ON DELETE SET NULL,
  depends_on TEXT NOT NULL DEFAULT '[]',
  depth INTEGER NOT NULL DEFAULT 0,
  deadline TEXT,
  result TEXT,
  result_summary TEXT,
  review_status TEXT,                             -- null | pending | accepted | needs_followup
  review_note TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 3,
  last_error TEXT,
  next_attempt_at TEXT,
  cost_usd REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  started_at TEXT,
  completed_at TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
CREATE INDEX IF NOT EXISTS idx_tasks_agent ON tasks(assigned_agent, status);

CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  type TEXT NOT NULL,
  agent_id TEXT,
  target_agent_id TEXT,
  task_id INTEGER,
  project_id INTEGER,
  message TEXT NOT NULL,
  data TEXT
);
CREATE INDEX IF NOT EXISTS idx_events_agent ON events(agent_id, id);

CREATE TABLE IF NOT EXISTS agent_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  from_agent TEXT NOT NULL,
  to_agent TEXT NOT NULL,
  task_id INTEGER,
  content TEXT NOT NULL,
  read_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS approvals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  action_type TEXT NOT NULL,                      -- send_email | publish_content | spend_money | purchase_subscription | deploy_code | client_commitment | modify_external_system | delete_data
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  payload TEXT NOT NULL DEFAULT '{}',
  requested_by TEXT NOT NULL,
  task_id INTEGER,
  status TEXT NOT NULL DEFAULT 'pending',         -- pending | approved | rejected | executed | failed
  decision_note TEXT,
  execution_result TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  decided_at TEXT
);

CREATE TABLE IF NOT EXISTS memories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  agent_id TEXT NOT NULL,                         -- agent id or 'company' for shared knowledge
  kind TEXT NOT NULL DEFAULT 'note',              -- note | insight | preference | fact | lesson
  content TEXT NOT NULL,
  importance INTEGER NOT NULL DEFAULT 3,
  task_id INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS leads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company TEXT NOT NULL,
  website TEXT,
  industry TEXT,
  location TEXT,
  size TEXT,
  contact_name TEXT,
  contact_role TEXT,
  contact_email TEXT,
  source TEXT,                                    -- research | email | owner | referral
  score INTEGER,                                  -- 0-100 fit score
  status TEXT NOT NULL DEFAULT 'new',             -- new | researching | qualified | outreach_drafted | contacted | negotiating | won | lost | disqualified
  pain_points TEXT,
  automation_ideas TEXT,
  estimated_value REAL,                           -- estimated annual contract value (USD)
  notes TEXT,
  next_action TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS emails (
  id TEXT PRIMARY KEY,                            -- provider message id
  thread_id TEXT,
  from_addr TEXT,
  to_addr TEXT,
  subject TEXT,
  snippet TEXT,
  body TEXT,
  received_at TEXT,
  labels TEXT,
  category TEXT,                                  -- lead | client | partnership | invoice | expense | newsletter | personal | notification | spam | other
  priority TEXT,                                  -- urgent | high | normal | low
  needs_reply INTEGER,
  summary TEXT,
  suggested_reply TEXT,
  action_items TEXT,                              -- JSON [{task, deadline}]
  lead_id INTEGER,
  analyzed_at TEXT,
  fetched_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS deliverables (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,                             -- outreach_draft | social_post | campaign | content_calendar | case_study | sop | research_report | build_plan | prototype | financial_analysis | pricing | doc | other
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  agent_id TEXT,
  task_id INTEGER,
  project_id INTEGER,
  lead_id INTEGER,
  status TEXT NOT NULL DEFAULT 'draft',           -- draft | in_review | approved | archived
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,                             -- daily | weekly | growth_plan | opportunity | bottleneck | strategy | cycle
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS goals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  metric TEXT NOT NULL,                           -- leads_qualified | revenue | clients_won | automations_built | content_published | custom
  target REAL NOT NULL,
  current REAL NOT NULL DEFAULT 0,
  unit TEXT,
  due TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS finance_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,                             -- revenue | expense
  amount REAL NOT NULL,
  category TEXT,
  description TEXT,
  recurring TEXT,                                 -- null | monthly | yearly
  occurred_on TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'owner',           -- owner (manual entry) | integration name
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS usage (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts TEXT NOT NULL DEFAULT (datetime('now')),
  agent_id TEXT,
  task_id INTEGER,
  model TEXT,
  input_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  cache_read_tokens INTEGER NOT NULL DEFAULT 0,
  cache_write_tokens INTEGER NOT NULL DEFAULT 0,
  web_searches INTEGER NOT NULL DEFAULT 0,
  cost_usd REAL NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS integrations (
  id TEXT PRIMARY KEY,                            -- gmail | ...
  status TEXT NOT NULL DEFAULT 'disconnected',
  account TEXT,
  secret TEXT,                                    -- encrypted JSON (tokens)
  meta TEXT NOT NULL DEFAULT '{}',
  connected_at TEXT,
  last_sync_at TEXT,
  last_error TEXT
);

CREATE TABLE IF NOT EXISTS cycles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,                             -- ceo_review | daily_report | weekly_report | email_sync | manual_report
  status TEXT NOT NULL DEFAULT 'running',         -- running | completed | failed | skipped
  trigger TEXT NOT NULL DEFAULT 'schedule',       -- schedule | manual
  summary TEXT,
  started_at TEXT NOT NULL DEFAULT (datetime('now')),
  finished_at TEXT
);

CREATE TABLE IF NOT EXISTS commands (
  id INTEGER PRIMARY KEY AUTOINCREMENT,           -- dashboard -> worker requests (e.g. run CEO cycle now)
  kind TEXT NOT NULL,
  payload TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  processed_at TEXT
);
`;

db.exec(SCHEMA);

// ---------- small query helpers ----------
export const all = (sql, ...p) => db.prepare(sql).all(...p);
export const get = (sql, ...p) => db.prepare(sql).get(...p);
export const run = (sql, ...p) => db.prepare(sql).run(...p);

export function tx(fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

export const nowIso = () => new Date().toISOString();
export const sqlNow = () => new Date().toISOString().replace('T', ' ').slice(0, 19);

export function parseJson(s, fallback) {
  if (s == null || s === '') return fallback;
  try { return JSON.parse(s); } catch { return fallback; }
}

/** Generic insert returning the new row id. */
export function insert(table, obj) {
  const keys = Object.keys(obj).filter((k) => obj[k] !== undefined);
  const sql = `INSERT INTO ${table} (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`;
  const vals = keys.map((k) => normalize(obj[k]));
  return Number(run(sql, ...vals).lastInsertRowid);
}

/** Generic update by primary key `id`. */
export function update(table, id, obj, { touch = true } = {}) {
  const keys = Object.keys(obj).filter((k) => obj[k] !== undefined);
  if (!keys.length) return;
  const sets = keys.map((k) => `${k} = ?`);
  if (touch && ['tasks', 'projects', 'agents', 'leads'].includes(table)) sets.push(`updated_at = datetime('now')`);
  run(`UPDATE ${table} SET ${sets.join(', ')} WHERE id = ?`, ...keys.map((k) => normalize(obj[k])), id);
}

function normalize(v) {
  if (v === null) return null;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'object') return JSON.stringify(v);
  return v;
}
