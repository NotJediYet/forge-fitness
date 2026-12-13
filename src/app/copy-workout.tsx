import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { MonthGrid } from '@/components/month-grid';
import { useDb, useLiveQuery } from '@/db/hooks';
import { copyDay, getDay, getDayColors, getMostRecentWorkoutDate } from '@/db/repo';
import { addMonths, fromKey, isDateKey, monthRange, monthYear, relativeDayLabel, todayKey } from '@/domain/dates';
import { getExerciseType } from '@/domain/exerciseTypes';
import { resolveUnits, setSummary } from '@/domain/units';
import { useT } from '@/i18n';
import { useSettings } from '@/state/settings';
import { AppText, Button, Card, Dot, IconButton, Switch } from '@/ui/primitives';
import { Header, Screen } from '@/ui/screen';
import { radius, space, useTheme } from '@/ui/theme';

export default function CopyWorkoutScreen() {
  const theme = useTheme();
  const { t, tn } = useT();
  const db = useDb();
  const { settings } = useSettings();
  const params = useLocalSearchParams<{ to?: string }>();
  const target = isDateKey(params.to) ? params.to : todayKey();

  const [cursor, setCursor] = useState(() => {
    const d = fromKey(target);
    return { year: d.getFullYear(), month: d.getMonth() };
  });
  const [source, setSource] = useState<string | null>(null);
  const [includeSets, setIncludeSets] = useState(true);
  const [busy, setBusy] = useState(false);

  // Start on the most recent workout before the target day.
  useEffect(() => {
    getMostRecentWorkoutDate(db, target).then((date) => {
      if (!date) return;
      setSource((s) => s ?? date);
      const d = fromKey(date);
      setCursor({ year: d.getFullYear(), month: d.getMonth() });
    });
  }, [db, target]);

  const range = monthRange(cursor.year, cursor.month);
  const { data: dots } = useLiveQuery((d) => getDayColors(d, range.start, range.end), [range.start, range.end]);
  const { data: day } = useLiveQuery((d) => (source ? getDay(d, source) : Promise.resolve(null)), [source]);

  const entries = day?.entries ?? [];
  const copy = async () => {
    if (!source || entries.length === 0) return;
    setBusy(true);
    try {
      await copyDay(db, source, target, includeSets);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      router.back();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen modal>
      <Header close title={t('copy.title')} subtitle={t('copy.into', { day: relativeDayLabel(target) })} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.banner, { backgroundColor: theme.accentSoft }]}>
          <Ionicons name="copy-outline" size={16} color={theme.accentText} />
          <AppText variant="label" tone="accent" style={{ flex: 1 }}>
            {t('copy.banner')}
          </AppText>
        </View>
        <Card style={{ padding: space.md }}>
          <View style={styles.monthNav}>
            <IconButton
              icon="chevron-back"
              label={t('calendar.previousMonth')}
              size={36}
              onPress={() => setCursor((c) => addMonths(c.year, c.month, -1))}
            />
            <AppText variant="heading" style={{ flex: 1, textAlign: 'center' }}>
              {monthYear(cursor.year, cursor.month)}
            </AppText>
            <IconButton
              icon="chevron-forward"
              label={t('calendar.nextMonth')}
              size={36}
              onPress={() => setCursor((c) => addMonths(c.year, c.month, 1))}
            />
          </View>
          <MonthGrid
            year={cursor.year}
            month={cursor.month}
            weekStartsOn={settings.weekStartsOn}
            dots={dots ?? new Map()}
            selected={source}
            onSelect={(d) => setSource(d)}
          />
        </Card>

        {source && (
          <Card style={{ padding: space.lg, gap: space.sm }}>
            <AppText variant="heading">{relativeDayLabel(source)}</AppText>
            {entries.length === 0 ? (
              <AppText tone="faint">{t('copy.noWorkout')}</AppText>
            ) : (
              entries.map((e) => {
                const def = getExerciseType(e.exercise.type);
                const units = resolveUnits(e.exercise, settings);
                return (
                  <View key={e.id} style={styles.row}>
                    <Dot color={e.exercise.categoryColor} />
                    <View style={{ flex: 1 }}>
                      <AppText variant="label" numberOfLines={1}>
                        {e.exercise.name}
                        {e.supersetId != null ? '  ' : ''}
                        {e.supersetId != null && <Ionicons name="link" size={13} color={theme.superset} />}
                      </AppText>
                      <AppText variant="caption" tone="muted" numberOfLines={1}>
                        {e.sets.length
                          ? e.sets.map((s) => setSummary(s, def.fields, units)).join('  ·  ')
                          : t('copy.noSets')}
                      </AppText>
                    </View>
                  </View>
                );
              })
            )}
          </Card>
        )}

        <View style={[styles.option, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={{ flex: 1 }}>
            <AppText variant="label">{t('copy.includeSets')}</AppText>
            <AppText variant="caption" tone="muted">
              {t('copy.includeSetsHint')}
            </AppText>
          </View>
          <Switch value={includeSets} onChange={setIncludeSets} />
        </View>

        <Button
          label={
            entries.length ? t('copy.copyCount', { exercises: tn('common.exercises', entries.length) }) : t('copy.copy')
          }
          icon="copy"
          size="lg"
          disabled={entries.length === 0 || source === target}
          loading={busy}
          onPress={copy}
        />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.md, paddingBottom: 60 },
  banner: { flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.md, borderRadius: radius.md },
  monthNav: { flexDirection: 'row', alignItems: 'center', paddingBottom: space.sm },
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
