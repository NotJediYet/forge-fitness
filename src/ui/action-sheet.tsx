import Ionicons from '@expo/vector-icons/Ionicons';
import { createContext, use, useCallback, useState, type ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/i18n';

import { AppText, tap, type IconName } from './primitives';
import { radius, space, useTheme } from './theme';

export interface SheetOption {
  label: string;
  icon?: IconName;
  destructive?: boolean;
  onPress: () => void;
}

interface SheetRequest {
  title?: string;
  message?: string;
  options: SheetOption[];
}

const ActionSheetContext = createContext<((req: SheetRequest) => void) | null>(null);

export function ActionSheetProvider({ children }: { children: ReactNode }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { t } = useT();
  const [request, setRequest] = useState<SheetRequest | null>(null);
  const show = useCallback((req: SheetRequest) => setRequest(req), []);
  const close = () => setRequest(null);

  return (
    <ActionSheetContext value={show}>
      {children}
      <Modal visible={request != null} transparent animationType="fade" onRequestClose={close} statusBarTranslucent>
        <Pressable
          style={[styles.backdrop, { backgroundColor: theme.overlay }]}
          onPress={close}
          accessibilityLabel={t('a11y.dismiss')}>
          <Pressable
            style={[styles.sheet, { backgroundColor: theme.surface, paddingBottom: insets.bottom + space.md }]}
            onPress={(e) => e.stopPropagation()}>
            <View style={[styles.grabber, { backgroundColor: theme.surfaceHigh }]} />
            {(request?.title || request?.message) && (
              <View style={styles.titleBlock}>
                {request?.title && (
                  <AppText variant="heading" numberOfLines={2}>
                    {request.title}
                  </AppText>
                )}
                {request?.message && <AppText tone="muted">{request.message}</AppText>}
              </View>
            )}
            {request?.options.map((option) => (
              <Pressable
                key={option.label}
                accessibilityRole="button"
                onPress={() => {
                  tap();
                  close();
                  // Let the sheet close before running actions that navigate or alert.
                  setTimeout(option.onPress, 180);
                }}
                style={({ pressed }) => [styles.option, pressed && { backgroundColor: theme.surfaceAlt }]}>
                {option.icon && (
                  <View
                    style={[
                      styles.optionIcon,
                      { backgroundColor: option.destructive ? theme.dangerSoft : theme.surfaceAlt },
                    ]}>
                    <Ionicons name={option.icon} size={18} color={option.destructive ? theme.danger : theme.text} />
                  </View>
                )}
                <AppText variant="label" tone={option.destructive ? 'danger' : 'default'} style={{ fontSize: 16 }}>
                  {option.label}
                </AppText>
              </Pressable>
            ))}
            <Pressable
              onPress={close}
              style={[styles.cancel, { backgroundColor: theme.surfaceAlt }]}
              accessibilityRole="button">
              <AppText variant="label" style={{ fontSize: 16 }}>
                {t('common.cancel')}
              </AppText>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </ActionSheetContext>
  );
}

export function useActionSheet() {
  const show = use(ActionSheetContext);
  if (!show) throw new Error('useActionSheet must be used inside ActionSheetProvider');
  return show;
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingHorizontal: space.md,
    paddingTop: space.sm,
  },
  grabber: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, marginBottom: space.md },
  titleBlock: { paddingHorizontal: space.md, paddingBottom: space.md, gap: 4 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.md,
    height: 56,
    borderRadius: radius.md,
  },
  optionIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  cancel: { height: 52, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', marginTop: space.sm },
});
