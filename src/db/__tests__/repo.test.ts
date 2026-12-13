/**
 * @jest-environment node
 */
import { describe, expect, it } from '@jest/globals';

import { exportBackup, importBackup } from '@/db/backup';
import {
  addEntries,
  addExercisesToSuperset,
  addSet,
  clearDay,
  copyDay,
  createCategory,
  deleteCategory,
  deleteEntries,
  deleteExercise,
  getDay,
  getRecentSupersets,
  getStats,
  linkEntries,
  listCategories,
  listExercises,
  moveBlock,
  unlinkEntries,
} from '@/db/repo';
import { migrateDbIfNeeded } from '@/db/schema';
import { groupBlocks } from '@/domain/supersets';
import { createTestDb } from '@/test/node-sqlite-db';

async function setup() {
  const db = createTestDb();
  await migrateDbIfNeeded(db);
  const exercises = await listExercises(db);
  const byName = (name: string) => {
    const e = exercises.find((x) => x.name === name);
    if (!e) throw new Error(`seed exercise missing: ${name}`);
    return e.id;
  };
  return { db, byName };
}

const set = (weight: number, reps: number) => ({ weight, reps, distance: null, duration: null });

describe('schema & seed', () => {
  it('seeds the muscle-group categories and common exercises once', async () => {
    const { db } = await setup();
    await migrateDbIfNeeded(db); // idempotent
    const categories = await listCategories(db);
    expect(categories.map((c) => c.name)).toEqual([
      'Abs',
      'Back',
      'Biceps',
      'Cardio',
      'Chest',
      'Legs',
      'Shoulders',
      'Triceps',
    ]);
    expect(categories.every((c) => c.exerciseCount > 0)).toBe(true);
    const exercises = await listExercises(db);
    expect(exercises.find((e) => e.name === 'Plank')?.type).toBe('time');
    expect(exercises.find((e) => e.name === 'Running (Outdoor)')?.type).toBe('distance_time');
  });
});

