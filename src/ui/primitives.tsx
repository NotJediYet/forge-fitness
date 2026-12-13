import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import type { ComponentProps, ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type PressableProps,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { useT } from '@/i18n';

import { radius, space, useTheme } from './theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];

export function tap() {
  Haptics.selectionAsync().catch(() => {});
}

// --- Text -------------------------------------------------------------------

type Variant = 'display' | 'title' | 'heading' | 'body' | 'label' | 'caption' | 'overline';

const variantStyles: Record<Variant, TextStyle> = {
  display: { fontSize: 34, fontWeight: '800', letterSpacing: -0.8 },
  title: { fontSize: 24, fontWeight: '800', letterSpacing: -0.4 },
  heading: { fontSize: 17, fontWeight: '700', letterSpacing: -0.2 },
  body: { fontSize: 15, fontWeight: '500' },
  label: { fontSize: 14, fontWeight: '600' },
  caption: { fontSize: 12.5, fontWeight: '500' },
  overline: { fontSize: 11.5, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' },
};

export function AppText({
  variant = 'body',
  tone = 'default',
  style,
  ...rest
}: TextProps & { variant?: Variant; tone?: 'default' | 'muted' | 'faint' | 'accent' | 'danger' | 'onAccent' }) {
  const theme = useTheme();
  const color = {
    default: theme.text,
    muted: theme.textMuted,
    faint: theme.textFaint,
    accent: theme.accentText,
    danger: theme.danger,
    onAccent: theme.onAccent,
  }[tone];
  return <Text {...rest} style={[variantStyles[variant], { color }, style]} />;
}

// --- Surfaces ---------------------------------------------------------------

export function Card({
  style,
  children,
  ...rest
}: { style?: StyleProp<ViewStyle>; children: ReactNode } & PressableProps) {
  const theme = useTheme();
  const base = [styles.card, { backgroundColor: theme.surface, borderColor: theme.border }];
  if (rest.onPress || rest.onLongPress) {
    return (
      <Pressable
        {...rest}
        style={({ pressed }) => [...base, pressed && { opacity: 0.85, transform: [{ scale: 0.99 }] }, style]}>
        {children}
      </Pressable>
    );
  }
  return <View style={[...base, style]}>{children}</View>;
}

export function Dot({ color, size = 8 }: { color: string; size?: number }) {
  return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color }} />;
}

export function Divider({ inset = 0 }: { inset?: number }) {
  const theme = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: theme.border, marginLeft: inset }} />;
}

// --- Buttons ----------------------------------------------------------------

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'superset';

export function Button({
  label,
  icon,
  variant = 'primary',
  size = 'md',
  onPress,
  disabled,
  loading,
  style,
  flex,
}: {
  label: string;
  icon?: IconName;
  variant?: ButtonVariant;
  size?: 'sm' | 'md' | 'lg';
  onPress?: () => void;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  flex?: boolean;
}) {
  const theme = useTheme();
  const colors: Record<ButtonVariant, { bg: string; fg: string }> = {
    primary: { bg: theme.accent, fg: theme.onAccent },
    secondary: { bg: theme.surfaceHigh, fg: theme.text },
    ghost: { bg: 'transparent', fg: theme.text },
    danger: { bg: theme.dangerSoft, fg: theme.danger },
    superset: { bg: theme.supersetSoft, fg: theme.superset },
  };
  const { bg, fg } = colors[variant];
  const height = { sm: 36, md: 48, lg: 56 }[size];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled || loading}
      onPress={() => {
        tap();
        onPress?.();
      }}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, height, paddingHorizontal: size === 'sm' ? 14 : 20 },
        flex && { flex: 1 },
        (disabled || loading) && { opacity: 0.45 },
        pressed && { opacity: 0.8, transform: [{ scale: 0.98 }] },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          {icon && <Ionicons name={icon} size={size === 'sm' ? 16 : 19} color={fg} />}
          <Text style={{ color: fg, fontSize: size === 'sm' ? 13.5 : 15.5, fontWeight: '700' }}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

