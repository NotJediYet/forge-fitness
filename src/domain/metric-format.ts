import type { MetricDef, RecordItem } from './records';
import { formatDuration, formatNumber, kgTo, metersTo, unitLabel, type ResolvedUnits } from './units';

type Kind = MetricDef['kind'];

function paceUnit(units: ResolvedUnits) {
  return units.distance === 'm' ? 'km' : units.distance;
}

/** Converts a canonical value (kg, m, s, s/m) into the number shown to the user. */
export function toDisplay(kind: Kind, value: number, units: ResolvedUnits): number {
  switch (kind) {
    case 'weight':
      return kgTo(value, units.weight);
    case 'distance':
      return metersTo(value, units.distance);
    case 'pace':
      // seconds per meter → seconds per km/mi
      return value / metersTo(1, paceUnit(units));
    default:
      return value;
  }
}

/** Formats an already-converted display value with its unit. */
export function formatDisplay(kind: Kind, display: number, units: ResolvedUnits, withUnit = true): string {
  switch (kind) {
    case 'weight':
      return withUnit ? `${formatNumber(display, 1)} ${unitLabel(units.weight)}` : formatNumber(display, 1);
    case 'distance':
      return withUnit
        ? `${formatNumber(display, units.distance === 'm' ? 0 : 2)} ${unitLabel(units.distance)}`
        : formatNumber(display, units.distance === 'm' ? 0 : 1);
    case 'duration':
      return formatDuration(display);
    case 'pace':
      return withUnit ? `${formatDuration(display)} /${unitLabel(paceUnit(units))}` : formatDuration(display);
    case 'count':
      return formatNumber(display, 0);
  }
}

export function formatMetric(kind: Kind, value: number, units: ResolvedUnits): string {
  return formatDisplay(kind, toDisplay(kind, value, units), units);
}

export function recordKind(field: RecordItem['field']): Kind {
  switch (field) {
    case 'weight':
    case 'e1rm':
    case 'volume':
      return 'weight';
    case 'reps':
      return 'count';
    case 'distance':
      return 'distance';
    case 'duration':
      return 'duration';
    case 'pace':
      return 'pace';
  }
}
