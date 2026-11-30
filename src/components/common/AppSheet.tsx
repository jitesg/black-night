/**
 * AppSheet — the one bottom sheet of the app (owner, audit step 7, design A).
 *
 * Look = the "कैसे भरें" sheet: card colour, top corners 22, 45 % dark backdrop, grip, title on the LEFT (+ optional small line
 * under it, optional icon before it) and a round ✕ on the right, thin divider. Only the frame is shared — each screen keeps
 * its own content.
 *
 * Android rules it takes care of (lessons in CLAUDE.md):
 *  - a Modal is its own edge-to-edge window → bottom padding = the LIVE `NAV_BAR_INSET` (read in render, never cached);
 *  - the keyboard does not resize a translucent Modal → `useSheetKeyboard` (grow-only height while open, 0 on hide); the sheet is lifted
 *    by keyboard + nav bar (RN's height leaves the nav bar out) and its height shrinks so the title stays on screen; the box being typed
 *    in is scrolled into view;
 *  - `footer` (main button) stays pinned at the bottom, above the keyboard.
 * Tap outside / ✕ / back = `onClose`.
 */
import { memo, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Keyboard, Modal, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions, type ViewStyle,
} from 'react-native';
import { X } from 'lucide-react-native';
import { useColorScheme } from 'nativewind';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { THEME } from '@/lib/theme';
import { NAV_BAR_INSET } from '@/lib/navBarInset';

/** Keyboard height while the sheet is open (grow-only while shown — Android reports a smaller height mid-animation). */
export function useSheetKeyboard(visible: boolean): number {
  const [kb, setKb] = useState(0);
  const kbRef = useRef(0);
  useEffect(() => {
    if (!visible) return;
    const set = (h: number) => { kbRef.current = h; setKb(h); };
    const show = Keyboard.addListener('keyboardDidShow', (e) => {
      const h = Math.round(e.endCoordinates?.height ?? 0);
      if (h > kbRef.current) set(h);
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => set(0));
    return () => { show.remove(); hide.remove(); set(0); };
  }, [visible]);
  return kb;
}

export interface AppSheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  /** small muted line under the title */
  subtitle?: string;
  /** small icon / badge before the title */
  icon?: ReactNode;
  /** extra controls on the title row, before ✕ (e.g. a 🔍 button) */
  headerRight?: ReactNode;
  children: ReactNode;
  /** pinned under the content (main button) — stays above the keyboard */
  footer?: ReactNode;
  /** largest height as a share of the window (default 0.9) */
  maxHeightRatio?: number;
  /** fixed height (dp or share of the window, e.g. 0.9) — for sheets that must not jump while their content changes */
  height?: number;
  /**
   * true (default): children sit in the sheet's own ScrollView.
   * false: children fill the sheet themselves (a FlatList inside) — give them flex: 1 / flexShrink: 1.
   */
  scroll?: boolean;
  /** padding around the content (default 16 sides, 12 top) */
  contentStyle?: ViewStyle;
  /** hide the ✕ (rare: a sheet whose own buttons close it) */
  hideClose?: boolean;
}

export const AppSheet = memo(function AppSheet({
  visible, onClose, title, subtitle, icon, headerRight, children, footer, maxHeightRatio = 0.9, height, scroll = true,
  contentStyle, hideClose,
}: AppSheetProps) {
  const { colorScheme } = useColorScheme();
  const c = THEME[colorScheme === 'dark' ? 'dark' : 'light'];
  const { height: winH } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const kb = useSheetKeyboard(visible);
  const scrollRef = useRef<ScrollView>(null);
  const innerRef = useRef<View>(null);

  // bring the focused box into view once the keyboard is up
  useEffect(() => {
    if (!kb || !scroll) return;
    const t = setTimeout(() => {
      const input = TextInput.State.currentlyFocusedInput?.() as unknown as
        { measureLayout?: (rel: unknown, ok: (x: number, y: number) => void, fail?: () => void) => void } | null;
      if (!input?.measureLayout || !innerRef.current) return;
      try {
        input.measureLayout(innerRef.current, (_x, y) => scrollRef.current?.scrollTo({ y: Math.max(0, y - 60), animated: true }), () => {});
      } catch { /* the box is not inside this sheet */ }
    }, 80);
    return () => clearTimeout(t);
  }, [kb, scroll]);

  // LIVE nav-bar inset (read here, in render).
  // Keyboard (owner's bug, APK 52 — न्यायालय काग़ज़ / ⓘ जानकारी sheets shrank to the search box, the list vanished): RN reports the keyboard
  // height WITHOUT the nav bar (ReactRootView: ime.bottom − systemBars.bottom), so the keyboard's top is kb + nav bar above the screen
  // bottom. The whole sheet is LIFTED by that much (outer padding); the sheet itself only gets a small bottom pad. Before, kb was a padding
  // INSIDE a sheet whose height had already been cut by kb — the keyboard was taken off twice and the content got almost no room.
  const lift = kb > 0 ? kb + NAV_BAR_INSET : 0;
  const bottomPad = kb > 0 ? 8 : NAV_BAR_INSET;
  const room = winH - lift - insets.top - 24;
  const wanted = height == null ? winH * maxHeightRatio : height <= 1 ? winH * height : height;
  const sheetH = Math.max(220, Math.min(wanted, room));
  const pad: ViewStyle = { paddingHorizontal: 16, paddingTop: 12, paddingBottom: footer ? 12 : 16, ...contentStyle };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, justifyContent: 'flex-end', paddingBottom: lift }}>
        <Pressable
          onPress={onClose}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.45)' }}
          accessibilityLabel="बंद करें"
          android_ripple={null}
        />
        <View
          style={{
            backgroundColor: c.card, borderTopLeftRadius: 22, borderTopRightRadius: 22,
            ...(height != null ? { height: sheetH } : { maxHeight: sheetH }),
            paddingBottom: bottomPad,
            elevation: 12, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 14, shadowOffset: { width: 0, height: -4 },
          }}
        >
          <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: c.border, marginTop: 10 }} />
          {title || headerRight || !hideClose ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 12,
              borderBottomWidth: title ? 1 : 0, borderBottomColor: c.border }}>
              {icon}
              <View style={{ flex: 1, minWidth: 0 }}>
                {title ? <Text style={{ fontSize: 17, lineHeight: 26, fontWeight: '700', color: c.foreground }}>{title}</Text> : null}
                {subtitle ? <Text style={{ fontSize: 12.5, lineHeight: 19, color: c.mutedForeground }}>{subtitle}</Text> : null}
              </View>
              {headerRight}
              {hideClose ? null : (
                <Pressable
                  onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="बंद करें"
                  style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: c.muted }}
                >
                  <X size={18} color={c.mutedForeground} />
                </Pressable>
              )}
            </View>
          ) : null}

          {scroll ? (
            <ScrollView
              ref={scrollRef}
              style={height != null ? { flex: 1 } : { flexShrink: 1 }}
              contentContainerStyle={pad}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <View ref={innerRef} collapsable={false}>{children}</View>
            </ScrollView>
          ) : (
            <View style={[height != null ? { flex: 1 } : { flexShrink: 1 }, pad]}>{children}</View>
          )}

          {footer ? (
            <View style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: 4, borderTopWidth: 1, borderTopColor: c.border }}>{footer}</View>
          ) : null}
        </View>
      </View>
    </Modal>
  );
});
