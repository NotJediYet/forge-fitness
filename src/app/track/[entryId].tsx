import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  type ScrollViewInstance,
} from 'react-native';

import { GraphView, HistoryView, RecordsView } from '@/components/insights';
import { RestStartButton, RestTimerButton } from '@/components/rest-timer-button';
import { SetLine } from '@/components/set-line';
import { StepperField } from '@/components/stepper-field';
import { useEntryActions } from '@/components/use-entry-actions';
import { useDb, useLiveQuery } from '@/db/hooks';
import {
  addSet,
  deleteSet,
  getDay,
  getEntry,
  getExerciseSets,
  getPreviousSession,
  updateSet,
  type SetValues,
} from '@/db/repo';
import { relativeDayLabel } from '@/domain/dates';
import { fieldLabel, getExerciseType } from '@/domain/exerciseTypes';
import { groupBlocks, supersetLetter } from '@/domain/supersets';
import type { SetField, WorkoutSet } from '@/domain/types';
import {
  formatDuration,
  formatNumber,
  kgTo,
  metersTo,
  parseDecimal,
  parseDuration,
  resolveUnits,
  setSummary,
  toKg,
  toMeters,
  unitLabel,
} from '@/domain/units';
import { useT } from '@/i18n';
import { useSettings } from '@/state/settings';
import { useRestTimerActions } from '@/state/timer';
import { AppText, Button, Card, EmptyState, IconButton, Segmented, tap } from '@/ui/primitives';
import { Header, Screen } from '@/ui/screen';
import { radius, space, useTheme } from '@/ui/theme';
import { alert } from '@/ui/alert';

type Tab = 'track' | 'history' | 'graph' | 'records';
type Inputs = Record<SetField, string>;
const EMPTY: Inputs = { weight: '', reps: '', distance: '', duration: '' };

