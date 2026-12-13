import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, PanResponder, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { MonthGrid } from '@/components/month-grid';
import { useLiveQuery } from '@/db/hooks';
import { getDay, getWorkoutIndex, getWorkoutList, listCategories, type WorkoutListEntry } from '@/db/repo';
import { addMonths, fromKey, longDate, monthRange, monthYear, relativeDayLabel, todayKey } from '@/domain/dates';
import { useT } from '@/i18n';
import { isFiltered, matchesFilter, openDay } from '@/state/calendar';
import { calendarFilterStore, selectedDateStore, type CalendarFilter } from '@/state/store';
import { AppText, Button, Card, Dot, IconButton, Segmented } from '@/ui/primitives';
import { Screen } from '@/ui/screen';
import { radius, space, useTheme } from '@/ui/theme';
import { useSettings } from '@/state/settings';

export default function CalendarScreen() {
  const theme = useTheme();
  const { t, tn } = useT();
  const { settings } = useSettings();
  const filter = calendarFilterStore.useStore();
  const today = todayKey();
  const [cursor, setCursor] = useState(() => {
    const d = fromKey(selectedDateStore.get());
    return { year: d.getFullYear(), month: d.getMonth() };
  });
  const [selected, setSelected] = useState<string>(selectedDateStore.get());

  const { data: index } = useLiveQuery((d) => getWorkoutIndex(d), []);
  const { data: categories } = useLiveQuery((d) => listCategories(d), []);

  const { dots, total } = useMemo(() => {
    const colorOf = new Map(categories?.map((c) => [c.id, c.color]));
    const map = new Map<string, string[]>();
    for (const row of index ?? []) {
      if (!matchesFilter(filter, row)) continue;
      const color = colorOf.get(row.categoryId);
      const list = map.get(row.date) ?? [];
      if (color && !list.includes(color)) list.push(color);
      map.set(row.date, list);
    }
    return { dots: map, total: map.size };
  }, [index, categories, filter]);

  const range = monthRange(cursor.year, cursor.month);
  const monthCount = [...dots.keys()].filter((d) => d >= range.start && d <= range.end).length;
  const shift = (delta: number) => setCursor((c) => addMonths(c.year, c.month, delta));
  const isCurrentMonth = cursor.year === new Date().getFullYear() && cursor.month === new Date().getMonth();

  const swipe = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 24 && Math.abs(g.dx) > Math.abs(g.dy) * 2,
        onPanResponderRelease: (_, g) => {
          if (g.dx < -40) setCursor((c) => addMonths(c.year, c.month, 1));
          else if (g.dx > 40) setCursor((c) => addMonths(c.year, c.month, -1));
        },
      }),
    [],
  );

  const goToday = () => {
    const d = new Date();
    setCursor({ year: d.getFullYear(), month: d.getMonth() });
    setSelected(today);
  };

  return (
    <Screen>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <AppText variant="display">{t('calendar.title')}</AppText>
          <AppText variant="label" tone="muted">
            {isFiltered(filter) ? tn('calendar.matching', total) : tn('calendar.logged', total)}
          </AppText>
        </View>
        <IconButton
          icon="options-outline"
          label={t('calendar.filters')}
          badge={isFiltered(filter)}
          onPress={() => router.push('/calendar-filters')}
        />
      </View>
      <View style={{ paddingHorizontal: space.lg, paddingBottom: space.md }}>
        <Segmented
          value={filter.view}
          onChange={(view) => calendarFilterStore.set((f) => ({ ...f, view }))}
          options={[
            { value: 'month', label: t('calendar.month'), icon: 'calendar-outline' },
            { value: 'list', label: t('calendar.list'), icon: 'list-outline' },
          ]}
        />
      </View>

      {filter.view === 'month' ? (
        <ScrollView contentContainerStyle={styles.content}>
          <Card style={styles.monthCard}>
            <View {...swipe.panHandlers}>
              <View style={styles.monthNav}>
                <IconButton
                  icon="chevron-back"
                  label={t('calendar.previousMonth')}
                  size={36}
                  onPress={() => shift(-1)}
                />
                <View style={{ flex: 1, alignItems: 'center' }}>
                  <AppText variant="heading">{monthYear(cursor.year, cursor.month)}</AppText>
                  <AppText variant="caption" tone="muted">
                    {tn('common.workouts', monthCount)}
                  </AppText>
                </View>
                <IconButton icon="chevron-forward" label={t('calendar.nextMonth')} size={36} onPress={() => shift(1)} />
              </View>
              <MonthGrid
                year={cursor.year}
                month={cursor.month}
                weekStartsOn={settings.weekStartsOn}
                dots={dots}
                selected={selected}
                onSelect={setSelected}
              />
            </View>
            {!isCurrentMonth && (
              <Pressable onPress={goToday} style={[styles.todayLink, { backgroundColor: theme.surfaceAlt }]}>
                <Ionicons name="return-down-back" size={14} color={theme.textMuted} />
                <AppText variant="caption" tone="muted">
                  {t('calendar.backToToday')}
                </AppText>
              </Pressable>
            )}
          </Card>
          <DayPreview date={selected} hasWorkout={dots.has(selected)} />
          {categories && categories.length > 0 && (
            <View style={styles.legend}>
              {categories.map((c) => (
                <View key={c.id} style={styles.legendItem}>
                  <Dot color={c.color} />
                  <AppText variant="caption" tone="muted">
                    {c.name}
                  </AppText>
                </View>
              ))}
            </View>
          )}
        </ScrollView>
      ) : (
        <WorkoutList filter={filter} />
      )}
    </Screen>
  );
}

