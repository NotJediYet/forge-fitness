import type { SQLiteDatabase } from 'expo-sqlite';

import { computePrSetIds, type DatedSet } from '@/domain/records';
import { localizeCategoryName, localizeExerciseName, t } from '@/i18n';
import type {
  Category,
  DayEntry,
  DistanceUnit,
  ExerciseType,
  ExerciseWithCategory,
  WeightUnit,
  WorkoutSet,
} from '@/domain/types';

import {
  dayScope,
  linkItems,
  moveBlock as moveBlockIn,
  moveWithinSuperset as moveWithinIn,
  nextPosition,
  nextSupersetId,
  normalize,
  routineScope,
  setOrder,
  unlinkItems,
} from './ordering';
import { write } from './tx';

// ---------------------------------------------------------------------------
// Row mapping
// ---------------------------------------------------------------------------

interface CategoryRow {
  id: number;
  name: string;
  color: string;
  sort_order: number;
}

export interface ExerciseRow {
  id: number;
  name: string;
  category_id: number;
  type: ExerciseType;
  notes: string | null;
  weight_unit: WeightUnit | null;
  distance_unit: DistanceUnit | null;
  is_custom: number;
  category_name: string;
  category_color: string;
}

interface SetRow {
  id: number;
  entry_id: number;
  position: number;
  weight: number | null;
  reps: number | null;
  distance: number | null;
  duration: number | null;
  note: string | null;
}

const EXERCISE_SELECT = `
  SELECT x.id, x.name, x.category_id, x.type, x.notes, x.weight_unit, x.distance_unit, x.is_custom,
         c.name AS category_name, c.color AS category_color
  FROM exercises x JOIN categories c ON c.id = x.category_id`;

const mapCategory = (r: CategoryRow): Category => ({
  id: r.id,
  name: localizeCategoryName(r.name),
  baseName: r.name,
  color: r.color,
  sortOrder: r.sort_order,
});

export const mapExercise = (r: ExerciseRow): ExerciseWithCategory => ({
  id: r.id,
  name: localizeExerciseName(r.name, !!r.is_custom),
  baseName: r.name,
  categoryId: r.category_id,
  type: r.type,
  notes: r.notes,
  weightUnit: r.weight_unit,
  distanceUnit: r.distance_unit,
  isCustom: !!r.is_custom,
  categoryName: localizeCategoryName(r.category_name),
  categoryColor: r.category_color,
});

const mapSet = (r: SetRow): WorkoutSet => ({
  id: r.id,
  entryId: r.entry_id,
  position: r.position,
  weight: r.weight,
  reps: r.reps,
  distance: r.distance,
  duration: r.duration,
  note: r.note ?? null,
});

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

export async function getSettings(db: SQLiteDatabase): Promise<Record<string, string>> {
  const rows = await db.getAllAsync<{ key: string; value: string }>('SELECT key, value FROM settings');
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}

export async function setSetting(db: SQLiteDatabase, key: string, value: string): Promise<void> {
  await db.runAsync(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    key,
    value,
  );
}

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------

export interface CategoryWithCount extends Category {
  exerciseCount: number;
}

export async function listCategories(db: SQLiteDatabase): Promise<CategoryWithCount[]> {
  const rows = await db.getAllAsync<CategoryRow & { exercise_count: number }>(`
    SELECT c.id, c.name, c.color, c.sort_order, COUNT(x.id) AS exercise_count
    FROM categories c LEFT JOIN exercises x ON x.category_id = c.id
    GROUP BY c.id ORDER BY c.name COLLATE NOCASE`);
  return rows.map((r) => ({ ...mapCategory(r), exerciseCount: r.exercise_count }));
}

export async function getCategory(db: SQLiteDatabase, id: number): Promise<Category | null> {
  const row = await db.getFirstAsync<CategoryRow>('SELECT * FROM categories WHERE id = ?', id);
  return row ? mapCategory(row) : null;
}

