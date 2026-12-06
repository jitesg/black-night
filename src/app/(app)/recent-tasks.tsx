/**
 * मेरी रिपोर्टें (was "हाल के कार्य"; owner renamed it) — every report made from a predefined format (owner's idea, kept forever).
 * M3 look (owner, design 3A): primary tabs आज / इस हफ़्ते / सभी with counts under the header, 44 dp search box, day groups
 * (14 / 600 heading + "· n"), each group ONE list surface of rows: kicker in the module colour (module · time · संपादित),
 * format title 15 / 600, पहचान line 13; ⋮ → खोलें / Word / हटाएँ (appAlert menu). Drafts: kicker "अधूरा" + tonal "✎ आगे भरें".
 * Rules: src/lib/reportRecordCore.ts, data: src/lib/db/reportRecordRepo.ts.
 */
import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useColorScheme } from 'nativewind';
import { FileText, MoreVertical, Pencil, Search } from 'lucide-react-native';
import { AppHeader } from '@/components/ui/ds/AppHeader';
import { THEME } from '@/lib/theme';
import { MODULE_COLORS, ROLES } from '@/lib/designTokens';
import { deleteReportRecord, listReportRecords } from '@/lib/db/reportRecordRepo';
import { groupByDay, isDraftRecord, matchesRecord, moduleLabel, rangeStart, timeLabel, type RecordRange, type ReportRecord } from '@/lib/reportRecordCore';
import { openReportRecord } from '@/lib/reportRecordOpen';
import { appAlert } from '@/lib/appAlert';

type Scheme = 'light' | 'dark';
/** Kicker colour per module (one colour per module — MODULE_COLORS). */
const MODULE_KEY: Record<string, keyof typeof MODULE_COLORS> = {
  'न्यायालय': 'court', 'GD': 'gd', 'निरोधात्मक': 'nk', 'प्रार्थना पत्र': 'pp', 'केस डायरी': 'fir',
};

const RANGES: { key: RecordRange; label: string }[] = [
  { key: 'today', label: 'आज' },
  { key: 'week', label: 'इस हफ़्ते' },
  { key: 'all', label: 'सभी' },
];

