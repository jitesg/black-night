/**
 * view-case-diary.tsx — Read-only view of a Case Diary (owner, design B of 3 samples — M3 चरण 5 ख):
 * the diary shown like its पर्चा (the same paragraphs as the Word export / A4 preview, `loadParchaParas`) on one
 * paper card; actions in a 48 dp bar at the bottom (जानकारी · प्रविष्टियाँ · A4 · Word).
 * Route: /(app)/mukadma/[firId]/view-case-diary?diaryId=<uuid>
 */
import { useState, useCallback } from 'react';
import {
  View, Text, ScrollView, Pressable, ActivityIndicator,
} from 'react-native';
import { useLocalSearchParams, router, useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { AppHeader } from '@/components/ui/ds/AppHeader';
import { BookOpen, FileText, Download, Pencil, ListChecks } from 'lucide-react-native';
import { exportCaseDiaryToDocx, loadParchaParas } from '@/lib/caseDiaryExport';
import {
  getCaseDiaryById, getEntriesByDiary, getCaseDiariesByFIR,
  type CaseDiary,
} from '@/lib/db/caseDiaryRepo';
import { getFIRById, type FIR } from '@/lib/db/firRepo';
import { FirBasisCard } from '@/components/caseDiary/FirBasisCard';
import { CaseDiaryA4Preview } from '@/components/caseDiary/CaseDiaryA4Preview';
import { parchaHtml, type ParchaPara } from '@/lib/caseDiaryParcha';
import { useColorScheme } from 'nativewind';
import { THEME } from '@/lib/theme';
import { MODULE_COLORS, ROLES } from '@/lib/designTokens';

// पर्चा colours on the paper card (Word file: yellow highlight, red names) — softened for a phone screen, per theme.
const PAPER = {
  light: { hl: '#FEF08A', red: '#C81E1E' },
  dark: { hl: '#5C4B12', red: '#F87171' },
};

/** The पर्चा paragraphs as they print: highlight = yellow bold, red = red bold, blank = one empty line,
 *  gapBefore = the 1.5-line gap between two entries. */
function ParchaPaper({ paras, dark }: { paras: ParchaPara[]; dark: boolean }) {
  const c = dark ? PAPER.dark : PAPER.light;
  const LINE = 24;
  return (
    <View
      className="bg-card border border-border"
      style={{ borderRadius: 12, padding: 14, marginTop: 12, borderCurve: 'continuous' }}
    >
      {paras.map((p, i) => ('blank' in p
        ? <View key={i} style={{ height: LINE }} />
        : (
          <Text
            key={i}
            className="text-foreground"
            style={{ fontSize: 14, lineHeight: LINE, textAlign: 'justify', marginTop: p.gapBefore ? p.gapBefore * LINE * 0.6 : 0 }}
          >
            {p.runs.map((r, j) => (r.highlight
              ? <Text key={j} style={{ backgroundColor: c.hl, fontWeight: '700' }}>{r.text}</Text>
              : r.red
                ? <Text key={j} style={{ color: c.red, fontWeight: '700' }}>{r.text}</Text>
                : <Text key={j}>{r.text}</Text>))}
          </Text>
        )))}
    </View>
  );
}

// ── Main screen ───────────────────────────────────────────────────────────────

export default function ViewCaseDiaryScreen() {
  const { firId, diaryId } = useLocalSearchParams<{ firId: string; diaryId: string }>();
  const { t } = useTranslation();
  const [diary, setDiary]         = useState<CaseDiary | null>(null);
  const [entryCount, setEntryCount] = useState(0);
  const [paras, setParas]         = useState<ParchaPara[]>([]);
  const [fir, setFir]             = useState<FIR | null>(null);
  const [loading, setLoading]     = useState(true);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');
  const [diaryNo, setDiaryNo] = useState<number | null>(null);
  const [a4Html, setA4Html] = useState('');
  const dark = useColorScheme().colorScheme === 'dark';
  const tc = dark ? THEME.dark : THEME.light;
  const R = dark ? ROLES.dark : ROLES.light;
  const FIR_C = dark ? MODULE_COLORS.fir.dark : MODULE_COLORS.fir.light;
  // A4 प्रीव्यू = the same पर्चा layout as the Word export (owner's sample)
  const openA4 = async () => {
    if (!diary) return;
    try {
      setA4Html(parchaHtml(paras.length ? paras : await loadParchaParas(diary.fir_id, diary.id)));
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'A4 प्रीव्यू नहीं बन सका');
    }
  };

  // useFocusEffect so data refreshes when returning from add-entry screen
  useFocusEffect(
    useCallback(() => {
      if (!diaryId) { setLoading(false); return; }
      setLoading(true);
      (async () => {
        try {
          const [d, e, f, all] = await Promise.all([
            getCaseDiaryById(diaryId),
            getEntriesByDiary(diaryId),
            firId ? getFIRById(firId) : Promise.resolve(null),
            firId ? getCaseDiariesByFIR(firId) : Promise.resolve([]),
          ]);
          const pos = [...all].sort((a, b) => a.created_at - b.created_at).findIndex((x) => x.id === diaryId);
          setDiaryNo(pos >= 0 ? pos + 1 : null);
          setDiary(d);
          setEntryCount(e.length);
          if (f) setFir(f);
          // The पर्चा text (same as Word / A4); a failure only hides the paper card.
          try { setParas(d && e.length ? await loadParchaParas(d.fir_id, d.id) : []); } catch { setParas([]); }
        } catch { /* ignore */ }
        finally { setLoading(false); }
      })();
    }, [diaryId, firId]),
  );

  const handleExport = async () => {
    if (!diaryId || exporting) return;
    setExporting(true);
    setExportError('');
    try {
      await exportCaseDiaryToDocx(diaryId);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setExporting(false);
    }
  };

  if (loading) {
    return (
      <View className="flex-1 bg-background items-center justify-center">
        <ActivityIndicator size="large" color={FIR_C} />
      </View>
    );
  }

  if (!diary) {
    return (
      <View className="flex-1 bg-background items-center justify-center gap-3 px-8">
        <BookOpen size={32} color={tc.mutedForeground} />
        <Text className="text-base font-bold text-foreground text-center">{t('fir.viewCaseDiary.notFound')}</Text>
        <Pressable onPress={() => router.back()} className="rounded-xl px-5 py-3 mt-2 active:opacity-70" style={{ backgroundColor: MODULE_COLORS.fir.light }}>
          <Text className="text-white text-sm font-bold">{t('fir.viewCaseDiary.goBack')}</Text>
        </Pressable>
      </View>
    );
  }

  const noText = diaryNo ? String(diaryNo).padStart(2, '0') : '';
  const bar = [
    {
      key: 'info', label: t('fir.viewCaseDiary.barInfo'), a11y: t('fir.viewCaseDiary.editInfo'), Icon: Pencil,
      onPress: () => router.push({ pathname: '/(app)/mukadma/[firId]/add-case-diary' as never, params: { firId, diaryId } }),
    },
    {
      key: 'entries', label: t('fir.viewCaseDiary.barEntries'), a11y: t('fir.viewCaseDiary.editEntries'), Icon: ListChecks, primary: true,
      onPress: () => router.push({ pathname: '/(app)/mukadma/[firId]/add-case-diary-karyvahi' as never, params: { firId, diaryId } }),
    },
    { key: 'a4', label: 'A4', a11y: 'A4', Icon: FileText, onPress: openA4 },
    ...(entryCount > 0 ? [{
      key: 'word', label: exporting ? '…' : 'Word', a11y: t('fir.viewCaseDiary.export'), Icon: Download,
      onPress: handleExport, busy: exporting,
    }] : []),
  ];

  return (
    <View className="flex-1 bg-background">
      <AppHeader
        title={noText ? t('fir.viewCaseDiary.titleNo', { no: noText }) : t('fir.viewCaseDiary.subtitle')}
        subtitle={fir?.fir_number ? t('fir.viewCaseDiary.firSubtitle', { no: fir.fir_number }) : t('fir.viewCaseDiary.subtitle')}
        showBack
      />
      <CaseDiaryA4Preview
        visible={!!a4Html}
        html={a4Html}
        title={`केस डायरी${noText ? ` संख्या ${noText}` : ''} — A4 प्रीव्यू`}
        onClose={() => setA4Html('')}
      />
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 24 }}
        showsVerticalScrollIndicator={false}
        contentInsetAdjustmentBehavior="automatic"
      >
        <FirBasisCard fir={fir} />

        {/* Export error banner */}
        {exportError ? (
          <View className="rounded-xl px-4 py-3 mt-3 flex-row items-center gap-2" style={{ backgroundColor: R.errorContainer }}>
            <Text className="text-sm text-destructive flex-1">{exportError}</Text>
            <Pressable onPress={() => setExportError('')} className="p-1 active:opacity-60" accessibilityRole="button" accessibilityLabel="✕">
              <Text className="text-xs text-muted-foreground">✕</Text>
            </Pressable>
          </View>
        ) : null}

        {paras.length > 0 ? (
          <ParchaPaper paras={paras} dark={dark} />
        ) : (
          <View className="items-center py-10 gap-3">
            <View className="w-12 h-12 rounded-2xl bg-secondary items-center justify-center">
              <BookOpen size={20} color={tc.mutedForeground} />
            </View>
            <Text className="text-sm text-muted-foreground text-center">
              {t('fir.viewCaseDiary.noEntries')}
            </Text>
          </View>
        )}
      </ScrollView>

      {/* Bottom bar (owner, design B): 48 dp buttons; प्रविष्टियाँ filled in the मुकदमा colour. */}
      <View className="flex-row bg-card" style={{ gap: 8, paddingHorizontal: 12, paddingVertical: 8, borderTopWidth: 1, borderTopColor: R.outlineVariant }}>
        {bar.map((b) => {
          const fg = 'primary' in b && b.primary ? '#FFFFFF' : FIR_C;
          return (
            <Pressable
              key={b.key}
              onPress={b.onPress}
              disabled={'busy' in b ? !!b.busy : false}
              accessibilityRole="button"
              accessibilityLabel={b.a11y}
              className="flex-1 items-center justify-center"
              style={{
                height: 48, borderRadius: 12, borderWidth: 1,
                borderColor: 'primary' in b && b.primary ? MODULE_COLORS.fir.light : R.outlineVariant,
                backgroundColor: 'primary' in b && b.primary ? MODULE_COLORS.fir.light : tc.card,
              }}
            >
              {'busy' in b && b.busy
                ? <ActivityIndicator size="small" color={fg} />
                : <b.Icon size={16} color={fg} />}
              <Text
                numberOfLines={1}
                textBreakStrategy="simple"
                style={{ fontSize: 12, fontWeight: '700', color: fg, includeFontPadding: false, marginTop: 2 }}
              >
                {b.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
