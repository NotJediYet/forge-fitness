import { NativeTabs } from 'expo-router/native-tabs';
import { Platform } from 'react-native';

import { useT } from '@/i18n';
import { useTheme } from '@/ui/theme';

/** Native tab bar (iOS / Android). The web build uses app-tabs.web.tsx. */
export default function AppTabs() {
  const theme = useTheme();
  const { t } = useT();
  return (
    <NativeTabs
      backgroundColor={theme.surface}
      tintColor={theme.accentText}
      // Android draws the selected icon on the accent "pill"; iOS has no pill, so tint the icon itself.
      iconColor={{ default: theme.textFaint, selected: Platform.OS === 'android' ? theme.onAccent : theme.accentText }}
      indicatorColor={theme.accent}
      labelStyle={{ default: { color: theme.textMuted }, selected: { color: theme.text } }}>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>{t('tabs.workout')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'bolt', selected: 'bolt.fill' }} md="bolt" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="calendar">
        <NativeTabs.Trigger.Label>{t('tabs.calendar')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="calendar" md="calendar_month" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="routines">
        <NativeTabs.Trigger.Label>{t('tabs.routines')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: 'list.bullet.rectangle', selected: 'list.bullet.rectangle.fill' }}
          md="assignment"
        />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="exercises">
        <NativeTabs.Trigger.Label>{t('tabs.exercises')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="dumbbell" md="fitness_center" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="settings">
        <NativeTabs.Trigger.Label>{t('tabs.settings')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'gearshape', selected: 'gearshape.fill' }} md="settings" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