describe('workout days', () => {
  it('logs sets and flags personal records across days', async () => {
    const { db, byName } = await setup();
    const bench = byName('Flat Barbell Bench Press');
    const [day1] = await addEntries(db, '2026-12-01', [bench]);
    await addSet(db, day1, set(100, 5));
    const [day2] = await addEntries(db, '2026-12-08', [bench]);
    const same = await addSet(db, day2, set(100, 5));
    const moreReps = await addSet(db, day2, set(100, 6));
    const lighter = await addSet(db, day2, set(90, 6));
    const lighterMoreReps = await addSet(db, day2, set(90, 10));

    const { entries, prSetIds } = await getDay(db, '2026-12-08');
    expect(entries).toHaveLength(1);
    expect(entries[0].sets.map((s) => s.position)).toEqual([0, 1, 2, 3]);
    expect(prSetIds.has(same)).toBe(false);
    expect(prSetIds.has(moreReps)).toBe(true);
    expect(prSetIds.has(lighter)).toBe(false);
    expect(prSetIds.has(lighterMoreReps)).toBe(true);
  });

  it('creates, merges and dissolves supersets keeping members contiguous', async () => {
    const { db, byName } = await setup();
    const date = '2026-12-10';
    const [a, b, c] = await addEntries(db, date, [
      byName('Lateral Dumbbell Raise'),
      byName('Seated Dumbbell Press'),
      byName('Dumbbell Hammer Curl'),
    ]);

    await linkEntries(db, date, [a, c]);
    let day = await getDay(db, date);
    expect(day.entries.map((e) => e.id)).toEqual([a, c, b]);
    let blocks = groupBlocks(day.entries);
    expect(blocks).toHaveLength(2);
    expect(blocks[0].entries.map((e) => e.id)).toEqual([a, c]);

    // Joining b merges it into the existing superset.
    await linkEntries(db, date, [b, a]);
    day = await getDay(db, date);
    expect(new Set(day.entries.map((e) => e.supersetId)).size).toBe(1);

    // Removing two of three members dissolves the superset entirely.
    await unlinkEntries(db, date, [b, c]);
    day = await getDay(db, date);
    expect(day.entries.every((e) => e.supersetId == null)).toBe(true);

    // Adding new exercises into a superset of a standalone entry creates one.
    const [d] = await addExercisesToSuperset(db, a, [byName('Rear Delt Machine Fly')]);
    day = await getDay(db, date);
    blocks = groupBlocks(day.entries);
    expect(blocks[0].entries.map((e) => e.id)).toEqual([a, d]);
  });

  it('moves whole blocks and deletes entries', async () => {
    const { db, byName } = await setup();
    const date = '2026-12-11';
    const [a, b, c] = await addEntries(db, date, [byName('Barbell Squat'), byName('Leg Press'), byName('Plank')]);
    await linkEntries(db, date, [a, b]);
    await moveBlock(db, date, c, -1);
    let day = await getDay(db, date);
    expect(day.entries.map((e) => e.id)).toEqual([c, a, b]);

    await deleteEntries(db, date, [a]);
    day = await getDay(db, date);
    expect(day.entries.map((e) => e.id)).toEqual([c, b]);
    expect(day.entries.every((e) => e.supersetId == null)).toBe(true);
    expect(day.entries.map((e) => e.position)).toEqual([0, 1]);
  });

  it('copies a workout with its supersets and sets', async () => {
    const { db, byName } = await setup();
    const [a, b] = await addEntries(db, '2026-12-05', [byName('Barbell Curl'), byName('Rope Push Down')], true);
    await addSet(db, a, set(30, 10));
    await addSet(db, b, set(25, 12));

    await copyDay(db, '2026-12-05', '2026-12-13', true);
    const copied = await getDay(db, '2026-12-13');
    const original = await getDay(db, '2026-12-05');
    expect(copied.entries.map((e) => e.exerciseId)).toEqual(original.entries.map((e) => e.exerciseId));
    expect(copied.entries[0].supersetId).not.toBeNull();
    expect(copied.entries[0].supersetId).toBe(copied.entries[1].supersetId);
    expect(copied.entries[0].supersetId).not.toBe(original.entries[0].supersetId);
    expect(copied.entries[1].sets[0]).toMatchObject({ weight: 25, reps: 12 });

    const recent = await getRecentSupersets(db, '2026-12-20');
    expect(recent).toHaveLength(1); // identical supersets are de-duplicated
    expect(recent[0].exercises.map((e) => e.name)).toEqual(['Barbell Curl', 'Rope Push Down']);

    await clearDay(db, '2026-12-13');
    expect((await getDay(db, '2026-12-13')).entries).toHaveLength(0);
  });
});

describe('library', () => {
  it('protects non-empty categories and cascades exercise deletes', async () => {
    const { db, byName } = await setup();
    const abs = (await listCategories(db)).find((c) => c.name === 'Abs')!;
    await expect(deleteCategory(db, abs.id)).rejects.toThrow(/Move or delete/);

    const id = await createCategory(db, 'Forearms', '#C08457');
    await expect(createCategory(db, 'forearms', '#C08457')).rejects.toThrow(/already exists/);
    await deleteCategory(db, id);

    const crunch = byName('Crunch');
    const [entry] = await addEntries(db, '2026-12-12', [crunch]);
    await addSet(db, entry, { weight: null, reps: 20, distance: null, duration: null });
    await deleteExercise(db, crunch);
    expect((await getDay(db, '2026-12-12')).entries).toHaveLength(0);
    expect((await getStats(db)).sets).toBe(0);
  });
});

describe('backup', () => {
  it('round-trips all data and rejects invalid files without touching existing data', async () => {
    const { db, byName } = await setup();
    const [entry] = await addEntries(db, '2026-12-01', [byName('Deadlift')]);
    await addSet(db, entry, set(180, 3));
    const json = await exportBackup(db);

    const fresh = createTestDb();
    await migrateDbIfNeeded(fresh);
    const result = await importBackup(fresh, json);
    expect(result).toEqual({ workouts: 1, sets: 1 });
    expect((await getDay(fresh, '2026-12-01')).entries[0].sets[0]).toMatchObject({ weight: 180, reps: 3 });

    const tampered = JSON.parse(json);
    tampered.exercises[0].type = 'rm -rf';
    await expect(importBackup(fresh, JSON.stringify(tampered))).rejects.toThrow(/unknown type/);
    await expect(importBackup(fresh, '{not json')).rejects.toThrow(/not valid JSON/);
    expect((await getStats(fresh)).sets).toBe(1);
  });
});
