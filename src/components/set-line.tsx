import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { setParts, type ResolvedUnits } from '@/domain/units';
import type { SetField, WorkoutSet } from '@/domain/types';
import { useT } from '@/i18n';
import { useTheme } from '@/ui/theme';

/** One logged set: index, values with small unit labels, and a trophy when it was a PR. */
export function SetLine({
  set,
  index,
  fields,
  units,
  pr,
  selected,
  compact,
  onPress,
}: {
  set: WorkoutSet;
  index: number;
  fields: SetField[];
  units: ResolvedUnits;
  pr?: boolean;
  selected?: boolean;
  compact?: boolean;
  onPress?: () => void;
}) {
  const theme = useTheme();
  const { t } = useT();
  const parts = setParts(set, fields, units);
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      accessibilityLabel={[
        t('a11y.set', { n: index + 1, values: parts.map((p) => `${p.value} ${p.unit}`).join(', ') }),
        pr ? t('a11y.personalRecord') : null,
        set.note ? t('a11y.note', { note: set.note }) : null,
      ]
        .filter(Boolean)
        .join(', ')}
      style={({ pressed }) => [
        styles.wrap,
        selected && { backgroundColor: theme.accentSoft },
        pressed && { backgroundColor: theme.surfaceAlt },
      ]}>
      <View style={[styles.row, compact ? styles.compact : styles.regular]}>
        <View style={[styles.index, { backgroundColor: selected ? theme.accent : theme.surfaceAlt }]}>
          <Text style={{ color: selected ? theme.onAccent : theme.textMuted, fontSize: 12, fontWeight: '800' }}>
            {index + 1}
          </Text>
        </View>
        <View style={styles.trophy}>{pr && <Ionicons name="trophy" size={15} color={theme.gold} />}</View>
        <View style={styles.values}>
          {parts.map((p, i) => (
            <View key={i} style={[styles.part, { minWidth: fields.length > 1 ? 92 : undefined }]}>
              <Text style={[styles.value, { color: theme.text, fontSize: compact ? 16 : 18 }]}>{p.value}</Text>
              {p.unit ? <Text style={[styles.unit, { color: theme.textMuted }]}>{p.unit}</Text> : null}
            </View>
          ))}
        </View>
      </View>
      {set.note ? (
        <View style={styles.note}>
          <Ionicons name="chatbox-ellipses-outline" size={13} color={theme.textMuted} />
          <Text style={[styles.noteText, { color: theme.textMuted }]} numberOfLines={compact ? 1 : 3}>
            {set.note}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { borderRadius: 12, paddingHorizontal: 8 },
  row: { flexDirection: 'row', alignItems: 'center' },
  note: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 52, paddingBottom: 8, marginTop: -4 },
  noteText: { flex: 1, fontSize: 13, fontStyle: 'italic' },
  regular: { height: 48 },
  compact: { height: 36 },
  index: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  trophy: { width: 28, alignItems: 'center' },
  values: { flex: 1, flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
  part: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'flex-end', gap: 4 },
  value: { fontWeight: '800', fontVariant: ['tabular-nums'] },
  unit: { fontSize: 13, fontWeight: '600' },
});
