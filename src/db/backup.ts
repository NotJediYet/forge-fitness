import type { SQLiteDatabase } from 'expo-sqlite';

import { isDateKey } from '@/domain/dates';
import { isExerciseType } from '@/domain/exerciseTypes';

import { notifyDataChanged } from './events';

const BACKUP_FORMAT = 'forge-fitness-backup';
const BACKUP_VERSION = 2;

interface BackupFile {
  format: typeof BACKUP_FORMAT;
  version: number;
  exportedAt: string;
  settings: { key: string; value: string }[];
  categories: { id: number; name: string; color: string; sort_order: number }[];
  exercises: {
    id: number;
    name: string;
    category_id: number;
    type: string;
    notes: string | null;
    weight_unit: string | null;
    distance_unit: string | null;
    is_custom: number;
    created_at: number;
  }[];
  workout_entries: {
    id: number;
    date: string;
    exercise_id: number;
    position: number;
    superset_id: number | null;
    target_sets?: number | null;
    target_note?: string | null;
    created_at: number;
  }[];
  sets: {
    id: number;
    entry_id: number;
    position: number;
    weight: number | null;
    reps: number | null;
    distance: number | null;
    duration: number | null;
    note?: string | null;
    created_at: number;
  }[];
  /** Added in version 2. */
  routines?: { id: number; name: string; notes: string | null; created_at: number; last_used_at: number | null }[];
  routine_exercises?: {
    id: number;
    routine_id: number;
    exercise_id: number;
    position: number;
    superset_id: number | null;
    target_sets: number | null;
    target_note: string | null;
  }[];
}

export async function exportBackup(db: SQLiteDatabase): Promise<string> {
  const data: BackupFile = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    settings: await db.getAllAsync('SELECT key, value FROM settings'),
    categories: await db.getAllAsync('SELECT id, name, color, sort_order FROM categories'),
    exercises: await db.getAllAsync(
      'SELECT id, name, category_id, type, notes, weight_unit, distance_unit, is_custom, created_at FROM exercises',
    ),
    workout_entries: await db.getAllAsync(
      'SELECT id, date, exercise_id, position, superset_id, target_sets, target_note, created_at FROM workout_entries',
    ),
    sets: await db.getAllAsync(
      'SELECT id, entry_id, position, weight, reps, distance, duration, note, created_at FROM sets',
    ),
    routines: await db.getAllAsync('SELECT id, name, notes, created_at, last_used_at FROM routines'),
    routine_exercises: await db.getAllAsync(
      'SELECT id, routine_id, exercise_id, position, superset_id, target_sets, target_note FROM routine_exercises',
    ),
  };
  return JSON.stringify(data);
}

// --- validation helpers (backup files are untrusted input) -------------------

class BackupError extends Error {}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isStr = (v: unknown, max = 500): v is string => typeof v === 'string' && v.length <= max;
const optNum = (v: unknown) => v === null || (isNum(v) && v >= 0);
const optInt = (v: unknown) => v === null || (isInt(v) && v >= 0);
const optStr = (v: unknown, max = 2000) => v === null || isStr(v, max);
/** Optional fields added in later versions may be missing entirely. */
const maybe = (v: unknown, test: (v: unknown) => boolean) => v === undefined || test(v);
const isColor = (v: unknown) => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);

function check(condition: boolean, message: string): asserts condition {
  if (!condition) throw new BackupError(message);
}

