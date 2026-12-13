import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { GraphView, HistoryView, RecordsView } from '@/components/insights';
import { useDb, useLiveQuery } from '@/db/hooks';
import { addEntries, getExercise, getExerciseSets } from '@/db/repo';
import { todayKey } from '@/domain/dates';
import { getExerciseType } from '@/domain/exerciseTypes';
import { useT } from '@/i18n';
import { useSettings } from '@/state/settings';
import { selectedDateStore } from '@/state/store';
import { AppText, Button, EmptyState, IconButton, Segmented } from '@/ui/primitives';
import { Header, Screen } from '@/ui/screen';
import { radius, space, useTheme } from '@/ui/theme';

type Tab = 'history' | 'graph' | 'records';

export default function ExerciseDetailScreen() {
  const theme = useTheme();
  const { t } = useT();
  const db = useDb();
  const { settings } = useSettings();
  const { id } = useLocalSearchParams<{ id: string }>();
  const exerciseId = Number(id);
  const [tab, setTab] = useState<Tab>('records');

  const { data: exercise, loading } = useLiveQuery((d) => getExercise(d, exerciseId), [exerciseId]);
  const { data: sets } = useLiveQuery((d) => getExerciseSets(d, exerciseId), [exerciseId]);

  if (!loading && !exercise) {
    return (
      <Screen>
        <Header back title={t('track.exercise')} />
        <EmptyState icon="barbell-outline" title={t('superset.notFound')} message={t('common.mayBeDeleted')} />
      </Screen>
    );
  }
  if (!exercise) return <Screen>{null}</Screen>;

  const logToday = async () => {
    const date = todayKey();
    const [entryId] = await addEntries(db, date, [exercise.id]);
    selectedDateStore.set(date);
    router.push({ pathname: '/track/[entryId]', params: { entryId: String(entryId) } });
  };

  return (
    <Screen>
      <Header
        back
        title={exercise.name}
        subtitle={`${exercise.categoryName} · ${getExerciseType(exercise.type).label}`}
        right={
          <IconButton
            icon="create-outline"
            label={t('exerciseForm.editTitle')}
            onPress={() => router.push({ pathname: '/exercise/edit', params: { id: String(exercise.id) } })}
          />
        }
      />
      <View style={{ paddingHorizontal: space.lg, paddingBottom: space.sm }}>
        <Segmented<Tab>
          value={tab}
          onChange={setTab}
          options={[
            { value: 'records', label: t('track.tabRecords') },
            { value: 'graph', label: t('track.tabGraph') },
            { value: 'history', label: t('track.tabHistory') },
          ]}
        />
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        {exercise.notes ? (
          <View style={[styles.notes, { backgroundColor: theme.surfaceAlt }]}>
            <Ionicons name="document-text-outline" size={16} color={theme.textMuted} />
            <AppText tone="muted" style={{ flex: 1 }}>
              {exercise.notes}
            </AppText>
          </View>
        ) : null}
        {sets && tab === 'records' && <RecordsView exercise={exercise} sets={sets} prefs={settings} />}
        {sets && tab === 'graph' && <GraphView exercise={exercise} sets={sets} prefs={settings} />}
        {sets && tab === 'history' && <HistoryView exercise={exercise} sets={sets} prefs={settings} />}
        <Button label={t('exerciseDetail.logToday')} icon="add" variant="secondary" onPress={logToday} />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.md, paddingBottom: 60 },
  notes: { flexDirection: 'row', gap: space.sm, padding: space.lg, borderRadius: radius.md },
});
