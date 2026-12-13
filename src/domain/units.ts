import { decimalSeparator, t, tn } from '@/i18n';

import type { DistanceUnit, Exercise, SetField, WeightUnit, WorkoutSet } from './types';

const LB_PER_KG = 2.2046226218;
const METERS_PER: Record<DistanceUnit, number> = { km: 1000, mi: 1609.344, m: 1 };

export interface UnitPrefs {
  weightUnit: WeightUnit;
  distanceUnit: DistanceUnit;
}

export interface ResolvedUnits {
  weight: WeightUnit;
  distance: DistanceUnit;
}

export function resolveUnits(exercise: Pick<Exercise, 'weightUnit' | 'distanceUnit'>, prefs: UnitPrefs): ResolvedUnits {
  return {
    weight: exercise.weightUnit ?? prefs.weightUnit,
    distance: exercise.distanceUnit ?? prefs.distanceUnit,
  };
}

export function kgTo(kg: number, unit: WeightUnit): number {
  return unit === 'kg' ? kg : kg * LB_PER_KG;
}

export function toKg(value: number, unit: WeightUnit): number {
  return unit === 'kg' ? value : value / LB_PER_KG;
}

export function metersTo(m: number, unit: DistanceUnit): number {
  return m / METERS_PER[unit];
}

export function toMeters(value: number, unit: DistanceUnit): number {
  return value * METERS_PER[unit];
}

/** Rounds to at most `maxDecimals` and drops trailing zeros (20 → "20", 22.5 → "22.5"). */
export function formatNumber(value: number, maxDecimals = 2): string {
  const factor = 10 ** maxDecimals;
  const rounded = Math.round(value * factor) / factor;
  const text = String(Object.is(rounded, -0) ? 0 : rounded);
  return decimalSeparator() === ',' ? text.replace('.', ',') : text;
}

export function formatCompact(value: number): string {
  if (Math.abs(value) >= 10000) return `${formatNumber(value / 1000, 1)}k`;
  return formatNumber(value, value >= 100 ? 0 : 1);
}

/** 75 → "1:15", 3725 → "1:02:05" */
export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}

/** Accepts "90", "1:30" or "1:02:30". Returns seconds or null when invalid. */
export function parseDuration(input: string): number | null {
  const text = input.trim();
  if (!text) return null;
  const parts = text.split(':');
  if (parts.length > 3 || parts.some((p) => !/^\d+$/.test(p))) return null;
  return parts.reduce((acc, part) => acc * 60 + Number(part), 0);
}

/** Parses a user-entered decimal, accepting "," as decimal separator. */
export function parseDecimal(input: string): number | null {
  const text = input.trim().replace(',', '.');
  if (!text) return null;
  if (!/^\d*\.?\d*$/.test(text) || text === '.') return null;
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}

/** Localized unit symbol (kg → кг in Russian/Ukrainian). */
export function unitLabel(unit: WeightUnit | DistanceUnit): string {
  return t(`unit.${unit}`);
}

export function weightLabel(unit: WeightUnit): string {
  return unitLabel(unit);
}

export function distanceLabel(unit: DistanceUnit): string {
  return unitLabel(unit);
}

export function formatWeight(kg: number, unit: WeightUnit): string {
  return formatNumber(kgTo(kg, unit), 2);
}

export function formatDistance(meters: number, unit: DistanceUnit): string {
  return formatNumber(metersTo(meters, unit), unit === 'm' ? 0 : 2);
}

/** Pace as time per 1 distance unit, e.g. "5:12 /km". */
export function formatPace(seconds: number, meters: number, unit: DistanceUnit): string | null {
  if (!meters || !seconds) return null;
  const perUnit = seconds / metersTo(meters, unit === 'm' ? 'km' : unit);
  return `${formatDuration(perUnit)} /${unitLabel(unit === 'm' ? 'km' : unit)}`;
}

export interface SetPart {
  value: string;
  unit: string;
}

/** Splits a set into display parts, e.g. [{value:"22.5",unit:"kg"},{value:"10",unit:"reps"}]. */
export function setParts(set: WorkoutSet, fields: SetField[], units: ResolvedUnits): SetPart[] {
  const parts: SetPart[] = [];
  for (const field of fields) {
    switch (field) {
      case 'weight':
        parts.push({ value: formatWeight(set.weight ?? 0, units.weight), unit: unitLabel(units.weight) });
        break;
      case 'reps':
        parts.push({ value: String(set.reps ?? 0), unit: tn('unit.reps', set.reps ?? 0) });
        break;
      case 'distance':
        parts.push({ value: formatDistance(set.distance ?? 0, units.distance), unit: unitLabel(units.distance) });
        break;
      case 'duration':
        parts.push({ value: formatDuration(set.duration ?? 0), unit: '' });
        break;
    }
  }
  return parts;
}

export function setSummary(set: WorkoutSet, fields: SetField[], units: ResolvedUnits): string {
  return setParts(set, fields, units)
    .map((p) => (p.unit ? `${p.value} ${p.unit}` : p.value))
    .join(' × ');
}

/** Epley estimated one-rep max. */
export function estimateOneRepMax(weightKg: number, reps: number): number {
  if (!weightKg || !reps) return 0;
  if (reps === 1) return weightKg;
  return weightKg * (1 + reps / 30);
}
