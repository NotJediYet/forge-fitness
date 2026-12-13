import type { SQLiteDatabase } from 'expo-sqlite';

import { notifyDataChanged } from './events';

/** Runs a write inside a transaction, then notifies live queries. */
export async function write<T>(db: SQLiteDatabase, task: () => Promise<T>): Promise<T> {
  let result!: T;
  await db.withTransactionAsync(async () => {
    result = await task();
  });
  notifyDataChanged();
  return result;
}
