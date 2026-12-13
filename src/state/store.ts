import { useSyncExternalStore } from 'react';

import { todayKey } from '@/domain/dates';

/** Minimal external store for small pieces of cross-screen UI state. */
export function createStore<T>(initial: T) {
  let state = initial;
  const listeners = new Set<() => void>();
  const get = () => state;
  const set = (next: T | ((prev: T) => T)) => {
    state = typeof next === 'function' ? (next as (prev: T) => T)(state) : next;
    for (const l of listeners) l();
  };
  const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  };
  const useStore = () => useSyncExternalStore(subscribe, get, get);
  return { get, set, subscribe, useStore };
}

/** The day shown on the Workout tab. */
export const selectedDateStore = createStore<string>(todayKey());

export interface CalendarFilter {
  view: 'month' | 'list';
  categoryIds: number[];
  exerciseIds: number[];
}

export const calendarFilterStore = createStore<CalendarFilter>({
  view: 'month',
  categoryIds: [],
  exerciseIds: [],
});

/** Set by the category editor so the exercise form can auto-select a newly created category. */
export const createdCategoryStore = createStore<number | null>(null);
