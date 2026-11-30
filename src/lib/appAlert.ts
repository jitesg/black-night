/**
 * appAlert — the app's own popup in place of Android's plain `Alert.alert` (owner, audit step 8ख). Same call shape:
 *   appAlert(title, message?, buttons?)   buttons = [{ text, style?: 'default' | 'cancel' | 'destructive', onPress? }]
 * Drawn by `components/common/AppAlertHost.tsx` (mounted once in the root layout) in THEME colours, light + dark. While no host is
 * mounted (office build, very early start-up) it falls back to the old `Alert.alert`, so a message is never lost.
 */
import { Alert } from 'react-native';

export interface AppAlertButton {
  text?: string;
  style?: 'default' | 'cancel' | 'destructive';
  onPress?: () => void | Promise<void>;
}

export interface AppAlertRequest {
  id: number;
  title: string;
  message?: string;
  buttons: AppAlertButton[];
}

type Listener = (req: AppAlertRequest) => void;
let listener: Listener | null = null;
let seq = 0;

/** The host registers itself; returns the unregister function. */
export function setAppAlertListener(fn: Listener): () => void {
  listener = fn;
  return () => { if (listener === fn) listener = null; };
}

export function appAlert(title: string, message?: string, buttons?: AppAlertButton[]): void {
  const list = buttons && buttons.length ? buttons : [{ text: 'ठीक है' }];
  if (!listener) {
    Alert.alert(title, message, list);
    return;
  }
  listener({ id: ++seq, title, message, buttons: list });
}
