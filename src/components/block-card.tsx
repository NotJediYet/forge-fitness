import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { getExerciseType } from '@/domain/exerciseTypes';
import type { EntryBlock } from '@/domain/types';
import { resolveUnits, type UnitPrefs } from '@/domain/units';
import { useT } from '@/i18n';
import { AppText, Card, Dot } from '@/ui/primitives';
import { space, useTheme } from '@/ui/theme';

import { SetLine } from './set-line';

const MAX_VISIBLE_SETS = 5;

/** Day-log card for one exercise, or for a superset (several exercises in one linked card). */
export function BlockCard({
  block,
  supersetLabel,
  prSetIds,
  prefs,
  onPressEntry,
  onLongPressEntry,
  handle,
}: {
  block: EntryBlock;
  /** Optional drag handle (drag-and-drop reordering). */
  handle?: ReactNode;
  supersetLabel?: string;
  prSetIds: Set<number>;
  prefs: UnitPrefs;
  onPressEntry: (entryId: number) => void;
  onLongPressEntry?: (entryId: number) => void;
}) {
  const theme = useTheme();
  const { t, tn } = useT();
  const isSuperset = block.supersetId != null;

  return (
    <Card style={isSuperset && { borderColor: theme.superset, borderWidth: 1 }}>
      {isSuperset && (
        <View style={[styles.supersetBar, { backgroundColor: theme.supersetSoft }]}>
          <Ionicons name="link" size={14} color={theme.superset} />
          <AppText variant="overline" style={{ color: theme.superset }}>
            {t('common.supersetLetter', { letter: supersetLabel ?? '' }).trim()}
          </AppText>
          <AppText variant="caption" tone="muted" style={{ flex: 1 }}>
            {`· ${tn('common.exercises', block.entries.length)}`}
          </AppText>
          {handle}
        </View>
      )}
      {block.entries.map((entry, i) => {
        const def = getExerciseType(entry.exercise.type);
        const units = resolveUnits(entry.exercise, prefs);
        const hidden = entry.sets.length - MAX_VISIBLE_SETS;
        return (
          <Pressable
            key={entry.id}
            onPress={() => onPressEntry(entry.id)}
            onLongPress={onLongPressEntry ? () => onLongPressEntry(entry.id) : undefined}
            style={({ pressed }) => [
              styles.entry,
              i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
              pressed && { backgroundColor: theme.surfaceAlt },
            ]}>
            <View style={styles.titleRow}>
              <Dot color={entry.exercise.categoryColor} size={10} />
              <View style={{ flex: 1 }}>
                <AppText variant="heading" numberOfLines={1}>
                  {entry.exercise.name}
                </AppText>
                {(entry.targetSets != null || entry.targetNote) && (
                  <AppText variant="caption" tone="muted" numberOfLines={1}>
                    {[
                      entry.targetSets != null
                        ? t('block.progress', { done: entry.sets.length, total: entry.targetSets })
                        : null,
                      entry.targetNote,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </AppText>
                )}
              </View>
              {!isSuperset && handle ? (
                <View style={styles.handleSpace} />
              ) : (
                <Ionicons name="chevron-forward" size={18} color={theme.textFaint} />
              )}
            </View>
            {entry.sets.length === 0 ? (
              <View style={[styles.noSets, { backgroundColor: theme.surfaceAlt }]}>
                <Ionicons name="add-circle" size={16} color={theme.accentText} />
                <AppText variant="label" tone="accent">
                  {t('block.logFirst')}
                </AppText>
              </View>
            ) : (
              <View>
                {entry.sets.slice(0, MAX_VISIBLE_SETS).map((set, index) => (
                  <SetLine
                    key={set.id}
                    set={set}
                    index={index}
                    fields={def.fields}
                    units={units}
                    pr={prSetIds.has(set.id)}
                    compact
                  />
                ))}
                {hidden > 0 && (
                  <AppText variant="caption" tone="muted" style={styles.more}>
                    {tn('block.moreSets', hidden)}
                  </AppText>
                )}
              </View>
            )}
          </Pressable>
        );
      })}
      {/* Kept outside the tappable area so releasing a drag never opens the exercise. */}
      {!isSuperset && handle ? <View style={styles.floatingHandle}>{handle}</View> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  handleSpace: { width: 30 },
  floatingHandle: { position: 'absolute', top: 6, right: 6 },
  supersetBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingLeft: space.lg,
    paddingRight: space.sm,
    minHeight: 36,
    paddingVertical: 4,
  },
  entry: { paddingHorizontal: space.md, paddingTop: space.md, paddingBottom: space.sm },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 4, marginBottom: 6 },
  noSets: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    marginLeft: 4,
    marginBottom: 6,
  },
  more: { textAlign: 'right', paddingHorizontal: 8, paddingVertical: 4 },
});
