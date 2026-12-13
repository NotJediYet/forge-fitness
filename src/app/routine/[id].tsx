import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DraggableList } from '@/components/draggable-list';
import { useDb, useLiveQuery } from '@/db/hooks';
import {
  deleteRoutine,
  duplicateRoutine,
  getRoutine,
  linkRoutineItems,
  moveRoutineItemWithinSuperset,
  removeRoutineItems,
  setRoutineOrder,
  startRoutine,
  unlinkRoutineItems,
  updateRoutine,
  updateRoutineItem,
} from '@/db/routines';
import { relativeDayLabel, todayKey } from '@/domain/dates';
import { getExerciseType } from '@/domain/exerciseTypes';
import { groupBlocks, supersetLetter } from '@/domain/supersets';
import type { Routine, RoutineItem } from '@/domain/types';
import { useT } from '@/i18n';
import { openDay } from '@/state/calendar';
import { selectedDateStore } from '@/state/store';
import { useActionSheet } from '@/ui/action-sheet';
import { AppText, Button, Checkbox, Dot, EmptyState, IconButton, tap } from '@/ui/primitives';
import { Header, Screen } from '@/ui/screen';
import { radius, space, useTheme } from '@/ui/theme';
import { alert } from '@/ui/alert';

export default function RoutineEditorScreen() {
  const theme = useTheme();
  const { t, tn } = useT();
  const db = useDb();
  const insets = useSafeAreaInsets();
  const showSheet = useActionSheet();
  const params = useLocalSearchParams<{ id: string; isNew?: string }>();
  const routineId = Number(params.id);
  const [selected, setSelected] = useState<number[]>([]);
  const [scrollEnabled, setScrollEnabled] = useState(true);

  const { data, loading } = useLiveQuery((d) => getRoutine(d, routineId), [routineId]);
  const items = useMemo(() => data?.items ?? [], [data]);
  const blocks = useMemo(() => groupBlocks(items), [items]);
  const letters = useMemo(() => {
    const map = new Map<number, string>();
    for (const b of blocks) if (b.supersetId != null) map.set(b.supersetId, supersetLetter(map.size));
    return map;
  }, [blocks]);

  if (!loading && data === null) {
    return (
      <Screen>
        <Header back title={t('routine.title')} />
        <EmptyState icon="albums-outline" title={t('routine.notFound')} message={t('common.mayBeDeleted')} />
      </Screen>
    );
  }
  if (!data) return <Screen>{null}</Screen>;

  const selectedItems = items.filter((i) => selected.includes(i.id));
  const anyLinked = selectedItems.some((i) => i.supersetId != null);
  const totalSets = items.reduce((a, i) => a + (i.targetSets ?? 0), 0);

  const toggle = (id: number) => {
    tap();
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  };

  const addExercises = () =>
    router.push({ pathname: '/exercise-picker', params: { mode: 'routine', routineId: String(routineId) } });

  const start = () => {
    if (items.length === 0) {
      addExercises();
      return;
    }
    const run = async (date: string) => {
      await startRoutine(db, routineId, date);
      router.dismissAll();
      openDay(date);
    };
    const today = todayKey();
    const day = selectedDateStore.get();
    if (day === today) {
      run(today);
      return;
    }
    showSheet({
      title: t('routines.startNamed', { name: data.routine.name }),
      options: [
        { label: t('date.today'), icon: 'today-outline', onPress: () => run(today) },
        { label: relativeDayLabel(day), icon: 'calendar-outline', onPress: () => run(day) },
      ],
    });
  };

  const menu = () =>
    showSheet({
      title: data.routine.name,
      options: [
        {
          label: t('routine.duplicate'),
          icon: 'copy-outline',
          onPress: async () => {
            const id = await duplicateRoutine(db, routineId);
            router.replace({ pathname: '/routine/[id]', params: { id: String(id) } });
          },
        },
        {
          label: t('routines.delete'),
          icon: 'trash',
          destructive: true,
          onPress: () =>
            alert(t('common.deleteNamed', { name: data.routine.name }), t('routines.deleteMessage'), [
              { text: t('common.cancel'), style: 'cancel' },
              {
                text: t('common.delete'),
                style: 'destructive',
                onPress: async () => {
                  await deleteRoutine(db, routineId);
                  router.back();
                },
              },
            ]),
        },
      ],
    });

  return (
    <Screen>
      <Header
        back
        title={data.routine.name}
        subtitle={`${tn('common.exercises', items.length)} · ${tn('common.sets', totalSets)}`}
        right={<IconButton icon="ellipsis-horizontal" label={t('routine.options')} onPress={menu} />}
      />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: 160 + insets.bottom }]}
          keyboardShouldPersistTaps="handled"
          scrollEnabled={scrollEnabled}>
          <NameFields key={data.routine.id} routine={data.routine} autoFocus={params.isNew === '1'} />

          {items.length === 0 ? (
            <EmptyState icon="barbell-outline" title={t('picker.titleAdd')} message={t('routine.addMessage')}>
              <Button label={t('picker.titleAdd')} icon="add" size="lg" onPress={addExercises} />
            </EmptyState>
          ) : (
            <DraggableList
              items={blocks}
              keyOf={(b) => b.key}
              onDragActiveChange={(active) => setScrollEnabled(!active)}
              onReorder={(keys) => {
                const byKey = new Map(blocks.map((b) => [b.key, b]));
                setRoutineOrder(
                  db,
                  routineId,
                  keys.flatMap((k) => byKey.get(k)?.entries.map((e) => e.id) ?? []),
                );
              }}
              renderItem={(block, { handle }) => {
                const isSuperset = block.supersetId != null;
                return (
                  <View
                    style={[
                      styles.block,
                      { backgroundColor: theme.surface, borderColor: isSuperset ? theme.superset : theme.border },
                      isSuperset && { borderWidth: 1 },
                    ]}>
                    {isSuperset && (
                      <View style={[styles.ssBar, { backgroundColor: theme.supersetSoft }]}>
                        <Ionicons name="link" size={14} color={theme.superset} />
                        <AppText variant="overline" style={{ color: theme.superset, flex: 1 }}>
                          {t('common.supersetLetter', { letter: letters.get(block.supersetId!) ?? '' })}
                        </AppText>
                        {handle}
                      </View>
                    )}
                    {block.entries.map((item, i) => (
                      <ItemRow
                        key={item.id}
                        item={item}
                        checked={selected.includes(item.id)}
                        onToggle={() => toggle(item.id)}
                        handle={isSuperset ? null : handle}
                        divider={i > 0}
                        innerMove={
                          isSuperset
                            ? {
                                up: i > 0 ? () => moveRoutineItemWithinSuperset(db, routineId, item.id, -1) : undefined,
                                down:
                                  i < block.entries.length - 1
                                    ? () => moveRoutineItemWithinSuperset(db, routineId, item.id, 1)
                                    : undefined,
                              }
                            : undefined
                        }
                      />
                    ))}
                  </View>
                );
              }}
            />
          )}

          {items.length > 0 && (
            <>
              <Button label={t('picker.titleAdd')} icon="add" variant="secondary" onPress={addExercises} />
              <View style={styles.hint}>
                <Ionicons name="reorder-three" size={16} color={theme.textFaint} />
                <AppText variant="caption" tone="faint">
                  {t('routine.hint')}
                </AppText>
              </View>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      <View
        style={[
          styles.bar,
          { backgroundColor: theme.surface, borderTopColor: theme.border, paddingBottom: insets.bottom + space.md },
        ]}>
        {selected.length > 0 ? (
          <>
            <Button
              label={t('common.remove')}
              icon="trash-outline"
              variant="danger"
              onPress={async () => {
                await removeRoutineItems(db, routineId, selected);
                setSelected([]);
              }}
            />
            {anyLinked && (
              <Button
                label={t('common.unlink')}
                icon="unlink"
                variant="secondary"
                onPress={async () => {
                  await unlinkRoutineItems(db, routineId, selected);
                  setSelected([]);
                }}
              />
            )}
            <Button
              label={t('common.superset')}
              icon="link"
              variant="superset"
              flex
              disabled={selected.length < 2}
              onPress={async () => {
                await linkRoutineItems(db, routineId, selected);
                setSelected([]);
              }}
            />
          </>
        ) : (
          <Button label={t('routines.startWorkout')} icon="play" size="lg" flex onPress={start} />
        )}
      </View>
    </Screen>
  );
}

