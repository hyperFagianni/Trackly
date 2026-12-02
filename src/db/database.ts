import * as SQLite from 'expo-sqlite';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS shipments (
  id TEXT PRIMARY KEY NOT NULL,
  tracking_number TEXT NOT NULL,
  carrier_id TEXT NOT NULL,
  label TEXT,
  created_at INTEGER NOT NULL,
  notifications_enabled INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'unknown',
  status_description TEXT,
  last_event_at INTEGER,
  last_checked_at INTEGER,
  events_json TEXT NOT NULL DEFAULT '[]'
);
`;

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

/** Lightweight migration for columns added after the initial CREATE TABLE — ALTER TABLE ADD COLUMN errors if the column already exists, which we just ignore. */
async function ensureColumn(db: SQLite.SQLiteDatabase, column: string, definition: string): Promise<void> {
  try {
    await db.execAsync(`ALTER TABLE shipments ADD COLUMN ${column} ${definition}`);
  } catch {
    // column already exists
  }
}

export function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync('trackly.db');
      await db.execAsync('PRAGMA journal_mode = WAL;');
      await db.execAsync(SCHEMA);
      await ensureColumn(db, 'last_error', 'TEXT');
      await ensureColumn(db, 'delivered_at', 'INTEGER');
      await ensureColumn(db, 'expected_delivery_date', 'TEXT');
      await ensureColumn(db, 'notes', 'TEXT');
      await ensureColumn(db, 'reminder_id', 'TEXT');
      return db;
    })();
  }
  return dbPromise;
}
