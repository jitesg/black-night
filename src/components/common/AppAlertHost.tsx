/**
 * AppAlertHost — draws `appAlert(...)` popups (audit step 8ख). Mounted once in the root layout.
 * Look = the app's AlertDialog: card, radius 16, title + muted message, THEME colours (light + dark).
 *  - 1–2 buttons → one row (cancel = outline, destructive = red, default = primary);
 *  - 3+ buttons (a small menu, e.g. a reminder's options) → full-width rows, cancel last.
 * Its own Modal window, so it shows even above an open sheet. Back / tap outside = the cancel button (if any), else just closes.
 * Several calls at once → shown one after another.
 */
import { useCallback, useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { useColorScheme } from 'nativewind';
import { THEME } from '@/lib/theme';
import { setAppAlertListener, type AppAlertButton, type AppAlertRequest } from '@/lib/appAlert';

export function AppAlertHost() {
  const { colorScheme } = useColorScheme();
  const c = THEME[colorScheme === 'dark' ? 'dark' : 'light'];
  const { height } = useWindowDimensions();
  const [queue, setQueue] = useState<AppAlertRequest[]>([]);

  useEffect(() => setAppAlertListener((req) => setQueue((q) => [...q, req])), []);

  const cur = queue[0];
  const close = useCallback((btn?: AppAlertButton) => {
    setQueue((q) => q.slice(1));
    if (btn?.onPress) {
      // after the popup is gone, like Alert.alert
      setTimeout(() => { void Promise.resolve(btn.onPress?.()).catch(() => {}); }, 0);
    }
  }, []);
  if (!cur) return null;

  const cancelBtn = cur.buttons.find((b) => b.style === 'cancel');
  const dismiss = () => close(cancelBtn);
  const menu = cur.buttons.length > 2;
  const ordered = menu ? [...cur.buttons.filter((b) => b.style !== 'cancel'), ...(cancelBtn ? [cancelBtn] : [])] : cur.buttons;

  const look = (b: AppAlertButton) => {
    if (b.style === 'cancel') return { bg: 'transparent', border: c.border, text: c.foreground };
    if (b.style === 'destructive') return { bg: c.destructive, border: c.destructive, text: '#FFFFFF' };
    return { bg: c.primary, border: c.primary, text: c.primaryForeground };
  };

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={dismiss}>
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 }}>
        <Pressable onPress={dismiss} android_ripple={null} accessibilityLabel="बंद करें"
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)' }} />
        <View style={{ width: '100%', maxWidth: 420, maxHeight: height * 0.8, backgroundColor: c.card, borderRadius: 16, borderWidth: 1,
          borderColor: c.border, padding: 18, elevation: 12, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 14, shadowOffset: { width: 0, height: 4 } }}>
          <ScrollView style={{ flexGrow: 0 }} showsVerticalScrollIndicator={false}>
            {cur.title ? <Text style={{ fontSize: 17, lineHeight: 26, fontWeight: '700', color: c.foreground }}>{cur.title}</Text> : null}
            {cur.message ? (
              <Text selectable style={{ fontSize: 14.5, lineHeight: 23, color: c.mutedForeground, marginTop: cur.title ? 6 : 0 }}>{cur.message}</Text>
            ) : null}
          </ScrollView>
          <View style={{ flexDirection: menu ? 'column' : 'row', gap: 10, marginTop: 16 }}>
            {ordered.map((b, i) => {
              const k = look(b);
              return (
                <Pressable key={`${b.text}-${i}`} onPress={() => close(b)} accessibilityRole="button"
                  style={{ flex: menu ? undefined : 1, minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: k.border,
                    backgroundColor: k.bg, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 10 }}>
                  <Text style={{ fontSize: 15, fontWeight: '700', color: k.text, textAlign: 'center' }}>{b.text ?? 'ठीक है'}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
    </Modal>
  );
}
