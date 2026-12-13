import type { AlertButton } from 'react-native';

/**
 * Browser version of `Alert.alert` (react-native-web's Alert does nothing):
 * a single action with a Cancel button becomes `window.confirm`, otherwise `window.alert`.
 */
export function alert(title: string, message?: string, buttons?: AlertButton[]): void {
  const text = message ? `${title}\n\n${message}` : title;
  const cancel = buttons?.find((b) => b.style === 'cancel');
  const actions = (buttons ?? []).filter((b) => b.style !== 'cancel');
  if (actions.length > 0 && cancel) {
    if (window.confirm(text)) actions[0].onPress?.();
    else cancel.onPress?.();
    return;
  }
  window.alert(text);
  (actions[0] ?? cancel)?.onPress?.();
}
