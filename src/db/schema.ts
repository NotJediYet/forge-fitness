import type { SQLiteDatabase } from 'expo-sqlite';

import { SEED_CATEGORIES, SEED_EXERCISES } from './seed';

export const DATABASE_NAME = 'forge.db';
const DATABASE_VERSION = 3;

const SCHEMA_V1 = `
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  color TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS exercises (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  type TEXT NOT NULL,
  notes TEXT,
  weight_unit TEXT,
  distance_unit TEXT,
  is_custom INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_exercises_category ON exercises(category_id);

CREATE TABLE IF NOT EXISTS workout_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  exercise_id INTEGER NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  superset_id INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_entries_date ON workout_entries(date, position);
CREATE INDEX IF NOT EXISTS idx_entries_exercise ON workout_entries(exercise_id, date);

CREATE TABLE IF NOT EXISTS sets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  entry_id INTEGER NOT NULL REFERENCES workout_entries(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  weight REAL,
  reps INTEGER,
  distance REAL,
  duration INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sets_entry ON sets(entry_id, position);
`;

/** v2: per-set notes, planned targets on workout entries, reusable routines. */
const SCHEMA_V2 = `
ALTER TABLE sets ADD COLUMN note TEXT;
ALTER TABLE workout_entries ADD COLUMN target_sets INTEGER;
ALTER TABLE workout_entries ADD COLUMN target_note TEXT;

CREATE TABLE IF NOT EXISTS routines (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  notes TEXT,
  created_at INTEGER NOT NULL,
  last_used_at INTEGER
);

CREATE TABLE IF NOT EXISTS routine_exercises (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  routine_id INTEGER NOT NULL REFERENCES routines(id) ON DELETE CASCADE,
  exercise_id INTEGER NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  superset_id INTEGER,
  target_sets INTEGER,
  target_note TEXT
);
CREATE INDEX IF NOT EXISTS idx_routine_exercises ON routine_exercises(routine_id, position);
`;

export async function migrateDbIfNeeded(db: SQLiteDatabase): Promise<void> {
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  let version = row?.user_version ?? 0;
  if (version >= DATABASE_VERSION) return;

  if (version === 0) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(SCHEMA_V1);
      await seedLibrary(db);
      await db.execAsync('PRAGMA user_version = 1');
    });
    version = 1;
  }

  if (version === 1) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(SCHEMA_V2);
      await db.execAsync('PRAGMA user_version = 2');
    });
    version = 2;
  }

  if (version === 2) {
    await db.withTransactionAsync(async () => {
      await seedExercisesSince(db, 3);
      await db.execAsync('PRAGMA user_version = 3');
    });
    version = 3;
  }

  // Future migrations go here: if (version === 3) { ...; version = 4; }
}

/**
 * v3: adds the larger built-in library to existing installs. Skips names that already exist
 * (including ones the user created) and categories the user renamed or deleted.
 */
async function seedExercisesSince(db: SQLiteDatabase, version: number): Promise<void> {
  const now = Date.now();
  for (const [categoryName, exercises] of Object.entries(SEED_EXERCISES)) {
    const category = await db.getFirstAsync<{ id: number }>('SELECT id FROM categories WHERE name = ?', categoryName);
    if (!category) continue;
    for (const [name, type = 'weight_reps', since = 1] of exercises) {
      if (since !== version) continue;
      await db.runAsync(
        `INSERT OR IGNORE INTO exercises (name, category_id, type, is_custom, created_at) VALUES (?, ?, ?, 0, ?)`,
        name,
        category.id,
        type,
        now,
      );
    }
  }
}

async function seedLibrary(db: SQLiteDatabase): Promise<void> {
  const now = Date.now();
  for (const [index, category] of SEED_CATEGORIES.entries()) {
    const result = await db.runAsync(
      'INSERT INTO categories (name, color, sort_order) VALUES (?, ?, ?)',
      category.name,
      category.color,
      index,
    );
    const exercises = SEED_EXERCISES[category.name] ?? [];
    for (const [name, type = 'weight_reps'] of exercises) {
      await db.runAsync(
        'INSERT INTO exercises (name, category_id, type, is_custom, created_at) VALUES (?, ?, ?, 0, ?)',
        name,
        result.lastInsertRowId,
        type,
        now,
      );
    }
  }
}