export function IconButton({
  icon,
  onPress,
  label,
  size = 40,
  tone = 'surface',
  color,
  badge,
}: {
  icon: IconName;
  onPress?: () => void;
  label: string;
  size?: number;
  tone?: 'surface' | 'plain' | 'accent';
  color?: string;
  badge?: boolean;
}) {
  const theme = useTheme();
  const bg = tone === 'surface' ? theme.surfaceAlt : tone === 'accent' ? theme.accent : 'transparent';
  const fg = color ?? (tone === 'accent' ? theme.onAccent : theme.text);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      onPress={() => {
        tap();
        onPress?.();
      }}
      style={({ pressed }) => [
        styles.iconButton,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: bg },
        pressed && { opacity: 0.7 },
      ]}>
      <Ionicons name={icon} size={size * 0.5} color={fg} />
      {badge && <View style={[styles.badge, { backgroundColor: theme.accent, borderColor: theme.bg }]} />}
    </Pressable>
  );
}

export function Fab({ icon = 'add', label, onPress }: { icon?: IconName; label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [
        styles.fab,
        { backgroundColor: theme.accent, shadowColor: theme.accent },
        pressed && { transform: [{ scale: 0.95 }] },
      ]}>
      <Ionicons name={icon} size={22} color={theme.onAccent} />
      <Text style={{ color: theme.onAccent, fontWeight: '800', fontSize: 15 }}>{label}</Text>
    </Pressable>
  );
}

// --- Selection controls -----------------------------------------------------

export function Chip({
  label,
  selected,
  onPress,
  color,
  icon,
  count,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  color?: string;
  icon?: IconName;
  count?: number;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={() => {
        tap();
        onPress?.();
      }}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: selected ? theme.accent : theme.surfaceAlt,
          borderColor: selected ? theme.accent : theme.border,
        },
        pressed && { opacity: 0.8 },
      ]}>
      {color && <Dot color={color} />}
      {icon && <Ionicons name={icon} size={15} color={selected ? theme.onAccent : theme.textMuted} />}
      <Text style={{ color: selected ? theme.onAccent : theme.text, fontWeight: '600', fontSize: 13.5 }}>{label}</Text>
      {count != null && (
        <Text style={{ color: selected ? theme.onAccent : theme.textFaint, fontWeight: '600', fontSize: 12.5 }}>
          {count}
        </Text>
      )}
    </Pressable>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string; icon?: IconName }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.segmented, { backgroundColor: theme.surfaceAlt }]}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => {
              if (!active) tap();
              onChange(o.value);
            }}
            style={[styles.segment, active && { backgroundColor: theme.surfaceHigh }]}>
            {o.icon && <Ionicons name={o.icon} size={15} color={active ? theme.text : theme.textMuted} />}
            <Text style={{ color: active ? theme.text : theme.textMuted, fontWeight: '700', fontSize: 13.5 }}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Checkbox({ checked, color }: { checked: boolean; color?: string }) {
  const theme = useTheme();
  const fill = color ?? theme.accent;
  return (
    <View
      style={[
        styles.checkbox,
        { borderColor: checked ? fill : theme.textFaint, backgroundColor: checked ? fill : 'transparent' },
      ]}>
      {checked && <Ionicons name="checkmark" size={15} color={color ? '#fff' : theme.onAccent} />}
    </View>
  );
}

export function Switch({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      onPress={() => {
        tap();
        onChange(!value);
      }}
      style={[styles.switchTrack, { backgroundColor: value ? theme.accent : theme.surfaceHigh }]}>
      <View
        style={[
          styles.switchThumb,
          { backgroundColor: value ? theme.onAccent : theme.textMuted },
          value && { alignSelf: 'flex-end' },
        ]}
      />
    </Pressable>
  );
}

// --- Inputs -----------------------------------------------------------------

