import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { useDb, useLiveQuery } from '@/db/hooks';
import { listRoutines, startRoutine } from '@/db/routines';
import { isDateKey, relativeDayLabel, todayKey } from '@/domain/dates';
import { useT } from '@/i18n';
import { AppText, Button, Card, Dot, EmptyState } from '@/ui/primitives';
import { Header, Screen } from '@/ui/screen';
import { space } from '@/ui/theme';

/** Pick a routine to add to a day. */
export default function StartRoutineScreen() {
  const db = useDb();
  const { t } = useT();
  const params = useLocalSearchParams<{ date?: string }>();
  const date = isDateKey(params.date) ? params.date : todayKey();
  const { data: routines } = useLiveQuery((d) => listRoutines(d), []);
  const [busy, setBusy] = useState<number | null>(null);

  const start = async (id: number) => {
    setBusy(id);
    try {
      await startRoutine(db, id, date);
      router.back();
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen modal>
      <Header
        close
        title={t('workout.startRoutine')}
        subtitle={t('startRoutine.subtitle', { day: relativeDayLabel(date) })}
      />
      {routines && routines.length === 0 ? (
        <EmptyState icon="albums-outline" title={t('routines.noneTitle')} message={t('startRoutine.emptyMessage')}>
          <Button
            label={t('startRoutine.goToRoutines')}
            icon="albums-outline"
            onPress={() => {
              router.back();
              router.navigate('/routines');
            }}
          />
        </EmptyState>
      ) : (
        <ScrollView contentContainerStyle={styles.list}>
          {routines
            ?.filter((r) => r.exerciseCount > 0)
            .map((r) => (
              <Card key={r.id} onPress={() => start(r.id)} style={styles.card}>
                <View style={{ flex: 1, gap: 4 }}>
                  <AppText variant="heading" numberOfLines={1}>
                    {r.name}
                  </AppText>
                  <AppText variant="caption" tone="muted" numberOfLines={2}>
                    {r.preview.join(' · ')}
                    {r.exerciseCount > r.preview.length ? ` +${r.exerciseCount - r.preview.length}` : ''}
                  </AppText>
                  <View style={styles.dots}>
                    {r.colors.map((c) => (
                      <Dot key={c} color={c} />
                    ))}
                  </View>
                </View>
                <Button
                  label={t('routines.start')}
                  icon="play"
                  size="sm"
                  loading={busy === r.id}
                  onPress={() => start(r.id)}
                />
              </Card>
            ))}
        </ScrollView>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { padding: space.lg, gap: space.md, paddingBottom: 60 },
  card: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg },
  dots: { flexDirection: 'row', gap: 5, marginTop: 2 },
});
