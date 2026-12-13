import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { formatDuration } from '@/domain/units';
import { useT } from '@/i18n';
import { useSettings } from '@/state/settings';
import { useRestTimer } from '@/state/timer';
import { AppText, Button, Chip, IconButton } from '@/ui/primitives';
import { space, useTheme } from '@/ui/theme';

const PRESETS = [30, 60, 90, 120, 180, 240];
const SIZE = 210;
const STROKE = 12;

export default function RestTimerSheet() {
  const theme = useTheme();
  const { t } = useT();
  const timer = useRestTimer();
  const { settings, update } = useSettings();
  const [length, setLength] = useState(settings.restSeconds);

  const shown = timer.running ? timer.remaining : length;
  const progress = timer.running ? timer.remaining / Math.max(1, timer.total) : 1;
  const r = (SIZE - STROKE) / 2;
  const circumference = 2 * Math.PI * r;

  return (
    <View style={[styles.container, { backgroundColor: theme.surface }]}>
      <View style={styles.header}>
        <IconButton icon="chevron-back" label={t('common.back')} onPress={() => router.back()} />
        <AppText variant="overline" tone="muted" style={styles.title}>
          {timer.finished ? t('timer.complete') : timer.running ? t('timer.resting') : t('settings.restTimer')}
        </AppText>
        <View style={styles.headerSpacer} />
      </View>
      <View style={{ width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={SIZE} height={SIZE} style={StyleSheet.absoluteFill}>
          <Circle cx={SIZE / 2} cy={SIZE / 2} r={r} stroke={theme.surfaceHigh} strokeWidth={STROKE} fill="none" />
          <Circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={r}
            stroke={theme.accent}
            strokeWidth={STROKE}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${circumference} ${circumference}`}
            strokeDashoffset={circumference * (1 - progress)}
            transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
          />
        </Svg>
        <AppText style={[styles.time, { color: theme.text }]} accessibilityLiveRegion="polite">
          {formatDuration(shown)}
        </AppText>
        <AppText variant="caption" tone="muted">
          {timer.running ? t('timer.of', { time: formatDuration(timer.total) }) : t('timer.tapPreset')}
        </AppText>
      </View>

      {timer.running ? (
        <View style={styles.row}>
          <Button label="−15s" variant="secondary" onPress={() => timer.adjust(-15)} />
          <Button label={t('timer.stop')} icon="stop" variant="danger" flex onPress={timer.stop} />
          <Button label="+15s" variant="secondary" onPress={() => timer.adjust(15)} />
        </View>
      ) : (
        <>
          <View style={styles.presets}>
            {PRESETS.map((p) => (
              <Chip key={p} label={formatDuration(p)} selected={p === length} onPress={() => setLength(p)} />
            ))}
          </View>
          <View style={styles.row}>
            <Button label="−15s" variant="secondary" onPress={() => setLength((l) => Math.max(15, l - 15))} />
            <Button label={t('routines.start')} icon="play" flex size="lg" onPress={() => timer.start(length)} />
            <Button label="+15s" variant="secondary" onPress={() => setLength((l) => l + 15)} />
          </View>
          {length !== settings.restSeconds && (
            <Button
              label={t('timer.makeDefault', { time: formatDuration(length) })}
              variant="ghost"
              size="sm"
              onPress={() => update('restSeconds', length)}
            />
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', gap: space.lg, padding: space.xl, paddingTop: space.lg },
  header: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch' },
  title: { flex: 1, textAlign: 'center' },
  headerSpacer: { width: 40 },
  time: { fontSize: 52, fontWeight: '800', fontVariant: ['tabular-nums'], letterSpacing: -1 },
  row: { flexDirection: 'row', gap: space.sm, alignSelf: 'stretch' },
  presets: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.sm },
});
