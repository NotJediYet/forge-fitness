import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';

import '@/ui/web-viewport';

import { DatabaseGate } from '@/components/database-gate';
import { useLanguage } from '@/i18n';
import { SettingsProvider } from '@/state/settings';
import { RestTimerProvider } from '@/state/timer';
import { ActionSheetProvider } from '@/ui/action-sheet';
import { useTheme } from '@/ui/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  return (
    <DatabaseGate>
      <SettingsProvider>
        <App />
      </SettingsProvider>
    </DatabaseGate>
  );
}

function App() {
  const theme = useTheme();
  const lang = useLanguage();

  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  const base = theme.scheme === 'dark' ? DarkTheme : DefaultTheme;
  const navTheme = {
    ...base,
    colors: {
      ...base.colors,
      background: theme.bg,
      card: theme.surface,
      text: theme.text,
      border: theme.border,
      primary: theme.accentText,
    },
  };

  return (
    <ThemeProvider value={navTheme}>
      <RestTimerProvider>
        <ActionSheetProvider>
          {/* Remount screens when the language changes so every label is re-translated. */}
          <Stack key={lang} screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.bg } }}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="track/[entryId]" />
            <Stack.Screen name="exercise/[id]" />
            <Stack.Screen name="category/[id]" />
            <Stack.Screen name="routine/[id]" />
            <Stack.Screen name="start-routine" options={{ presentation: 'modal' }} />
            <Stack.Screen name="save-routine" options={{ presentation: 'modal' }} />
            <Stack.Screen name="exercise/edit" options={{ presentation: 'modal' }} />
            <Stack.Screen name="category/edit" options={{ presentation: 'modal' }} />
            <Stack.Screen name="exercise-picker" options={{ presentation: 'modal' }} />
            <Stack.Screen name="organize" options={{ presentation: 'modal' }} />
            <Stack.Screen name="copy-workout" options={{ presentation: 'modal' }} />
            <Stack.Screen name="calendar-filters" options={{ presentation: 'modal' }} />
            <Stack.Screen name="superset" options={{ presentation: 'modal' }} />
            <Stack.Screen
              name="rest-timer"
              options={{
                presentation: 'formSheet',
                sheetAllowedDetents: [0.62],
                sheetGrabberVisible: true,
                sheetCornerRadius: 28,
              }}
            />
          </Stack>
        </ActionSheetProvider>
      </RestTimerProvider>
    </ThemeProvider>
  );
}
