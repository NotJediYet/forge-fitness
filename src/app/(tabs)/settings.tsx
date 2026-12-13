import Ionicons from '@expo/vector-icons/Ionicons';
import Constants from 'expo-constants';
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useState, type ReactNode } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';

import { exportBackup, importBackup } from '@/db/backup';
import { useDb, useLiveQuery } from '@/db/hooks';
import { getStats } from '@/db/repo';
import { todayKey } from '@/domain/dates';
import { formatDuration, formatNumber, unitLabel } from '@/domain/units';
import { LANGUAGES, tl, useT } from '@/i18n';
import { useSettings, type Settings } from '@/state/settings';
import { useActionSheet } from '@/ui/action-sheet';
import { AppText, Card, Chip, Divider, IconButton, ListRow, SectionHeader, Switch } from '@/ui/primitives';
import { Screen } from '@/ui/screen';
import { radius, space, useTheme } from '@/ui/theme';

const MAX_BACKUP_BYTES = 50 * 1024 * 1024;

export default function SettingsScreen() {
  const theme = useTheme();
  const { t, tn, lang } = useT();
  const showSheet = useActionSheet();
  const db = useDb();
  const { settings, update } = useSettings();
  const { data: stats } = useLiveQuery((d) => getStats(d), []);
  const [busy, setBusy] = useState<'export' | 'import' | null>(null);

  const choice = <K extends keyof Settings>(key: K, options: { value: Settings[K]; label: string }[]) => (
    <View style={styles.choices}>
      {options.map((o) => (
        <Chip
          key={String(o.value)}
          label={o.label}
          selected={settings[key] === o.value}
          onPress={() => update(key, o.value)}
        />
      ))}
    </View>
  );

  const weightStepKey = settings.weightUnit === 'kg' ? 'weightStepKg' : 'weightStepLb';
  const weightSteps = settings.weightUnit === 'kg' ? [1, 1.25, 2.5, 5] : [1, 2.5, 5, 10];

  const doExport = async () => {
    setBusy('export');
    try {
      const json = await exportBackup(db);
      const file = new File(Paths.cache, `forge-backup-${todayKey()}.json`);
      file.create({ overwrite: true });
      await file.write(json);
      if (!(await Sharing.isAvailableAsync())) {
        Alert.alert(t('settings.sharingUnavailable'), t('settings.sharingUnavailableMessage'));
        return;
      }
      await Sharing.shareAsync(file.uri, {
        mimeType: 'application/json',
        UTI: 'public.json',
        dialogTitle: t('settings.saveBackup'),
      });
    } catch (error) {
      Alert.alert(t('settings.exportFailed'), error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(null);
    }
  };

  const doImport = async () => {
    const result = await DocumentPicker.getDocumentAsync({
      type: ['application/json', 'text/plain', '*/*'],
      copyToCacheDirectory: true,
    });
    if (result.canceled) return;
    const asset = result.assets[0];
    if (asset.size != null && asset.size > MAX_BACKUP_BYTES) {
      Alert.alert(t('settings.fileTooLarge'), t('settings.fileTooLargeMessage'));
      return;
    }
    Alert.alert(t('settings.replaceTitle'), t('settings.replaceMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('settings.replace'),
        style: 'destructive',
        onPress: async () => {
          setBusy('import');
          try {
            const text = await new File(asset.uri).text();
            const res = await importBackup(db, text);
            Alert.alert(
              t('settings.restored'),
              t('settings.restoredMessage', {
                workouts: tn('common.workouts', res.workouts),
                sets: tn('common.sets', res.sets),
              }),
            );
          } catch (error) {
            Alert.alert(t('settings.importFailed'), error instanceof Error ? error.message : String(error));
          } finally {
            setBusy(null);
          }
        },
      },
    ]);
  };

  return (
    <Screen>
      <View style={styles.header}>
        <AppText variant="display">{t('settings.title')}</AppText>
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
        <View style={styles.statsRow}>
          <Stat icon="calendar" label={t('settings.statWorkouts')} value={stats?.workouts} />
          <Stat icon="layers" label={t('workout.statSets')} value={stats?.sets} />
          <Stat icon="barbell" label={t('workout.statExercises')} value={stats?.exercises} />
        </View>

        <SectionHeader title={t('settings.units')} />
        <Card style={styles.card}>
          <Row label={t('field.weight')}>
            {choice('weightUnit', [
              { value: 'kg', label: unitLabel('kg') },
              { value: 'lb', label: unitLabel('lb') },
            ])}
          </Row>
          <Divider inset={space.lg} />
          <Row label={t('field.distance')}>
            {choice('distanceUnit', [
              { value: 'km', label: unitLabel('km') },
              { value: 'mi', label: unitLabel('mi') },
            ])}
          </Row>
          <Divider inset={space.lg} />
          <Row
            label={t('settings.weightStep', { unit: unitLabel(settings.weightUnit) })}
            hint={t('settings.weightStepHint')}
            stacked>
            <View style={styles.choices}>
              {weightSteps.map((s) => (
                <Chip
                  key={s}
                  label={formatNumber(s)}
                  selected={settings[weightStepKey] === s}
                  onPress={() => update(weightStepKey, s)}
                />
              ))}
            </View>
          </Row>
        </Card>

        <SectionHeader title={t('settings.workout')} />
        <Card style={styles.card}>
          <Row label={t('settings.restTimer')} hint={t('settings.restTimerHint')}>
            <View style={styles.stepper}>
              <IconButton
                icon="remove"
                label={t('settings.shorterRest')}
                size={34}
                onPress={() => update('restSeconds', Math.max(15, settings.restSeconds - 15))}
              />
              <AppText variant="heading" style={{ minWidth: 54, textAlign: 'center', fontVariant: ['tabular-nums'] }}>
                {formatDuration(settings.restSeconds)}
              </AppText>
              <IconButton
                icon="add"
                label={t('settings.longerRest')}
                size={34}
                onPress={() => update('restSeconds', settings.restSeconds + 15)}
              />
            </View>
          </Row>
          <Divider inset={space.lg} />
          <Row label={t('settings.autoRest')} hint={t('settings.autoRestHint')}>
            <Switch value={settings.autoStartRest} onChange={(v) => update('autoStartRest', v)} />
          </Row>
          <Divider inset={space.lg} />
          <Row label={t('settings.autoAdvance')} hint={t('settings.autoAdvanceHint')}>
            <Switch value={settings.autoAdvanceSuperset} onChange={(v) => update('autoAdvanceSuperset', v)} />
          </Row>
          <Divider inset={space.lg} />
          <Row label={t('settings.weekStart')}>
            {choice('weekStartsOn', [
              { value: 1, label: tl('date.weekdays')[1] },
              { value: 0, label: tl('date.weekdays')[0] },
            ])}
          </Row>
        </Card>

        <SectionHeader title={t('settings.language')} />
        <Card style={styles.card}>
          <ListRow
            title={
              settings.language === 'system'
                ? t('settings.languageSystem', { language: LANGUAGES.find((l) => l.code === lang)?.label ?? '' })
                : (LANGUAGES.find((l) => l.code === settings.language)?.label ?? '')
            }
            subtitle={t('settings.languageHint')}
            left={<RowIcon name="language-outline" />}
            right={<Ionicons name="chevron-forward" size={18} color={theme.textFaint} />}
            onPress={() =>
              showSheet({
                title: t('settings.language'),
                options: [
                  {
                    label: t('settings.system'),
                    icon: 'phone-portrait-outline',
                    onPress: () => update('language', 'system'),
                  },
                  ...LANGUAGES.map((l) => ({ label: l.label, onPress: () => update('language', l.code) })),
                ],
              })
            }
          />
        </Card>

        <SectionHeader title={t('settings.appearance')} />
        <Card style={styles.card}>
          <Row label={t('settings.theme')}>
            {choice('appearance', [
              { value: 'system', label: t('settings.system') },
              { value: 'dark', label: t('settings.dark') },
              { value: 'light', label: t('settings.light') },
            ])}
          </Row>
        </Card>

        <SectionHeader title={t('settings.yourData')} />
        <Card style={styles.card}>
          <ListRow
            title={busy === 'export' ? t('settings.preparingBackup') : t('settings.exportBackup')}
            subtitle={t('settings.exportBackupHint')}
            left={<RowIcon name="share-outline" />}
            onPress={busy ? undefined : doExport}
          />
          <Divider inset={60} />
          <ListRow
            title={busy === 'import' ? t('settings.importing') : t('settings.importBackup')}
            subtitle={t('settings.importBackupHint')}
            left={<RowIcon name="download-outline" />}
            onPress={busy ? undefined : doImport}
          />
        </Card>
        <View style={[styles.privacy, { backgroundColor: theme.surfaceAlt }]}>
          <Ionicons name="lock-closed" size={16} color={theme.textMuted} />
          <AppText variant="caption" tone="muted" style={{ flex: 1 }}>
            {t('settings.privacy')}
          </AppText>
        </View>
        <AppText variant="caption" tone="faint" style={{ textAlign: 'center', marginTop: space.xl }}>
          {t('settings.about', { version: Constants.expoConfig?.version ?? '' })}
        </AppText>
      </ScrollView>
    </Screen>
  );
}

