/**
 * @jest-environment node
 */
import { describe, expect, it } from '@jest/globals';

import { SEED_CATEGORIES, SEED_EXERCISES } from '@/db/seed';
import { __locales, pluralCategory, setLanguage, t, tn, type Lang } from '@/i18n';
import type { Plural } from '@/i18n/locales/en';

const en = __locales.en.ui as Record<string, unknown>;
const LANGS = Object.keys(__locales).filter((l) => l !== 'en') as Lang[];
const SLAVIC: Lang[] = ['pl', 'ru', 'uk'];
const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
const isPlural = (v: unknown): v is Plural => typeof v === 'object' && v !== null && !Array.isArray(v);
const exerciseNames = Object.values(SEED_EXERCISES).flatMap((list) => list.map(([name]) => name));

describe('plural rules', () => {
  it('follows CLDR categories', () => {
    expect([1, 2, 5, 12, 21, 22, 25].map((n) => pluralCategory('ru', n))).toEqual([
      'one',
      'few',
      'many',
      'many',
      'one',
      'few',
      'many',
    ]);
    expect([1, 2, 5, 12, 22, 25].map((n) => pluralCategory('pl', n))).toEqual([
      'one',
      'few',
      'many',
      'many',
      'few',
      'many',
    ]);
    expect([0, 1, 2].map((n) => pluralCategory('fr', n))).toEqual(['one', 'one', 'other']);
    expect([0, 1, 2].map((n) => pluralCategory('de', n))).toEqual(['other', 'one', 'other']);
  });

  it('interpolates counts and params', () => {
    setLanguage('en');
    expect(tn('common.sets', 1)).toBe('1 set');
    expect(tn('common.sets', 3)).toBe('3 sets');
    expect(t('track.next', { name: 'Curl' })).toBe('Next: Curl');
  });
});

describe.each(LANGS)('%s translation', (lang) => {
  const ui = __locales[lang].ui as Record<string, unknown>;

  it('is not just a copy of English', () => {
    const same = Object.keys(en).filter((k) => JSON.stringify(ui[k]) === JSON.stringify(en[k]));
    // Short symbols (units, "1RM", formats) may legitimately match English.
    expect(same.length).toBeLessThan(Object.keys(en).length * 0.2);
  });

  it('has every key with the same shape and placeholders as English', () => {
    for (const [key, source] of Object.entries(en)) {
      const value = ui[key];
      expect({ key, present: value !== undefined }).toEqual({ key, present: true });
      if (Array.isArray(source)) {
        expect({ key, length: (value as unknown[]).length }).toEqual({ key, length: source.length });
      } else if (isPlural(source)) {
        expect({ key, plural: isPlural(value) }).toEqual({ key, plural: true });
        const forms = value as Plural;
        const required = SLAVIC.includes(lang) ? ['one', 'few', 'many', 'other'] : ['one', 'other'];
        for (const form of required) {
          expect({ key, form, ok: typeof forms[form as keyof Plural] === 'string' }).toEqual({ key, form, ok: true });
        }
        const expected = placeholders(source.other).filter((p) => p !== 'n');
        for (const text of Object.values(forms)) {
          for (const p of expected) {
            expect({ key, text, has: placeholders(text as string).includes(p) }).toEqual({ key, text, has: true });
          }
        }
      } else {
        expect({ key, placeholders: placeholders(value as string) }).toEqual({
          key,
          placeholders: placeholders(source as string),
        });
      }
    }
  });

  it('translates every built-in exercise and category', () => {
    const { exercises, categories } = __locales[lang];
    expect(exerciseNames.filter((n) => !exercises[n]?.trim())).toEqual([]);
    expect(SEED_CATEGORIES.map((c) => c.name).filter((n) => !categories[n]?.trim())).toEqual([]);
    // Two different exercises must not end up with the same translated name.
    const seen = new Map<string, string>();
    const duplicates: string[] = [];
    for (const name of exerciseNames) {
      const translated = exercises[name]?.trim().toLowerCase();
      if (!translated) continue;
      if (seen.has(translated)) duplicates.push(`${seen.get(translated)} / ${name} → ${exercises[name]}`);
      seen.set(translated, name);
    }
    expect(duplicates).toEqual([]);
  });
});