export default function RecentTasksScreen() {
  const { colorScheme } = useColorScheme();
  const dark = colorScheme === 'dark';
  const scheme: Scheme = dark ? 'dark' : 'light';
  const c = THEME[scheme];
  const r0 = ROLES[scheme];
  const [range, setRange] = useState<RecordRange>('today');
  const [query, setQuery] = useState('');
  const [focus, setFocus] = useState(false);
  // All records once (the tab counts need every range); each tab filters by its start time.
  const [rows, setRows] = useState<ReportRecord[] | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try { setRows(await listReportRecords('all')); } catch { setRows([]); }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const matched = useMemo(() => (rows ?? []).filter((r) => matchesRecord(r, query)), [rows, query]);
  const counts = useMemo(() => {
    const out: Record<RecordRange, number> = { today: 0, week: 0, all: matched.length };
    const tStart = rangeStart('today');
    const wStart = rangeStart('week');
    for (const r of matched) {
      if (r.created_at >= tStart) out.today += 1;
      if (r.created_at >= wStart) out.week += 1;
    }
    return out;
  }, [matched]);
  const shown = useMemo(() => {
    const start = rangeStart(range);
    return matched.filter((r) => r.created_at >= start);
  }, [matched, range]);
  const groups = useMemo(() => groupByDay(shown), [shown]);

  const exportWord = async (r: ReportRecord) => {
    setBusyId(r.id);
    try {
      const { exportReportToDocx } = await import('@/lib/reportDocxExport');
      await exportReportToDocx(r.edited_html || r.marked_text, r.format_title);
    } catch (e) {
      appAlert('Word फ़ाइल नहीं बनी', e instanceof Error ? e.message : String(e));
    } finally {
      setBusyId(null);
    }
  };

  // A half-filled form from the Formats list → continue filling it.
  const continueDraft = (r: ReportRecord) => {
    if (!r.format_id) return;
    router.push(`/(app)/formats/fill?formatId=${encodeURIComponent(r.format_id)}&draftId=${encodeURIComponent(r.id)}` as never);
  };
  const open = (r: ReportRecord) => (isDraftRecord(r) ? continueDraft(r) : openReportRecord(r));

  const remove = (r: ReportRecord) => {
    appAlert(isDraftRecord(r) ? 'अधूरा ड्राफ़्ट हटाएँ?' : 'रिपोर्ट हटाएँ?', `"${r.format_title}" मेरी रिपोर्टें से हट जाएगी।`, [
      { text: 'रद्द करें', style: 'cancel' },
      { text: 'हटाएँ', style: 'destructive', onPress: async () => { await deleteReportRecord(r.id); void load(); } },
    ]);
  };

  // ⋮ menu — same actions as the old button row (खोलें / Word / हटाएँ; draft: आगे भरें / हटाएँ).
  const menu = (r: ReportRecord) => {
    const draft = isDraftRecord(r);
    appAlert(r.format_title, undefined, [
      ...(draft
        ? [{ text: '✎ आगे भरें', onPress: () => continueDraft(r) }]
        : [{ text: '👁 खोलें', onPress: () => openReportRecord(r) }, { text: '📄 Word', onPress: () => { void exportWord(r); } }]),
      { text: '🗑 हटाएँ', style: 'destructive' as const, onPress: () => remove(r) },
      { text: 'रद्द करें', style: 'cancel' as const },
    ]);
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <AppHeader title="मेरी रिपोर्टें" subtitle={rows ? `${rows.length} रिपोर्ट · हमेशा सुरक्षित` : undefined} showBack />

      {/* M3 primary tabs */}
      <View style={{ flexDirection: 'row', backgroundColor: c.card, borderBottomWidth: 1, borderBottomColor: r0.outlineVariant }}>
        {RANGES.map((x) => {
          const on = range === x.key;
          return (
            <Pressable
              key={x.key}
              onPress={() => setRange(x.key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              style={{ flex: 1, height: 48, alignItems: 'center', justifyContent: 'center' }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text numberOfLines={1} textBreakStrategy="simple" style={{ fontSize: 14, fontWeight: '600', color: on ? c.primary : c.mutedForeground }}>{x.label}</Text>
                <View style={{ minWidth: 20, paddingHorizontal: 6, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? r0.primaryContainer : c.secondary }}>
                  <Text style={{ fontSize: 11, fontWeight: '700', color: on ? r0.onPrimaryContainer : c.foreground }}>{counts[x.key]}</Text>
                </View>
              </View>
              {on ? <View style={{ position: 'absolute', bottom: 0, left: 16, right: 16, height: 3, borderTopLeftRadius: 3, borderTopRightRadius: 3, backgroundColor: c.primary }} /> : null}
            </Pressable>
          );
        })}
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, borderWidth: focus ? 2 : 1, borderColor: focus ? c.primary : r0.outlineVariant, borderRadius: 12, paddingHorizontal: focus ? 11 : 12, backgroundColor: c.card }}>
          <Search size={16} color={c.mutedForeground} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            onFocus={() => setFocus(true)}
            onBlur={() => setFocus(false)}
            placeholder="खोजें — नाम, मु0अ0सं0, प्रारूप…"
            placeholderTextColor={c.mutedForeground}
            style={{ flex: 1, paddingVertical: 0, fontSize: 15, color: c.foreground }}
          />
        </View>

        {rows === null ? <ActivityIndicator color={c.primary} style={{ marginTop: 30 }} /> : null}
        {rows !== null && !shown.length ? (
          <View style={{ alignItems: 'center', paddingVertical: 40, gap: 8 }}>
            <FileText size={32} color={c.mutedForeground} />
            <Text style={{ fontSize: 14, lineHeight: 22, color: c.mutedForeground, textAlign: 'center' }}>
              {query ? 'कोई रिपोर्ट नहीं मिली' : range === 'today' ? 'आज अभी कोई रिपोर्ट नहीं बनी' : 'अभी कोई रिपोर्ट नहीं'}
            </Text>
            <Text style={{ fontSize: 13, lineHeight: 19, color: c.mutedForeground, textAlign: 'center' }}>प्रारूप भरकर जो भी रिपोर्ट बनेगी, यहाँ अपने-आप सहेजी जाएगी।</Text>
          </View>
        ) : null}

        {groups.map((g) => (
          <View key={g.title}>
            <Text accessibilityRole="header" style={{ fontSize: 14, fontWeight: '600', color: c.primary, marginTop: 16, marginBottom: 8, marginLeft: 4 }}>
              {g.title} · {g.items.length}
            </Text>
            <View style={{ backgroundColor: c.card, borderWidth: 1, borderColor: r0.outlineVariant, borderRadius: 16, overflow: 'hidden' }}>
              {g.items.map((r, i) => {
                const draft = isDraftRecord(r);
                const label = draft ? 'अधूरा' : moduleLabel(r.module);
                const mk = MODULE_KEY[label];
                const kickerColor = draft ? r0.warningText : mk ? MODULE_COLORS[mk][scheme] : c.mutedForeground;
                const kicker = draft ? `अधूरा · ${timeLabel(r.created_at)}` : `${label} · ${timeLabel(r.created_at)}${r.edited_html ? ' · संपादित' : ''}`;
                const last = i === g.items.length - 1;
                return (
                  <Pressable
                    key={r.id}
                    onPress={() => open(r)}
                    onLongPress={() => menu(r)}
                    accessibilityRole="button"
                    accessibilityLabel={`${r.format_title}. ${kicker}`}
                    style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingLeft: 14, paddingRight: 4, paddingVertical: 12, minHeight: 64, borderBottomWidth: last ? 0 : 1, borderBottomColor: r0.outlineVariant }}
                  >
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text numberOfLines={1} style={{ fontSize: 12.5, fontWeight: '600', color: kickerColor }}>{kicker}</Text>
                      <Text style={{ fontSize: 15, lineHeight: 22, fontWeight: '600', color: c.foreground }}>{r.format_title}</Text>
                      {draft ? (
                        <Text style={{ fontSize: 13, color: c.mutedForeground }}>रिपोर्ट अभी नहीं बनी</Text>
                      ) : r.summary ? (
                        <Text numberOfLines={2} style={{ fontSize: 13, lineHeight: 19, color: c.mutedForeground }}>{r.summary}</Text>
                      ) : null}
                      {draft ? (
                        <Pressable
                          onPress={() => continueDraft(r)}
                          accessibilityRole="button"
                          hitSlop={6}
                          style={{ alignSelf: 'flex-start', marginTop: 6, height: 32, paddingHorizontal: 12, borderRadius: 8, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: r0.warningContainer }}
                        >
                          <Pencil size={13} color={r0.onWarningContainer} />
                          <Text style={{ fontSize: 13, fontWeight: '600', color: r0.onWarningContainer }}>आगे भरें</Text>
                        </Pressable>
                      ) : null}
                    </View>
                    {busyId === r.id ? (
                      <View style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator size="small" color={c.primary} /></View>
                    ) : (
                      <Pressable
                        onPress={() => menu(r)}
                        accessibilityRole="button"
                        accessibilityLabel="विकल्प"
                        style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22 }}
                      >
                        <MoreVertical size={20} color={c.mutedForeground} />
                      </Pressable>
                    )}
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}
