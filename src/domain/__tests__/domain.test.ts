/**
 * @jest-environment node
 */
import { describe, expect, it } from '@jest/globals';

import { addDays, isDateKey, monthGrid, weekDays } from '@/domain/dates';
import { computePrSetIds, computeRepMaxes, computeRecords, metricsFor } from '@/domain/records';
import { groupBlocks } from '@/domain/supersets';
import {
  estimateOneRepMax,
  formatDuration,
  formatNumber,
  formatPace,
  kgTo,
  parseDecimal,
  parseDuration,
  toKg,
} from '@/domain/units';
import type { WorkoutSet } from '@/domain/types';

let nextId = 1;
const s = (v: Partial<WorkoutSet>): WorkoutSet => ({
  id: nextId++,
  entryId: 1,
  position: 0,
  weight: null,
  reps: null,
  distance: null,
  duration: null,
  note: null,
  ...v,
});

describe('units', () => {
  it('parses and formats durations', () => {
    expect(parseDuration('90')).toBe(90);
    expect(parseDuration('1:30')).toBe(90);
    expect(parseDuration('1:02:05')).toBe(3725);
    expect(parseDuration('1:x')).toBeNull();
    expect(parseDuration('')).toBeNull();
    expect(formatDuration(75)).toBe('1:15');
    expect(formatDuration(3725)).toBe('1:02:05');
  });

  it('parses decimals with either separator', () => {
    expect(parseDecimal('22.5')).toBe(22.5);
    expect(parseDecimal('22,5')).toBe(22.5);
    expect(parseDecimal('abc')).toBeNull();
    expect(parseDecimal('.')).toBeNull();
  });

  it('converts kg/lb without visible drift', () => {
    expect(formatNumber(kgTo(toKg(45, 'lb'), 'lb'))).toBe('45');
    expect(formatNumber(20)).toBe('20');
    expect(formatNumber(22.5)).toBe('22.5');
  });

  it('computes 1RM and pace', () => {
    expect(estimateOneRepMax(100, 1)).toBe(100);
    expect(estimateOneRepMax(100, 10)).toBeCloseTo(133.33, 1);
    expect(formatPace(1500, 5000, 'km')).toBe('5:00 /km');
  });
});

describe('personal records', () => {
  it('uses dominance for weight & reps', () => {
    const sets = [
      s({ weight: 100, reps: 5 }),
      s({ weight: 100, reps: 5 }),
      s({ weight: 95, reps: 8 }),
      s({ weight: 90, reps: 6 }),
    ];
    const prs = computePrSetIds('weight_reps', sets);
    expect([...prs]).toEqual([sets[0].id, sets[2].id]);
  });

  it('treats faster time as better for distance & time', () => {
    const sets = [
      s({ distance: 5000, duration: 1600 }),
      s({ distance: 5000, duration: 1500 }), // faster → PR
      s({ distance: 5000, duration: 1700 }), // slower → no
      s({ distance: 10000, duration: 3600 }), // longer → PR
    ];
    const prs = computePrSetIds('distance_time', sets);
    expect([...prs]).toEqual([sets[0].id, sets[1].id, sets[3].id]);
  });

  it('builds records and rep maxes', () => {
    const dated = [
      { ...s({ weight: 100, reps: 5 }), date: '2026-12-01' },
      { ...s({ weight: 80, reps: 12 }), date: '2026-12-02' },
    ];
    const records = computeRecords('weight_reps', dated);
    expect(records.find((r) => r.field === 'weight')?.value).toBe(100);
    expect(records.find((r) => r.field === 'reps')?.value).toBe(12);
    const rm = computeRepMaxes(dated, 12);
    expect(rm.find((r) => r.reps === 5)?.weight).toBe(100);
    expect(rm.find((r) => r.reps === 6)?.weight).toBe(80);
    expect(metricsFor('time').map((m) => m.id)).toEqual(['duration']);
  });
});

describe('dates', () => {
  it('lays out a month grid for both week starts', () => {
    // 1 Dec 2026 is a Tuesday.
    expect(monthGrid(2026, 11, 0)[0].slice(0, 3)).toEqual([null, null, '2026-12-01']);
    expect(monthGrid(2026, 11, 1)[0].slice(0, 2)).toEqual([null, '2026-12-01']);
    expect(weekDays('2026-12-13', 1)[0]).toBe('2026-12-07');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(isDateKey('2026-02-30')).toBe(false);
  });
});

describe('supersets', () => {
  it('gathers members into the first member block and dissolves singletons', () => {
    const blocks = groupBlocks([
      { id: 1, supersetId: 7 },
      { id: 2, supersetId: null },
      { id: 3, supersetId: 7 },
      { id: 4, supersetId: 9 },
    ]);
    expect(blocks.map((b) => b.entries.map((e) => e.id))).toEqual([[1, 3], [2], [4]]);
    expect(blocks[2].supersetId).toBeNull();
  });
});
