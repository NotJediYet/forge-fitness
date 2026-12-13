import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { useDb, useLiveQuery } from '@/db/hooks';
import { getDay } from '@/db/repo';
import { createRoutine, type RoutineDraftItem } from '@/db/routines';
import { isDateKey, relativeDayLabel, todayKey } from '@/domain/dates';
import { getExerciseType } from '@/domain/exerciseTypes';
import type { DayEntry, WorkoutSet } from '@/domain/types';
import { resolveUnits, setSummary, type UnitPrefs } from '@/domain/units';
import { t as translate, useT } from '@/i18n';
import { useSettings } from '@/state/settings';
import { AppText, Button, Card, Dot, EmptyState, Switch, TextField } from '@/ui/primitives';
import { Header, Screen } from '@/ui/screen';
import { radius, space, useTheme } from '@/ui/theme';
import { alert } from '@/ui/alert';

/** The heaviest set (or the first one for exercises without weight) — used as the routine target. */
function topSet(sets: WorkoutSet[]): WorkoutSet | null {
  if (sets.length === 0) return null;
  return sets.reduce((best, s) =>
    (s.weight ?? 0) > (best.weight ?? 0) || ((s.weight ?? 0) === (best.weight ?? 0) && (s.reps ?? 0) > (best.reps ?? 0))
      ? s
      : best,
  );
}

function targetFor(entry: DayEntry, prefs: UnitPrefs): string | null {
  const top = topSet(entry.sets);
  if (!top) return entry.targetNote;
  return setSummary(top, getExerciseType(entry.exercise.type).fields, resolveUnits(entry.exercise, prefs));
}

function suggestName(entries: DayEntry[]): string {
  const groups = [...new Set(entries.map((e) => e.exercise.categoryName))].slice(0, 3);
  return groups.length
    ? translate('saveRoutine.suggestedName', { groups: groups.join(' & ') })
    : translate('saveRoutine.defaultName');
}

/** Turn a logged (or planned) day into a reusable routine. */
export default function SaveRoutineScreen() {
  const theme = useTheme();
  const { t, tn } = useT();
  const db = useDb();
  const { settings } = useSettings();
  const params = useLocalSearchParams<{ date?: string }>();
  const date = isDateKey(params.date) ? params.date : todayKey();
  const { data } = useLiveQuery((d) => getDay(d, date), [date]);
  const [name, setName] = useState<string | null>(null);
  const [withTargets, setWithTargets] = useState(true);
  const [busy, setBusy] = useState(false);

  const entries = data?.entries ?? [];
  const shownName = name ?? suggestName(entries);

  const save = async () => {
    const trimmed = shownName.trim();
    if (!trimmed) return alert(t('exerciseForm.nameRequired'), t('saveRoutine.nameRequiredMessage'));
    setBusy(true);
    try {
      const items: RoutineDraftItem[] = entries.map((e) => ({
        exerciseId: e.exerciseId,
        group: e.supersetId,
        targetSets: e.sets.length || e.targetSets || 3,
        targetNote: withTargets ? targetFor(e, settings) : null,
      }));
      const id = await createRoutine(db, trimmed, items);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      router.replace({ pathname: '/routine/[id]', params: { id: String(id) } });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen modal>
      <Header
        close
        title={t('workout.saveAsRoutine')}
        subtitle={t('saveRoutine.from', { day: relativeDayLabel(date) })}
      />
      {data && entries.length === 0 ? (
        <EmptyState icon="albums-outline" title={t('saveRoutine.nothing')} message={t('organize.emptyMessage')} />
      ) : (
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <TextField
            label={t('routine.namePlaceholder')}
            value={shownName}
            onChangeText={setName}
            autoFocus
            selectTextOnFocus
          />
          <Card style={{ padding: space.lg, gap: space.sm }}>
            {entries.map((e) => (
              <View key={e.id} style={styles.row}>
                <Dot color={e.exercise.categoryColor} />
                <View style={{ flex: 1 }}>
                  <AppText variant="label" numberOfLines={1}>
                    {e.exercise.name}
                  </AppText>
                  <AppText variant="caption" tone="muted" numberOfLines={1}>
                    {[
                      tn('common.sets', e.sets.length || e.targetSets || 3),
                      withTargets ? targetFor(e, settings) : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </AppText>
                </View>
                {e.supersetId != null && (
                  <AppText variant="caption" style={{ color: theme.superset }}>
                    {t('saveRoutine.supersetTag')}
                  </AppText>
                )}
              </View>
            ))}
          </Card>
          <View style={[styles.option, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={{ flex: 1 }}>
              <AppText variant="label">{t('saveRoutine.useTargets')}</AppText>
              <AppText variant="caption" tone="muted">
                {t('saveRoutine.useTargetsHint')}
              </AppText>
            </View>
            <Switch value={withTargets} onChange={setWithTargets} />
          </View>
          <Button label={t('saveRoutine.save')} icon="bookmark" size="lg" loading={busy} onPress={save} />
        </ScrollView>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.md, paddingBottom: 60 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: 4 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
