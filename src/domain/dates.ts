import { t, tl } from '@/i18n';

/** Local calendar dates are stored as "YYYY-MM-DD" strings. */

const pad = (n: number) => String(n).padStart(2, '0');

export function toKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function fromKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function isDateKey(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return toKey(fromKey(value)) === value;
}

export function todayKey(): string {
  return toKey(new Date());
}

export function addDays(key: string, days: number): string {
  const d = fromKey(key);
  d.setDate(d.getDate() + days);
  return toKey(d);
}

export function diffDays(a: string, b: string): number {
  return Math.round((fromKey(a).getTime() - fromKey(b).getTime()) / 86_400_000);
}

export function monthKey(year: number, month: number): string {
  return `${year}-${pad(month + 1)}`;
}

export function addMonths(year: number, month: number, delta: number): { year: number; month: number } {
  const d = new Date(year, month + delta, 1);
  return { year: d.getFullYear(), month: d.getMonth() };
}

export function monthRange(year: number, month: number): { start: string; end: string } {
  return {
    start: toKey(new Date(year, month, 1)),
    end: toKey(new Date(year, month + 1, 0)),
  };
}

/** Returns 6 rows × 7 cells for a month grid; cells outside the month are null. */
export function monthGrid(year: number, month: number, weekStartsOn: 0 | 1): (string | null)[][] {
  const first = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const offset = (first.getDay() - weekStartsOn + 7) % 7;
  const cells: (string | null)[] = [];
  for (let i = 0; i < offset; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(toKey(new Date(year, month, d)));
  while (cells.length % 7 !== 0) cells.push(null);
  const rows: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));
  return rows;
}

export function weekDays(key: string, weekStartsOn: 0 | 1): string[] {
  const d = fromKey(key);
  const offset = (d.getDay() - weekStartsOn + 7) % 7;
  const start = addDays(key, -offset);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function weekdayLabels(weekStartsOn: 0 | 1): string[] {
  const names = tl('date.weekdaysShort');
  return Array.from({ length: 7 }, (_, i) => names[(i + weekStartsOn) % 7]);
}

/** Very short weekday name for compact strips ("Mo"). */
export function weekdayMin(key: string): string {
  return tl('date.weekdaysMin')[fromKey(key).getDay()];
}

/** Month name for headers ("December"). */
export function monthName(month: number): string {
  return tl('date.months')[month];
}

/** "December 2026" */
export function monthYear(year: number, month: number): string {
  return t('date.monthYear', { month: monthName(month), year });
}

export function dayOfMonth(key: string): number {
  return fromKey(key).getDate();
}

/** "Today", "Yesterday", "Tomorrow" or e.g. "Wed, Dec 9". */
export function relativeDayLabel(key: string): string {
  const delta = diffDays(key, todayKey());
  if (delta === 0) return t('date.today');
  if (delta === -1) return t('date.yesterday');
  if (delta === 1) return t('date.tomorrow');
  return shortDate(key);
}

/** "Wed, Dec 9" (adds the year when it isn't the current one). */
export function shortDate(key: string): string {
  const d = fromKey(key);
  const params = {
    weekday: tl('date.weekdaysShort')[d.getDay()],
    month: tl('date.monthsShort')[d.getMonth()],
    day: d.getDate(),
    year: d.getFullYear(),
  };
  return d.getFullYear() === new Date().getFullYear()
    ? t('date.shortFormat', params)
    : t('date.shortFormatYear', params);
}

/** "Wednesday, December 9, 2026" */
export function longDate(key: string): string {
  const d = fromKey(key);
  return t('date.longFormat', {
    weekday: tl('date.weekdays')[d.getDay()],
    month: tl('date.monthsGenitive')[d.getMonth()],
    day: d.getDate(),
    year: d.getFullYear(),
  });
}

/** "Dec 9" */
export function monthDay(key: string): string {
  const d = fromKey(key);
  return t('date.monthDayFormat', { month: tl('date.monthsShort')[d.getMonth()], day: d.getDate() });
}
