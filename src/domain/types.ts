export type ExerciseType =
  | 'weight_reps'
  | 'distance_time'
  | 'weight_distance'
  | 'weight_time'
  | 'reps_distance'
  | 'reps_time'
  | 'weight'
  | 'reps'
  | 'distance'
  | 'time';

export type SetField = 'weight' | 'reps' | 'distance' | 'duration';

export type WeightUnit = 'kg' | 'lb';
export type DistanceUnit = 'km' | 'mi' | 'm';

export interface Category {
  id: number;
  /** Display name (built-in categories are translated). */
  name: string;
  /** Name as stored (what the edit form shows). */
  baseName: string;
  color: string;
  sortOrder: number;
}

export interface Exercise {
  id: number;
  /** Display name (built-in exercises are translated). */
  name: string;
  /** Name as stored (what the edit form shows and searches also match). */
  baseName: string;
  categoryId: number;
  type: ExerciseType;
  notes: string | null;
  /** null = use the app-wide default unit */
  weightUnit: WeightUnit | null;
  distanceUnit: DistanceUnit | null;
  isCustom: boolean;
}

export interface ExerciseWithCategory extends Exercise {
  categoryName: string;
  categoryColor: string;
}

/** A single exercise performed on a given day. All entries of a day form that day's workout. */
export interface WorkoutEntry {
  id: number;
  date: string; // YYYY-MM-DD (local)
  exerciseId: number;
  position: number;
  supersetId: number | null;
  /** Planned number of sets (set when the entry came from a routine). */
  targetSets: number | null;
  /** Planned target, e.g. "8–10 reps @ 60 kg". */
  targetNote: string | null;
}

/**
 * A logged set. Values are stored in canonical units:
 * weight in kg, distance in meters, duration in seconds.
 */
export interface WorkoutSet {
  id: number;
  entryId: number;
  position: number;
  weight: number | null;
  reps: number | null;
  distance: number | null;
  duration: number | null;
  /** Optional free-text note for this set. */
  note: string | null;
}

export interface DayEntry extends WorkoutEntry {
  exercise: ExerciseWithCategory;
  sets: WorkoutSet[];
}

/** A group of entries rendered together: a standalone exercise or a superset. */
export interface EntryBlock {
  key: string;
  supersetId: number | null;
  entries: DayEntry[];
}

/** A reusable workout template. */
export interface Routine {
  id: number;
  name: string;
  notes: string | null;
  lastUsedAt: number | null;
}

export interface RoutineItem {
  id: number;
  routineId: number;
  exerciseId: number;
  position: number;
  supersetId: number | null;
  targetSets: number | null;
  targetNote: string | null;
  exercise: ExerciseWithCategory;
}
