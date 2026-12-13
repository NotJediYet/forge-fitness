import { getLocales } from 'expo-localization';
import { useMemo, useSyncExternalStore } from 'react';

import { notifyDataChanged } from '@/db/events';

import { de } from './locales/de';
import { en, type Dict, type LocaleData, type Plural } from './locales/en';
import { es } from './locales/es';
import { fr } from './locales/fr';
import { it } from './locales/it';
import { pl } from './locales/pl';
import { pt } from './locales/pt';
import { ru } from './locales/ru';
import { uk } from './locales/uk';

export type Lang = 'en' | 'es' | 'it' | 'fr' | 'pl' | 'ru' | 'uk' | 'pt' | 'de';

export type Locale = LocaleData;

const LOCALES: Record<Lang, Locale> = { en, es, it, fr, pl, ru, uk, pt, de };

/** Languages offered in Settings, labelled in their own language. */
export const LANGUAGES: { code: Lang; label: string }[] = [
  { code: 'en', label: 'English' },
  { code: 'es', label: 'Español' },
  { code: 'it', label: 'Italiano' },
  { code: 'fr', label: 'Français' },
  { code: 'de', label: 'Deutsch' },
  { code: 'pt', label: 'Português' },
  { code: 'pl', label: 'Polski' },
  { code: 'uk', label: 'Українська' },
  { code: 'ru', label: 'Русский' },
];

export function isLang(value: unknown): value is Lang {
  return typeof value === 'string' && value in LOCALES;
}

/** The phone's preferred supported language, falling back to English. */
export function deviceLanguage(): Lang {
  try {
    for (const locale of getLocales()) {
      const code = locale.languageCode?.toLowerCase();
      if (isLang(code)) return code;
    }
  } catch {
    // Not available (e.g. tests) — use the default.
  }
  return 'en';
}

// --- current language (module state + subscription) ---------------------------

let current: Lang = deviceLanguage();
const listeners = new Set<() => void>();

export function getLanguage(): Lang {
  return current;
}

export function setLanguage(lang: Lang): void {
  if (lang === current) return;
  current = lang;
  for (const l of listeners) l();
  // Built-in exercise/category names are localized when rows are read, so re-run live queries.
  notifyDataChanged();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useLanguage(): Lang {
  return useSyncExternalStore(subscribe, getLanguage, getLanguage);
}

// --- plural rules -----------------------------------------------------------

type PluralCategory = 'one' | 'few' | 'many' | 'other';

/** CLDR cardinal plural categories for the supported languages. */
export function pluralCategory(lang: Lang, n: number): PluralCategory {
  const integer = Number.isInteger(n);
  const i = Math.floor(Math.abs(n));
  const mod10 = i % 10;
  const mod100 = i % 100;
  switch (lang) {
    case 'fr':
      return i === 0 || i === 1 ? 'one' : 'other';
    case 'pl':
      if (!integer) return 'other';
      if (i === 1) return 'one';
      if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'few';
      return 'many';
    case 'ru':
    case 'uk':
      if (!integer) return 'other';
      if (mod10 === 1 && mod100 !== 11) return 'one';
      if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'few';
      return 'many';
    default:
      return integer && i === 1 ? 'one' : 'other';
  }
}

// --- translation functions ---------------------------------------------------

type DictKey = keyof Dict;
export type TextKey = { [K in DictKey]: Dict[K] extends string ? K : never }[DictKey];
export type PluralKey = { [K in DictKey]: Dict[K] extends Plural ? K : never }[DictKey];
export type ListKey = { [K in DictKey]: Dict[K] extends readonly string[] ? K : never }[DictKey];
export type Params = Record<string, string | number>;

function interpolate(text: string, params?: Params): string {
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (match, name: string) => (name in params ? String(params[name]) : match));
}

function entry<K extends DictKey>(lang: Lang, key: K): Dict[K] {
  return LOCALES[lang].ui[key] ?? en.ui[key];
}

function translate(lang: Lang, key: TextKey, params?: Params): string {
  return interpolate(entry(lang, key) as string, params);
}

function translatePlural(lang: Lang, key: PluralKey, n: number, params?: Params): string {
  const forms = entry(lang, key) as Plural;
  const form = forms[pluralCategory(lang, n)] ?? forms.other;
  return interpolate(form, { n, ...params });
}

/** Translates a text key in the current language. Placeholders look like `{name}`. */
export function t(key: TextKey, params?: Params): string {
  return translate(current, key, params);
}

/** Translates a counted phrase, choosing the right plural form. `{n}` is replaced with the count. */
export function tn(key: PluralKey, n: number, params?: Params): string {
  return translatePlural(current, key, n, params);
}

/** A translated list, e.g. month names. */
export function tl(key: ListKey): readonly string[] {
  return entry(current, key) as readonly string[];
}

/**
 * Hook for components: re-renders on language change and returns translation functions bound to that
 * language, so their identity changes with it and memoized UI recomputes.
 */
export function useT() {
  const lang = useLanguage();
  return useMemo(
    () => ({
      lang,
      t: (key: TextKey, params?: Params) => translate(lang, key, params),
      tn: (key: PluralKey, n: number, params?: Params) => translatePlural(lang, key, n, params),
    }),
    [lang],
  );
}

// --- localized names for built-in data --------------------------------------

export function localizeExerciseName(name: string, isCustom: boolean): string {
  if (isCustom) return name;
  return LOCALES[current].exercises[name] ?? name;
}

export function localizeCategoryName(name: string): string {
  return LOCALES[current].categories[name] ?? name;
}

/** Languages that write decimals with a comma (22,5 kg). */
export function decimalSeparator(): '.' | ',' {
  return current === 'en' ? '.' : ',';
}

/** For tests. */
export const __locales = LOCALES;