export async function createCategory(db: SQLiteDatabase, name: string, color: string): Promise<number> {
  return write(db, async () => {
    const existing = await db.getFirstAsync('SELECT id FROM categories WHERE name = ?', name);
    if (existing) throw new Error(t('error.categoryExists', { name }));
    const order = await db.getFirstAsync<{ next: number }>(
      'SELECT COALESCE(MAX(sort_order), -1) + 1 AS next FROM categories',
    );
    const res = await db.runAsync(
      'INSERT INTO categories (name, color, sort_order) VALUES (?, ?, ?)',
      name,
      color,
      order?.next ?? 0,
    );
    return res.lastInsertRowId;
  });
}

export async function updateCategory(db: SQLiteDatabase, id: number, name: string, color: string): Promise<void> {
  await write(db, async () => {
    const existing = await db.getFirstAsync('SELECT id FROM categories WHERE name = ? AND id != ?', name, id);
    if (existing) throw new Error(t('error.categoryExists', { name }));
    await db.runAsync('UPDATE categories SET name = ?, color = ? WHERE id = ?', name, color, id);
  });
}

export async function deleteCategory(db: SQLiteDatabase, id: number): Promise<void> {
  await write(db, async () => {
    const used = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM exercises WHERE category_id = ?', id);
    if ((used?.n ?? 0) > 0) {
      throw new Error(t('error.categoryNotEmpty'));
    }
    await db.runAsync('DELETE FROM categories WHERE id = ?', id);
  });
}

// ---------------------------------------------------------------------------
// Exercises
// ---------------------------------------------------------------------------

export async function listExercises(
  db: SQLiteDatabase,
  opts: { categoryId?: number } = {},
): Promise<ExerciseWithCategory[]> {
  const rows =
    opts.categoryId != null
      ? await db.getAllAsync<ExerciseRow>(
          `${EXERCISE_SELECT} WHERE x.category_id = ? ORDER BY x.name COLLATE NOCASE`,
          opts.categoryId,
        )
      : await db.getAllAsync<ExerciseRow>(`${EXERCISE_SELECT} ORDER BY x.name COLLATE NOCASE`);
  return rows.map(mapExercise);
}

export async function getExercise(db: SQLiteDatabase, id: number): Promise<ExerciseWithCategory | null> {
  const row = await db.getFirstAsync<ExerciseRow>(`${EXERCISE_SELECT} WHERE x.id = ?`, id);
  return row ? mapExercise(row) : null;
}

export interface ExerciseInput {
  name: string;
  categoryId: number;
  type: ExerciseType;
  notes: string | null;
  weightUnit: WeightUnit | null;
  distanceUnit: DistanceUnit | null;
}

