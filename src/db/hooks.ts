import { useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { useEffect, useRef, useState } from 'react';

import { subscribeDataChanges } from './events';

export function useDb(): SQLiteDatabase {
  return useSQLiteContext();
}

export interface LiveQuery<T> {
  data: T | undefined;
  error: Error | null;
  loading: boolean;
}

/**
 * Runs `query` and re-runs it whenever `deps` change or any data is written.
 * Stale results from superseded runs are discarded.
 */
export function useLiveQuery<T>(query: (db: SQLiteDatabase) => Promise<T>, deps: readonly unknown[]): LiveQuery<T> {
  const db = useSQLiteContext();
  const [state, setState] = useState<LiveQuery<T>>({ data: undefined, error: null, loading: true });
  const queryRef = useRef(query);

  useEffect(() => {
    queryRef.current = query;
  });

  useEffect(() => {
    let active = true;
    let run = 0;
    const execute = () => {
      const current = ++run;
      queryRef
        .current(db)
        .then((data) => {
          if (active && current === run) setState({ data, error: null, loading: false });
        })
        .catch((error: unknown) => {
          if (active && current === run) {
            setState((s) => ({
              ...s,
              error: error instanceof Error ? error : new Error(String(error)),
              loading: false,
            }));
          }
        });
    };
    execute();
    const unsubscribe = subscribeDataChanges(execute);
    return () => {
      active = false;
      unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, ...deps]);

  return state;
}
