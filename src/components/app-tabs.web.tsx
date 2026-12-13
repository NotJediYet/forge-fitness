import Ionicons from '@expo/vector-icons/Ionicons';
import { TabList, TabSlot, TabTrigger, Tabs, type TabTriggerSlotProps } from 'expo-router/ui';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/i18n';
import type { IconName } from '@/ui/primitives';
import { useTheme } from '@/ui/theme';

const TABS: {
  name: 'workout' | 'calendar' | 'routines' | 'exercises' | 'settings';
  route: string;
  href: '/' | '/calendar' | '/routines' | '/exercises' | '/settings';
  icon: IconName;
}[] = [
  { name: 'workout', route: 'index', href: '/', icon: 'flash' },
  { name: 'calendar', route: 'calendar', href: '/calendar', icon: 'calendar' },
  { name: 'routines', route: 'routines', href: '/routines', icon: 'albums' },
  { name: 'exercises', route: 'exercises', href: '/exercises', icon: 'barbell' },
  { name: 'settings', route: 'settings', href: '/settings', icon: 'settings' },
];

/**
 * Web tab bar. The native tabs have no real web implementation (their fallback floats over the
 * screen content), so the web build gets a regular bottom bar that takes its own space.
 */
export default function AppTabs() {
  const theme = useTheme();
  const { t } = useT();
  const insets = useSafeAreaInsets();
  return (
    <Tabs style={{ flex: 1 }}>
      <TabSlot style={{ flex: 1 }} />
      <TabList asChild>
        <View
          style={StyleSheet.flatten([
            styles.bar,
            { backgroundColor: theme.surface, borderTopColor: theme.border, paddingBottom: Math.max(insets.bottom, 8) },
          ])}>
          {TABS.map((tab) => (
            <TabTrigger key={tab.route} name={tab.route} href={tab.href} asChild>
              <TabButton icon={tab.icon} label={t(`tabs.${tab.name}`)} />
            </TabTrigger>
          ))}
        </View>
      </TabList>
    </Tabs>
  );
}

type TabButtonProps = Omit<TabTriggerSlotProps, 'ref'> &
  Pick<ComponentProps<typeof Pressable>, 'ref'> & { icon: IconName; label: string };

function TabButton({ icon, label, isFocused, ...props }: TabButtonProps) {
  const theme = useTheme();
  return (
    <Pressable {...props} accessibilityRole="tab" accessibilityState={{ selected: isFocused }} style={styles.button}>
      <View style={[styles.pill, isFocused && { backgroundColor: theme.accent }]}>
        <Ionicons
          name={isFocused ? icon : (`${icon}-outline` as IconName)}
          size={20}
          color={isFocused ? theme.onAccent : theme.textMuted}
        />
      </View>
      <Text style={[styles.label, { color: isFocused ? theme.text : theme.textMuted }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 8 },
  button: { flex: 1, alignItems: 'center', gap: 4 },
  pill: { width: 56, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 11.5, fontWeight: '600' },
});
