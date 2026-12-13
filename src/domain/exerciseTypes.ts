import { t } from '@/i18n';

import type { ExerciseType, SetField } from './types';

export interface ExerciseTypeDef {
  id: ExerciseType;
  readonly label: string;
  readonly example: string;
  fields: SetField[];
  /**
   * How "better" is judged for personal records. A set is a PR when no earlier set
   * is at least as good on every listed field.
   */
  prFields: { field: SetField; better: 'higher' | 'lower' }[];
}

export const EXERCISE_TYPES: ExerciseTypeDef[] = [
  {
    id: 'weight_reps',
    get label() {
      return t('type.weight_reps');
    },
    get example() {
      return t('type.weight_reps.example');
    },
    fields: ['weight', 'reps'],
    prFields: [
      { field: 'weight', better: 'higher' },
      { field: 'reps', better: 'higher' },
    ],
  },
  {
    id: 'distance_time',
    get label() {
      return t('type.distance_time');
    },
    get example() {
      return t('type.distance_time.example');
    },
    fields: ['distance', 'duration'],
    prFields: [
      { field: 'distance', better: 'higher' },
      { field: 'duration', better: 'lower' },
    ],
  },
  {
    id: 'weight_distance',
    get label() {
      return t('type.weight_distance');
    },
    get example() {
      return t('type.weight_distance.example');
    },
    fields: ['weight', 'distance'],
    prFields: [
      { field: 'weight', better: 'higher' },
      { field: 'distance', better: 'higher' },
    ],
  },
  {
    id: 'weight_time',
    get label() {
      return t('type.weight_time');
    },
    get example() {
      return t('type.weight_time.example');
    },
    fields: ['weight', 'duration'],
    prFields: [
      { field: 'weight', better: 'higher' },
      { field: 'duration', better: 'higher' },
    ],
  },
  {
    id: 'reps_distance',
    get label() {
      return t('type.reps_distance');
    },
    get example() {
      return t('type.reps_distance.example');
    },
    fields: ['reps', 'distance'],
    prFields: [
      { field: 'reps', better: 'higher' },
      { field: 'distance', better: 'higher' },
    ],
  },
  {
    id: 'reps_time',
    get label() {
      return t('type.reps_time');
    },
    get example() {
      return t('type.reps_time.example');
    },
    fields: ['reps', 'duration'],
    prFields: [
      { field: 'reps', better: 'higher' },
      { field: 'duration', better: 'higher' },
    ],
  },
  {
    id: 'weight',
    get label() {
      return t('type.weight');
    },
    get example() {
      return t('type.weight.example');
    },
    fields: ['weight'],
    prFields: [{ field: 'weight', better: 'higher' }],
  },
  {
    id: 'reps',
    get label() {
      return t('type.reps');
    },
    get example() {
      return t('type.reps.example');
    },
    fields: ['reps'],
    prFields: [{ field: 'reps', better: 'higher' }],
  },
  {
    id: 'distance',
    get label() {
      return t('type.distance');
    },
    get example() {
      return t('type.distance.example');
    },
    fields: ['distance'],
    prFields: [{ field: 'distance', better: 'higher' }],
  },
  {
    id: 'time',
    get label() {
      return t('type.time');
    },
    get example() {
      return t('type.time.example');
    },
    fields: ['duration'],
    prFields: [{ field: 'duration', better: 'higher' }],
  },
];

const BY_ID = new Map(EXERCISE_TYPES.map((t) => [t.id, t]));

export function getExerciseType(id: ExerciseType): ExerciseTypeDef {
  return BY_ID.get(id) ?? EXERCISE_TYPES[0];
}

export function isExerciseType(value: unknown): value is ExerciseType {
  return typeof value === 'string' && BY_ID.has(value as ExerciseType);
}

export function hasField(type: ExerciseType, field: SetField): boolean {
  return getExerciseType(type).fields.includes(field);
}

export function fieldLabel(field: SetField): string {
  return t(`field.${field}`);
}