function NameFields({ routine, autoFocus }: { routine: Routine; autoFocus: boolean }) {
  const theme = useTheme();
  const { t } = useT();
  const db = useDb();
  const [name, setName] = useState(routine.name);
  const [notes, setNotes] = useState(routine.notes ?? '');

  const save = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setName(routine.name);
      return;
    }
    if (trimmed === routine.name && (notes.trim() || null) === routine.notes) return;
    updateRoutine(db, routine.id, { name: trimmed, notes: notes.trim() || null });
  };

  return (
    <View style={{ gap: space.sm }}>
      <TextInput
        value={name}
        onChangeText={setName}
        onEndEditing={save}
        onBlur={save}
        autoFocus={autoFocus}
        selectTextOnFocus={autoFocus}
        placeholder={t('routine.namePlaceholder')}
        placeholderTextColor={theme.textFaint}
        accessibilityLabel={t('routine.namePlaceholder')}
        returnKeyType="done"
        maxLength={80}
        style={[styles.nameInput, { color: theme.text, borderColor: theme.border, backgroundColor: theme.surface }]}
      />
      <TextInput
        value={notes}
        onChangeText={setNotes}
        onEndEditing={save}
        onBlur={save}
        placeholder={t('routine.notesPlaceholder')}
        placeholderTextColor={theme.textFaint}
        accessibilityLabel={t('routine.notesLabel')}
        multiline
        maxLength={500}
        style={[styles.notesInput, { color: theme.text, borderColor: theme.border, backgroundColor: theme.surface }]}
      />
    </View>
  );
}

