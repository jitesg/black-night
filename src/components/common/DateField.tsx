/**
 * DateField — the one date box of the app (owner, audit step 4; same look as the format date box FormatKeyDateInput).
 *
 * Tap → the shared DatePickerModal. The value is always "YYYY-MM-DD" (as every screen stored before); the box shows it
 * dd/mm/yyyy, "तारीख चुनें" when empty, ✕ to clear when `clearable`, a red line under it for `error`, a muted line for
 * `helperText`. `label` is optional: screens whose other fields have their own label style keep that label outside and use
 * only the box (so a date label matches the time label next to it).
 */
import { memo, useState } from 'react';
import { Pressable, Text, View, type TextStyle, type ViewStyle } from 'react-native';
import { Calendar, ChevronDown, X } from 'lucide-react-native';
import { useColorScheme } from 'nativewind';
import { THEME } from '@/lib/theme';
import { T } from '@/lib/typography';
import { formatDateValue } from '@/lib/formatDerived';
import { DatePickerModal } from '@/components/common/DatePickerModal';

export interface DateFieldProps {
  /** "YYYY-MM-DD" or '' */
  value: string;
  onChange: (v: string) => void;
  /** label above the box (leave out when the screen draws its own label) */
  label?: string;
  /** red * after the label (a label ending in "*" counts too) */
  required?: boolean;
  /** ✕ inside the filled box clears it (optional dates) */
  clearable?: boolean;
  error?: string;
  helperText?: string;
  /** title of the calendar sheet (default: the label) */
  pickerTitle?: string;
  /** date the calendar opens on while the box is empty ("YYYY-MM-DD"; default: the calendar's own today) */
  pickerDefault?: string;
  /** calendar accent (module colour) */
  accentColor?: string;
  placeholder?: string;
  style?: ViewStyle;
}

export const DateField = memo(function DateField({
  value, onChange, label, required, clearable, error, helperText, pickerTitle, pickerDefault, accentColor, placeholder, style,
}: DateFieldProps) {
  const { colorScheme } = useColorScheme();
  const c = THEME[colorScheme === 'dark' ? 'dark' : 'light'];
  const [open, setOpen] = useState(false);
  const cleanLabel = (label ?? '').replace(/\s*\*+\s*$/, '');
  const star = !!label && (required || /\*\s*$/.test(label));
  const shown = value ? formatDateValue(value, 'dd/mm/yyyy') : '';

  return (
    <View style={[{ gap: T.space.xs }, style]}>
      {label ? (
        <Text style={{ ...T.caption1, color: error ? c.destructive : c.mutedForeground, fontWeight: T.weight.medium } as TextStyle}>
          {cleanLabel}
          {star ? <Text style={{ color: c.destructive }}> *</Text> : null}
        </Text>
      ) : null}

      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${cleanLabel || pickerTitle || 'तारीख'}: ${shown || 'तारीख चुनें'}`}
        style={{
          flexDirection: 'row', alignItems: 'center', gap: T.space.xs,
          borderWidth: 1, borderColor: error ? c.destructive : c.border, borderRadius: 12,
          paddingHorizontal: T.space.md, paddingVertical: 11, minHeight: T.minTouchTarget, backgroundColor: c.card,
        }}
      >
        <Calendar size={16} color={shown ? c.foreground : c.mutedForeground} style={{ marginRight: 2 }} />
        <Text numberOfLines={1} style={{ flex: 1, ...T.subhead, color: shown ? c.foreground : c.mutedForeground } as TextStyle}>
          {shown || placeholder || 'तारीख चुनें'}
        </Text>
        {clearable && value ? (
          <Pressable onPress={() => onChange('')} hitSlop={10} accessibilityLabel="तारीख हटाएँ">
            <X size={16} color={c.mutedForeground} />
          </Pressable>
        ) : (
          <ChevronDown size={15} color={c.mutedForeground} />
        )}
      </Pressable>

      {error ? <Text style={{ ...T.caption1, color: c.destructive } as TextStyle}>{error}</Text> : null}
      {helperText && !error ? <Text style={{ ...T.caption1, color: c.mutedForeground } as TextStyle}>{helperText}</Text> : null}

      <DatePickerModal
        visible={open}
        value={value || pickerDefault || ''}
        label={pickerTitle ?? cleanLabel}
        {...(accentColor ? { accentColor } : {})}
        onConfirm={(v) => { onChange(v); setOpen(false); }}
        onClose={() => setOpen(false)}
      />
    </View>
  );
});
