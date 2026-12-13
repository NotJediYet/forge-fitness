import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { fromKey, monthDay, relativeDayLabel, todayKey, addDays } from '@/domain/dates';
import { getExerciseType } from '@/domain/exerciseTypes';
import { formatDisplay, formatMetric, recordKind, toDisplay } from '@/domain/metric-format';
import {
  computePrSetIds,
  computeRecords,
  computeRepMaxes,
  groupSessions,
  metricsFor,
  type DatedSet,
} from '@/domain/records';
import type { Exercise } from '@/domain/types';
import { formatWeight, resolveUnits, setSummary, unitLabel, type UnitPrefs } from '@/domain/units';
import { useT } from '@/i18n';
import { AppText, Card, Chip, EmptyState } from '@/ui/primitives';
import { radius, space, useTheme } from '@/ui/theme';

import { LineChart } from './line-chart';
import { SetLine } from './set-line';

interface InsightProps {
  exercise: Exercise;
  sets: DatedSet[];
  prefs: UnitPrefs;
  /** Highlights this date's session (the workout currently open). */
  currentDate?: string;
}

export function HistoryView({ exercise, sets, prefs, currentDate }: InsightProps) {
  const theme = useTheme();
  const { t, tn } = useT();
  const def = getExerciseType(exercise.type);
  const units = resolveUnits(exercise, prefs);
  const prs = computePrSetIds(exercise.type, sets);
  const sessions = groupSessions(sets).reverse();

  if (sessions.length === 0) {
    return <EmptyState icon="time-outline" title={t('insights.noHistory')} message={t('insights.noHistoryMessage')} />;
  }
  return (
    <View style={{ gap: space.md }}>
      {sessions.map((session) => (
        <Card
          key={session.date}
          style={[styles.session, session.date === currentDate && { borderColor: theme.accentText }]}>
          <View style={styles.sessionHeader}>
            <AppText variant="heading">{relativeDayLabel(session.date)}</AppText>
            <AppText variant="caption" tone="muted">
              {tn('common.sets', session.sets.length)}
            </AppText>
          </View>
          {session.sets.map((s, i) => (
            <SetLine key={s.id} set={s} index={i} fields={def.fields} units={units} pr={prs.has(s.id)} compact />
          ))}
        </Card>
      ))}
    </View>
  );
}

const RANGES = [
  { id: '1m', label: '1M', days: 31 },
  { id: '3m', label: '3M', days: 92 },
  { id: '1y', label: '1Y', days: 366 },
  { id: 'all', label: 'All', days: Infinity },
] as const;

