/**
 * App-wide (owner): when the Android keyboard closes (back button / keyboard's own ⌄), the focused text box lets go.
 * Before, the box stayed focused — green border, live-sentence strip, suggestion lists — and a later tap outside did nothing,
 * because React Native's ScrollView only blurs on an outside tap while a keyboard is open. Every TextInput in the app
 * (Input, search boxes, person cards, sheets) is covered from here; WebView editors are not TextInputs and are untouched.
 */
import { Keyboard, Platform, TextInput } from 'react-native';

let started = false;

export function startKeyboardBlur(): void {
  if (started || Platform.OS !== 'android') return;
  started = true;
  Keyboard.addListener('keyboardDidHide', () => {
    try {
      const focused = TextInput.State.currentlyFocusedInput();
      if (focused) TextInput.State.blurTextInput(focused);
    } catch { /* never break the app for this */ }
  });
}
