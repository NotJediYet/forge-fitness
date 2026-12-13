import type { SQLiteDatabase } from 'expo-sqlite';
import { DatabaseSync } from 'node:sqlite';

type Params = unknown[];

function normalize(params: Params): unknown[] {
  if (params.length === 1 && Array.isArray(params[0])) return params[0];
  return params;
}

/**
 * In-memory SQLite database exposing the subset of the expo-sqlite async API used by the app,
 * backed by Node's built-in `node:sqlite`. Lets repository code run against a real SQLite engine in tests.
 */
export function createTestDb(): SQLiteDatabase {
  const raw = new DatabaseSync(':memory:');
  const db = {
    execAsync: async (sql: string) => {
      raw.exec(sql);
    },
    runAsync: async (sql: string, ...params: Params) => {
      const result = raw.prepare(sql).run(...normalize(params));
      return { changes: Number(result.changes), lastInsertRowId: Number(result.lastInsertRowid) };
    },
    getAllAsync: async (sql: string, ...params: Params) => raw.prepare(sql).all(...normalize(params)),
    getFirstAsync: async (sql: string, ...params: Params) => raw.prepare(sql).get(...normalize(params)) ?? null,
    withTransactionAsync: async (task: () => Promise<void>) => {
      raw.exec('BEGIN');
      try {
        await task();
        raw.exec('COMMIT');
      } catch (error) {
        raw.exec('ROLLBACK');
        throw error;
      }
    },
  };
  return db as unknown as SQLiteDatabase;
}