export function SearchField({
  value,
  onChangeText,
  placeholder,
  autoFocus,
}: {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
}) {
  const theme = useTheme();
  const { t } = useT();
  return (
    <View style={[styles.search, { backgroundColor: theme.surfaceAlt }]}>
      <Ionicons name="search" size={18} color={theme.textFaint} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder ?? t('common.search')}
        placeholderTextColor={theme.textFaint}
        autoFocus={autoFocus}
        autoCorrect={false}
        returnKeyType="search"
        style={{ flex: 1, color: theme.text, fontSize: 16, paddingVertical: 0 }}
      />
      {value.length > 0 && (
        <Pressable onPress={() => onChangeText('')} hitSlop={8} accessibilityLabel={t('common.clearSearch')}>
          <Ionicons name="close-circle" size={18} color={theme.textFaint} />
        </Pressable>
      )}
    </View>
  );
}

export function TextField({ label, hint, style, ...rest }: TextInputProps & { label: string; hint?: string }) {
  const theme = useTheme();
  return (
    <View style={{ gap: space.sm }}>
      <AppText variant="overline" tone="muted">
        {label}
        {hint ? <AppText variant="caption" tone="faint">{`  ${hint}`}</AppText> : null}
      </AppText>
      <TextInput
        placeholderTextColor={theme.textFaint}
        {...rest}
        style={[
          styles.textField,
          { backgroundColor: theme.surface, borderColor: theme.border, color: theme.text },
          rest.multiline && { minHeight: 88, textAlignVertical: 'top', paddingTop: 14 },
          style,
        ]}
      />
    </View>
  );
}

// --- Layout helpers ---------------------------------------------------------

export function SectionHeader({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <View style={styles.sectionHeader}>
      <AppText variant="overline" tone="muted">
        {title}
      </AppText>
      {action}
    </View>
  );
}

export function EmptyState({
  icon,
  title,
  message,
  children,
}: {
  icon: IconName;
  title: string;
  message?: string;
  children?: ReactNode;
}) {
  const theme = useTheme();
  return (
    <View style={styles.empty}>
      <View style={[styles.emptyIcon, { backgroundColor: theme.accentSoft }]}>
        <Ionicons name={icon} size={30} color={theme.accentText} />
      </View>
      <AppText variant="title" style={{ textAlign: 'center' }}>
        {title}
      </AppText>
      {message && (
        <AppText tone="muted" style={{ textAlign: 'center', maxWidth: 300 }}>
          {message}
        </AppText>
      )}
      {children && <View style={{ alignSelf: 'stretch', gap: space.md, marginTop: space.md }}>{children}</View>}
    </View>
  );
}

export function ListRow({
  title,
  subtitle,
  left,
  right,
  onPress,
  onLongPress,
}: {
  title: string;
  subtitle?: string;
  left?: ReactNode;
  right?: ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={!onPress && !onLongPress}
      style={({ pressed }) => [styles.listRow, pressed && { backgroundColor: theme.surfaceAlt }]}>
      {left}
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="label" style={{ fontSize: 15.5 }} numberOfLines={1}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="caption" tone="muted" numberOfLines={1}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {right}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  button: {
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  iconButton: { alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
  },
  fab: {
    position: 'absolute',
    right: space.xl,
    bottom: space.xl,
    height: 56,
    paddingHorizontal: 22,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    shadowOpacity: 0.35,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    height: 36,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  segmented: {
    flexDirection: 'row',
    borderRadius: radius.pill,
    padding: 4,
  },
  segment: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
    justifyContent: 'center',
    height: 36,
    borderRadius: radius.pill,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 8,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  switchTrack: { width: 50, height: 30, borderRadius: 15, padding: 3, justifyContent: 'center' },
  switchThumb: { width: 24, height: 24, borderRadius: 12 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 46,
    borderRadius: radius.md,
    paddingHorizontal: 14,
  },
  textField: {
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    height: 52,
    fontSize: 16,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.xl,
    paddingTop: space.xl,
    paddingBottom: space.sm,
  },
  empty: { alignItems: 'center', gap: space.md, paddingHorizontal: space.xxl, paddingVertical: space.xxl },
  emptyIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    minHeight: 60,
    paddingVertical: 10,
  },
});