function ItemRow({
  item,
  checked,
  onToggle,
  handle,
  divider,
  innerMove,
}: {
  item: RoutineItem;
  checked: boolean;
  onToggle: () => void;
  handle: ReactNode;
  divider: boolean;
  innerMove?: { up?: () => void; down?: () => void };
}) {
  const theme = useTheme();
  const { t, tn } = useT();
  const db = useDb();
  const [note, setNote] = useState(item.targetNote ?? '');
  const sets = item.targetSets ?? 0;

  const setSets = (n: number) => {
    tap();
    updateRoutineItem(db, item.id, { targetSets: Math.max(0, Math.min(20, n)) || null, targetNote: item.targetNote });
  };
  const saveNote = () => {
    const value = note.trim() || null;
    if (value !== item.targetNote) updateRoutineItem(db, item.id, { targetSets: item.targetSets, targetNote: value });
  };

  return (
    <View style={[styles.item, divider && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border }]}>
      <View style={styles.itemTop}>
        <Pressable onPress={onToggle} hitSlop={8} accessibilityRole="checkbox" accessibilityState={{ checked }}>
          <Checkbox checked={checked} />
        </Pressable>
        <Dot color={item.exercise.categoryColor} size={10} />
        <View style={{ flex: 1 }}>
          <AppText variant="label" numberOfLines={1} style={{ fontSize: 15.5 }}>
            {item.exercise.name}
          </AppText>
          <AppText variant="caption" tone="muted">
            {`${item.exercise.categoryName} · ${getExerciseType(item.exercise.type).label}`}
          </AppText>
        </View>
        {innerMove && (
          <View style={{ flexDirection: 'row' }}>
            <IconButton
              icon="chevron-up"
              label={t('common.moveUpInSuperset')}
              size={28}
              tone="plain"
              color={innerMove.up ? theme.text : theme.textFaint}
              onPress={innerMove.up}
            />
            <IconButton
              icon="chevron-down"
              label={t('common.moveDownInSuperset')}
              size={28}
              tone="plain"
              color={innerMove.down ? theme.text : theme.textFaint}
              onPress={innerMove.down}
            />
          </View>
        )}
        {handle}
      </View>
      <View style={styles.itemBottom}>
        <View style={[styles.setsStepper, { backgroundColor: theme.surfaceAlt }]}>
          <Pressable
            onPress={() => setSets(sets - 1)}
            hitSlop={6}
            accessibilityLabel={t('routine.fewerSets')}
            style={styles.stepBtn}>
            <Ionicons name="remove" size={18} color={theme.text} />
          </Pressable>
          <AppText variant="label" style={{ minWidth: 52, textAlign: 'center', fontVariant: ['tabular-nums'] }}>
            {sets ? tn('common.sets', sets) : t('workout.statSets')}
          </AppText>
          <Pressable
            onPress={() => setSets(sets + 1)}
            hitSlop={6}
            accessibilityLabel={t('routine.moreSets')}
            style={styles.stepBtn}>
            <Ionicons name="add" size={18} color={theme.text} />
          </Pressable>
        </View>
        <TextInput
          value={note}
          onChangeText={setNote}
          onEndEditing={saveNote}
          onBlur={saveNote}
          placeholder={t('routine.targetPlaceholder')}
          placeholderTextColor={theme.textFaint}
          accessibilityLabel={t('routine.targetFor', { name: item.exercise.name })}
          maxLength={80}
          style={[styles.targetInput, { color: theme.text, backgroundColor: theme.surfaceAlt }]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.md },
  nameInput: {
    fontSize: 22,
    fontWeight: '800',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    paddingHorizontal: space.lg,
    height: 56,
  },
  notesInput: {
    fontSize: 15,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    paddingHorizontal: space.lg,
    paddingTop: 12,
    minHeight: 56,
    textAlignVertical: 'top',
  },
  block: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  ssBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingLeft: space.lg,
    paddingRight: space.sm,
    minHeight: 40,
  },
  item: { padding: space.md, gap: space.sm },
  itemTop: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  itemBottom: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingLeft: 36 },
  setsStepper: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.pill, height: 36 },
  stepBtn: { width: 34, height: 36, alignItems: 'center', justifyContent: 'center' },
  targetInput: { flex: 1, minWidth: 0, height: 36, borderRadius: radius.pill, paddingHorizontal: 14, fontSize: 14 },
  hint: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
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
});
