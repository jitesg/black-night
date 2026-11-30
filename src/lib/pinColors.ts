/**
 * Colours of the App Lock PIN screens (pin-entry, pin-setup) — audit step 8क (owner).
 * Light = exactly the old hard-coded colours. Dark = THEME tokens: before this the title and the keys were drawn with
 * '#111827' / '#F9FAFB' on the dark background, so "पिन दर्ज करें" was nearly invisible and the keys were glaring white circles.
 */
import { useColorScheme } from 'nativewind';
import { THEME } from '@/lib/theme';

export interface PinColors {
  dark: boolean;
  title: string;      // heading + key digits
  icon: string;       // ⌫ and ← icons
  key: string;        // key circle
  back: string;       // ← button tile
  dotEmpty: string;   // empty PIN dot border
  barOff: string;     // step bar (not reached)
  navy: string;       // lock icon / reached step bar / confirm-step dots
  blue: string;       // filled dots, fingerprint link, spinner
  red: string;        // errors
}

const LIGHT: Omit<PinColors, 'dark'> = {
  title: '#111827', icon: '#374151', key: '#F9FAFB', back: '#F3F4F6', dotEmpty: '#D1D5DB', barOff: '#E5E7EB',
  navy: '#1E3A5F', blue: '#2563EB', red: '#DC2626',
};

const DARK: Omit<PinColors, 'dark'> = {
  title: THEME.dark.foreground, icon: THEME.dark.mutedForeground, key: THEME.dark.card, back: THEME.dark.card,
  dotEmpty: THEME.dark.border, barOff: THEME.dark.border,
  navy: '#93C5FD', blue: '#60A5FA', red: THEME.dark.destructive,
};

export function usePinColors(): PinColors {
  const { colorScheme } = useColorScheme();
  const dark = colorScheme === 'dark';
  return { dark, ...(dark ? DARK : LIGHT) };
}
