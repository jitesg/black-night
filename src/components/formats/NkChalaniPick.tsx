/**
 * "🛡️ निरोधात्मक से आज की चालानी" (owner, sample approved) — field_type "nk_chalani" in the वापसी GD "दाखिला चालानी 126/135" card.
 * Red dashed strip with today's count → AppSheet with day chips (आज / कल / dd/mm) and the 126/135 कार्यवाहियाँ (tick several) →
 * "✓ n चालानी GD में भरें" → their "चालानी का GD प्रारूप" sentences as ONE paragraph + one closing line with the officer's
 * "कितनी किता" are written INTO the target box ("विवरण", key option target / countKey) — shown there, editable, printed as is
 * (owner). This key's own value = JSON {ids, villages, text, before}; "हटाएँ" puts the box's old text back.
 * Picked → green strip "✓ निरोधात्मक से n चालानी भरी — ग्राम … · बदलें · हटाएँ". No कार्यवाही in the last 7 days → no strip.
 * THEME colours (light + dark); NK red accent like the निरोधात्मक module.
 */
import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { ChevronRight, ShieldCheck } from 'lucide-react-native';
import { useColorScheme } from 'nativewind';
import { THEME } from '@/lib/theme';
import { AppSheet } from '@/components/common/AppSheet';
import { nkParagraph, nkPickOptions, parseNkPick } from '@/lib/nkGdFetch';
import { isoToDmy as dmy } from '@/lib/dateDisplay';
import type { NkGdRow } from '@/lib/db/nirodhatmakRepo';

const NK = { light: { fg: '#DC2626', bg: '#FEF2F2' }, dark: { fg: '#F87171', bg: '#3A1F22' } };

const isoOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function dayWord(iso: string): string {
  const today = new Date();
  const y = new Date(); y.setDate(today.getDate() - 1);
  if (iso === isoOf(today)) return 'आज';
  if (iso === isoOf(y)) return 'कल';
  return dmy(iso);
}

