import type { EntryBlock } from './types';

interface Groupable {
  id: number;
  supersetId: number | null;
}

/**
 * Groups position-ordered entries into blocks. Superset members are gathered into the
 * block of their first member, so a superset always renders as one contiguous group.
 */
export function groupBlocks<T extends Groupable>(
  entries: T[],
): { key: string; supersetId: number | null; entries: T[] }[] {
  const blocks: { key: string; supersetId: number | null; entries: T[] }[] = [];
  const bySuperset = new Map<number, { key: string; supersetId: number | null; entries: T[] }>();
  for (const entry of entries) {
    if (entry.supersetId == null) {
      blocks.push({ key: `e${entry.id}`, supersetId: null, entries: [entry] });
      continue;
    }
    const existing = bySuperset.get(entry.supersetId);
    if (existing) {
      existing.entries.push(entry);
    } else {
      const block = { key: `s${entry.supersetId}`, supersetId: entry.supersetId, entries: [entry] };
      bySuperset.set(entry.supersetId, block);
      blocks.push(block);
    }
  }
  // A "superset" with a single member is just a regular exercise.
  return blocks.map((b) => (b.supersetId != null && b.entries.length < 2 ? { ...b, supersetId: null } : b));
}

/** Flattens blocks back into entry ids in display order. */
export function flattenBlocks<T extends Groupable>(blocks: { entries: T[] }[]): number[] {
  return blocks.flatMap((b) => b.entries.map((e) => e.id));
}

/** Letter label for the n-th superset of a day: A, B, C… */
export function supersetLetter(index: number): string {
  return String.fromCharCode(65 + (index % 26));
}

export type { EntryBlock };
