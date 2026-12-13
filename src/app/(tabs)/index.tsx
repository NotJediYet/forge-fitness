import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { BlockCard } from '@/components/block-card';
import { DraggableList } from '@/components/draggable-list';
import { RestTimerButton } from '@/components/rest-timer-button';
import { useEntryActions } from '@/components/use-entry-actions';
import { useDb, useLiveQuery } from '@/db/hooks';
import { clearDay, getDay, getDayColors, setDayOrder } from '@/db/repo';
import { addDays, dayOfMonth, longDate, relativeDayLabel, todayKey, weekDays, weekdayMin } from '@/domain/dates';
import { groupBlocks, supersetLetter } from '@/domain/supersets';
import { formatCompact, kgTo, unitLabel } from '@/domain/units';
import { useT } from '@/i18n';
import { useSettings } from '@/state/settings';
import { selectedDateStore } from '@/state/store';
import { useActionSheet } from '@/ui/action-sheet';
import { AppText, Button, Dot, EmptyState, IconButton, tap } from '@/ui/primitives';
import { Screen } from '@/ui/screen';
import { radius, space, useTheme } from '@/ui/theme';
import { alert } from '@/ui/alert';

export default function WorkoutScreen() {
  const theme = useTheme();
  const db = useDb();
  const { settings } = useSettings();
  const date = selectedDateStore.useStore();
  const showSheet = useActionSheet();
  const entryActions = useEntryActions();
  const { t } = useT();
  const [scrollEnabled, setScrollEnabled] = useState(true);

  const week = weekDays(date, settings.weekStartsOn);
  const { data } = useLiveQuery((d) => getDay(d, date), [date]);
  const { data: weekColors } = useLiveQuery((d) => getDayColors(d, week[0], week[6]), [week[0]]);

  const entries = useMemo(() => data?.entries ?? [], [data]);
  const blocks = useMemo(() => groupBlocks(entries), [entries]);
  const supersetLetters = useMemo(() => {
    const map = new Map<number, string>();
    for (const b of blocks) if (b.supersetId != null) map.set(b.supersetId, supersetLetter(map.size));
    return map;
  }, [blocks]);

  const summary = useMemo(() => {
    let sets = 0;
    let volumeKg = 0;
    const colors = new Map<string, string>();
    for (const e of entries) {
      sets += e.sets.length;
      colors.set(e.exercise.categoryName, e.exercise.categoryColor);
      for (const s of e.sets) volumeKg += (s.weight ?? 0) * (s.reps ?? 0);
    }
    return { sets, volumeKg, categories: [...colors.entries()] };
  }, [entries]);

  const setDate = (d: string) => selectedDateStore.set(d);
  const addExercise = () => router.push({ pathname: '/exercise-picker', params: { mode: 'add', date } });
  const copyWorkout = () => router.push({ pathname: '/copy-workout', params: { to: date } });
  const startRoutine = () => router.push({ pathname: '/start-routine', params: { date } });
  const openEntry = (entryId: number) =>
    router.push({ pathname: '/track/[entryId]', params: { entryId: String(entryId) } });

  const openMenu = () => {
    showSheet({
      title: relativeDayLabel(date),
      options: [
        { label: t('workout.addExercise'), icon: 'add', onPress: addExercise },
        { label: t('workout.startRoutine'), icon: 'albums-outline', onPress: startRoutine },
        { label: t('workout.copyPrevious'), icon: 'copy', onPress: copyWorkout },
        ...(entries.length
          ? [
              {
                label: t('workout.saveAsRoutine'),
                icon: 'bookmark-outline' as const,
                onPress: () => router.push({ pathname: '/save-routine', params: { date } }),
              },
              {
                label: t('workout.reorder'),
                icon: 'swap-vertical' as const,
                onPress: () => router.push({ pathname: '/organize', params: { date } }),
              },
              {
                label: t('workout.clear'),
                icon: 'trash' as const,
                destructive: true,
                onPress: () =>
                  alert(t('workout.clearTitle'), t('workout.clearMessage', { day: relativeDayLabel(date) }), [
                    { text: t('common.cancel'), style: 'cancel' },
                    { text: t('common.clear'), style: 'destructive', onPress: () => clearDay(db, date) },
                  ]),
              },
            ]
          : []),
      ],
    });
  };

  const isToday = date === todayKey();

  return (
    <Screen>
      <View style={styles.header}>
        <Pressable style={{ flex: 1 }} onPress={() => setDate(todayKey())} accessibilityHint={t('workout.jumpToToday')}>
          <AppText variant="display" numberOfLines={1}>
            {relativeDayLabel(date)}
          </AppText>
          <AppText tone="muted" variant="label">
            {longDate(date)}
          </AppText>
        </Pressable>
        <RestTimerButton />
        <IconButton icon="ellipsis-horizontal" label={t('workout.options')} onPress={openMenu} />
        {entries.length > 0 && (
          <IconButton icon="add" label={t('workout.addExercise')} tone="accent" onPress={addExercise} />
        )}
      </View>

      <View style={styles.weekRow}>
        <IconButton
          icon="chevron-back"
          label={t('workout.previousDay')}
          size={34}
          tone="plain"
          onPress={() => setDate(addDays(date, -1))}
        />
        {week.map((d) => {
          const selected = d === date;
          const colors = weekColors?.get(d) ?? [];
          return (
            <Pressable
              key={d}
              onPress={() => {
                tap();
                setDate(d);
              }}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              style={[styles.weekDay, selected && { backgroundColor: theme.accent }]}>
              <Text style={[styles.weekDayName, { color: selected ? theme.onAccent : theme.textFaint }]}>
                {weekdayMin(d)}
              </Text>
              <Text
                style={[
                  styles.weekDayNum,
                  { color: selected ? theme.onAccent : d === todayKey() ? theme.accentText : theme.text },
                ]}>
                {dayOfMonth(d)}
              </Text>
              <View style={styles.weekDots}>
                {colors.slice(0, 3).map((c, i) => (
                  <Dot key={i} color={selected ? theme.onAccent : c} size={4} />
                ))}
              </View>
            </Pressable>
          );
        })}
        <IconButton
          icon="chevron-forward"
          label={t('workout.nextDay')}
          size={34}
          tone="plain"
          onPress={() => setDate(addDays(date, 1))}
        />
      </View>

      {data && entries.length === 0 ? (
        <ScrollView contentContainerStyle={styles.emptyWrap}>
          <EmptyState
            icon="barbell"
            title={isToday ? t('workout.emptyTodayTitle') : t('workout.emptyTitle')}
            message={isToday ? t('workout.emptyTodayMessage') : t('workout.emptyMessage')}>
            <Button label={t('workout.startNew')} icon="add" size="lg" onPress={addExercise} />
            <Button
              label={t('workout.startRoutine')}
              icon="albums-outline"
              variant="secondary"
              size="lg"
              onPress={startRoutine}
            />
            <Button
              label={t('workout.copyPreviousShort')}
              icon="copy-outline"
              variant="secondary"
              size="lg"
              onPress={copyWorkout}
            />
          </EmptyState>
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={styles.list} scrollEnabled={scrollEnabled}>
          {entries.length > 0 && (
            <View style={[styles.summary, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Stat label={t('workout.statExercises')} value={String(entries.length)} />
              <View style={[styles.statDivider, { backgroundColor: theme.border }]} />
              <Stat label={t('workout.statSets')} value={String(summary.sets)} />
              <View style={[styles.statDivider, { backgroundColor: theme.border }]} />
              <Stat
                label={t('workout.statVolume', { unit: unitLabel(settings.weightUnit) })}
                value={formatCompact(kgTo(summary.volumeKg, settings.weightUnit))}
              />
            </View>
          )}
          {summary.categories.length > 0 && (
            <View style={styles.categoryRow}>
              {summary.categories.map(([name, color]) => (
                <View key={name} style={[styles.categoryPill, { backgroundColor: theme.surfaceAlt }]}>
                  <Dot color={color} />
                  <AppText variant="caption" tone="muted">
                    {name}
                  </AppText>
                </View>
              ))}
            </View>
          )}
          <DraggableList
            items={blocks}
            keyOf={(b) => b.key}
            onDragActiveChange={(active) => setScrollEnabled(!active)}
            onReorder={(keys) => {
              const byKey = new Map(blocks.map((b) => [b.key, b]));
              setDayOrder(
                db,
                date,
                keys.flatMap((k) => byKey.get(k)?.entries.map((e) => e.id) ?? []),
              );
            }}
            renderItem={(block, { handle }) => (
              <BlockCard
                block={block}
                handle={handle}
                supersetLabel={block.supersetId != null ? supersetLetters.get(block.supersetId) : undefined}
                prSetIds={data?.prSetIds ?? new Set()}
                prefs={settings}
                onPressEntry={openEntry}
                onLongPressEntry={(id) => {
                  const entry = entries.find((e) => e.id === id);
                  if (entry) entryActions(entry);
                }}
              />
            )}
          />
          {entries.length > 0 && (
            <Button label={t('workout.addExercise')} icon="add" variant="secondary" onPress={addExercise} />
          )}
          {entries.length > 0 && (
            <View style={styles.hint}>
              <Ionicons name="hand-left-outline" size={14} color={theme.textFaint} />
              <AppText variant="caption" tone="faint">
                {t('workout.hint')}
              </AppText>
            </View>
          )}
        </ScrollView>
      )}
    </Screen>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', gap: 2 }}>
      <AppText variant="title" style={{ fontVariant: ['tabular-nums'] }}>
        {value}
      </AppText>
      <AppText variant="caption" tone="muted">
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.xl,
    paddingTop: space.md,
    paddingBottom: space.md,
  },
  weekRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.sm, gap: 2, marginBottom: space.sm },
  weekDay: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: radius.md, gap: 2 },
  weekDayName: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase' },
  weekDayNum: { fontSize: 17, fontWeight: '800', fontVariant: ['tabular-nums'] },
  weekDots: { flexDirection: 'row', gap: 2, height: 5, alignItems: 'center' },
  emptyWrap: { flexGrow: 1, justifyContent: 'center', paddingBottom: 60 },
  list: { padding: space.lg, gap: space.md, paddingBottom: 120 },
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: space.lg,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  statDivider: { width: StyleSheet.hairlineWidth, height: 32 },
  categoryRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  categoryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
  },
  hint: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingTop: space.sm },
});