function DayPreview({ date, hasWorkout }: { date: string; hasWorkout: boolean }) {
  const theme = useTheme();
  const { t, tn } = useT();
  const { data } = useLiveQuery((d) => getDay(d, date), [date]);
  const entries = data?.entries ?? [];
  return (
    <Card style={styles.preview}>
      <View style={styles.previewHeader}>
        <View style={{ flex: 1 }}>
          <AppText variant="heading">{relativeDayLabel(date)}</AppText>
          <AppText variant="caption" tone="muted">
            {longDate(date)}
          </AppText>
        </View>
        <Button
          label={entries.length ? t('calendar.open') : t('calendar.log')}
          icon={entries.length ? 'arrow-forward' : 'add'}
          size="sm"
          variant={entries.length ? 'primary' : 'secondary'}
          onPress={() => openDay(date)}
        />
      </View>
      {entries.length === 0 ? (
        <AppText tone="faint" style={{ paddingVertical: space.sm }}>
          {hasWorkout ? t('common.loading') : t('calendar.restDay')}
        </AppText>
      ) : (
        entries.map((e) => (
          <View key={e.id} style={styles.previewRow}>
            <Dot color={e.exercise.categoryColor} />
            {e.supersetId != null && <Ionicons name="link" size={13} color={theme.superset} />}
            <AppText style={{ flex: 1 }} numberOfLines={1}>
              {e.exercise.name}
            </AppText>
            <AppText variant="caption" tone="muted">
              {tn('common.sets', e.sets.length)}
            </AppText>
          </View>
        ))
      )}
    </Card>
  );
}

function WorkoutList({ filter }: { filter: CalendarFilter }) {
  const theme = useTheme();
  const { t, tn } = useT();
  const { data } = useLiveQuery((d) => getWorkoutList(d), []);

  const days = useMemo(() => {
    const byDate = new Map<string, WorkoutListEntry[]>();
    for (const e of data ?? []) {
      const list = byDate.get(e.date) ?? [];
      list.push(e);
      byDate.set(e.date, list);
    }
    return [...byDate.entries()]
      .filter(([, entries]) => entries.some((e) => matchesFilter(filter, e)))
      .map(([date, entries]) => ({ date, entries }));
  }, [data, filter]);

  return (
    <FlatList
      data={days}
      keyExtractor={(d) => d.date}
      contentContainerStyle={styles.content}
      ListEmptyComponent={
        data ? (
          <AppText tone="muted" style={{ textAlign: 'center', marginTop: space.xxl }}>
            {isFiltered(filter) ? t('calendar.noMatches') : t('calendar.noWorkouts')}
          </AppText>
        ) : undefined
      }
      renderItem={({ item }) => {
        const colors = [...new Set(item.entries.map((e) => e.categoryColor))];
        const sets = item.entries.reduce((a, e) => a + e.setCount, 0);
        return (
          <Card onPress={() => openDay(item.date)} style={styles.listCard}>
            <View style={styles.previewHeader}>
              <View style={{ flex: 1 }}>
                <AppText variant="heading">{relativeDayLabel(item.date)}</AppText>
                <AppText variant="caption" tone="muted">
                  {`${tn('common.exercises', item.entries.length)} · ${tn('common.sets', sets)}`}
                </AppText>
              </View>
              <View style={styles.dotRow}>
                {colors.map((c) => (
                  <Dot key={c} color={c} />
                ))}
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.textFaint} />
            </View>
            {item.entries.map((e) => (
              <View key={e.entryId} style={[styles.previewRow, !matchesFilter(filter, e) && { opacity: 0.4 }]}>
                <Dot color={e.categoryColor} />
                {e.supersetId != null && <Ionicons name="link" size={13} color={theme.superset} />}
                <AppText style={{ flex: 1 }} numberOfLines={1}>
                  {e.name}
                </AppText>
                <AppText variant="caption" tone="muted">
                  {tn('common.sets', e.setCount)}
                </AppText>
              </View>
            ))}
          </Card>
        );
      }}
    />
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
  content: { padding: space.lg, gap: space.md, paddingBottom: 120 },
  monthCard: { padding: space.md, gap: space.sm },
  monthNav: { flexDirection: 'row', alignItems: 'center', paddingBottom: space.sm },
  todayLink: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.pill,
  },
  preview: { padding: space.lg, gap: space.sm },
  previewHeader: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: 4 },
  previewRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: 5 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md, paddingHorizontal: space.sm },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  listCard: { padding: space.lg, gap: 2 },
  dotRow: { flexDirection: 'row', gap: 4 },
});
