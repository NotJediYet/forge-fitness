import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { useDb, useLiveQuery } from '@/db/hooks';
import { addExercisesToSuperset, getDay, getEntry, getRecentSupersets, joinSuperset } from '@/db/repo';
import { relativeDayLabel } from '@/domain/dates';
import { groupBlocks, supersetLetter } from '@/domain/supersets';
import { useT } from '@/i18n';
import { AppText, Card, Dot, EmptyState, ListRow, SectionHeader } from '@/ui/primitives';
import { Header, Screen } from '@/ui/screen';
import { radius, space, useTheme } from '@/ui/theme';

/**
 * "Add to superset" for one exercise in a workout:
 * join an existing superset, link with another exercise of the day,
 * add new exercises, or copy a superset from a previous workout.
 */
export default function SupersetScreen() {
  const theme = useTheme();
  const { t, tn } = useT();
  const db = useDb();
  const { entryId: raw } = useLocalSearchParams<{ entryId: string }>();
  const entryId = Number(raw);

  const { data } = useLiveQuery(
    async (d) => {
      const entry = await getEntry(d, entryId);
      if (!entry) return null;
      const [day, recent] = await Promise.all([getDay(d, entry.date), getRecentSupersets(d, entry.date)]);
      return { entry, day, recent };
    },
    [entryId],
  );

  const blocks = useMemo(() => groupBlocks(data?.day.entries ?? []), [data]);
  if (data === null) {
    return (
      <Screen modal>
        <Header close title={t('superset.title')} />
        <EmptyState icon="alert-circle-outline" title={t('superset.notFound')} />
      </Screen>
    );
  }
  if (!data) return <Screen modal>{null}</Screen>;

  const self = data.day.entries.find((e) => e.id === entryId);
  const ownSuperset = self?.supersetId ?? null;
  const supersets = blocks.filter((b) => b.supersetId != null);
  const otherSupersets = supersets.filter((b) => b.supersetId !== ownSuperset);
  const standalone = blocks.filter((b) => b.supersetId == null && b.entries[0].id !== entryId);

  const done = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    router.back();
  };

  const join = async (targetEntryId: number) => {
    await joinSuperset(db, entryId, targetEntryId);
    done();
  };

  const copyPast = async (exerciseIds: number[]) => {
    await addExercisesToSuperset(
      db,
      entryId,
      exerciseIds.filter((id) => id !== self?.exerciseId),
    );
    done();
  };

  return (
    <Screen modal>
      <Header close title={t('picker.titleSuperset')} subtitle={self?.exercise.name} />
      <ScrollView contentContainerStyle={{ paddingBottom: 60 }}>
        <View style={{ paddingHorizontal: space.lg }}>
          <Card
            onPress={() =>
              router.replace({ pathname: '/exercise-picker', params: { mode: 'superset', entryId: String(entryId) } })
            }
            style={[styles.newCard, { backgroundColor: theme.supersetSoft, borderColor: theme.superset }]}>
            <View style={[styles.newIcon, { backgroundColor: theme.superset }]}>
              <Ionicons name="add" size={22} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <AppText variant="heading">{t('superset.newExercises')}</AppText>
              <AppText variant="caption" tone="muted">
                {t('superset.newExercisesHint')}
              </AppText>
            </View>
            <Ionicons name="chevron-forward" size={18} color={theme.superset} />
          </Card>
        </View>

        {otherSupersets.length > 0 && (
          <>
            <SectionHeader title={t('superset.join')} />
            <Card style={styles.card}>
              {otherSupersets.map((b) => (
                <ListRow
                  key={b.key}
                  title={t('common.supersetLetter', { letter: supersetLetter(supersets.indexOf(b)) })}
                  subtitle={b.entries.map((e) => e.exercise.name).join(' + ')}
                  left={<Ionicons name="link" size={18} color={theme.superset} />}
                  onPress={() => join(b.entries[0].id)}
                />
              ))}
            </Card>
          </>
        )}

        {standalone.length > 0 && (
          <>
            <SectionHeader title={t('superset.link')} />
            <Card style={styles.card}>
              {standalone.map((b) => (
                <ListRow
                  key={b.key}
                  title={b.entries[0].exercise.name}
                  subtitle={tn('common.sets', b.entries[0].sets.length)}
                  left={<Dot color={b.entries[0].exercise.categoryColor} size={10} />}
                  onPress={() => join(b.entries[0].id)}
                />
              ))}
            </Card>
          </>
        )}

        <SectionHeader title={t('superset.copy')} />
        {data.recent.length === 0 ? (
          <AppText tone="faint" style={{ paddingHorizontal: space.xl }}>
            {t('superset.copyEmpty')}
          </AppText>
        ) : (
          <Card style={styles.card}>
            {data.recent.map((s) => (
              <ListRow
                key={`${s.date}-${s.exercises.map((e) => e.id).join('-')}`}
                title={s.exercises.map((e) => e.name).join(' + ')}
                subtitle={relativeDayLabel(s.date)}
                left={
                  <View style={styles.dots}>
                    {s.exercises.slice(0, 3).map((e) => (
                      <Dot key={e.id} color={e.categoryColor} />
                    ))}
                  </View>
                }
                onPress={() => copyPast(s.exercises.map((e) => e.id))}
              />
            ))}
          </Card>
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: space.lg },
  newCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.lg,
    borderWidth: 1,
    borderRadius: radius.lg,
  },
  newIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  dots: { flexDirection: 'row', gap: 3, width: 30 },
});
