import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, TextInput, View, type KeyboardTypeOptions } from 'react-native';

import { useT } from '@/i18n';
import { AppText, tap } from '@/ui/primitives';
import { radius, space, useTheme } from '@/ui/theme';

/** Large numeric input with −/+ buttons, used for logging set values. */
export function StepperField({
  label,
  unit,
  value,
  onChangeText,
  onStep,
  keyboardType = 'decimal-pad',
  placeholder = '0',
}: {
  label: string;
  unit?: string;
  value: string;
  onChangeText: (text: string) => void;
  onStep: (direction: -1 | 1) => void;
  keyboardType?: KeyboardTypeOptions;
  placeholder?: string;
}) {
  const theme = useTheme();
  const { t } = useT();
  const button = (direction: -1 | 1) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={direction < 0 ? t('a11y.decrease', { label }) : t('a11y.increase', { label })}
      onPress={() => {
        tap();
        onStep(direction);
      }}
      hitSlop={4}
      style={({ pressed }) => [styles.step, { backgroundColor: theme.surfaceHigh }, pressed && { opacity: 0.7 }]}>
      <Ionicons name={direction < 0 ? 'remove' : 'add'} size={24} color={theme.text} />
    </Pressable>
  );

  return (
    <View style={styles.wrap}>
      <View style={styles.labelRow}>
        <AppText variant="overline" tone="muted">
          {label}
        </AppText>
        {unit ? (
          <AppText variant="caption" tone="faint">
            {unit}
          </AppText>
        ) : null}
      </View>
      <View style={[styles.field, { backgroundColor: theme.surfaceAlt }]}>
        {button(-1)}
        <TextInput
          value={value}
          onChangeText={onChangeText}
          keyboardType={keyboardType}
          placeholder={placeholder}
          placeholderTextColor={theme.textFaint}
          selectTextOnFocus
          accessibilityLabel={label}
          style={[styles.input, { color: theme.text }]}
        />
        {button(1)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  labelRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6, paddingHorizontal: 4 },
  field: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.lg, padding: 6, gap: space.sm },
  step: { width: 52, height: 52, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  input: {
    flex: 1,
    minWidth: 0,
    width: '100%',
    textAlign: 'center',
    fontSize: 30,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    paddingVertical: 0,
  },
});
