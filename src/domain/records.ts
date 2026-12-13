import { t } from '@/i18n';

import { getExerciseType } from './exerciseTypes';
import { estimateOneRepMax } from './units';
import type { ExerciseType, SetField, WorkoutSet } from './types';

/** A set with the date it was performed on, in chronological order. */
export interface DatedSet extends WorkoutSet {
  date: string;
}

function value(set: WorkoutSet, field: SetField): number {
  return set[field] ?? 0;
}

function isEmpty(set: WorkoutSet, fields: SetField[]): boolean {
  return fields.every((f) => !value(set, f));
}

/**
 * Returns the ids of sets that were personal records at the time they were performed.
 * A set is a PR when no earlier set is at least as good on every PR dimension
 * (e.g. for weight & reps: no earlier set had both ≥ weight and ≥ reps).
 * `sets` must be in chronological order.
 */
export function computePrSetIds(type: ExerciseType, sets: WorkoutSet[]): Set<number> {
  const def = getExerciseType(type);
  const dims = def.prFields;
  const fields = dims.map((d) => d.field);
  const frontier: WorkoutSet[] = [];
  const prs = new Set<number>();

  const atLeastAsGood = (a: WorkoutSet, b: WorkoutSet) =>
    dims.every(({ field, better }) =>
      better === 'higher' ? value(a, field) >= value(b, field) : value(a, field) <= value(b, field),
    );

  for (const set of sets) {
    if (isEmpty(set, fields)) continue;
    // "lower is better" dimensions only count when the set also has the higher-is-better values.
    if (dims.some((d) => d.better === 'lower' && !value(set, d.field))) continue;
    if (frontier.some((prev) => atLeastAsGood(prev, set))) continue;
    prs.add(set.id);
    // Drop frontier points the new set dominates to keep the frontier small.
    for (let i = frontier.length - 1; i >= 0; i--) {
      if (atLeastAsGood(set, frontier[i])) frontier.splice(i, 1);
    }
    frontier.push(set);
  }
  return prs;
}

export interface RecordItem {
  label: string;
  field: SetField | 'e1rm' | 'volume' | 'pace';
  value: number;
  date: string;
  /** For records tied to a specific set, the set itself. */
  set?: DatedSet;
}

/** Best-ever values per relevant dimension for an exercise. */
export function computeRecords(type: ExerciseType, sets: DatedSet[]): RecordItem[] {
  const def = getExerciseType(type);
  const records: RecordItem[] = [];
  const best = (
    label: string,
    field: RecordItem['field'],
    score: (s: DatedSet) => number,
    better: 'higher' | 'lower' = 'higher',
  ) => {
    let top: DatedSet | null = null;
    let topScore = 0;
    for (const s of sets) {
      const v = score(s);
      if (!v) continue;
      if (!top || (better === 'higher' ? v > topScore : v < topScore)) {
        top = s;
        topScore = v;
      }
    }
    if (top) records.push({ label, field, value: topScore, date: top.date, set: top });
  };

  const has = (f: SetField) => def.fields.includes(f);
  if (has('weight') && has('reps')) {
    best(t('record.e1rm'), 'e1rm', (s) => estimateOneRepMax(s.weight ?? 0, s.reps ?? 0));
  }
  if (has('weight')) best(t('record.heaviest'), 'weight', (s) => s.weight ?? 0);
  if (has('reps')) best(t('record.mostReps'), 'reps', (s) => s.reps ?? 0);
  if (has('weight') && has('reps')) best(t('record.bestVolume'), 'volume', (s) => (s.weight ?? 0) * (s.reps ?? 0));
  if (has('distance')) best(t('record.longestDistance'), 'distance', (s) => s.distance ?? 0);
  if (has('duration')) best(t('record.longestTime'), 'duration', (s) => s.duration ?? 0);
  if (has('distance') && has('duration')) {
    best(t('record.bestPace'), 'pace', (s) => (s.distance && s.duration ? s.duration / s.distance : 0), 'lower');
  }
  return records;
}