export default function TrackScreen() {
  const theme = useTheme();
  const db = useDb();
  const { settings } = useSettings();
  const timer = useRestTimerActions();
  const entryActions = useEntryActions();
  const { t, tn, lang } = useT();
  const params = useLocalSearchParams<{ entryId: string }>();
  const entryId = Number(params.entryId);

  const [tab, setTab] = useState<Tab>('track');
  const [inputs, setInputs] = useState<Inputs>(EMPTY);
  const [note, setNote] = useState('');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  const { data, loading } = useLiveQuery(
    async (d) => {
      const entry = await getEntry(d, entryId);
      if (!entry) return null;
      return { date: entry.date, ...(await getDay(d, entry.date)) };
    },
    [entryId],
  );
  const entry = data?.entries.find((e) => e.id === entryId);
  const exerciseId = entry?.exerciseId;
  const date = data?.date;

  const { data: history } = useLiveQuery(
    (d) => (exerciseId ? getExerciseSets(d, exerciseId) : Promise.resolve([])),
    [exerciseId],
  );
  const { data: previous } = useLiveQuery(
    async (d) => (exerciseId && date ? { exerciseId, session: await getPreviousSession(d, exerciseId, date) } : null),
    [exerciseId, date],
  );

  const def = entry ? getExerciseType(entry.exercise.type) : null;
  const units = entry ? resolveUnits(entry.exercise, settings) : null;

  const blocks = useMemo(() => groupBlocks(data?.entries ?? []), [data?.entries]);
  const block = blocks.find((b) => b.entries.some((e) => e.id === entryId));
  const supersetIndex = blocks.filter((b) => b.supersetId != null).findIndex((b) => b === block);
  const inSuperset = block?.supersetId != null;

  const toInputs = (set: WorkoutSet): Inputs => {
    if (!units) return EMPTY;
    return {
      weight: set.weight != null ? formatNumber(kgTo(set.weight, units.weight), 2) : '',
      reps: set.reps != null ? String(set.reps) : '',
      distance: set.distance != null ? formatNumber(metersTo(set.distance, units.distance), 3) : '',
      duration: set.duration != null ? formatDuration(set.duration) : '',
    };
  };

  // Keep the active exercise chip in view (e.g. after auto-advancing in a superset).
  const switcherRef = useRef<ScrollViewInstance>(null);
  const chipX = useRef(new Map<number, number>());
  useEffect(() => {
    const x = chipX.current.get(entryId);
    if (x != null) switcherRef.current?.scrollTo({ x: Math.max(0, x - space.lg), animated: true });
  }, [entryId]);

  // Prefill once per entry: the last set logged today, otherwise the first set of the last session.
  const prefilledFor = useRef<number | null>(null);
  useEffect(() => {
    if (!entry || !previous || previous.exerciseId !== entry.exerciseId) return;
    if (prefilledFor.current === entry.id) return;
    prefilledFor.current = entry.id;
    const source = entry.sets.at(-1) ?? previous.session?.sets[0];
    setInputs(source ? toInputs(source) : EMPTY);
    setNote('');
    setEditingId(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entry, previous]);

  if (!loading && data === null) {
    return (
      <Screen>
        <Header back title={t('track.exercise')} />
        <EmptyState icon="alert-circle-outline" title={t('track.notFound')} message={t('track.notFoundMessage')} />
      </Screen>
    );
  }
  if (!entry || !def || !units || !date) return <Screen>{null}</Screen>;

  const weightStep = units.weight === 'kg' ? settings.weightStepKg : settings.weightStepLb;
  const stepFor = (field: SetField) =>
    field === 'weight'
      ? weightStep
      : field === 'reps'
        ? 1
        : field === 'distance'
          ? units.distance === 'm'
            ? 50
            : 0.1
          : 5;

  const step = (field: SetField, direction: -1 | 1) => {
    setInputs((current) => {
      if (field === 'duration') {
        const now = parseDuration(current.duration) ?? 0;
        return { ...current, duration: formatDuration(Math.max(0, now + direction * stepFor(field))) };
      }
      const now = parseDecimal(current[field]) ?? 0;
      const next = Math.max(0, now + direction * stepFor(field));
      return { ...current, [field]: formatNumber(next, field === 'reps' ? 0 : 3) };
    });
  };

  const invalid = (message: string): null => {
    alert(t('track.checkValues'), message);
    return null;
  };

  const buildValues = (): SetValues | null => {
    const values: SetValues = { weight: null, reps: null, distance: null, duration: null };
    for (const field of def.fields) {
      const raw = inputs[field].trim();
      if (field === 'duration') {
        const secs = raw ? parseDuration(raw) : 0;
        if (secs == null) return invalid(t('track.invalidTime'));
        values.duration = secs;
      } else {
        const n = raw ? parseDecimal(raw) : 0;
        if (n == null) return invalid(t('track.invalidNumber', { field: fieldLabel(field) }));
        if (field === 'reps') {
          if (!Number.isInteger(n)) return invalid(t('track.invalidReps'));
          values.reps = n;
        } else if (field === 'weight') values.weight = toKg(n, units.weight);
        else values.distance = toMeters(n, units.distance);
      }
    }
    const meaningful = def.fields.filter((f) => f !== 'weight');
    const hasValue = (meaningful.length ? meaningful : def.fields).some((f) => (values[f] ?? 0) > 0);
    if (!hasValue)
      return invalid(
        t('track.enterFirst', {
          fields: meaningful.map((f) => (lang === 'de' ? fieldLabel(f) : fieldLabel(f).toLowerCase())).join(' + '),
        }),
      );
    return values;
  };

  const save = async () => {
    const parsed = buildValues();
    if (!parsed || saving) return;
    const values = { ...parsed, note: note.trim() || null };
    setSaving(true);
    try {
      if (editingId != null) {
        await updateSet(db, editingId, values);
        setEditingId(null);
        setNote('');
        Haptics.selectionAsync().catch(() => {});
        return;
      }
      await addSet(db, entry.id, values);
      setNote('');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      if (inSuperset && block) {
        const i = block.entries.findIndex((e) => e.id === entry.id);
        const roundDone = i === block.entries.length - 1;
        if (roundDone && settings.autoStartRest) timer.start();
        if (settings.autoAdvanceSuperset) {
          const next = block.entries[(i + 1) % block.entries.length];
          router.setParams({ entryId: String(next.id) });
        }
      } else if (settings.autoStartRest) {
        timer.start();
      }
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (set: WorkoutSet) => {
    if (editingId === set.id) {
      setEditingId(null);
      setNote('');
      return;
    }
    setEditingId(set.id);
    setInputs(toInputs(set));
    setNote(set.note ?? '');
  };

  const removeEditing = async () => {
    if (editingId == null) return;
    await deleteSet(db, editingId);
    setEditingId(null);
    setNote('');
  };

  const switchTo = (id: number) => {
    if (id === entry.id) return;
    tap();
    setEditingId(null);
    router.setParams({ entryId: String(id) });
  };

  return (
    <Screen>
      <Header
        back
        title={entry.exercise.name}
        subtitle={`${entry.exercise.categoryName} · ${relativeDayLabel(date)}`}
        right={
          <>
            <RestTimerButton />
            <IconButton
              icon="ellipsis-horizontal"
              label={t('track.options')}
              onPress={() => entryActions(entry, { onRemoved: () => router.back() })}
            />
          </>
        }
      />

      {data && data.entries.length > 0 && (
        <ScrollView
          ref={switcherRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.switcherScroll}
          contentContainerStyle={styles.switcher}>
          {blocks.map((b) =>
            b.entries.map((e, i) => {
              const active = e.id === entry.id;
              const linked = b.supersetId != null;
              return (
                <Pressable
                  key={e.id}
                  onPress={() => switchTo(e.id)}
                  onLayout={(ev) => {
                    chipX.current.set(e.id, ev.nativeEvent.layout.x);
                  }}
                  style={[
                    styles.switchChip,
                    { backgroundColor: active ? theme.text : theme.surfaceAlt },
                    linked && { borderColor: theme.superset, borderWidth: 1.5 },
                    linked && i > 0 && { marginLeft: -4 },
                  ]}>
                  {linked && i === 0 && <Ionicons name="link" size={13} color={active ? theme.bg : theme.superset} />}
                  <AppText
                    variant="label"
                    numberOfLines={1}
                    style={{ color: active ? theme.bg : theme.text, maxWidth: 150 }}>
                    {e.exercise.name}
                  </AppText>
                  <AppText variant="caption" style={{ color: active ? theme.bg : theme.textFaint }}>
                    {e.sets.length}
                  </AppText>
                </Pressable>
              );
            }),
          )}
          <Pressable
            accessibilityLabel={t('workout.addExercise')}
            onPress={() => router.push({ pathname: '/exercise-picker', params: { mode: 'add', date } })}
            style={[styles.switchChip, { backgroundColor: theme.accentSoft }]}>
            <Ionicons name="add" size={16} color={theme.accentText} />
            <AppText variant="label" tone="accent">
              {t('track.add')}
            </AppText>
          </Pressable>
        </ScrollView>
      )}

      <View style={{ paddingHorizontal: space.lg, paddingBottom: space.sm }}>
        <Segmented<Tab>
          value={tab}
          onChange={setTab}
          options={[
            { value: 'track', label: t('track.tabTrack') },
            { value: 'history', label: t('track.tabHistory') },
            { value: 'graph', label: t('track.tabGraph') },
            { value: 'records', label: t('track.tabRecords') },
          ]}
        />
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {tab === 'track' && (
            <>
              {inSuperset && block && (
                <View style={[styles.supersetBanner, { backgroundColor: theme.supersetSoft }]}>
                  <Ionicons name="link" size={16} color={theme.superset} />
                  <AppText variant="label" style={{ color: theme.superset, flexShrink: 0 }} numberOfLines={1}>
                    {t('track.supersetPosition', {
                      letter: supersetLetter(Math.max(0, supersetIndex)),
                      index: block.entries.findIndex((e) => e.id === entry.id) + 1,
                      total: block.entries.length,
                    })}
                  </AppText>
                  {settings.autoAdvanceSuperset && (
                    <AppText variant="caption" tone="muted" numberOfLines={1} style={{ flex: 1, textAlign: 'right' }}>
                      {t('track.next', {
                        name: block.entries[
                          (block.entries.findIndex((e) => e.id === entry.id) + 1) % block.entries.length
                        ].exercise.name,
                      })}
                    </AppText>
                  )}
                </View>
              )}

              {(entry.targetSets != null || entry.targetNote) && (
                <View style={[styles.plan, { backgroundColor: theme.accentSoft }]}>
                  <Ionicons name="flag-outline" size={16} color={theme.accentText} />
                  <View style={{ flex: 1 }}>
                    <AppText variant="label" tone="accent">
                      {[
                        entry.targetSets != null ? tn('track.planSets', entry.targetSets) : t('track.plan'),
                        entry.targetNote,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </AppText>
                  </View>
                  {entry.targetSets != null && (
                    <AppText variant="label" tone={entry.sets.length >= entry.targetSets ? 'accent' : 'muted'}>
                      {entry.sets.length >= entry.targetSets
                        ? t('track.planDone')
                        : `${entry.sets.length}/${entry.targetSets}`}
                    </AppText>
                  )}
                </View>
              )}

              <Card style={styles.inputCard}>
                {def.fields.map((field) => (
                  <StepperField
                    key={field}
                    label={fieldLabel(field)}
                    unit={
                      field === 'weight'
                        ? unitLabel(units.weight)
                        : field === 'distance'
                          ? unitLabel(units.distance)
                          : field === 'duration'
                            ? t('track.durationFormat')
                            : undefined
                    }
                    value={inputs[field]}
                    onChangeText={(text) => setInputs((c) => ({ ...c, [field]: text }))}
                    onStep={(dir) => step(field, dir)}
                    keyboardType={
                      field === 'reps' ? 'number-pad' : field === 'duration' ? 'numbers-and-punctuation' : 'decimal-pad'
                    }
                    placeholder={field === 'duration' ? '0:00' : '0'}
                  />
                ))}
                <View style={[styles.noteField, { backgroundColor: theme.surfaceAlt }]}>
                  <Ionicons name="chatbox-ellipses-outline" size={18} color={theme.textMuted} />
                  <TextInput
                    value={note}
                    onChangeText={setNote}
                    placeholder={t('track.notePlaceholder')}
                    placeholderTextColor={theme.textFaint}
                    accessibilityLabel={t('track.noteLabel')}
                    maxLength={300}
                    returnKeyType="done"
                    style={[styles.noteInput, { color: theme.text }]}
                  />
                  {note.length > 0 && (
                    <Pressable onPress={() => setNote('')} hitSlop={8} accessibilityLabel={t('track.clearNote')}>
                      <Ionicons name="close-circle" size={18} color={theme.textFaint} />
                    </Pressable>
                  )}
                </View>
                <View style={styles.actions}>
                  {editingId != null ? (
                    <>
                      <Button
                        label={t('common.delete')}
                        icon="trash-outline"
                        variant="danger"
                        onPress={removeEditing}
                      />
                      <Button
                        label={t('track.updateSet')}
                        icon="checkmark"
                        flex
                        size="lg"
                        onPress={save}
                        loading={saving}
                      />
                    </>
                  ) : (
                    <>
                      <Button
                        label={t('common.clear')}
                        variant="secondary"
                        size="lg"
                        onPress={() => {
                          setInputs(EMPTY);
                          setNote('');
                        }}
                      />
                      <Button
                        label={t('track.saveSet')}
                        icon="checkmark"
                        flex
                        size="lg"
                        onPress={save}
                        loading={saving}
                      />
                    </>
                  )}
                </View>
                <RestStartButton />
              </Card>

              {entry.sets.length > 0 && (
                <Card style={styles.setsCard}>
                  <View style={styles.cardHeader}>
                    <AppText variant="overline" tone="muted">
                      {`${relativeDayLabel(date)} · ${tn('common.sets', entry.sets.length)}`}
                    </AppText>
                    <AppText variant="caption" tone="faint">
                      {editingId != null ? t('track.editingHint') : t('track.tapToEdit')}
                    </AppText>
                  </View>
                  {entry.sets.map((set, i) => (
                    <SetLine
                      key={set.id}
                      set={set}
                      index={i}
                      fields={def.fields}
                      units={units}
                      pr={data?.prSetIds.has(set.id)}
                      selected={editingId === set.id}
                      onPress={() => startEdit(set)}
                    />
                  ))}
                </Card>
              )}

              {previous?.exerciseId === entry.exerciseId && previous.session && (
                <Card style={styles.previousCard}>
                  <View style={styles.cardHeader}>
                    <AppText variant="overline" tone="muted">
                      {t('track.lastTime', { day: relativeDayLabel(previous.session.date) })}
                    </AppText>
                    <AppText variant="caption" tone="faint">
                      {t('track.tapToCopy')}
                    </AppText>
                  </View>
                  <View style={styles.previousSets}>
                    {previous.session.sets.map((set) => (
                      <Pressable
                        key={set.id}
                        onPress={() => {
                          tap();
                          setEditingId(null);
                          setInputs(toInputs(set));
                        }}
                        style={({ pressed }) => [
                          styles.previousChip,
                          { backgroundColor: theme.surfaceAlt },
                          pressed && { opacity: 0.7 },
                        ]}>
                        <AppText variant="label" style={{ fontVariant: ['tabular-nums'] }}>
                          {setSummary(set, def.fields, units)}
                        </AppText>
                      </Pressable>
                    ))}
                  </View>
                </Card>
              )}

              {entry.exercise.notes ? (
                <View style={[styles.notes, { backgroundColor: theme.surfaceAlt }]}>
                  <Ionicons name="document-text-outline" size={16} color={theme.textMuted} />
                  <AppText tone="muted" style={{ flex: 1 }}>
                    {entry.exercise.notes}
                  </AppText>
                </View>
              ) : null}
            </>
          )}

          {tab === 'history' && history && (
            <HistoryView exercise={entry.exercise} sets={history} prefs={settings} currentDate={date} />
          )}
          {tab === 'graph' && history && <GraphView exercise={entry.exercise} sets={history} prefs={settings} />}
          {tab === 'records' && history && <RecordsView exercise={entry.exercise} sets={history} prefs={settings} />}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  switcherScroll: { flexGrow: 0, flexShrink: 0 },
  switcher: { paddingHorizontal: space.lg, gap: space.sm, paddingBottom: space.md },
  switchChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  content: { padding: space.lg, gap: space.md, paddingBottom: 60 },
  supersetBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingVertical: 10,
    borderRadius: radius.md,
  },
  inputCard: { padding: space.lg, gap: space.lg },
  plan: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingVertical: 10,
    borderRadius: radius.md,
  },
  noteField: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    height: 46,
    borderRadius: radius.md,
  },
  noteInput: { flex: 1, minWidth: 0, fontSize: 15, paddingVertical: 0 },
  actions: { flexDirection: 'row', gap: space.sm },
  setsCard: { padding: space.sm },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: space.sm,
    paddingTop: space.sm,
    paddingBottom: space.sm,
    gap: space.sm,
  },
  previousCard: { padding: space.sm, paddingBottom: space.md },
  previousSets: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, paddingHorizontal: space.sm },
  previousChip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.pill },
  notes: { flexDirection: 'row', gap: space.sm, padding: space.lg, borderRadius: radius.md },
});
