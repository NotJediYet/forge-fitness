/**
 * @jest-environment node
 */
import { describe, expect, it } from '@jest/globals';

import { exportBackup, importBackup } from '@/db/backup';
import { addEntries, addSet, deleteExercise, getDay, listExercises, setDayOrder, updateSet } from '@/db/repo';
import {
  addRoutineExercises,
  createRoutine,
  deleteRoutine,
  duplicateRoutine,
  getRoutine,
  linkRoutineItems,
  listRoutines,
  removeRoutineItems,
  setRoutineOrder,
  startRoutine,
  unlinkRoutineItems,
  updateRoutineItem,
} from '@/db/routines';
import { migrateDbIfNeeded } from '@/db/schema';
import { groupBlocks } from '@/domain/supersets';
import { createTestDb } from '@/test/node-sqlite-db';

async function setup() {
  const db = createTestDb();
  await migrateDbIfNeeded(db);
  const exercises = await listExercises(db);
  const id = (name: string) => exercises.find((e) => e.name === name)!.id;
  return { db, id };
}

describe('set notes', () => {
  it('stores, edits and clears a note per set', async () => {
    const { db, id } = await setup();
    const [entry] = await addEntries(db, '2026-12-14', [id('Chin Up')]);
    const setId = await addSet(db, entry, { weight: 0, reps: 10, distance: null, duration: null, note: 'strict form' });
    expect((await getDay(db, '2026-12-14')).entries[0].sets[0].note).toBe('strict form');
    await updateSet(db, setId, { weight: 5, reps: 8, distance: null, duration: null, note: null });
    expect((await getDay(db, '2026-12-14')).entries[0].sets[0]).toMatchObject({ weight: 5, note: null });
  });
});

describe('drag and drop order', () => {
  it('applies a full order while keeping supersets together', async () => {
    const { db, id } = await setup();
    const date = '2026-12-14';
    const [a, b] = await addEntries(db, date, [id('Barbell Curl'), id('Rope Push Down')], true);
    const [c] = await addEntries(db, date, [id('Plank')]);
    // Drop the plank first; superset members follow in their block.
    await setDayOrder(db, date, [c, a, b]);
    const day = await getDay(db, date);
    expect(day.entries.map((e) => e.id)).toEqual([c, a, b]);
    expect(groupBlocks(day.entries).map((bl) => bl.entries.length)).toEqual([1, 2]);
  });
});

describe('routines', () => {
  it('builds a routine with supersets and targets, then starts it on a day', async () => {
    const { db, id } = await setup();
    const routineId = await createRoutine(db, 'Push day');
    const [bench] = await addRoutineExercises(db, routineId, [id('Flat Barbell Bench Press')]);
    const [fly, dip] = await addRoutineExercises(db, routineId, [
      id('Seated Machine Fly'),
      id('Parallel Bar Triceps Dip'),
    ]);
    await linkRoutineItems(db, routineId, [fly, dip]);
    await updateRoutineItem(db, bench, { targetSets: 5, targetNote: '5 × 5 @ 80 kg' });

    let routine = (await getRoutine(db, routineId))!;
    expect(routine.items.map((i) => i.id)).toEqual([bench, fly, dip]);
    expect(routine.items[0]).toMatchObject({ targetSets: 5, targetNote: '5 × 5 @ 80 kg' });
    expect(routine.items[1].supersetId).not.toBeNull();
    expect(routine.items[1].supersetId).toBe(routine.items[2].supersetId);

    await setRoutineOrder(db, routineId, [fly, dip, bench]);
    routine = (await getRoutine(db, routineId))!;
    expect(routine.items.map((i) => i.id)).toEqual([fly, dip, bench]);

    const entryIds = await startRoutine(db, routineId, '2026-12-15');
    const day = await getDay(db, '2026-12-15');
    expect(day.entries.map((e) => e.id)).toEqual(entryIds);
    expect(day.entries.map((e) => e.exercise.name)).toEqual([
      'Seated Machine Fly',
      'Parallel Bar Triceps Dip',
      'Flat Barbell Bench Press',
    ]);
    expect(day.entries[0].supersetId).not.toBeNull();
    expect(day.entries[0].supersetId).toBe(day.entries[1].supersetId);
    expect(day.entries[2]).toMatchObject({ targetSets: 5, targetNote: '5 × 5 @ 80 kg', supersetId: null });

    const [summary] = await listRoutines(db);
    expect(summary).toMatchObject({ name: 'Push day', exerciseCount: 3, totalSets: 11 });
    expect(summary.lastUsedAt).not.toBeNull();
  });

  it('unlinks, removes, duplicates and survives exercise deletion', async () => {
    const { db, id } = await setup();
    const routineId = await createRoutine(db, 'Legs');
    const [squat, press, curl] = await addRoutineExercises(
      db,
      routineId,
      [id('Barbell Squat'), id('Leg Press'), id('Seated Leg Curl Machine')],
      true,
    );
    await unlinkRoutineItems(db, routineId, [curl]);
    let r = (await getRoutine(db, routineId))!;
    expect(r.items.find((i) => i.id === curl)?.supersetId).toBeNull();
    expect(r.items.find((i) => i.id === squat)?.supersetId).not.toBeNull();

    await removeRoutineItems(db, routineId, [press]);
    r = (await getRoutine(db, routineId))!;
    expect(r.items.map((i) => i.id)).toEqual([squat, curl]);
    expect(r.items.every((i) => i.supersetId == null)).toBe(true); // single-member superset dissolved

    const copyId = await duplicateRoutine(db, routineId);
    expect((await getRoutine(db, copyId))!.routine.name).toBe('Legs (copy)');

    await deleteExercise(db, id('Barbell Squat'));
    r = (await getRoutine(db, routineId))!;
    expect(r.items.map((i) => i.exercise.name)).toEqual(['Seated Leg Curl Machine']);
    expect(r.items[0].position).toBe(0);

    await deleteRoutine(db, routineId);
    expect(await getRoutine(db, routineId)).toBeNull();
  });

  it('round-trips routines and notes through backups and still imports v1 backups', async () => {
    const { db, id } = await setup();
    const routineId = await createRoutine(db, 'Pull');
    await addRoutineExercises(db, routineId, [id('Pull Up'), id('Barbell Row')], true);
    const [entry] = await addEntries(db, '2026-12-01', [id('Deadlift')]);
    await addSet(db, entry, { weight: 180, reps: 3, distance: null, duration: null, note: 'belt' });
    const json = await exportBackup(db);

    const fresh = createTestDb();
    await migrateDbIfNeeded(fresh);
    await importBackup(fresh, json);
    expect((await getRoutine(fresh, routineId))!.items).toHaveLength(2);
    expect((await getDay(fresh, '2026-12-01')).entries[0].sets[0].note).toBe('belt');

    // A version-1 file has no routines, notes or targets.
    const v1 = JSON.parse(json);
    v1.version = 1;
    delete v1.routines;
    delete v1.routine_exercises;
    for (const s of v1.sets) delete s.note;
    for (const w of v1.workout_entries) {
      delete w.target_sets;
      delete w.target_note;
    }
    await importBackup(fresh, JSON.stringify(v1));
    expect(await listRoutines(fresh)).toHaveLength(0);
    expect((await getDay(fresh, '2026-12-01')).entries[0].sets[0]).toMatchObject({ weight: 180, note: null });
  });
});