export interface RepMax {
  reps: number;
  weight: number;
  date: string;
}

/** Heaviest weight lifted for at least N reps, for N = 1..maxReps. */
export function computeRepMaxes(sets: DatedSet[], maxReps = 12): RepMax[] {
  const result: RepMax[] = [];
  for (let n = 1; n <= maxReps; n++) {
    let top: DatedSet | null = null;
    for (const s of sets) {
      if ((s.reps ?? 0) >= n && (s.weight ?? 0) > 0 && (!top || (s.weight ?? 0) > (top.weight ?? 0))) {
        top = s;
      }
    }
    if (top) result.push({ reps: n, weight: top.weight ?? 0, date: top.date });
  }
  return result;
}

export interface MetricDef {
  id: string;
  label: string;
  /** How the value is shown: weight → kg/lb, distance → km/mi, duration → mm:ss, count → plain. */
  kind: 'weight' | 'distance' | 'duration' | 'count' | 'pace';
  /** Reduces one session's sets to a single value (0 = no data). */
  reduce: (sets: WorkoutSet[]) => number;
}

const sum = (sets: WorkoutSet[], f: SetField) => sets.reduce((a, s) => a + (s[f] ?? 0), 0);
const max = (sets: WorkoutSet[], f: SetField) => sets.reduce((a, s) => Math.max(a, s[f] ?? 0), 0);

export function metricsFor(type: ExerciseType): MetricDef[] {
  const fields = getExerciseType(type).fields;
  const has = (f: SetField) => fields.includes(f);
  const list: MetricDef[] = [];
  if (has('weight') && has('reps')) {
    list.push({
      id: 'e1rm',
      label: t('metric.e1rm'),
      kind: 'weight',
      reduce: (sets) => sets.reduce((a, s) => Math.max(a, estimateOneRepMax(s.weight ?? 0, s.reps ?? 0)), 0),
    });
  }
  if (has('weight'))
    list.push({ id: 'max_weight', label: t('metric.maxWeight'), kind: 'weight', reduce: (s) => max(s, 'weight') });
  if (has('weight') && has('reps')) {
    list.push({
      id: 'volume',
      label: t('metric.volume'),
      kind: 'weight',
      reduce: (sets) => sets.reduce((a, s) => a + (s.weight ?? 0) * (s.reps ?? 0), 0),
    });
  }
  if (has('reps')) {
    list.push({ id: 'max_reps', label: t('metric.maxReps'), kind: 'count', reduce: (s) => max(s, 'reps') });
    list.push({ id: 'total_reps', label: t('metric.totalReps'), kind: 'count', reduce: (s) => sum(s, 'reps') });
  }
  if (has('distance')) {
    list.push({ id: 'distance', label: t('metric.distance'), kind: 'distance', reduce: (s) => sum(s, 'distance') });
  }
  if (has('duration')) {
    list.push({
      id: 'duration',
      label: has('distance') ? t('metric.time') : t('metric.longestTime'),
      kind: 'duration',
      reduce: (s) => (has('distance') ? sum(s, 'duration') : max(s, 'duration')),
    });
  }
  if (has('distance') && has('duration')) {
    list.push({
      id: 'pace',
      label: t('metric.pace'),
      kind: 'pace',
      reduce: (sets) => {
        const d = sum(sets, 'distance');
        const t = sum(sets, 'duration');
        return d && t ? t / d : 0; // seconds per meter
      },
    });
  }
  return list;
}

export interface Session {
  date: string;
  sets: DatedSet[];
}

/** Groups chronologically-ordered sets into sessions (one per date), oldest first. */
export function groupSessions(sets: DatedSet[]): Session[] {
  const sessions: Session[] = [];
  for (const set of sets) {
    const last = sessions[sessions.length - 1];
    if (last && last.date === set.date) last.sets.push(set);
    else sessions.push({ date: set.date, sets: [set] });
  }
  return sessions;
}
