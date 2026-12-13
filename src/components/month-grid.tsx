import { Pressable, StyleSheet, Text, View } from 'react-native';

import { dayOfMonth, longDate, monthGrid, todayKey, weekdayLabels } from '@/domain/dates';
import { useT } from '@/i18n';
import { AppText, Dot, tap } from '@/ui/primitives';
import { useTheme } from '@/ui/theme';

const MAX_DOTS = 4;

/** Month grid with category-colored dots under days that have workouts. */
export function MonthGrid({
  year,
  month,
  weekStartsOn,
  dots,
  selected,
  onSelect,
}: {
  year: number;
  month: number;
  weekStartsOn: 0 | 1;
  /** date → category colors trained that day */
  dots: Map<string, string[]>;
  selected?: string | null;
  onSelect?: (date: string) => void;
}) {
  const theme = useTheme();
  const { t } = useT();
  const today = todayKey();
  const rows = monthGrid(year, month, weekStartsOn);

  return (
    <View>
      <View style={styles.row}>
        {weekdayLabels(weekStartsOn).map((d) => (
          <View key={d} style={styles.cell}>
            <AppText variant="overline" tone="faint" style={{ fontSize: 10.5 }}>
              {d}
            </AppText>
          </View>
        ))}
      </View>
      {rows.map((row, i) => (
        <View key={i} style={styles.row}>
          {row.map((date, j) => {
            if (!date) return <View key={j} style={styles.cell} />;
            const colors = dots.get(date) ?? [];
            const isSelected = date === selected;
            const isToday = date === today;
            const hasWorkout = colors.length > 0;
            return (
              <Pressable
                key={date}
                accessibilityRole="button"
                accessibilityLabel={hasWorkout ? t('a11y.dayWithWorkout', { day: longDate(date) }) : longDate(date)}
                accessibilityState={{ selected: isSelected }}
                onPress={() => {
                  tap();
                  onSelect?.(date);
                }}
                style={styles.cell}>
                <View
                  style={[
                    styles.day,
                    hasWorkout && { backgroundColor: theme.surfaceAlt },
                    isToday && { borderColor: theme.accentText, borderWidth: 1.5 },
                    isSelected && { backgroundColor: theme.accent, borderColor: theme.accent },
                  ]}>
                  <Text
                    style={{
                      color: isSelected ? theme.onAccent : hasWorkout ? theme.text : theme.textMuted,
                      fontWeight: isSelected || isToday || hasWorkout ? '800' : '500',
                      fontSize: 15,
                      fontVariant: ['tabular-nums'],
                    }}>
                    {dayOfMonth(date)}
                  </Text>
                </View>
                <View style={styles.dots}>
                  {colors.slice(0, MAX_DOTS).map((c, k) => (
                    <Dot key={k} color={c} size={5} />
                  ))}
                  {colors.length > MAX_DOTS && <Dot color={theme.textFaint} size={5} />}
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  cell: { flex: 1, alignItems: 'center', paddingVertical: 4, minHeight: 30 },
  day: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  dots: { flexDirection: 'row', gap: 3, height: 7, marginTop: 3, alignItems: 'center' },
});
