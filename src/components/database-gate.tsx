import * as SplashScreen from 'expo-splash-screen';
import { SQLiteProvider } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { DATABASE_NAME, migrateDbIfNeeded } from '@/db/schema';
import { t } from '@/i18n';

const MAX_RETRIES = 4;
const RETRY_DELAY_MS = 500;

/** On the web the database file can only be held by one tab/connection at a time (OPFS access handle). */
function isLockError(error: Error): boolean {
  return /access handle|createSyncAccessHandle|NoModificationAllowed/i.test(error.message);
}

/**
 * Opens the local database. If it's momentarily locked — typically a dev hot reload reopening it before the
 * previous connection closed — it retries; if it stays locked or fails, it shows a readable message instead of
 * crashing the app.
 */
export function DatabaseGate({ children }: { children: ReactNode }) {
  const [attempt, setAttempt] = useState(0);
  const [failure, setFailure] = useState<Error | null>(null);
  const handledAttempt = useRef(-1);

  // expo-sqlite calls onError while rendering, possibly more than once per failure: handle each attempt once,
  // and defer state updates out of the render phase.
  const onError = useCallback(
    (error: Error) => {
      if (handledAttempt.current === attempt) return;
      handledAttempt.current = attempt;
      setTimeout(() => {
        if (isLockError(error) && attempt < MAX_RETRIES) setAttempt((a) => a + 1);
        else setFailure(error);
      }, RETRY_DELAY_MS);
    },
    [attempt],
  );

  useEffect(() => {
    if (failure) SplashScreen.hideAsync().catch(() => {});
  }, [failure]);

  if (failure) {
    const locked = isLockError(failure);
    const retry = () => {
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.location.reload();
        return;
      }
      handledAttempt.current = -1;
      setFailure(null);
      setAttempt(0);
    };
    return (
      <View style={styles.screen}>
        <Text style={styles.title}>{locked ? t('dbError.lockedTitle') : t('dbError.title')}</Text>
        <Text style={styles.message}>{locked ? t('dbError.lockedMessage') : failure.message}</Text>
        <Pressable accessibilityRole="button" onPress={retry} style={styles.button}>
          <Text style={styles.buttonText}>{Platform.OS === 'web' ? t('dbError.reload') : t('dbError.tryAgain')}</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <SQLiteProvider key={attempt} databaseName={DATABASE_NAME} onInit={migrateDbIfNeeded} onError={onError}>
      {children}
    </SQLiteProvider>
  );
}

// Plain colors: the theme depends on settings, which live in the database that failed to open.
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#0A0C10', alignItems: 'center', justifyContent: 'center', padding: 32, gap: 14 },
  title: { color: '#F3F5F9', fontSize: 22, fontWeight: '800', textAlign: 'center' },
  message: { color: '#9AA3B2', fontSize: 15, textAlign: 'center', maxWidth: 360, lineHeight: 21 },
  button: {
    marginTop: 8,
    backgroundColor: '#8E48FF',
    borderRadius: 999,
    paddingHorizontal: 28,
    height: 48,
    justifyContent: 'center',
  },
  buttonText: { color: '#FFFFFF', fontWeight: '700', fontSize: 16 },
});