export const NkChalaniPick = memo(function NkChalaniPick({ keyName, value, onChange, options, allValues }: {
  keyName: string;
  value: string;
  onChange: (keyName: string, value: string) => void;
  /** key dropdown_options: {"target": "<विवरण box>", "countKey": "<कितनी किता box>"} */
  options?: string | null;
  allValues?: Record<string, string>;
}) {
  const { colorScheme } = useColorScheme();
  const dark = colorScheme === 'dark';
  const C = dark ? THEME.dark : THEME.light;
  const K = dark ? NK.dark : NK.light;
  const [rows, setRows] = useState<NkGdRow[]>([]);
  const [open, setOpen] = useState(false);
  const [day, setDay] = useState('');
  const [tick, setTick] = useState<Set<string>>(new Set());
  const picked = useMemo(() => parseNkPick(value), [value]);
  const opt = useMemo(() => nkPickOptions(options), [options]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { getNkChalaniForGd } = await import('@/lib/db/nirodhatmakRepo');
        const r = await getNkChalaniForGd(7);
        if (alive) setRows(r.filter((x) => x.body));
      } catch { if (alive) setRows([]); }
    })();
    return () => { alive = false; };
  }, []);

  const days = useMemo(() => [...new Set(rows.map((r) => r.proceeding_date))], [rows]);
  const todayCount = rows.filter((r) => r.proceeding_date === isoOf(new Date())).length;
  const shown = rows.filter((r) => r.proceeding_date === day);

  const openSheet = useCallback(() => {
    const today = isoOf(new Date());
    setDay(days.includes(today) ? today : days[0] ?? today);
    setTick(new Set(picked.ids));
    setOpen(true);
  }, [days, picked.ids]);

  const toggle = useCallback((id: string) => {
    setTick((prev) => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  }, []);

  const apply = useCallback(() => {
    // keep the order of the list (newest day first, then as saved)
    const list = rows.filter((r) => tick.has(r.id));
    // the box's text before the first pick — "हटाएँ" puts it back
    const before = picked.text ? (picked.before ?? '') : (opt.target ? allValues?.[opt.target] ?? '' : '');
    if (!list.length) {
      if (opt.target) onChange(opt.target, before);
      onChange(keyName, '');
    } else {
      const text = nkParagraph(list.map((r) => r.body), opt.countKey ? allValues?.[opt.countKey] : '');
      if (opt.target) onChange(opt.target, text);
      onChange(keyName, JSON.stringify({ ids: list.map((r) => r.id), villages: list.map((r) => r.village_name).filter(Boolean), text, before }));
    }
    setOpen(false);
  }, [rows, tick, keyName, onChange, opt, allValues, picked]);

  const remove = useCallback(() => {
    if (opt.target) onChange(opt.target, picked.before ?? '');
    onChange(keyName, '');
  }, [opt.target, picked.before, keyName, onChange]);

  if (!rows.length && !picked.text) return null;

  return (
    <View style={{ gap: 6 }}>
      {picked.text ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: C.primary, backgroundColor: dark ? '#4ADE8014' : '#16A34A12', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9 }}>
          <Text style={{ flex: 1, fontSize: 13.5, fontWeight: '600', color: C.primary }}>
            {`✓ निरोधात्मक से ${picked.ids.length || 1} चालानी भरी${picked.villages.length ? ` — ${picked.villages.map((v) => `ग्राम ${v}`).join(', ')}` : ''}`}
          </Text>
          {rows.length ? (
            <Pressable onPress={openSheet} hitSlop={6} accessibilityRole="button" accessibilityLabel="निरोधात्मक चालानी बदलें">
              <Text style={{ fontSize: 13, fontWeight: '700', color: C.mutedForeground }}>बदलें</Text>
            </Pressable>
          ) : null}
          <Pressable onPress={remove} hitSlop={6} accessibilityRole="button" accessibilityLabel="निरोधात्मक चालानी हटाएँ">
            <Text style={{ fontSize: 13, fontWeight: '700', color: C.mutedForeground }}>हटाएँ</Text>
          </Pressable>
        </View>
      ) : (
        <Pressable
          onPress={openSheet}
          accessibilityRole="button"
          accessibilityLabel="निरोधात्मक से चालानी चुनें"
          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1.5, borderStyle: 'dashed', borderColor: K.fg, backgroundColor: K.bg, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 }}
        >
          <ShieldCheck size={18} color={K.fg} strokeWidth={2.2} />
          <Text numberOfLines={1} style={{ flex: 1, fontSize: 14, fontWeight: '700', color: K.fg }}>
            {todayCount ? `निरोधात्मक से आज की चालानी (${todayCount})` : `निरोधात्मक से चालानी (पिछले 7 दिन: ${rows.length})`}
          </Text>
          <Text style={{ fontSize: 13, fontWeight: '700', color: K.fg }}>चुनें</Text>
          <ChevronRight size={16} color={K.fg} />
        </Pressable>
      )}

      <AppSheet
        visible={open}
        onClose={() => setOpen(false)}
        title="निरोधात्मक से चालानी चुनें"
        subtitle="126/135 BNSS · चुनी हुई एक पैरा में आएँगी"
        height={0.85}
        scroll={false}
        contentStyle={{ paddingHorizontal: 0, paddingTop: 10, paddingBottom: 0 }}
        footer={
          <Pressable
            onPress={apply}
            disabled={!tick.size && !picked.text}
            style={{ backgroundColor: C.primary, borderRadius: 12, paddingVertical: 12, alignItems: 'center', opacity: !tick.size && !picked.text ? 0.45 : 1 }}
          >
            <Text style={{ fontSize: 14.5, fontWeight: '700', color: C.primaryForeground }}>
              {tick.size ? `✓ ${tick.size} चालानी GD में भरें` : picked.text ? 'कोई नहीं — हटाएँ' : 'कोई चुनें'}
            </Text>
          </Pressable>
        }
      >
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingHorizontal: 16, paddingBottom: 6 }}>
          {days.map((d) => {
            const on = d === day;
            const n = rows.filter((r) => r.proceeding_date === d).length;
            return (
              <Pressable key={d} onPress={() => setDay(d)}
                style={{ borderWidth: 1, borderColor: on ? C.primary : C.border, backgroundColor: on ? C.primary : C.card, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 }}>
                <Text style={{ fontSize: 12.5, fontWeight: on ? '700' : '500', color: on ? C.primaryForeground : C.foreground }}>{`${dayWord(d)} (${n})`}</Text>
              </Pressable>
            );
          })}
        </View>
        <FlatList
          data={shown}
          keyExtractor={(r) => r.id}
          ListEmptyComponent={<Text style={{ textAlign: 'center', padding: 24, color: C.mutedForeground }}>इस दिन की कोई 126/135 कार्यवाही नहीं</Text>}
          renderItem={({ item }) => {
            const on = tick.has(item.id);
            return (
              <Pressable
                onPress={() => toggle(item.id)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                style={{ flexDirection: 'row', gap: 10, marginHorizontal: 16, marginBottom: 8, padding: 12, borderRadius: 14, borderWidth: 1,
                  borderColor: on ? C.primary : C.border, backgroundColor: on ? (dark ? '#4ADE8014' : '#16A34A12') : C.card }}
              >
                <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: on ? C.primary : C.border, backgroundColor: on ? C.primary : 'transparent', alignItems: 'center', justifyContent: 'center', marginTop: 2 }}>
                  {on ? <Text style={{ fontSize: 13, fontWeight: '800', color: C.primaryForeground }}>✓</Text> : null}
                </View>
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: '800', color: dark ? '#4ADE80' : '#16A34A' }}>{item.village_name ? `ग्राम ${item.village_name}` : '—'}</Text>
                  <Text numberOfLines={1} style={{ fontSize: 12.5, fontWeight: '600', color: dark ? '#FBBF24' : '#D97706' }}>{item.title}</Text>
                  <Text numberOfLines={2} style={{ fontSize: 12, color: C.mutedForeground }}>{item.body}</Text>
                </View>
              </Pressable>
            );
          }}
          style={{ flex: 1 }}
        />
      </AppSheet>
    </View>
  );
});
