/**
 * M3 चरण 4 क — shared pieces of every detail (विवरण) screen (owner, sample approved: प्रार्थना पत्र, न्यायालय, GD, मुकदमा विवरण).
 *  • `DetailHero`   — the main card: small kicker (module colour) + status chip, big name (20), day line, 2 equal fact boxes
 *                     (value on ONE line) and one plain line under them ("👮 जांचकर्ता: …").
 *  • `DetailSection` — heading 16 / 600 + "· n" (was the tiny uppercase SectionHeader).
 *  • `InfoList`     — label 13 muted / value 14 rows on one surface with thin dividers; EMPTY rows are not shown.
 *  • `PersonList`   — one row per person: role tag, "नाम पुत्र पिता" (16), 📞 mobile, 📍 full address.
 *  • `DetailBar` + `BarButton` — the main action fixed at the bottom (48 dp), outside the ScrollView.
 * THEME + designTokens colours, light + dark. Plain style objects (no Pressable style functions).
 */
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useColorScheme } from 'nativewind';
import { THEME } from '@/lib/theme';
import { ROLES } from '@/lib/designTokens';

export type ChipKind = 'warn' | 'error' | 'done' | 'plain';

function useScheme(): 'light' | 'dark' {
  const { colorScheme } = useColorScheme();
  return colorScheme === 'dark' ? 'dark' : 'light';
}

/** Chip colours from the M3 roles (same as the list cards). */
export function chipColors(kind: ChipKind, scheme: 'light' | 'dark'): { bg: string; fg: string } {
  const R = ROLES[scheme];
  if (kind === 'error') return { bg: R.errorContainer, fg: R.onErrorContainer };
  if (kind === 'warn') return { bg: R.warningContainer, fg: R.onWarningContainer };
  if (kind === 'done') return { bg: R.primaryContainer, fg: R.onPrimaryContainer };
  return { bg: R.surfaceContainer, fg: THEME[scheme].mutedForeground };
}

export function StatusChip({ text, kind }: { text: string; kind: ChipKind }) {
  const scheme = useScheme();
  const c = chipColors(kind, scheme);
  return (
    <View style={{ borderRadius: 8, paddingHorizontal: 10, paddingVertical: 2, backgroundColor: c.bg }}>
      <Text textBreakStrategy="simple" numberOfLines={1} style={{ fontSize: 12, fontWeight: '600', color: c.fg }}>{text}</Text>
    </View>
  );
}

export function DetailHero({ kicker, accent, chip, title, day, facts, line, children }: {
  kicker: string;
  accent: string;
  chip?: { text: string; kind: ChipKind } | null;
  title: string;
  /** "आज अंतिम दिन" / "3 दिन ऊपर" — coloured like the chip */
  day?: { text: string; kind: ChipKind } | null;
  /** up to 2 equal boxes (a missing value hides its box) */
  facts?: { label: string; value?: string | null }[];
  /** one plain line under the boxes, e.g. { icon: '👮', label: 'जांचकर्ता', value } */
  line?: { icon: string; label: string; value?: string | null } | null;
  children?: React.ReactNode;
}) {
  const scheme = useScheme();
  const P = THEME[scheme];
  const R = ROLES[scheme];
  const shown = (facts ?? []).filter((f) => (f.value ?? '').trim());
  const dayColor = day ? (day.kind === 'error' ? R.onErrorContainer : day.kind === 'warn' ? R.warningText : day.kind === 'done' ? R.successText : P.mutedForeground) : P.mutedForeground;
  return (
    <View style={{ backgroundColor: P.card, borderWidth: 1, borderColor: P.border, borderRadius: 16, padding: 16, marginTop: 16, borderCurve: 'continuous' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text numberOfLines={1} style={{ flex: 1, fontSize: 12, fontWeight: '600', color: accent }}>{kicker}</Text>
        {chip ? <StatusChip text={chip.text} kind={chip.kind} /> : null}
      </View>
      <Text style={{ fontSize: 20, fontWeight: '600', lineHeight: 30, color: P.cardForeground }}>{title}</Text>
      {day ? <Text style={{ fontSize: 14, fontWeight: '600', color: dayColor, marginTop: 2 }}>{day.text}</Text> : null}
      {shown.length ? (
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
          {shown.map((f) => (
            <View key={f.label} style={{ flex: 1, minWidth: 0, backgroundColor: R.surfaceContainer, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 }}>
              <Text numberOfLines={1} style={{ fontSize: 12, color: P.mutedForeground }}>{f.label}</Text>
              <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: '600', color: P.cardForeground }}>{f.value}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {line && (line.value ?? '').trim() ? (
        <Text style={{ fontSize: 14, color: P.mutedForeground, marginTop: 10 }}>
          {line.icon} {line.label}: <Text style={{ fontWeight: '600', color: P.cardForeground }}>{line.value}</Text>
        </Text>
      ) : null}
      {children}
    </View>
  );
}

export function DetailSection({ title, count, right, children }: { title: string; count?: number; right?: React.ReactNode; children?: React.ReactNode }) {
  const scheme = useScheme();
  const P = THEME[scheme];
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 20, marginBottom: 8 }}>
        <Text accessibilityRole="header" style={{ fontSize: 16, fontWeight: '600', color: P.foreground }}>{title}</Text>
        {count != null ? <Text style={{ fontSize: 13, color: P.mutedForeground }}>· {count}</Text> : null}
        <View style={{ flex: 1 }} />
        {right}
      </View>
      {children}
    </View>
  );
}

/** One surface (card) — rows inside get a thin divider via `Divided`. */
export function DetailCard({ children, padded }: { children: React.ReactNode; padded?: boolean }) {
  const scheme = useScheme();
  const P = THEME[scheme];
  return (
    <View style={{ backgroundColor: P.card, borderWidth: 1, borderColor: P.border, borderRadius: 16, overflow: 'hidden', borderCurve: 'continuous', ...(padded ? { padding: 16 } : {}) }}>
      {children}
    </View>
  );
}

export function InfoList({ rows }: { rows: { label: string; value?: string | null }[] }) {
  const scheme = useScheme();
  const P = THEME[scheme];
  const R = ROLES[scheme];
  const shown = rows.filter((r) => (r.value ?? '').toString().trim());
  if (!shown.length) return null;
  return (
    <DetailCard>
      {shown.map((r, i) => (
        <View key={`${r.label}-${i}`} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12, minHeight: 48, paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: R.outlineVariant }}>
          <Text style={{ width: 108, fontSize: 13, color: P.mutedForeground, paddingTop: 1 }}>{r.label}</Text>
          <Text style={{ flex: 1, fontSize: 14, color: P.cardForeground }}>{r.value}</Text>
        </View>
      ))}
    </DetailCard>
  );
}

