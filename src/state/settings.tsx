import { createContext, use, useCallback, useEffect, useState, type ReactNode } from 'react';

import { subscribeDataChanges } from '@/db/events';
import { useDb } from '@/db/hooks';
import { getSettings, setSetting } from '@/db/repo';
import type { DistanceUnit, WeightUnit } from '@/domain/types';
import { deviceLanguage, isLang, setLanguage, type Lang } from '@/i18n';

export interface Settings {
  weightUnit: WeightUnit;
  distanceUnit: Exclude<DistanceUnit, 'm'>;
  weekStartsOn: 0 | 1;
  weightStepKg: number;
  weightStepLb: number;
  restSeconds: number;
  autoStartRest: boolean;
  autoAdvanceSuperset: boolean;
  appearance: 'system' | 'dark' | 'light';
  /** 'system' follows the phone's language. */
  language: 'system' | Lang;
}

export const DEFAULT_SETTINGS: Settings = {
  weightUnit: 'kg',
  distanceUnit: 'km',
  weekStartsOn: 1,
  weightStepKg: 2.5,
  weightStepLb: 5,
  restSeconds: 90,
  autoStartRest: false,
  autoAdvanceSuperset: true,
  appearance: 'system',
  language: 'system',
};

function parse(raw: Record<string, string>): Settings {
  const num = (key: keyof Settings, fallback: number) => {
    const v = Number(raw[key]);
    return Number.isFinite(v) && v > 0 ? v : fallback;
  };
  const bool = (key: keyof Settings, fallback: boolean) =>
    raw[key] === 'true' ? true : raw[key] === 'false' ? false : fallback;
  return {
    weightUnit: raw.weightUnit === 'lb' ? 'lb' : 'kg',
    distanceUnit: raw.distanceUnit === 'mi' ? 'mi' : 'km',
    weekStartsOn: raw.weekStartsOn === '0' ? 0 : 1,
    weightStepKg: num('weightStepKg', DEFAULT_SETTINGS.weightStepKg),
    weightStepLb: num('weightStepLb', DEFAULT_SETTINGS.weightStepLb),
    restSeconds: num('restSeconds', DEFAULT_SETTINGS.restSeconds),
    autoStartRest: bool('autoStartRest', DEFAULT_SETTINGS.autoStartRest),
    autoAdvanceSuperset: bool('autoAdvanceSuperset', DEFAULT_SETTINGS.autoAdvanceSuperset),
    appearance: raw.appearance === 'dark' || raw.appearance === 'light' ? raw.appearance : 'system',
    language: isLang(raw.language) ? raw.language : 'system',
  };
}

interface SettingsContextValue {
  settings: Settings;
  update: <K extends keyof Settings>(key: K, value: Settings[K]) => Promise<void>;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const db = useDb();
  const [settings, setSettings] = useState<Settings | null>(null);

  useEffect(() => {
    let active = true;
    const load = () =>
      getSettings(db).then((raw) => {
        if (!active) return;
        const next = parse(raw);
        // Apply before children render so the first frame is already in the right language.
        setLanguage(next.language === 'system' ? deviceLanguage() : next.language);
        // Reloads on every data change; keep the same object when nothing changed to avoid app-wide re-renders.
        setSettings((prev) => (prev && JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
      });
    load();
    const unsubscribe = subscribeDataChanges(load);
    return () => {
      active = false;
      unsubscribe();
    };
  }, [db]);

  const update = useCallback(
    async <K extends keyof Settings>(key: K, value: Settings[K]) => {
      setSettings((s) => (s ? { ...s, [key]: value } : s));
      if (key === 'language') setLanguage(value === 'system' ? deviceLanguage() : (value as Lang));
      await setSetting(db, key, String(value));
    },
    [db],
  );

  if (!settings) return null;
  return <SettingsContext value={{ settings, update }}>{children}</SettingsContext>;
}

export function useSettings(): SettingsContextValue {
  const ctx = use(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used inside SettingsProvider');
  return ctx;
}
