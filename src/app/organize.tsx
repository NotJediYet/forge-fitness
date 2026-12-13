import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useDb, useLiveQuery } from '@/db/hooks';
import { DraggableList } from '@/components/draggable-list';
import { deleteEntries, getDay, linkEntries, moveWithinSuperset, setDayOrder, unlinkEntries } from '@/db/repo';
import { isDateKey, relativeDayLabel, todayKey } from '@/domain/dates';
import { groupBlocks, supersetLetter } from '@/domain/supersets';
import { useT } from '@/i18n';
import { AppText, Button, Checkbox, Dot, EmptyState, IconButton, tap } from '@/ui/primitives';
import { Header, Screen } from '@/ui/screen';
import { radius, space, useTheme } from '@/ui/theme';
import { alert } from '@/ui/alert';

/** Reorder a day's exercises and group/ungroup supersets. */
export default function OrganizeScreen() {
  const theme = useTheme();
  const { t, tn } = useT();
  const db = useDb();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ date?: string }>();
  const date = isDateKey(params.date) ? params.date : todayKey();
  const [selected, setSelected] = useState<number[]>([]);
  const [scrollEnabled, setScrollEnabled] = useState(true);

  const { data } = useLiveQuery((d) => getDay(d, date), [date]);
  const entries = useMemo(() => data?.entries ?? [], [data]);
  const blocks = useMemo(() => groupBlocks(entries), [entries]);
  const selectedEntries = entries.filter((e) => selected.includes(e.id));
  const anyLinked = selectedEntries.some((e) => e.supersetId != null);

  const toggle = (id: number) => {
    tap();
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  };

  const link = async () => {
    await linkEntries(db, date, selected);
    setSelected([]);
  };
  const unlink = async () => {
    await unlinkEntries(db, date, selected);
    setSelected([]);
  };
  const remove = () => {
    const sets = selectedEntries.reduce((a, e) => a + e.sets.length, 0);
    alert(
      t('organize.removeTitle', { exercises: tn('common.exercises', selected.length) }),
      sets ? t('organize.removeMessage', { sets: tn('common.loggedSets', sets) }) : undefined,
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.remove'),
          style: 'destructive',
          onPress: async () => {
            await deleteEntries(db, date, selected);
            setSelected([]);
          },
        },
      ],
    );
  };

  const letters = useMemo(() => {
    const map = new Map<number, string>();
    for (const b of blocks) if (b.supersetId != null) map.set(b.supersetId, supersetLetter(map.size));
    return map;
  }, [blocks]);

  return (
    <Screen modal>
      <Header close title={t('workout.reorder')} subtitle={t('organize.subtitle', { day: relativeDayLabel(date) })} />
      {data && entries.length === 0 ? (
        <EmptyState icon="list-outline" title={t('organize.emptyTitle')} message={t('organize.emptyMessage')} />
      ) : (
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: 140 + insets.bottom }]}
          scrollEnabled={scrollEnabled}>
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
            renderItem={(block, { handle, index: bi }) => {
              const isSuperset = block.supersetId != null;
              const letter = block.supersetId != null ? letters.get(block.supersetId) : null;
              return (
                <View
                  style={[
                    styles.block,
                    { backgroundColor: theme.surface, borderColor: isSuperset ? theme.superset : theme.border },
                    isSuperset && { borderWidth: 1 },
                  ]}>
                  <View style={styles.blockHeader}>
                    {isSuperset ? (
                      <View style={[styles.ssTag, { backgroundColor: theme.supersetSoft }]}>
                        <Ionicons name="link" size={13} color={theme.superset} />
                        <AppText variant="overline" style={{ color: theme.superset }}>
                          {t('common.supersetLetter', { letter: letter ?? '' })}
                        </AppText>
                      </View>
                    ) : (
                      <AppText variant="overline" tone="faint">{`#${bi + 1}`}</AppText>
                    )}
                    <View style={{ flex: 1 }} />
                    {handle}
                  </View>
                  {block.entries.map((e, i) => (
                    <Pressable
                      key={e.id}
                      onPress={() => toggle(e.id)}
                      style={({ pressed }) => [styles.entry, pressed && { backgroundColor: theme.surfaceAlt }]}>
                      <Checkbox checked={selected.includes(e.id)} />
                      <Dot color={e.exercise.categoryColor} />
                      <View style={{ flex: 1 }}>
                        <AppText variant="label" numberOfLines={1}>
                          {e.exercise.name}
                        </AppText>
                        <AppText variant="caption" tone="muted">
                          {tn('common.sets', e.sets.length)}
                        </AppText>
                      </View>
                      {isSuperset && (
                        <View style={styles.innerMove}>
                          <IconButton
                            icon="chevron-up"
                            label={t('common.moveUpInSuperset')}
                            size={28}
                            tone="plain"
                            color={i === 0 ? theme.textFaint : theme.text}
                            onPress={() => moveWithinSuperset(db, date, e.id, -1)}
                          />
                          <IconButton
                            icon="chevron-down"
                            label={t('common.moveDownInSuperset')}
                            size={28}
                            tone="plain"
                            color={i === block.entries.length - 1 ? theme.textFaint : theme.text}
                            onPress={() => moveWithinSuperset(db, date, e.id, 1)}
                          />
                        </View>
                      )}
                    </Pressable>
                  ))}
                </View>
              );
            }}
          />
          <View style={styles.hint}>
            <Ionicons name="reorder-three" size={16} color={theme.textFaint} />
            <AppText variant="caption" tone="faint">
              {t('organize.hint')}
            </AppText>
          </View>
        </ScrollView>
      )}

      {selected.length > 0 && (
        <View
          style={[
            styles.bar,
            { backgroundColor: theme.surface, borderTopColor: theme.border, paddingBottom: insets.bottom + space.md },
          ]}>
          <Button label={t('common.remove')} icon="trash-outline" variant="danger" onPress={remove} />
          {anyLinked && <Button label={t('common.unlink')} icon="unlink" variant="secondary" onPress={unlink} />}
          <Button
            label={t('common.superset')}
            icon="link"
            variant="superset"
            flex
            disabled={selected.length < 2}
            onPress={link}
          />
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.md },
  block: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: space.sm },
  blockHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.sm,
    paddingBottom: 4,
  },
  ssTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  entry: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.sm, borderRadius: radius.md },
  innerMove: { flexDirection: 'row' },
  hint: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingTop: 4 },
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
