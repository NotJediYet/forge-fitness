import type { SQLiteDatabase } from 'expo-sqlite';

import type { Routine, RoutineItem } from '@/domain/types';
import { localizeExerciseName, t } from '@/i18n';

import {
  linkItems,
  moveWithinSuperset,
  nextPosition,
  nextSupersetId,
  normalize,
  routineScope,
  setOrder,
  unlinkItems,
} from './ordering';
import { appendPlanned, mapExercise, type ExerciseRow } from './repo';
import { write } from './tx';

interface RoutineRow {
  id: number;
  name: string;
  notes: string | null;
  last_used_at: number | null;
}

const mapRoutine = (r: RoutineRow): Routine => ({
  id: r.id,
  name: r.name,
  notes: r.notes,
  lastUsedAt: r.last_used_at,
});

export interface RoutineSummary extends Routine {
  exerciseCount: number;
  totalSets: number;
  /** Category colors in exercise order (unique). */
  colors: string[];
  /** First few exercise names, for previews. */
  preview: string[];
}

export async function listRoutines(db: SQLiteDatabase): Promise<RoutineSummary[]> {
  const routines = await db.getAllAsync<RoutineRow>(
    'SELECT id, name, notes, last_used_at FROM routines ORDER BY COALESCE(last_used_at, created_at) DESC, id DESC',
  );
  const items = await db.getAllAsync<{
    routine_id: number;
    name: string;
    is_custom: number;
    color: string;
    target_sets: number | null;
  }>(
    `SELECT r.routine_id, x.name, x.is_custom, c.color, r.target_sets
     FROM routine_exercises r JOIN exercises x ON x.id = r.exercise_id JOIN categories c ON c.id = x.category_id
     ORDER BY r.routine_id, r.position, r.id`,
  );
  const byRoutine = new Map<number, typeof items>();
  for (const it of items) byRoutine.set(it.routine_id, [...(byRoutine.get(it.routine_id) ?? []), it]);
  return routines.map((r) => {
    const list = byRoutine.get(r.id) ?? [];
    return {
      ...mapRoutine(r),
      exerciseCount: list.length,
      totalSets: list.reduce((a, it) => a + (it.target_sets ?? 0), 0),
      colors: [...new Set(list.map((it) => it.color))],
      preview: list.slice(0, 4).map((it) => localizeExerciseName(it.name, !!it.is_custom)),
    };
  });
}

export async function getRoutine(
  db: SQLiteDatabase,
  id: number,
): Promise<{ routine: Routine; items: RoutineItem[] } | null> {
  const row = await db.getFirstAsync<RoutineRow>('SELECT id, name, notes, last_used_at FROM routines WHERE id = ?', id);
  if (!row) return null;
  const rows = await db.getAllAsync<
    ExerciseRow & {
      item_id: number;
      position: number;
      superset_id: number | null;
      target_sets: number | null;
      target_note: string | null;
    }
  >(
    `SELECT r.id AS item_id, r.position, r.superset_id, r.target_sets, r.target_note,
            x.id, x.name, x.category_id, x.type, x.notes, x.weight_unit, x.distance_unit, x.is_custom,
            c.name AS category_name, c.color AS category_color
     FROM routine_exercises r
     JOIN exercises x ON x.id = r.exercise_id
     JOIN categories c ON c.id = x.category_id
     WHERE r.routine_id = ? ORDER BY r.position, r.id`,
    id,
  );
  return {
    routine: mapRoutine(row),
    items: rows.map((r) => ({
      id: r.item_id,
      routineId: id,
      exerciseId: r.id,
      position: r.position,
      supersetId: r.superset_id,
      targetSets: r.target_sets,
      targetNote: r.target_note,
      exercise: mapExercise(r),
    })),
  };
}

export interface RoutineDraftItem {
  exerciseId: number;
  /** Items sharing the same group key become one superset. */
  group: number | null;
  targetSets: number | null;
  targetNote: string | null;
}

const DEFAULT_TARGET_SETS = 3;

async function appendItems(db: SQLiteDatabase, routineId: number, items: RoutineDraftItem[]): Promise<number[]> {
  const scope = routineScope(routineId);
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
      `INSERT INTO routine_exercises (routine_id, exercise_id, position, superset_id, target_sets, target_note)
       VALUES (?, ?, ?, ?, ?, ?)`,
      routineId,
      item.exerciseId,
      position++,
      supersetId,
      item.targetSets,
      item.targetNote,
    );
    ids.push(res.lastInsertRowId);
  }
  await normalize(db, scope);
  return ids;
}

