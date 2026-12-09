import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getEnv } from './env.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const schemaPath = path.resolve(__dirname, '..', 'db', 'schema.sql');

let dbInstance = null;

export function initDatabase(customPath) {
  const env = getEnv();
  const targetPath = customPath || env.dbPath;

  if (targetPath !== ':memory:') {
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  }

  const db = new DatabaseSync(targetPath);
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');
  db.exec(schemaSql);

  // Ensure new compatibility columns exist on pre-existing SQLite databases
  const ensureColumn = (table, col, def) => {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
    if (!cols.includes(col)) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
    }
  };

  ensureColumn('users', 'is_active', 'INTEGER NOT NULL DEFAULT 1');
  ensureColumn('lost_items', 'possible_locations_json', "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn('lost_items', 'is_suspicious', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('lost_items', 'moderation_note', 'TEXT');
  ensureColumn('found_items', 'possible_locations_json', "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn('found_items', 'is_suspicious', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('found_items', 'moderation_note', 'TEXT');
  ensureColumn('items', 'possible_locations_json', "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn('items', 'is_suspicious', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('items', 'moderation_note', 'TEXT');
  ensureColumn('notifications', 'message', 'TEXT');
  ensureColumn('matches', 'characteristics_score', 'REAL NOT NULL DEFAULT 0');
  ensureColumn('matches', 'classification', "TEXT NOT NULL DEFAULT 'Possible Match'");
  ensureColumn('matches', 'match_score', 'REAL');
  ensureColumn('matches', 'match_status', 'TEXT');
  ensureColumn('claims', 'verification_attempts', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('claims', 'verification_history_json', "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn('recoveries', 'claim_id', 'TEXT');
  ensureColumn('recoveries', 'history_json', "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn('recoveries', 'updated_at', 'TEXT');

  dbInstance = db;
  return db;
}

export function getDb() {
  if (!dbInstance) {
    return initDatabase();
  }
  return dbInstance;
}

export function closeDb() {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}
