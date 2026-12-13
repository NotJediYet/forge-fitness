import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/i18n';

import { AppText, IconButton } from './primitives';
import { space, useTheme } from './theme';

export function Screen({
  children,
  style,
  modal,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Modal screens on iOS are presented as sheets and don't need the status bar inset. */
  modal?: boolean;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.screen,
        // Android presents modals full-screen, so they still need the status bar inset.
        { backgroundColor: theme.bg, paddingTop: modal && Platform.OS === 'ios' ? space.sm : insets.top },
        style,
      ]}>
      <StatusBar style={theme.scheme === 'dark' ? 'light' : 'dark'} />
      {children}
    </View>
  );
}

export function Header({
  title,
  subtitle,
  back,
  close,
  right,
  large,
  onTitlePress,
}: {
  title: string;
  subtitle?: string;
  back?: boolean;
  close?: boolean;
  right?: ReactNode;
  large?: boolean;
  onTitlePress?: () => void;
}) {
  const { t } = useT();
  return (
    <View style={styles.header}>
      {(back || close) && (
        <IconButton
          icon={close ? 'close' : 'chevron-back'}
          label={close ? t('common.close') : t('common.back')}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        />
      )}
      <View style={{ flex: 1, minWidth: 0 }}>
        <AppText
          variant={large ? 'display' : 'heading'}
          numberOfLines={1}
          onPress={onTitlePress}
          suppressHighlighting
          style={!large && { fontSize: 18 }}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="caption" tone="muted" numberOfLines={1}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {right && <View style={styles.actions}>{right}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
    paddingBottom: space.md,
    minHeight: 56,
  },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