function Row({
  label,
  hint,
  stacked,
  children,
}: {
  label: string;
  hint?: string;
  /** Puts the control under the label (for wide chip groups). */
  stacked?: boolean;
  children: ReactNode;
}) {
  return (
    <View style={[styles.row, stacked && styles.rowStacked]}>
      <View style={stacked ? { gap: 2 } : { flex: 1, gap: 2 }}>
        <AppText variant="label" style={{ fontSize: 15.5 }}>
          {label}
        </AppText>
        {hint && (
          <AppText variant="caption" tone="muted">
            {hint}
          </AppText>
        )}
      </View>
      {children}
    </View>
  );
}

function RowIcon({ name }: { name: 'share-outline' | 'download-outline' | 'language-outline' }) {
  const theme = useTheme();
  return (
    <View style={[styles.rowIcon, { backgroundColor: theme.surfaceAlt }]}>
      <Ionicons name={name} size={18} color={theme.text} />
    </View>
  );
}

function Stat({ icon, label, value }: { icon: 'calendar' | 'layers' | 'barbell'; label: string; value?: number }) {
  const theme = useTheme();
  return (
    <View style={[styles.stat, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <Ionicons name={icon} size={18} color={theme.accentText} />
      <AppText variant="title" style={{ fontVariant: ['tabular-nums'] }}>
        {value ?? '–'}
      </AppText>
      <AppText variant="caption" tone="muted">
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: space.xl, paddingTop: space.md, paddingBottom: space.sm },
  statsRow: { flexDirection: 'row', gap: space.md, paddingHorizontal: space.lg, paddingTop: space.sm },
  stat: {
    flex: 1,
    padding: space.lg,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 4,
  },
  card: { marginHorizontal: space.lg },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    minHeight: 60,
  },
  rowStacked: { flexDirection: 'column', alignItems: 'flex-start' },
  choices: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  rowIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  privacy: {
    flexDirection: 'row',
    gap: space.sm,
    margin: space.lg,
    marginTop: space.xl,
    padding: space.lg,
    borderRadius: radius.md,
  },
});