function validate(raw: unknown): BackupFile {
  check(isObj(raw), 'File is not a backup.');
  check(raw.format === BACKUP_FORMAT, 'File is not a Forge backup.');
  check(isInt(raw.version) && raw.version <= BACKUP_VERSION, 'Backup was made by a newer app version.');
  for (const key of ['settings', 'categories', 'exercises', 'workout_entries', 'sets']) {
    check(Array.isArray(raw[key]), `Backup is missing "${key}".`);
  }
  const data = raw as unknown as BackupFile;

  for (const s of data.settings) check(isObj(s) && isStr(s.key, 100) && isStr(s.value, 1000), 'Invalid setting.');

  const categoryIds = new Set<number>();
  for (const c of data.categories) {
    check(isObj(c) && isInt(c.id) && isStr(c.name, 100) && c.name.trim().length > 0, 'Invalid category.');
    check(isColor(c.color) && isInt(c.sort_order), `Invalid category "${c.name}".`);
    categoryIds.add(c.id);
  }

  const exerciseIds = new Set<number>();
  for (const e of data.exercises) {
    check(isObj(e) && isInt(e.id) && isStr(e.name, 200) && e.name.trim().length > 0, 'Invalid exercise.');
    check(categoryIds.has(e.category_id), `Exercise "${e.name}" has an unknown category.`);
    check(isExerciseType(e.type), `Exercise "${e.name}" has an unknown type.`);
    check(optStr(e.notes), `Exercise "${e.name}" has invalid notes.`);
    check(e.weight_unit === null || e.weight_unit === 'kg' || e.weight_unit === 'lb', 'Invalid weight unit.');
    check(
      e.distance_unit === null || e.distance_unit === 'km' || e.distance_unit === 'mi' || e.distance_unit === 'm',
      'Invalid distance unit.',
    );
    check(isInt(e.is_custom) && isNum(e.created_at), `Invalid exercise "${e.name}".`);
    exerciseIds.add(e.id);
  }

  const entryIds = new Set<number>();
  for (const w of data.workout_entries) {
    check(isObj(w) && isInt(w.id) && isDateKey(w.date), 'Invalid workout entry.');
    check(exerciseIds.has(w.exercise_id), 'Workout entry references an unknown exercise.');
    check(isInt(w.position) && optInt(w.superset_id) && isNum(w.created_at), 'Invalid workout entry.');
    check(maybe(w.target_sets, optInt) && maybe(w.target_note, (v) => optStr(v, 200)), 'Invalid workout target.');
    entryIds.add(w.id);
  }

  for (const s of data.sets) {
    check(isObj(s) && isInt(s.id) && entryIds.has(s.entry_id) && isInt(s.position), 'Invalid set.');
    check(optNum(s.weight) && optInt(s.reps) && optNum(s.distance) && optInt(s.duration), 'Invalid set values.');
    check(isNum(s.created_at) && maybe(s.note, (v) => optStr(v, 500)), 'Invalid set.');
  }

  check(maybe(data.routines, Array.isArray) && maybe(data.routine_exercises, Array.isArray), 'Invalid routines.');
  const routineIds = new Set<number>();
  for (const r of data.routines ?? []) {
    check(isObj(r) && isInt(r.id) && isStr(r.name, 200) && r.name.trim().length > 0, 'Invalid routine.');
    check(optStr(r.notes) && isNum(r.created_at) && optNum(r.last_used_at), `Invalid routine "${r.name}".`);
    routineIds.add(r.id);
  }
  for (const it of data.routine_exercises ?? []) {
    check(isObj(it) && isInt(it.id) && routineIds.has(it.routine_id), 'Invalid routine exercise.');
    check(exerciseIds.has(it.exercise_id), 'Routine references an unknown exercise.');
    check(isInt(it.position) && optInt(it.superset_id), 'Invalid routine exercise.');
    check(optInt(it.target_sets) && optStr(it.target_note, 200), 'Invalid routine target.');
  }
  return data;
}

/** Replaces all local data with the contents of a backup. Throws a readable error if the file is invalid. */
export async function importBackup(db: SQLiteDatabase, json: string): Promise<{ workouts: number; sets: number }> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new Error('File is not valid JSON.');
  }
  const data = validate(parsed);

  await db.withTransactionAsync(async () => {
    await db.execAsync(
      `DELETE FROM sets; DELETE FROM workout_entries; DELETE FROM routine_exercises; DELETE FROM routines;
       DELETE FROM exercises; DELETE FROM categories; DELETE FROM settings;`,
    );
    for (const s of data.settings) {
      await db.runAsync('INSERT INTO settings (key, value) VALUES (?, ?)', s.key, s.value);
    }
    for (const c of data.categories) {
      await db.runAsync(
        'INSERT INTO categories (id, name, color, sort_order) VALUES (?, ?, ?, ?)',
        c.id,
        c.name.trim(),
        c.color,
        c.sort_order,
      );
    }
    for (const e of data.exercises) {
      await db.runAsync(
        `INSERT INTO exercises (id, name, category_id, type, notes, weight_unit, distance_unit, is_custom, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        e.id,
        e.name.trim(),
        e.category_id,
        e.type,
        e.notes,
        e.weight_unit,
        e.distance_unit,
        e.is_custom ? 1 : 0,
        e.created_at,
      );
    }
    for (const w of data.workout_entries) {
      await db.runAsync(
        `INSERT INTO workout_entries (id, date, exercise_id, position, superset_id, target_sets, target_note, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        w.id,
        w.date,
        w.exercise_id,
        w.position,
        w.superset_id,
        w.target_sets ?? null,
        w.target_note ?? null,
        w.created_at,
      );
    }
    for (const s of data.sets) {
      await db.runAsync(
        `INSERT INTO sets (id, entry_id, position, weight, reps, distance, duration, note, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        s.id,
        s.entry_id,
        s.position,
        s.weight,
        s.reps,
        s.distance,
        s.duration,
        s.note ?? null,
        s.created_at,
      );
    }
    for (const r of data.routines ?? []) {
      await db.runAsync(
        'INSERT INTO routines (id, name, notes, created_at, last_used_at) VALUES (?, ?, ?, ?, ?)',
        r.id,
        r.name.trim(),
        r.notes,
        r.created_at,
        r.last_used_at,
      );
    }
    for (const it of data.routine_exercises ?? []) {
      await db.runAsync(
        `INSERT INTO routine_exercises (id, routine_id, exercise_id, position, superset_id, target_sets, target_note)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        it.id,
        it.routine_id,
        it.exercise_id,
        it.position,
        it.superset_id,
        it.target_sets,
        it.target_note,
      );
    }
  });
  notifyDataChanged();
  return { workouts: new Set(data.workout_entries.map((w) => w.date)).size, sets: data.sets.length };
}
