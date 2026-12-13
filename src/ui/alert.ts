import { Alert, type AlertButton } from 'react-native';

/** Cross-platform alert/confirm. Same signature as `Alert.alert`; see alert.web.ts for the browser version. */
export function alert(title: string, message?: string, buttons?: AlertButton[]): void {
  Alert.alert(title, message, buttons);
}