export function GraphView({ exercise, sets, prefs }: InsightProps) {
  const theme = useTheme();
  const { t } = useT();
  const units = resolveUnits(exercise, prefs);
  const metrics = metricsFor(exercise.type);
  const [metricId, setMetricId] = useState(metrics[0]?.id);
  const [rangeId, setRangeId] = useState<(typeof RANGES)[number]['id']>('3m');
  const metric = metrics.find((m) => m.id === metricId) ?? metrics[0];
  const range = RANGES.find((r) => r.id === rangeId)!;

  const since = range.days === Infinity ? '0000-00-00' : addDays(todayKey(), -range.days);
  const points = !metric
    ? []
    : groupSessions(sets)
        .filter((s) => s.date >= since)
        .map((s) => ({ date: s.date, value: metric.reduce(s.sets) }))
        .filter((p) => p.value > 0)
        .map((p) => ({
          x: fromKey(p.date).getTime(),
          y: toDisplay(metric.kind, p.value, units),
          label: monthDay(p.date),
          date: p.date,
        }));

  if (!metric) return null;
  const best =
    points.length === 0
      ? null
      : metric.kind === 'pace'
        ? Math.min(...points.map((p) => p.y))
        : Math.max(...points.map((p) => p.y));

  return (
    <View style={{ gap: space.md }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {metrics.map((m) => (
          <Chip key={m.id} label={m.label} selected={m.id === metric.id} onPress={() => setMetricId(m.id)} />
        ))}
      </ScrollView>
      <Card style={{ padding: space.lg, gap: space.md }}>
        <View style={styles.graphHeader}>
          <View style={{ flex: 1 }}>
            <AppText variant="overline" tone="muted">
              {t('insights.perSession', { metric: metric.label })}
            </AppText>
            {best != null && <AppText variant="title">{formatDisplay(metric.kind, best, units)}</AppText>}
            {best != null && (
              <AppText variant="caption" tone="muted">
                {metric.kind === 'pace' ? t('insights.fastestInRange') : t('insights.bestInRange')}
              </AppText>
            )}
          </View>
        </View>
        {points.length === 0 ? (
          <View style={styles.noData}>
            <Ionicons name="analytics-outline" size={28} color={theme.textFaint} />
            <AppText tone="muted">{t('insights.noSessions')}</AppText>
          </View>
        ) : (
          <LineChart
            points={points}
            formatValue={(y) => formatDisplay(metric.kind, y, units)}
            formatTick={(y) => formatDisplay(metric.kind, y, units, false)}
          />
        )}
        <View style={[styles.rangeRow, { backgroundColor: theme.surfaceAlt }]}>
          {RANGES.map((r) => (
            <AppText
              key={r.id}
              variant="label"
              onPress={() => setRangeId(r.id)}
              suppressHighlighting
              style={[
                styles.range,
                { color: r.id === rangeId ? theme.text : theme.textMuted },
                r.id === rangeId && { backgroundColor: theme.surfaceHigh },
              ]}>
              {t(`insights.range.${r.id}`)}
            </AppText>
          ))}
        </View>
      </Card>
      {points.length > 0 && (
        <Card>
          {[...points].reverse().map((p, i) => (
            <View
              key={p.date}
              style={[
                styles.tableRow,
                i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
              ]}>
              <AppText tone="muted">{relativeDayLabel(p.date)}</AppText>
              <AppText variant="label" style={{ fontVariant: ['tabular-nums'] }}>
                {formatDisplay(metric.kind, p.y, units)}
              </AppText>
            </View>
          ))}
        </Card>
      )}
    </View>
  );
}

export function RecordsView({ exercise, sets, prefs }: InsightProps) {
  const theme = useTheme();
  const { t } = useT();
  const def = getExerciseType(exercise.type);
  const units = resolveUnits(exercise, prefs);
  const records = computeRecords(exercise.type, sets);
  const repMaxes = def.fields.includes('weight') && def.fields.includes('reps') ? computeRepMaxes(sets) : [];

  if (records.length === 0) {
    return (
      <EmptyState icon="trophy-outline" title={t('insights.noRecords')} message={t('insights.noRecordsMessage')} />
    );
  }
  return (
    <View style={{ gap: space.md }}>
      <View style={styles.recordGrid}>
        {records.map((r) => (
          <Card key={r.label} style={styles.recordCard}>
            <View style={styles.recordTop}>
              <Ionicons name="trophy" size={14} color={theme.gold} />
              <AppText variant="caption" tone="muted" numberOfLines={1} style={{ flex: 1 }}>
                {r.label}
              </AppText>
            </View>
            <AppText variant="title" numberOfLines={1} adjustsFontSizeToFit>
              {formatMetric(recordKind(r.field), r.value, units)}
            </AppText>
            {r.set && (r.field === 'e1rm' || r.field === 'volume' || def.fields.length > 1) && (
              <AppText variant="caption" tone="muted" numberOfLines={1}>
                {setSummary(r.set, def.fields, units)}
              </AppText>
            )}
            <AppText variant="caption" tone="faint">
              {relativeDayLabel(r.date)}
            </AppText>
          </Card>
        ))}
      </View>
      {repMaxes.length > 0 && (
        <Card>
          <View style={styles.tableHead}>
            <AppText variant="overline" tone="muted">
              {t('insights.repMaxes')}
            </AppText>
            <AppText variant="caption" tone="faint">
              {t('insights.repMaxesHint')}
            </AppText>
          </View>
          {repMaxes.map((rm) => (
            <View
              key={rm.reps}
              style={[styles.tableRow, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border }]}>
              <AppText variant="label" style={{ width: 70 }}>
                {t('insights.rm', { n: rm.reps })}
              </AppText>
              <AppText variant="label" style={{ flex: 1, fontVariant: ['tabular-nums'] }}>
                {`${formatWeight(rm.weight, units.weight)} ${unitLabel(units.weight)}`}
              </AppText>
              <AppText variant="caption" tone="muted">
                {relativeDayLabel(rm.date)}
              </AppText>
            </View>
          ))}
        </Card>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  session: { padding: space.sm, paddingTop: space.md },
  sessionHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingHorizontal: space.sm,
    marginBottom: 4,
  },
  chips: { gap: space.sm },
  graphHeader: { flexDirection: 'row', alignItems: 'flex-start' },
  noData: { height: 180, alignItems: 'center', justifyContent: 'center', gap: space.sm },
  rangeRow: { flexDirection: 'row', borderRadius: radius.pill, padding: 3 },
  range: { flex: 1, textAlign: 'center', paddingVertical: 7, borderRadius: radius.pill, overflow: 'hidden' },
  tableHead: { padding: space.lg, gap: 2 },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.lg,
    paddingVertical: 12,
    gap: space.md,
  },
  recordGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  recordCard: { flexBasis: '47%', flexGrow: 1, padding: space.lg, gap: 4 },
  recordTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
