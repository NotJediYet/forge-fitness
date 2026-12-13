import type { SQLiteDatabase } from 'expo-sqlite';

import { flattenBlocks, groupBlocks } from '@/domain/supersets';

/**
 * Ordered, superset-groupable lists: a workout day's entries and a routine's exercises share the same rules.
 * Table and column names come only from these constants, never from user input.
 */
export type Scope =
  | { table: 'workout_entries'; column: 'date'; value: string }
  | { table: 'routine_exercises'; column: 'routine_id'; value: number };

export const dayScope = (date: string): Scope => ({ table: 'workout_entries', column: 'date', value: date });
export const routineScope = (routineId: number): Scope => ({
  table: 'routine_exercises',
  column: 'routine_id',
  value: routineId,
});

interface Row {
  id: number;
  superset_id: number | null;
  position: number;
}

async function rowsIn(db: SQLiteDatabase, s: Scope): Promise<Row[]> {
  return db.getAllAsync<Row>(
    `SELECT id, superset_id, position FROM ${s.table} WHERE ${s.column} = ? ORDER BY position, id`,
    s.value,
  );
}

const toGroupable = (rows: Row[]) => rows.map((r) => ({ id: r.id, supersetId: r.superset_id }));

export async function nextSupersetId(db: SQLiteDatabase, table: Scope['table']): Promise<number> {
  const row = await db.getFirstAsync<{ next: number }>(
    `SELECT COALESCE(MAX(superset_id), 0) + 1 AS next FROM ${table}`,
  );
  return row?.next ?? 1;
}

export async function nextPosition(db: SQLiteDatabase, s: Scope): Promise<number> {
  const row = await db.getFirstAsync<{ next: number }>(
    `SELECT COALESCE(MAX(position), -1) + 1 AS next FROM ${s.table} WHERE ${s.column} = ?`,
    s.value,
  );
  return row?.next ?? 0;
}

async function writeOrder(db: SQLiteDatabase, s: Scope, orderedIds: number[], current?: Row[]): Promise<void> {
  const currentPos = new Map(current?.map((r) => [r.id, r.position]));
  for (const [index, id] of orderedIds.entries()) {
    if (currentPos.get(id) === index) continue;
    await db.runAsync(`UPDATE ${s.table} SET position = ? WHERE id = ?`, index, id);
  }
}

/**
 * Re-numbers positions to 0..n-1, keeps superset members contiguous,
 * and dissolves supersets with a single remaining member.
 */
export async function normalize(db: SQLiteDatabase, s: Scope): Promise<void> {
  const rows = await rowsIn(db, s);
  const counts = new Map<number, number>();
  for (const r of rows) if (r.superset_id != null) counts.set(r.superset_id, (counts.get(r.superset_id) ?? 0) + 1);
  for (const r of rows) {
    if (r.superset_id != null && (counts.get(r.superset_id) ?? 0) < 2) {
      await db.runAsync(`UPDATE ${s.table} SET superset_id = NULL WHERE id = ?`, r.id);
      r.superset_id = null;
    }
  }
  await writeOrder(db, s, flattenBlocks(groupBlocks(toGroupable(rows))), rows);
}

/** Links items into one superset, merging any supersets they already belong to. */
export async function linkItems(db: SQLiteDatabase, s: Scope, ids: number[]): Promise<void> {
  if (ids.length < 2) return;
  const rows = await rowsIn(db, s);
  const selected = new Set(ids);
  const merge = new Set(rows.filter((r) => selected.has(r.id) && r.superset_id != null).map((r) => r.superset_id!));
  const target = await nextSupersetId(db, s.table);
  for (const r of rows) {
    if (selected.has(r.id) || (r.superset_id != null && merge.has(r.superset_id))) {
      await db.runAsync(`UPDATE ${s.table} SET superset_id = ? WHERE id = ?`, target, r.id);
    }
  }
  await normalize(db, s);
}

/** Removes items from their supersets, placing them right after their former group. */
export async function unlinkItems(db: SQLiteDatabase, s: Scope, ids: number[]): Promise<void> {
  const rows = await rowsIn(db, s);
  const selected = new Set(ids);
  const ordered: number[] = [];
  for (const block of groupBlocks(toGroupable(rows))) {
    const linked = block.supersetId != null;
    ordered.push(...block.entries.filter((e) => !linked || !selected.has(e.id)).map((e) => e.id));
    ordered.push(...block.entries.filter((e) => linked && selected.has(e.id)).map((e) => e.id));
  }
  for (const id of ids) await db.runAsync(`UPDATE ${s.table} SET superset_id = NULL WHERE id = ?`, id);
  await writeOrder(db, s, ordered);
  await normalize(db, s);
}

/** Moves the block (single item or whole superset) containing `id` up or down. */
export async function moveBlock(db: SQLiteDatabase, s: Scope, id: number, delta: -1 | 1): Promise<void> {
  const rows = await rowsIn(db, s);
  const blocks = groupBlocks(toGroupable(rows));
  const index = blocks.findIndex((b) => b.entries.some((e) => e.id === id));
  const target = index + delta;
  if (index < 0 || target < 0 || target >= blocks.length) return;
  [blocks[index], blocks[target]] = [blocks[target], blocks[index]];
  await writeOrder(db, s, flattenBlocks(blocks), rows);
}

/** Moves an item up or down inside its superset. */
export async function moveWithinSuperset(db: SQLiteDatabase, s: Scope, id: number, delta: -1 | 1): Promise<void> {
  const rows = await rowsIn(db, s);
  const blocks = groupBlocks(toGroupable(rows));
  const block = blocks.find((b) => b.entries.some((e) => e.id === id));
  if (!block || block.supersetId == null) return;
  const i = block.entries.findIndex((e) => e.id === id);
  const j = i + delta;
  if (j < 0 || j >= block.entries.length) return;
  [block.entries[i], block.entries[j]] = [block.entries[j], block.entries[i]];
  await writeOrder(db, s, flattenBlocks(blocks), rows);
}

/** Applies an explicit order (e.g. from drag and drop). Unknown ids are ignored; missing ones keep their order at the end. */
export async function setOrder(db: SQLiteDatabase, s: Scope, orderedIds: number[]): Promise<void> {
  const rows = await rowsIn(db, s);
  const known = new Set(rows.map((r) => r.id));
  const wanted = orderedIds.filter((id) => known.has(id));
  const rest = rows.map((r) => r.id).filter((id) => !wanted.includes(id));
  await writeOrder(db, s, [...wanted, ...rest], rows);
  await normalize(db, s);
}
