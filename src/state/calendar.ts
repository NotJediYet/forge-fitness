import { router } from 'expo-router';

import { selectedDateStore, type CalendarFilter } from './store';

export function isFiltered(f: CalendarFilter): boolean {
  return f.categoryIds.length > 0 || f.exerciseIds.length > 0;
}

/** A workout matches when any of its exercises is in a selected category or is a selected exercise. */
export function matchesFilter(f: CalendarFilter, row: { categoryId: number; exerciseId: number }): boolean {
  if (!isFiltered(f)) return true;
  return f.categoryIds.includes(row.categoryId) || f.exerciseIds.includes(row.exerciseId);
}

/** Shows a day on the Workout tab. */
export function openDay(date: string): void {
  selectedDateStore.set(date);
  router.navigate('/');
}