export async function createExercise(db: SQLiteDatabase, input: ExerciseInput): Promise<number> {
  return write(db, async () => {
    const existing = await db.getFirstAsync('SELECT id FROM exercises WHERE name = ?', input.name);
    if (existing) throw new Error(t('error.exerciseExists', { name: input.name }));
    const res = await db.runAsync(
      `INSERT INTO exercises (name, category_id, type, notes, weight_unit, distance_unit, is_custom, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
      input.name,
      input.categoryId,
      input.type,
      input.notes,
      input.weightUnit,
      input.distanceUnit,
      Date.now(),
    );
    return res.lastInsertRowId;
  });
}

export async function updateExercise(db: SQLiteDatabase, id: number, input: ExerciseInput): Promise<void> {
  await write(db, async () => {
    const existing = await db.getFirstAsync('SELECT id FROM exercises WHERE name = ? AND id != ?', input.name, id);
    if (existing) throw new Error(t('error.exerciseExists', { name: input.name }));
    await db.runAsync(
      `UPDATE exercises SET name = ?, category_id = ?, type = ?, notes = ?, weight_unit = ?, distance_unit = ?
       WHERE id = ?`,
      input.name,
      input.categoryId,
      input.type,
      input.notes,
      input.weightUnit,
      input.distanceUnit,
      id,
    );
  });
}

export async function getExerciseUsage(db: SQLiteDatabase, id: number): Promise<{ sessions: number; sets: number }> {
  const row = await db.getFirstAsync<{ sessions: number; sets: number }>(
    `SELECT COUNT(DISTINCT e.date) AS sessions, COUNT(s.id) AS sets
     FROM workout_entries e LEFT JOIN sets s ON s.entry_id = e.id WHERE e.exercise_id = ?`,
    id,
  );
  return { sessions: row?.sessions ?? 0, sets: row?.sets ?? 0 };
}

export async function deleteExercise(db: SQLiteDatabase, id: number): Promise<void> {
  await write(db, async () => {
    const dates = await db.getAllAsync<{ date: string }>(
      'SELECT DISTINCT date FROM workout_entries WHERE exercise_id = ?',
      id,
    );
    const routines = await db.getAllAsync<{ routine_id: number }>(
      'SELECT DISTINCT routine_id FROM routine_exercises WHERE exercise_id = ?',
      id,
    );
    await db.runAsync('DELETE FROM exercises WHERE id = ?', id);
    for (const { date } of dates) await normalize(db, dayScope(date));
    for (const { routine_id } of routines) await normalize(db, routineScope(routine_id));
  });
}

/** All sets ever logged for an exercise, oldest first. Optionally only up to (and including) a date. */
export async function getExerciseSets(db: SQLiteDatabase, exerciseId: number, untilDate?: string): Promise<DatedSet[]> {
  const rows = await db.getAllAsync<SetRow & { date: string }>(
    `SELECT s.id, s.entry_id, s.position, s.weight, s.reps, s.distance, s.duration, s.note, e.date
     FROM sets s JOIN workout_entries e ON e.id = s.entry_id
     WHERE e.exercise_id = ? AND e.date <= ?
     ORDER BY e.date, e.position, e.id, s.position, s.id`,
    exerciseId,
    untilDate ?? '9999-12-31',
  );
  return rows.map((r) => ({ ...mapSet(r), date: r.date }));
}

/** Sets from the most recent session of an exercise before the given date. */
export async function getPreviousSession(
  db: SQLiteDatabase,
  exerciseId: number,
  beforeDate: string,
): Promise<{ date: string; sets: WorkoutSet[] } | null> {
  const last = await db.getFirstAsync<{ date: string }>(
    `SELECT e.date FROM workout_entries e JOIN sets s ON s.entry_id = e.id
     WHERE e.exercise_id = ? AND e.date < ? ORDER BY e.date DESC LIMIT 1`,
    exerciseId,
    beforeDate,
  );
  if (!last) return null;
  const rows = await db.getAllAsync<SetRow>(
    `SELECT s.* FROM sets s JOIN workout_entries e ON e.id = s.entry_id
     WHERE e.exercise_id = ? AND e.date = ? ORDER BY e.position, e.id, s.position, s.id`,
    exerciseId,
    last.date,
  );
  return { date: last.date, sets: rows.map(mapSet) };
}

// ---------------------------------------------------------------------------
// Workout day
// ---------------------------------------------------------------------------

export interface DayData {
  entries: DayEntry[];
  prSetIds: Set<number>;
}

export async function getDay(db: SQLiteDatabase, date: string): Promise<DayData> {
  const entryRows = await db.getAllAsync<
    ExerciseRow & {
      entry_id: number;
      date: string;
      position: number;
      superset_id: number | null;
      target_sets: number | null;
      target_note: string | null;
    }
  >(
    `SELECT e.id AS entry_id, e.date, e.position, e.superset_id, e.target_sets, e.target_note,
            x.id, x.name, x.category_id, x.type, x.notes, x.weight_unit, x.distance_unit, x.is_custom,
            c.name AS category_name, c.color AS category_color
     FROM workout_entries e
     JOIN exercises x ON x.id = e.exercise_id
     JOIN categories c ON c.id = x.category_id
     WHERE e.date = ? ORDER BY e.position, e.id`,
    date,
  );
  const setRows = await db.getAllAsync<SetRow>(
    `SELECT s.* FROM sets s JOIN workout_entries e ON e.id = s.entry_id
     WHERE e.date = ? ORDER BY s.entry_id, s.position, s.id`,
    date,
  );
  const setsByEntry = new Map<number, WorkoutSet[]>();
  for (const r of setRows) {
    const list = setsByEntry.get(r.entry_id) ?? [];
    list.push(mapSet(r));
    setsByEntry.set(r.entry_id, list);
  }
  const entries: DayEntry[] = entryRows.map((r) => ({
    id: r.entry_id,
    date: r.date,
    exerciseId: r.id,
    position: r.position,
    supersetId: r.superset_id,
    targetSets: r.target_sets,
    targetNote: r.target_note,
    exercise: mapExercise(r),
    sets: setsByEntry.get(r.entry_id) ?? [],
  }));

  const prSetIds = new Set<number>();
  const seen = new Set<number>();
  for (const entry of entries) {
    if (seen.has(entry.exerciseId) || entry.sets.length === 0) continue;
    seen.add(entry.exerciseId);
    const history = await getExerciseSets(db, entry.exerciseId, date);
    for (const id of computePrSetIds(entry.exercise.type, history)) prSetIds.add(id);
  }
  return { entries, prSetIds };
}

export async function getEntry(
  db: SQLiteDatabase,
  entryId: number,
): Promise<{ id: number; date: string; exerciseId: number; supersetId: number | null } | null> {
  const row = await db.getFirstAsync<{ id: number; date: string; exercise_id: number; superset_id: number | null }>(
    'SELECT id, date, exercise_id, superset_id FROM workout_entries WHERE id = ?',
    entryId,
  );
  return row ? { id: row.id, date: row.date, exerciseId: row.exercise_id, supersetId: row.superset_id } : null;
}

const INSERT_ENTRY = `INSERT INTO workout_entries
  (date, exercise_id, position, superset_id, target_sets, target_note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`;

export interface PlannedExercise {
  exerciseId: number;
  /** Items sharing the same group key become one superset. */
  group: number | null;
  targetSets: number | null;
  targetNote: string | null;
}

/** Appends planned exercises to a day, remapping groups to fresh superset ids. Not wrapped in a transaction. */
export async function appendPlanned(db: SQLiteDatabase, date: string, items: PlannedExercise[]): Promise<number[]> {
  const scope = dayScope(date);
  let position = await nextPosition(db, scope);
  let nextSs = await nextSupersetId(db, scope.table);
  const groups = new Map<number, number>();
  const ids: number[] = [];
  for (const item of items) {
    let supersetId: number | null = null;
    if (item.group != null) {
      if (!groups.has(item.group)) groups.set(item.group, nextSs++);
      supersetId = groups.get(item.group)!;
    }
    const res = await db.runAsync(
      INSERT_ENTRY,
      date,
      item.exerciseId,
      position++,
      supersetId,
      item.targetSets,
      item.targetNote,
      Date.now(),
    );
    ids.push(res.lastInsertRowId);
  }
  await normalize(db, scope);
  return ids;
}

/** Adds exercises to the end of a day. Returns the new entry ids. */
export async function addEntries(
  db: SQLiteDatabase,
  date: string,
  exerciseIds: number[],
  asSuperset = false,
): Promise<number[]> {
  return write(db, () =>
    appendPlanned(
      db,
      date,
      exerciseIds.map((exerciseId) => ({
        exerciseId,
        group: asSuperset && exerciseIds.length > 1 ? 1 : null,
        targetSets: null,
        targetNote: null,
      })),
    ),
  );
}

/** Adds new exercises to the day and links them into the superset of `entryId` (creating one if needed). */
export async function addExercisesToSuperset(
  db: SQLiteDatabase,
  entryId: number,
  exerciseIds: number[],
): Promise<number[]> {
  return write(db, async () => {
    const entry = await getEntry(db, entryId);
    if (!entry) throw new Error(t('error.entryMissing'));
    const scope = dayScope(entry.date);
    const ids = await appendPlanned(
      db,
      entry.date,
      exerciseIds.map((exerciseId) => ({ exerciseId, group: null, targetSets: null, targetNote: null })),
    );
    await linkItems(db, scope, [entryId, ...ids]);
    return ids;
  });
}

/** Links entries of a day into one superset (merging any supersets they already belong to). */
export async function linkEntries(db: SQLiteDatabase, date: string, entryIds: number[]): Promise<void> {
  if (entryIds.length < 2) return;
  await write(db, () => linkItems(db, dayScope(date), entryIds));
}

/** Joins an existing entry into another entry's superset. */
export async function joinSuperset(db: SQLiteDatabase, entryId: number, targetEntryId: number): Promise<void> {
  const entry = await getEntry(db, entryId);
  if (!entry) return;
  await linkEntries(db, entry.date, [entryId, targetEntryId]);
}

export async function unlinkEntries(db: SQLiteDatabase, date: string, entryIds: number[]): Promise<void> {
  await write(db, () => unlinkItems(db, dayScope(date), entryIds));
}

/** Moves the block (exercise or whole superset) containing `entryId` up or down. */
export async function moveBlock(db: SQLiteDatabase, date: string, entryId: number, delta: -1 | 1): Promise<void> {
  await write(db, () => moveBlockIn(db, dayScope(date), entryId, delta));
}

/** Moves an entry up or down inside its superset. */
export async function moveWithinSuperset(
  db: SQLiteDatabase,
  date: string,
  entryId: number,
  delta: -1 | 1,
): Promise<void> {
  await write(db, () => moveWithinIn(db, dayScope(date), entryId, delta));
}

/** Applies a full order from drag and drop. */
export async function setDayOrder(db: SQLiteDatabase, date: string, orderedEntryIds: number[]): Promise<void> {
  await write(db, () => setOrder(db, dayScope(date), orderedEntryIds));
}

export async function deleteEntries(db: SQLiteDatabase, date: string, entryIds: number[]): Promise<void> {
  await write(db, async () => {
    for (const id of entryIds) await db.runAsync('DELETE FROM workout_entries WHERE id = ?', id);
    await normalize(db, dayScope(date));
  });
}

export async function clearDay(db: SQLiteDatabase, date: string): Promise<void> {
  await write(db, async () => {
    await db.runAsync('DELETE FROM workout_entries WHERE date = ?', date);
  });
}

/**
 * Copies all exercises (with their supersets and targets) from one day to the end of another,
 * optionally with their set values. Set notes stay with the original workout.
 */
export async function copyDay(
  db: SQLiteDatabase,
  fromDate: string,
  toDate: string,
  includeSets: boolean,
): Promise<number> {
  return write(db, async () => {
    const entries = await db.getAllAsync<{
      id: number;
      exercise_id: number;
      superset_id: number | null;
      target_sets: number | null;
      target_note: string | null;
    }>(
      `SELECT id, exercise_id, superset_id, target_sets, target_note FROM workout_entries
       WHERE date = ? ORDER BY position, id`,
      fromDate,
    );
    const ids = await appendPlanned(
      db,
      toDate,
      entries.map((e) => ({
        exerciseId: e.exercise_id,
        group: e.superset_id,
        targetSets: e.target_sets,
        targetNote: e.target_note,
      })),
    );
    if (includeSets) {
      for (const [i, entry] of entries.entries()) {
        await db.runAsync(
          `INSERT INTO sets (entry_id, position, weight, reps, distance, duration, created_at)
           SELECT ?, position, weight, reps, distance, duration, ? FROM sets WHERE entry_id = ? ORDER BY position`,
          ids[i],
          Date.now(),
          entry.id,
        );
      }
    }
    return entries.length;
  });
}

export interface PastSuperset {
  date: string;
  exercises: ExerciseWithCategory[];
}

/** Distinct supersets from previous workouts, most recent first. */
export async function getRecentSupersets(db: SQLiteDatabase, beforeDate: string, limit = 20): Promise<PastSuperset[]> {
  const rows = await db.getAllAsync<ExerciseRow & { date: string; superset_id: number }>(
    `SELECT e.date, e.superset_id, x.id, x.name, x.category_id, x.type, x.notes, x.weight_unit,
            x.distance_unit, x.is_custom, c.name AS category_name, c.color AS category_color
     FROM workout_entries e JOIN exercises x ON x.id = e.exercise_id JOIN categories c ON c.id = x.category_id
     WHERE e.superset_id IS NOT NULL AND e.date < ?
     ORDER BY e.date DESC, e.superset_id, e.position`,
    beforeDate,
  );
  const groups = new Map<number, PastSuperset>();
  for (const r of rows) {
    const group = groups.get(r.superset_id) ?? { date: r.date, exercises: [] };
    group.exercises.push(mapExercise(r));
    groups.set(r.superset_id, group);
  }
  const seen = new Set<string>();
  const result: PastSuperset[] = [];
  for (const group of groups.values()) {
    if (group.exercises.length < 2) continue;
    const signature = group.exercises.map((e) => e.id).join(',');
    if (seen.has(signature)) continue;
    seen.add(signature);
    result.push(group);
    if (result.length >= limit) break;
  }
  return result;
}

// ---------------------------------------------------------------------------
// Sets
// ---------------------------------------------------------------------------

export interface SetValues {
  weight: number | null;
  reps: number | null;
  distance: number | null;
  duration: number | null;
  note?: string | null;
}

export async function addSet(db: SQLiteDatabase, entryId: number, values: SetValues): Promise<number> {
  return write(db, async () => {
    const row = await db.getFirstAsync<{ next: number }>(
      'SELECT COALESCE(MAX(position), -1) + 1 AS next FROM sets WHERE entry_id = ?',
      entryId,
    );
    const res = await db.runAsync(
      `INSERT INTO sets (entry_id, position, weight, reps, distance, duration, note, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      entryId,
      row?.next ?? 0,
      values.weight,
      values.reps,
      values.distance,
      values.duration,
      values.note ?? null,
      Date.now(),
    );
    return res.lastInsertRowId;
  });
}

export async function updateSet(db: SQLiteDatabase, setId: number, values: SetValues): Promise<void> {
  await write(db, async () => {
    await db.runAsync(
      'UPDATE sets SET weight = ?, reps = ?, distance = ?, duration = ?, note = ? WHERE id = ?',
      values.weight,
      values.reps,
      values.distance,
      values.duration,
      values.note ?? null,
      setId,
    );
  });
}

export async function deleteSet(db: SQLiteDatabase, setId: number): Promise<void> {
  await write(db, async () => {
    const row = await db.getFirstAsync<{ entry_id: number }>('SELECT entry_id FROM sets WHERE id = ?', setId);
    await db.runAsync('DELETE FROM sets WHERE id = ?', setId);
    if (!row) return;
    const rest = await db.getAllAsync<{ id: number }>(
      'SELECT id FROM sets WHERE entry_id = ? ORDER BY position, id',
      row.entry_id,
    );
    for (const [i, s] of rest.entries()) await db.runAsync('UPDATE sets SET position = ? WHERE id = ?', i, s.id);
  });
}

// ---------------------------------------------------------------------------
// Calendar & history
// ---------------------------------------------------------------------------

export interface WorkoutIndexRow {
  date: string;
  exerciseId: number;
  categoryId: number;
}

/** Every (date, exercise) pair that has been logged. Small enough to filter in memory. */
export async function getWorkoutIndex(db: SQLiteDatabase): Promise<WorkoutIndexRow[]> {
  const rows = await db.getAllAsync<{ date: string; exercise_id: number; category_id: number }>(
    `SELECT DISTINCT e.date, e.exercise_id, x.category_id
     FROM workout_entries e JOIN exercises x ON x.id = e.exercise_id ORDER BY e.date`,
  );
  return rows.map((r) => ({ date: r.date, exerciseId: r.exercise_id, categoryId: r.category_id }));
}

export interface WorkoutListEntry {
  entryId: number;
  date: string;
  exerciseId: number;
  name: string;
  categoryId: number;
  categoryColor: string;
  supersetId: number | null;
  setCount: number;
}

/** All entries with set counts, newest day first — used by the calendar list view. */
export async function getWorkoutList(db: SQLiteDatabase): Promise<WorkoutListEntry[]> {
  const rows = await db.getAllAsync<{
    entry_id: number;
    date: string;
    exercise_id: number;
    name: string;
    is_custom: number;
    category_id: number;
    category_color: string;
    superset_id: number | null;
    set_count: number;
  }>(
    `SELECT e.id AS entry_id, e.date, e.exercise_id, x.name, x.is_custom, x.category_id, c.color AS category_color,
            e.superset_id, COUNT(s.id) AS set_count
     FROM workout_entries e
     JOIN exercises x ON x.id = e.exercise_id
     JOIN categories c ON c.id = x.category_id
     LEFT JOIN sets s ON s.entry_id = e.id
     GROUP BY e.id ORDER BY e.date DESC, e.position, e.id`,
  );
  return rows.map((r) => ({
    entryId: r.entry_id,
    date: r.date,
    exerciseId: r.exercise_id,
    name: localizeExerciseName(r.name, !!r.is_custom),
    categoryId: r.category_id,
    categoryColor: r.category_color,
    supersetId: r.superset_id,
    setCount: r.set_count,
  }));
}

/** date → category colors trained that day, for dates in [start, end]. */
export async function getDayColors(db: SQLiteDatabase, start: string, end: string): Promise<Map<string, string[]>> {
  const rows = await db.getAllAsync<{ date: string; color: string }>(
    `SELECT e.date, c.color, MIN(e.position) AS first
     FROM workout_entries e JOIN exercises x ON x.id = e.exercise_id JOIN categories c ON c.id = x.category_id
     WHERE e.date BETWEEN ? AND ? GROUP BY e.date, c.id ORDER BY e.date, first`,
    start,
    end,
  );
  const map = new Map<string, string[]>();
  for (const r of rows) map.set(r.date, [...(map.get(r.date) ?? []), r.color]);
  return map;
}

/** Exercise ids ordered by when they were last logged, most recent first. */
export async function getRecentExerciseIds(db: SQLiteDatabase, limit = 30): Promise<number[]> {
  const rows = await db.getAllAsync<{ exercise_id: number }>(
    'SELECT exercise_id, MAX(date) AS last FROM workout_entries GROUP BY exercise_id ORDER BY last DESC LIMIT ?',
    limit,
  );
  return rows.map((r) => r.exercise_id);
}

export async function getMostRecentWorkoutDate(db: SQLiteDatabase, beforeDate: string): Promise<string | null> {
  const row = await db.getFirstAsync<{ date: string }>(
    'SELECT date FROM workout_entries WHERE date < ? ORDER BY date DESC LIMIT 1',
    beforeDate,
  );
  return row?.date ?? null;
}

export async function getStats(db: SQLiteDatabase): Promise<{ workouts: number; sets: number; exercises: number }> {
  const row = await db.getFirstAsync<{ workouts: number; sets: number; exercises: number }>(
    `SELECT (SELECT COUNT(DISTINCT date) FROM workout_entries) AS workouts,
            (SELECT COUNT(*) FROM sets) AS sets,
            (SELECT COUNT(*) FROM exercises) AS exercises`,
  );
  return row ?? { workouts: 0, sets: 0, exercises: 0 };
}
