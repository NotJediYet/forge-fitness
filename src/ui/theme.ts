import { useColorScheme } from 'react-native';

import { useSettings } from '@/state/settings';

export interface Palette {
  scheme: 'dark' | 'light';
  bg: string;
  surface: string;
  surfaceAlt: string;
  surfaceHigh: string;
  border: string;
  text: string;
  textMuted: string;
  textFaint: string;
  /** Brand fill (buttons, selection). */
  accent: string;
  /** Text/icons drawn on top of `accent`. */
  onAccent: string;
  /** Accent-colored text/icons drawn on the background. */
  accentText: string;
  accentSoft: string;
  /** Single-series chart line (validated against the surface for each mode). */
  chart: string;
  superset: string;
  supersetSoft: string;
  gold: string;
  danger: string;
  dangerSoft: string;
  overlay: string;
}

const dark: Palette = {
  scheme: 'dark',
  bg: '#0A0C10',
  surface: '#14171E',
  surfaceAlt: '#1B1F28',
  surfaceHigh: '#242A35',
  border: '#262C37',
  text: '#F3F5F9',
  textMuted: '#9AA3B2',
  textFaint: '#5E6777',
  // Kiro violet
  accent: '#8E48FF',
  onAccent: '#FFFFFF',
  accentText: '#B58AFF',
  accentSoft: 'rgba(178, 127, 255, 0.16)',
  chart: '#9A5CFF',
  superset: '#3FD0F0',
  supersetSoft: 'rgba(63, 208, 240, 0.14)',
  gold: '#FFC94D',
  danger: '#FF5A6A',
  dangerSoft: 'rgba(255, 90, 106, 0.14)',
  overlay: 'rgba(0, 0, 0, 0.6)',
};

const light: Palette = {
  scheme: 'light',
  bg: '#F3F4F8',
  surface: '#FFFFFF',
  surfaceAlt: '#EEF0F5',
  surfaceHigh: '#E4E7EE',
  border: '#E1E4EB',
  text: '#0D1015',
  textMuted: '#5B6474',
  textFaint: '#9AA2B1',
  accent: '#8E48FF',
  onAccent: '#FFFFFF',
  accentText: '#6F2DE2',
  accentSoft: 'rgba(142, 72, 255, 0.12)',
  chart: '#6F2DE2',
  superset: '#0B8DB3',
  supersetSoft: 'rgba(11, 141, 179, 0.1)',
  gold: '#E0A100',
  danger: '#E5384A',
  dangerSoft: 'rgba(229, 56, 74, 0.1)',
  overlay: 'rgba(10, 12, 16, 0.45)',
};

export function useTheme(): Palette {
  const system = useColorScheme();
  const { settings } = useSettings();
  const scheme = settings.appearance === 'system' ? (system === 'light' ? 'light' : 'dark') : settings.appearance;
  return scheme === 'light' ? light : dark;
}

export const radius = { sm: 10, md: 14, lg: 20, xl: 28, pill: 999 } as const;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28 } as const;
