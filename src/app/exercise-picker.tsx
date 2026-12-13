import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useDb, useLiveQuery } from '@/db/hooks';
import { addEntries, addExercisesToSuperset, getRecentExerciseIds, listCategories, listExercises } from '@/db/repo';
import { addRoutineExercises } from '@/db/routines';
import { getExerciseType } from '@/domain/exerciseTypes';
import { useT } from '@/i18n';
import { calendarFilterStore } from '@/state/store';
import { AppText, Button, Checkbox, Chip, Dot, EmptyState, IconButton, ListRow, SearchField } from '@/ui/primitives';
import { Header, Screen } from '@/ui/screen';
import { space, useTheme } from '@/ui/theme';

type Mode = 'add' | 'superset' | 'filter' | 'routine';
const RECENT = -1;

/**
 * Multi-select exercise chooser.
 * - mode=add&date=…       add exercises to a day (separately or as a superset)
 * - mode=superset&entryId=… add exercises into the superset of an entry
 * - mode=filter            choose exercises for the calendar filter
 */
export default function ExercisePicker() {
  const theme = useTheme();
  const db = useDb();
  const insets = useSafeAreaInsets();
  const { t, tn } = useT();
  const params = useLocalSearchParams<{ mode?: Mode; date?: string; entryId?: string; routineId?: string }>();
  const mode: Mode =
    params.mode === 'superset' || params.mode === 'filter' || params.mode === 'routine' ? params.mode : 'add';

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<number | null>(null);
  const [selected, setSelected] = useState<number[]>(() =>
    mode === 'filter' ? calendarFilterStore.get().exerciseIds : [],
  );
  const [busy, setBusy] = useState(false);

  const { data: exercises } = useLiveQuery((d) => listExercises(d), []);
  const { data: categories } = useLiveQuery((d) => listCategories(d), []);
  const { data: recentIds } = useLiveQuery((d) => getRecentExerciseIds(d), []);

  const visible = useMemo(() => {
    const list = exercises ?? [];
    const q = query.trim().toLowerCase();
    if (q) return list.filter((e) => e.name.toLowerCase().includes(q) || e.baseName.toLowerCase().includes(q));
    if (category === RECENT) {
      const byId = new Map(list.map((e) => [e.id, e]));
      return (recentIds ?? []).map((id) => byId.get(id)).filter((e) => e != null);
    }
    if (category != null) return list.filter((e) => e.categoryId === category);
    return list;
  }, [exercises, query, category, recentIds]);

  const toggle = (id: number) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const finish = async (asSuperset: boolean) => {
    if (busy) return;
    setBusy(true);
    try {
      if (mode === 'filter') {
        calendarFilterStore.set((f) => ({ ...f, exerciseIds: selected }));
        router.back();
        return;
      }
      if (mode === 'routine' && params.routineId) {
        await addRoutineExercises(db, Number(params.routineId), selected, asSuperset);
        router.back();
        return;
      }
      if (mode === 'superset' && params.entryId) {
        await addExercisesToSuperset(db, Number(params.entryId), selected);
        router.back();
        return;
      }
      if (!params.date) return;
      const ids = await addEntries(db, params.date, selected, asSuperset);
      // Jump straight into tracking the first added exercise.
      router.dismiss();
      if (ids[0]) router.push({ pathname: '/track/[entryId]', params: { entryId: String(ids[0]) } });
    } finally {
      setBusy(false);
    }
  };

  const title =
    mode === 'filter'
      ? t('picker.titleFilter')
      : mode === 'superset'
        ? t('picker.titleSuperset')
        : mode === 'routine'
          ? t('picker.titleRoutine')
          : t('picker.titleAdd');

  return (
    <Screen modal>
      <Header
        close
        title={title}
        subtitle={selected.length ? tn('picker.selected', selected.length) : t('picker.tapToSelect')}
        right={
          mode !== 'filter' ? (
            <IconButton
              icon="create-outline"
              label={t('exerciseForm.newTitle')}
              onPress={() =>
                router.push({
                  pathname: '/exercise/edit',
                  params: category && category > 0 ? { categoryId: String(category) } : {},
                })
              }
            />
          ) : undefined
        }
      />
      <View style={{ paddingHorizontal: space.lg, gap: space.md }}>
        <SearchField value={query} onChangeText={setQuery} placeholder={t('picker.search')} />
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
        style={{ flexGrow: 0, flexShrink: 0 }}>
        <Chip label={t('picker.all')} selected={category == null} onPress={() => setCategory(null)} />
        {(recentIds?.length ?? 0) > 0 && (
          <Chip
            label={t('picker.recent')}
            icon="time-outline"
            selected={category === RECENT}
            onPress={() => setCategory(RECENT)}
          />
        )}
        {categories?.map((c) => (
          <Chip
            key={c.id}
            label={c.name}
            color={c.color}
            selected={category === c.id}
            onPress={() => setCategory(c.id)}
          />
        ))}
      </ScrollView>

      <FlatList
        data={visible}
        keyExtractor={(e) => String(e.id)}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: 140 }}
        ListEmptyComponent={
          exercises ? (
            <EmptyState icon="search" title={t('picker.noneFound')} message={t('picker.noneFoundMessage')}>
              <Button
                label={query ? t('picker.create', { name: query.trim() }) : t('exerciseForm.newTitle')}
                icon="add"
                variant="secondary"
                onPress={() => router.push({ pathname: '/exercise/edit', params: { name: query.trim() } })}
              />
            </EmptyState>
          ) : undefined
        }
        renderItem={({ item }) => {
          const checked = selected.includes(item.id);
          const order = selected.indexOf(item.id);
          return (
            <ListRow
              title={item.name}
              subtitle={`${item.categoryName} · ${getExerciseType(item.type).label}`}
              onPress={() => toggle(item.id)}
              left={<Dot color={item.categoryColor} size={10} />}
              right={
                <View style={styles.right}>
                  {checked && selected.length > 1 && mode !== 'filter' && (
                    <AppText variant="caption" tone="accent">
                      {`#${order + 1}`}
                    </AppText>
                  )}
                  <Checkbox checked={checked} />
                </View>
              }
            />
          );
        }}
      />

      {(selected.length > 0 || mode === 'filter') && (
        <View
          style={[
            styles.bar,
            { backgroundColor: theme.surface, borderTopColor: theme.border, paddingBottom: insets.bottom + space.md },
          ]}>
          {mode === 'filter' ? (
            <>
              <Button label={t('common.clear')} variant="secondary" onPress={() => setSelected([])} />
              <Button
                label={selected.length ? t('picker.showCount', { n: selected.length }) : t('picker.showAll')}
                flex
                onPress={() => finish(false)}
              />
            </>
          ) : mode === 'superset' ? (
            <Button
              label={t('picker.addToSuperset', { n: selected.length })}
              icon="link"
              flex
              size="lg"
              loading={busy}
              onPress={() => finish(true)}
            />
          ) : (
            <>
              {selected.length > 1 && (
                <Button
                  label={t('picker.asSuperset')}
                  icon="link"
                  variant="superset"
                  size="lg"
                  onPress={() => finish(true)}
                />
              )}
              <Button
                label={selected.length > 1 ? t('picker.addCount', { n: selected.length }) : t('workout.addExercise')}
                icon="add"
                flex
                size="lg"
                loading={busy}
                onPress={() => finish(false)}
              />
            </>
          )}
        </View>
      )}
      {mode !== 'filter' && selected.length === 0 && (
        <View style={[styles.tip, { backgroundColor: theme.bg, paddingBottom: insets.bottom + space.md }]}>
          <Ionicons name="link" size={14} color={theme.textFaint} />
          <AppText variant="caption" tone="faint">
            {t('picker.supersetTip')}
          </AppText>
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { paddingHorizontal: space.lg, paddingVertical: space.md, gap: space.sm },
  right: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  tip: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingTop: space.sm,
  },
});
