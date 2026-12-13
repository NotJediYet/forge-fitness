import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';

import { useDb, useLiveQuery } from '@/db/hooks';
import {
  createRoutine,
  deleteRoutine,
  duplicateRoutine,
  listRoutines,
  startRoutine,
  type RoutineSummary,
} from '@/db/routines';
import { relativeDayLabel, todayKey, toKey } from '@/domain/dates';
import { useT } from '@/i18n';
import { openDay } from '@/state/calendar';
import { selectedDateStore } from '@/state/store';
import { useActionSheet } from '@/ui/action-sheet';
import { AppText, Button, Card, Dot, EmptyState, IconButton } from '@/ui/primitives';
import { Screen } from '@/ui/screen';
import { space, useTheme } from '@/ui/theme';
import { alert } from '@/ui/alert';

export default function RoutinesScreen() {
  const db = useDb();
  const showSheet = useActionSheet();
  const { t, tn } = useT();
  const { data: routines } = useLiveQuery((d) => listRoutines(d), []);

  const create = async () => {
    const id = await createRoutine(db, t('routines.defaultName'));
    router.push({ pathname: '/routine/[id]', params: { id: String(id), isNew: '1' } });
  };

  const start = (routine: RoutineSummary) => {
    const run = async (date: string) => {
      if (routine.exerciseCount === 0) {
        alert(t('routines.emptyTitle'), t('routines.emptyMessage'));
        return;
      }
      await startRoutine(db, routine.id, date);
      openDay(date);
    };
    const today = todayKey();
    const selected = selectedDateStore.get();
    if (selected === today) {
      run(today);
      return;
    }
    showSheet({
      title: t('routines.startNamed', { name: routine.name }),
      options: [
        { label: t('date.today'), icon: 'today-outline', onPress: () => run(today) },
        { label: relativeDayLabel(selected), icon: 'calendar-outline', onPress: () => run(selected) },
      ],
    });
  };

  const menu = (routine: RoutineSummary) =>
    showSheet({
      title: routine.name,
      options: [
        { label: t('routines.startWorkout'), icon: 'play', onPress: () => start(routine) },
        {
          label: t('routines.edit'),
          icon: 'create-outline',
          onPress: () => router.push({ pathname: '/routine/[id]', params: { id: String(routine.id) } }),
        },
        { label: t('routines.duplicate'), icon: 'copy-outline', onPress: () => duplicateRoutine(db, routine.id) },
        {
          label: t('routines.delete'),
          icon: 'trash',
          destructive: true,
          onPress: () =>
            alert(t('common.deleteNamed', { name: routine.name }), t('routines.deleteMessage'), [
              { text: t('common.cancel'), style: 'cancel' },
              { text: t('common.delete'), style: 'destructive', onPress: () => deleteRoutine(db, routine.id) },
            ]),
        },
      ],
    });

  return (
    <Screen>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <AppText variant="display">{t('routines.title')}</AppText>
          <AppText variant="label" tone="muted">
            {routines ? tn('routines.savedCount', routines.length) : ' '}
          </AppText>
        </View>
        <IconButton icon="add" label={t('routines.new')} tone="accent" onPress={create} />
      </View>

      {routines && routines.length === 0 ? (
        <ScrollView contentContainerStyle={styles.emptyWrap}>
          <EmptyState icon="albums-outline" title={t('routines.noneTitle')} message={t('routines.noneMessage')}>
            <Button label={t('routines.create')} icon="add" size="lg" onPress={create} />
            <AppText variant="caption" tone="faint" style={{ textAlign: 'center' }}>
              {t('routines.tip')}
            </AppText>
          </EmptyState>
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={styles.list}>
          {routines?.map((r) => (
            <RoutineCard
              key={r.id}
              routine={r}
              onOpen={() => router.push({ pathname: '/routine/[id]', params: { id: String(r.id) } })}
              onStart={() => start(r)}
              onMenu={() => menu(r)}
            />
          ))}
        </ScrollView>
      )}
    </Screen>
  );
}

function RoutineCard({
  routine,
  onOpen,
  onStart,
  onMenu,
}: {
  routine: RoutineSummary;
  onOpen: () => void;
  onStart: () => void;
  onMenu: () => void;
}) {
  const theme = useTheme();
  const { t, tn } = useT();
  const more = routine.exerciseCount - routine.preview.length;
  return (
    <Card onPress={onOpen} onLongPress={onMenu} style={styles.card}>
      <View style={styles.cardTop}>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="heading" numberOfLines={1}>
            {routine.name}
          </AppText>
          <AppText variant="caption" tone="muted">
            {[
              tn('common.exercises', routine.exerciseCount),
              routine.totalSets ? tn('common.sets', routine.totalSets) : null,
              routine.lastUsedAt
                ? t('routines.used', { day: relativeDayLabel(toKey(new Date(routine.lastUsedAt))) })
                : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </AppText>
        </View>
        <IconButton
          icon="ellipsis-horizontal"
          label={t('common.optionsFor', { name: routine.name })}
          tone="plain"
          size={34}
          onPress={onMenu}
        />
      </View>
      {routine.preview.length > 0 && (
        <View style={styles.preview}>
          {routine.preview.map((name) => (
            <AppText key={name} tone="muted" numberOfLines={1}>
              {name}
            </AppText>
          ))}
          {more > 0 && (
            <AppText variant="caption" tone="faint">
              {t('common.more', { n: more })}
            </AppText>
          )}
        </View>
      )}
      <View style={styles.cardBottom}>
        <View style={styles.dots}>
          {routine.colors.map((c) => (
            <Dot key={c} color={c} />
          ))}
        </View>
        <Button label={t('routines.start')} icon="play" size="sm" onPress={onStart} />
      </View>
      {routine.exerciseCount === 0 && (
        <View style={[styles.emptyNote, { backgroundColor: theme.surfaceAlt }]}>
          <Ionicons name="information-circle-outline" size={14} color={theme.textMuted} />
          <AppText variant="caption" tone="muted">
            {t('routines.noExercises')}
          </AppText>
        </View>
      )}
    </Card>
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
  emptyWrap: { flexGrow: 1, justifyContent: 'center', paddingBottom: 60 },
  list: { padding: space.lg, gap: space.md, paddingBottom: 120 },
  card: { padding: space.lg, gap: space.md },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  preview: { gap: 2 },
  cardBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dots: { flexDirection: 'row', gap: 5 },
  emptyNote: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: space.sm, borderRadius: 10 },
});