export async function createRoutine(db: SQLiteDatabase, name: string, items: RoutineDraftItem[] = []): Promise<number> {
  return write(db, async () => {
    const res = await db.runAsync('INSERT INTO routines (name, created_at) VALUES (?, ?)', name, Date.now());
    if (items.length) await appendItems(db, res.lastInsertRowId, items);
    return res.lastInsertRowId;
  });
}

export async function updateRoutine(
  db: SQLiteDatabase,
  id: number,
  fields: { name: string; notes: string | null },
): Promise<void> {
  await write(db, async () => {
    await db.runAsync('UPDATE routines SET name = ?, notes = ? WHERE id = ?', fields.name, fields.notes, id);
  });
}

export async function deleteRoutine(db: SQLiteDatabase, id: number): Promise<void> {
  await write(db, async () => {
    await db.runAsync('DELETE FROM routines WHERE id = ?', id);
  });
}

export async function duplicateRoutine(db: SQLiteDatabase, id: number): Promise<number> {
  const data = await getRoutine(db, id);
  if (!data) throw new Error(t('error.routineMissing'));
  return createRoutine(
    db,
    t('routine.copyName', { name: data.routine.name }),
    data.items.map((it) => ({
      exerciseId: it.exerciseId,
      group: it.supersetId,
      targetSets: it.targetSets,
      targetNote: it.targetNote,
    })),
  );
}

export async function addRoutineExercises(
  db: SQLiteDatabase,
  routineId: number,
  exerciseIds: number[],
  asSuperset = false,
): Promise<number[]> {
  return write(db, () =>
    appendItems(
      db,
      routineId,
      exerciseIds.map((exerciseId) => ({
        exerciseId,
        group: asSuperset && exerciseIds.length > 1 ? 1 : null,
        targetSets: DEFAULT_TARGET_SETS,
        targetNote: null,
      })),
    ),
  );
}

export async function updateRoutineItem(
  db: SQLiteDatabase,
  itemId: number,
  fields: { targetSets: number | null; targetNote: string | null },
): Promise<void> {
  await write(db, async () => {
    await db.runAsync(
      'UPDATE routine_exercises SET target_sets = ?, target_note = ? WHERE id = ?',
      fields.targetSets,
      fields.targetNote,
      itemId,
    );
  });
}

export async function removeRoutineItems(db: SQLiteDatabase, routineId: number, itemIds: number[]): Promise<void> {
  await write(db, async () => {
    for (const id of itemIds) await db.runAsync('DELETE FROM routine_exercises WHERE id = ?', id);
    await normalize(db, routineScope(routineId));
  });
}

export async function linkRoutineItems(db: SQLiteDatabase, routineId: number, itemIds: number[]): Promise<void> {
  await write(db, () => linkItems(db, routineScope(routineId), itemIds));
}

export async function unlinkRoutineItems(db: SQLiteDatabase, routineId: number, itemIds: number[]): Promise<void> {
  await write(db, () => unlinkItems(db, routineScope(routineId), itemIds));
}

export async function setRoutineOrder(db: SQLiteDatabase, routineId: number, orderedItemIds: number[]): Promise<void> {
  await write(db, () => setOrder(db, routineScope(routineId), orderedItemIds));
}

export async function moveRoutineItemWithinSuperset(
  db: SQLiteDatabase,
  routineId: number,
  itemId: number,
  delta: -1 | 1,
): Promise<void> {
  await write(db, () => moveWithinSuperset(db, routineScope(routineId), itemId, delta));
}

/** Adds a routine's exercises (with supersets and targets) to the end of a day. Returns the new entry ids. */
export async function startRoutine(db: SQLiteDatabase, routineId: number, date: string): Promise<number[]> {
  const data = await getRoutine(db, routineId);
  if (!data) throw new Error(t('error.routineMissing'));
  return write(db, async () => {
    const ids = await appendPlanned(
      db,
      date,
      data.items.map((it) => ({
        exerciseId: it.exerciseId,
        group: it.supersetId,
        targetSets: it.targetSets,
        targetNote: it.targetNote,
      })),
    );
    await db.runAsync('UPDATE routines SET last_used_at = ? WHERE id = ?', Date.now(), routineId);
    return ids;
  });
}
