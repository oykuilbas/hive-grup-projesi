const path = require('path');
const Database = require('better-sqlite3');

// The database file is created in the server folder.
const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'hive.db');

const db = new Database(DB_PATH);
db.pragma('foreign_keys = ON');

// Tables are created in dependency order: a table is created only after
// every table it references (SDD Section 3).

// M1 – One table for all roles; the role comes from the account (FR-M1-03).
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    name          TEXT    NOT NULL,
    email         TEXT    NOT NULL UNIQUE,
    password_hash TEXT    NOT NULL,
    role          TEXT    NOT NULL CHECK (role IN ('parent', 'specialist', 'child'))
  )
`);

// M1, M2 – parent_id is the parent's user; user_id is the child's own account.
db.exec(`
  CREATE TABLE IF NOT EXISTS children (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    name       TEXT    NOT NULL,
    birth_date TEXT,
    parent_id  INTEGER NOT NULL REFERENCES users(id),
    user_id    INTEGER UNIQUE REFERENCES users(id)
  )
`);

// M2 – Existing preliminary links tables are retained, never rebuilt here.
db.exec(`
  CREATE TABLE IF NOT EXISTS links (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    child_id INTEGER NOT NULL REFERENCES children(id) ON DELETE CASCADE,
    specialist_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    specialist_type TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(child_id, specialist_id)
  )
`);

// Add the type to preliminary databases without deleting any existing links.
const linkColumns = db.pragma('table_info(links)');
if (!linkColumns.some((column) => column.name === 'specialist_type')) {
  db.exec('ALTER TABLE links ADD COLUMN specialist_type TEXT');
}

// M4 - Tasks table (HIVE-79)

db.exec(`
  CREATE TABLE IF NOT EXISTS tasks (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    child_id         INTEGER NOT NULL REFERENCES children(id),
    title            TEXT NOT NULL,
    description      TEXT,
    development_area TEXT,
    due_date         TEXT,
    assigned_by      INTEGER NOT NULL REFERENCES users(id),
    status           TEXT NOT NULL DEFAULT 'Pending'
                     CHECK (status IN ('Pending', 'Completed')),
    completed_at     TEXT
  )
`);
  // M3 – Weekly schedule events
db.exec(`
  CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    child_id INTEGER NOT NULL REFERENCES children(id),
    title TEXT NOT NULL,
    event_date TEXT NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    created_by INTEGER NOT NULL REFERENCES users(id)
  )
`);

// M5 – Specialist observations (HIVE-88). is_edited becomes 1 on the first edit (FR-M5-05).
db.exec(`
  CREATE TABLE IF NOT EXISTS observations (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    child_id      INTEGER NOT NULL REFERENCES children(id),
    specialist_id INTEGER NOT NULL REFERENCES users(id),
    entry_date    TEXT    NOT NULL,
    text          TEXT    NOT NULL,
    is_edited     INTEGER NOT NULL DEFAULT 0,
    created_at    TEXT    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at    TEXT    NOT NULL DEFAULT CURRENT_TIMESTAMP
  )
`);

// M6 – Documents (HIVE-93). The file itself is stored in the uploads folder;
// this table keeps only its metadata. file_type is 'pdf', 'jpg' or 'png'.
db.exec(`
  CREATE TABLE IF NOT EXISTS documents (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    child_id      INTEGER NOT NULL REFERENCES children(id),
    uploaded_by   INTEGER NOT NULL REFERENCES users(id),
    original_name TEXT    NOT NULL,
    file_type     TEXT    NOT NULL CHECK (file_type IN ('pdf', 'jpg', 'png')),
    size_bytes    INTEGER NOT NULL,
    stored_path   TEXT    NOT NULL,
    uploaded_at   TEXT    NOT NULL DEFAULT CURRENT_TIMESTAMP
  )
`);

// M8 – Saved AI summaries and their feedback (HIVE-105).
// source_records is a JSON list such as [{"type":"task","id":15},{"type":"observation","id":7}].
db.exec(`
  CREATE TABLE IF NOT EXISTS ai_summaries (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    child_id       INTEGER NOT NULL REFERENCES children(id),
    requested_by   INTEGER NOT NULL REFERENCES users(id),
    week_start     TEXT    NOT NULL,
    audience       TEXT    NOT NULL CHECK (audience IN ('parent', 'specialist')),
    summary_text   TEXT    NOT NULL,
    source_records TEXT    NOT NULL,
    created_at     TEXT    NOT NULL DEFAULT CURRENT_TIMESTAMP
  )
`);

// One feedback per user and summary; a new one replaces the earlier one.
db.exec(`
  CREATE TABLE IF NOT EXISTS ai_feedback (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    summary_id INTEGER NOT NULL REFERENCES ai_summaries(id) ON DELETE CASCADE,
    user_id    INTEGER NOT NULL REFERENCES users(id),
    rating     TEXT    NOT NULL CHECK (rating IN ('helpful', 'incorrect')),
    created_at TEXT    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (summary_id, user_id)
  )
`);

module.exports = db;
