import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';

import { formatDuration } from '@/domain/units';
import { useT } from '@/i18n';
import { useSettings } from '@/state/settings';
import { useRestTimer } from '@/state/timer';
import { Button, IconButton, tap } from '@/ui/primitives';
import { radius, useTheme } from '@/ui/theme';

/** Header control: a timer icon when idle, a live countdown pill while resting. */
export function RestTimerButton() {
  const theme = useTheme();
  const { t } = useT();
  const timer = useRestTimer();
  const open = () => router.push('/rest-timer');

  if (!timer.running && !timer.finished) {
    return <IconButton icon="timer-outline" label={t('settings.restTimer')} onPress={open} />;
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={timer.finished ? t('timer.finished') : t('timer.secondsLeft', { n: timer.remaining })}
      onPress={() => {
        tap();
        open();
      }}
      style={[styles.pill, { backgroundColor: timer.finished ? theme.accent : theme.accentSoft }]}>
      <Ionicons
        name={timer.finished ? 'checkmark-circle' : 'timer'}
        size={16}
        color={timer.finished ? theme.onAccent : theme.accentText}
      />
      <Text style={[styles.text, { color: timer.finished ? theme.onAccent : theme.accentText }]}>
        {timer.finished ? t('timer.go') : formatDuration(timer.remaining)}
      </Text>
    </Pressable>
  );
}

/** One-tap manual start for the rest timer; shows the countdown while resting. */
export function RestStartButton() {
  const timer = useRestTimer();
  const { t } = useT();
  const { settings } = useSettings();
  if (timer.running) {
    return (
      <Button
        label={t('timer.restingFor', { time: formatDuration(timer.remaining) })}
        icon="timer"
        variant="secondary"
        onPress={() => router.push('/rest-timer')}
      />
    );
  }
  return (
    <Button
      label={
        timer.finished
          ? t('timer.doneStartAgain')
          : t('timer.startRest', { time: formatDuration(settings.restSeconds) })
      }
      icon="timer-outline"
      variant="secondary"
      onPress={() => timer.start()}
    />
  );
}

const styles = StyleSheet.create({
  pill: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  text: { fontWeight: '800', fontSize: 15, fontVariant: ['tabular-nums'] },
});