export type DetailPerson = { key: string; tag?: string; name: string; phone?: string | null; address?: string | null; extra?: string | null };

export function PersonList({ people, accent }: { people: DetailPerson[]; accent: string }) {
  const scheme = useScheme();
  const P = THEME[scheme];
  const R = ROLES[scheme];
  if (!people.length) return null;
  return (
    <DetailCard>
      {people.map((p, i) => (
        <View key={p.key} style={{ paddingHorizontal: 16, paddingVertical: 14, borderTopWidth: i ? 1 : 0, borderTopColor: R.outlineVariant }}>
          {p.tag ? <Text style={{ fontSize: 12, fontWeight: '600', color: accent }}>{p.tag}</Text> : null}
          <Text style={{ fontSize: 16, fontWeight: '600', lineHeight: 24, color: P.cardForeground }}>{p.name || '—'}</Text>
          {(p.phone ?? '').trim() ? <Text style={{ fontSize: 13, color: P.mutedForeground }}>📞 {p.phone}</Text> : null}
          {(p.address ?? '').trim() ? <Text style={{ fontSize: 13, color: P.mutedForeground }}>📍 {p.address}</Text> : null}
          {(p.extra ?? '').trim() ? <Text style={{ fontSize: 13, color: P.mutedForeground }}>{p.extra}</Text> : null}
        </View>
      ))}
    </DetailCard>
  );
}

/** The action strip fixed at the bottom of a detail screen (place it after the ScrollView). */
export function DetailBar({ children }: { children: React.ReactNode }) {
  const scheme = useScheme();
  const P = THEME[scheme];
  return (
    <View style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: P.card, borderTopWidth: 1, borderTopColor: P.border }}>
      {children}
    </View>
  );
}

export function BarButton({ label, icon, onPress, color, outline, disabled }: {
  label: string; icon?: React.ReactNode; onPress: () => void; color?: string; outline?: boolean; disabled?: boolean;
}) {
  const scheme = useScheme();
  const P = THEME[scheme];
  const bg = color ?? P.primary;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{
        flex: 1, height: 48, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
        opacity: disabled ? 0.5 : 1,
        ...(outline ? { borderWidth: 1, borderColor: P.border, backgroundColor: P.card } : { backgroundColor: bg }),
      }}
    >
      {icon}
      <Text textBreakStrategy="simple" numberOfLines={1} style={{ fontSize: 14, fontWeight: '600', color: outline ? P.foreground : '#FFFFFF' }}>{label}</Text>
    </Pressable>
  );
}
