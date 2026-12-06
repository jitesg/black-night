/**
 * M3 चरण 4 ख — shared pieces of every "जोड़ें / संपादित" form (owner, sample approved: प्रार्थना पत्र, मुकदमा, न्यायालय, GD, निरोधात्मक).
 *  • `FormSection` — a numbered card (same look as the प्रारूप भरें screen's FillSection): number circle in the module colour,
 *                    title 16 / 700, then the fields with 16 dp gaps.
 *  • `FormLabel`   — field name 13 / 600 in the foreground colour (was a small grey label).
 *  • `FormSaveBar` — full-width green "✓ सहेजें" (48 dp) fixed under the ScrollView; hidden while the keyboard is up.
 * THEME + designTokens colours, light + dark. Plain style objects (no Pressable style functions).
 */
import React, { useEffect, useState } from 'react';
import { Keyboard, Pressable, Text, View } from 'react-native';
import { useColorScheme } from 'nativewind';
import { THEME } from '@/lib/theme';
import { ROLES } from '@/lib/designTokens';

function useScheme(): 'light' | 'dark' {
  const { colorScheme } = useColorScheme();
  return colorScheme === 'dark' ? 'dark' : 'light';
}

/** true while the on-screen keyboard is open (the save bar steps aside). */
export function useKeyboardUp(): boolean {
  const [up, setUp] = useState(false);
  useEffect(() => {
    const s = Keyboard.addListener('keyboardDidShow', () => setUp(true));
    const h = Keyboard.addListener('keyboardDidHide', () => setUp(false));
    return () => { s.remove(); h.remove(); };
  }, []);
  return up;
}

export function FormSection({ no, title, accent, right, children }: {
  no: number; title: string; accent: string; right?: React.ReactNode; children?: React.ReactNode;
}) {
  const scheme = useScheme();
  const P = THEME[scheme];
  const R = ROLES[scheme];
  return (
    <View style={{ backgroundColor: P.card, borderRadius: 16, borderWidth: 1, borderColor: R.outlineVariant, padding: 16, marginTop: 14, borderCurve: 'continuous' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 }}>
        <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: accent, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontSize: 13, fontWeight: '700', color: '#FFFFFF' }}>{no}</Text>
        </View>
        <Text numberOfLines={1} textBreakStrategy="simple" accessibilityRole="header" style={{ flex: 1, fontSize: 16, fontWeight: '700', color: P.foreground }}>{title}</Text>
        {right}
      </View>
      {children}
    </View>
  );
}

export function FormLabel({ label, required }: { label: string; required?: boolean }) {
  const scheme = useScheme();
  const P = THEME[scheme];
  if (!label) return null;
  return (
    <Text style={{ fontSize: 13, fontWeight: '600', color: P.foreground, marginBottom: 6 }}>
      {label}{required ? <Text style={{ color: P.destructive }}> *</Text> : null}
    </Text>
  );
}

export function FormSaveBar({ label, onPress, disabled, color }: {
  label: string; onPress: () => void; disabled?: boolean; color?: string;
}) {
  const scheme = useScheme();
  const P = THEME[scheme];
  const kbUp = useKeyboardUp();
  if (kbUp) return null;
  return (
    <View style={{ paddingHorizontal: 16, paddingVertical: 12, backgroundColor: P.card, borderTopWidth: 1, borderTopColor: P.border }}>
      <Pressable
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={{ height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: color ?? P.primary, opacity: disabled ? 0.6 : 1 }}
      >
        <Text textBreakStrategy="simple" numberOfLines={1} style={{ fontSize: 15, fontWeight: '700', color: P.primaryForeground }}>{label}</Text>
      </Pressable>
    </View>
  );
}
