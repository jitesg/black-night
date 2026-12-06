import { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import { ErrorBoundary } from '@/components/common/ErrorBoundary';
import { logger } from '@/lib/logger';
import { View, Text, FlatList, Pressable, ActivityIndicator } from 'react-native';
import { T } from '@/lib/typography';
import { useLocalSearchParams, router, useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Plus, BookOpen, Download } from 'lucide-react-native';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import {
  getCaseDiariesByFIR, getEntriesByDiary, deleteCaseDiary,
  deserializePlaces,
  type CaseDiary, type CaseDiaryEntry,
} from '@/lib/db/caseDiaryRepo';
import { exportCaseDiaryToDocx, exportAllCaseDiariesToDocx } from '@/lib/caseDiaryExport';
import { AppHeader } from '@/components/ui/ds/AppHeader';
import { useFIRContext } from '@/context/FIRContext';
import { tsToDmy, isoToDmy } from '@/lib/dateDisplay';
import { useColorScheme } from 'nativewind';
import { THEME } from '@/lib/theme';
import { appAlert } from '@/lib/appAlert';
import { MODULE_COLORS, ROLES, moduleTint } from '@/lib/designTokens';
import { CardActionMenu, CardMenuButton, useCardMenu } from '@/components/common/CardActionMenu';
import { SARANSH_LABEL, OPENING_LABEL } from '@/lib/caseDiaryParcha';

// ─── Diary Card ────────────────────────────────────────────────────────────────
// M3 चरण 5 क (owner, design "3" approved): card with a 4 dp module-colour left edge (lighter when the diary is empty),
// title "केस डायरी क्र. 03", line "पर्चा 03 · dd/mm/yyyy · 10:00–14:30", entries as small tags (3 + "+n"), a thin bar
// (green when the diary holds an entry), "📍 स्थान · संशोधित dd/mm". देखें / संपादित / Word / हटाएँ moved into the ⋮ menu.
// The auto "मुकदमा सारांश" / "प्रारम्भिक पंक्ति" narrative entries are not counted as entries (every new diary has them).

const MAX_TAGS = 3;

function entryTitle(e: CaseDiaryEntry): string {
  return (e.entry_type === 'karyvahi' ? e.karyvahi_name : e.narrative_template)?.trim() ?? '';
}

function DiaryCard({
  diary, diaryNumber, karyvahiList,
  onView, onEdit, onExport, onDelete,
}: {
  diary: CaseDiary;
  diaryNumber: number;
  karyvahiList: CaseDiaryEntry[];
  onView: (id: string) => void;
  onEdit: (id: string) => void;
  onExport: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const { colorScheme } = useColorScheme();
  const scheme = colorScheme === 'dark' ? 'dark' : 'light';
  const tc = THEME[scheme];
  const R = ROLES[scheme];
  const acc = MODULE_COLORS.fir[scheme];
  const { t } = useTranslation();
  const menu = useCardMenu();
  const places = deserializePlaces(diary.places_visited);
  const names = karyvahiList
    .map(entryTitle)
    .filter((n) => n && n !== SARANSH_LABEL && n !== OPENING_LABEL);
  const real = karyvahiList.filter((e) => {
    const n = entryTitle(e);
    return n !== SARANSH_LABEL && n !== OPENING_LABEL;
  });
  const empty = real.length === 0;
  const no = String(diaryNumber).padStart(2, '0');
  const time = diary.start_time && diary.end_time
    ? `${diary.start_time}–${diary.end_time}`
    : (diary.start_time || diary.end_time || '');
  const meta = [`पर्चा ${no}`, isoToDmy(diary.preparation_date), time].filter(Boolean).join(' · ');
  const foot = [places.length ? `📍 ${places.join(', ')}` : '', `${t('fir.caseDiary.modifiedLabel')} ${tsToDmy(diary.updated_at).slice(0, 5)}`]
    .filter(Boolean).join(' · ');
  const edge = empty ? (scheme === 'dark' ? '#5B4A8A' : '#C4B5FD') : acc;

  return (
    <Pressable
      onPress={() => onView(diary.id)}
      accessibilityRole="button"
      accessibilityLabel={`${t('fir.caseDiary.caseDiaryLabel')} ${t('fir.caseDiary.diaryNo')} ${no}`}
      style={{
        backgroundColor: tc.card, borderRadius: 16, borderWidth: 1, borderColor: R.outlineVariant,
        borderLeftWidth: 4, borderLeftColor: edge, paddingVertical: 12, paddingLeft: 14, paddingRight: 12,
        borderCurve: 'continuous',
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: '700', color: tc.foreground }}>
            {t('fir.caseDiary.caseDiaryLabel')} {t('fir.caseDiary.diaryNo')} {no}
          </Text>
          <Text numberOfLines={1} style={{ fontSize: 13, color: tc.mutedForeground }}>{meta}</Text>
        </View>
        {empty ? (
          <View style={{ backgroundColor: R.warningContainer, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2 }}>
            <Text numberOfLines={1} textBreakStrategy="simple" style={{ fontSize: 12, fontWeight: '600', color: R.warningText }}>
              {t('fir.caseDiary.emptyChip')}
            </Text>
          </View>
        ) : null}
        <CardMenuButton btnRef={menu.btnRef} onPress={menu.openAt} />
      </View>

      {names.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
          {names.slice(0, MAX_TAGS).map((n, i) => (
            <View key={`${i}-${n}`} style={{ backgroundColor: moduleTint('fir', scheme), borderRadius: 999, paddingHorizontal: 10, paddingVertical: 2, maxWidth: '100%' }}>
              <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '600', color: acc }}>{n}</Text>
            </View>
          ))}
          {names.length > MAX_TAGS ? (
            <View style={{ backgroundColor: R.surfaceContainer, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 2 }}>
              <Text numberOfLines={1} textBreakStrategy="simple" style={{ fontSize: 12, fontWeight: '600', color: tc.mutedForeground }}>
                +{names.length - MAX_TAGS}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}

      <View style={{ height: 5, borderRadius: 3, backgroundColor: R.surfaceContainer, marginTop: 10, overflow: 'hidden' }}>
        {!empty ? <View style={{ height: 5, width: '100%', backgroundColor: tc.primary }} /> : null}
      </View>
      <Text numberOfLines={1} style={{ fontSize: 12, color: tc.mutedForeground, marginTop: 4 }}>{foot}</Text>

      <CardActionMenu
        anchor={menu.anchor}
        onClose={menu.close}
        onView={() => onView(diary.id)}
        onEdit={() => onEdit(diary.id)}
        onDelete={() => onDelete(diary.id)}
        extra={{ icon: <Download size={18} color={tc.foreground} />, label: t('fir.caseDiary.wordDoc'), onPress: () => onExport(diary.id) }}
      />
    </Pressable>
  );
}

/** Gap between two cards: thin module-colour line + ▼ (diaries run oldest → newest down the list); the first gap says so. */
function DiaryGap({ first }: { first: boolean }) {
  const { colorScheme } = useColorScheme();
  const scheme = colorScheme === 'dark' ? 'dark' : 'light';
  const acc = MODULE_COLORS.fir[scheme];
  const { t } = useTranslation();
  return (
    <View style={{ height: 26, flexDirection: 'row', alignItems: 'center', paddingLeft: 18, gap: 6 }}>
      <View style={{ width: 2, height: 26, backgroundColor: acc, opacity: 0.4 }} />
      <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '600', color: acc }}>
        ▼{first ? ` ${t('fir.caseDiary.nextDiaryBelow')}` : ''}
      </Text>
    </View>
  );
}

// ─── Main Tab Screen ──────────────────────────────────────────────────────────

function CaseDiaryTab() {
  const fabBottom = 24; // root view already sits above the navigation bar
  const params = useLocalSearchParams<{ firId: string }>();
  const { activeFirId } = useFIRContext();
  const { t } = useTranslation();
  // header / empty-state buttons: module colour + app green (light shades in both themes — white icons on them)
  const FIR_C = MODULE_COLORS.fir.light;
  const GREEN = THEME.light.primary;

  const stableFirId = useMemo((): string | undefined => {
    const fromParams  = params.firId?.trim();
    const fromContext = activeFirId?.trim();
    const paramsOk    = !!fromParams  && fromParams  !== 'undefined';
    const contextOk   = !!fromContext && fromContext !== 'undefined';
    const final       = paramsOk ? fromParams : contextOk ? fromContext : undefined;
    logger.warn(
      `[CASE_DIARY_ID_RESOLVE]` +
      ` params="${params.firId ?? 'undefined'}"` +
      ` context="${activeFirId ?? 'undefined'}"` +
      ` finalStable="${final ?? 'undefined'}" t=${Date.now()}`
    );
    return final;
  }, [params.firId, activeFirId]);

  const [diaries, setDiaries]         = useState<CaseDiary[]>([]);
  const [karyvahiMap, setKaryvahiMap] = useState<Record<string, CaseDiaryEntry[]>>({});
  const [loading, setLoading]         = useState(true);
  const [deleteTarget, setDeleteTarget]   = useState<string | null>(null);
  const [exporting, setExporting] = useState<string | null>(null);

  const mountedRef       = useRef(true);
  const hasDataRef       = useRef(false);
  const loadedFirIdRef   = useRef<string | undefined>(undefined);
  const inFlightFirIdRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  const load = useCallback(async () => {
    const t0 = Date.now();
    if (!stableFirId) { if (mountedRef.current) setLoading(false); return; }
    if (inFlightFirIdRef.current === stableFirId) return;
    const requestedId = stableFirId;
    inFlightFirIdRef.current = requestedId;
    if (!hasDataRef.current && mountedRef.current) setLoading(true);
    try {
      const ds = await getCaseDiariesByFIR(requestedId);
      if (!mountedRef.current) return;
      const map: Record<string, CaseDiaryEntry[]> = {};
      await Promise.all(ds.map(async (d) => { map[d.id] = await getEntriesByDiary(d.id); }));
      if (!mountedRef.current) return;
      if (stableFirId === requestedId) {
        logger.warn(`[CASE_DIARY_LOAD] END firId="${requestedId}" entries=${ds.length} elapsed=${Date.now() - t0}ms`);
        setDiaries(ds);
        setKaryvahiMap(map);
        hasDataRef.current     = true;
        loadedFirIdRef.current = requestedId;
      }
    } catch (e) {
      logger.warn('[CASE_DIARY_LOAD] ERROR:', e);
    } finally {
      inFlightFirIdRef.current = undefined;
      if (mountedRef.current) setLoading(false);
    }
  }, [stableFirId]);

  useEffect(() => {
    if (!stableFirId) return;
    if (stableFirId !== loadedFirIdRef.current) {
      hasDataRef.current       = false;
      loadedFirIdRef.current   = undefined;
      inFlightFirIdRef.current = undefined; // clear stale in-flight for the previous firId
    }
    load();
  }, [stableFirId, load]);

  useFocusEffect(useCallback(() => {
    load();
    return () => {};
  }, [load]));

  const handleDelete = async (id: string) => {
    await deleteCaseDiary(id);
    setDeleteTarget(null);
    load();
  };

  const handleExport = async (id: string) => {
    if (exporting) return;
    setExporting(id);
    try {
      await exportCaseDiaryToDocx(id);
    } catch (e) {
      logger.error('[CaseDiary] Export failed', e);
      appAlert(t('fir.caseDiary.exportFailed'), e instanceof Error ? e.message : String(e));
    } finally {
      setExporting(null);
    }
  };

  // Merge every case diary of this mukadma into one .docx
  const handleExportAll = async () => {
    if (exporting || !stableFirId) return;
    setExporting('all');
    try {
      await exportAllCaseDiariesToDocx(stableFirId);
    } catch (e) {
      logger.error('[CaseDiary] Export all failed', e);
      appAlert(t('fir.caseDiary.exportFailed'), e instanceof Error ? e.message : String(e));
    } finally {
      setExporting(null);
    }
  };

  const handleView = (diaryId: string) => {
    router.push({ pathname: '/(app)/mukadma/[firId]/view-case-diary' as never, params: { firId: stableFirId, diaryId } });
  };

  const handleEdit = (diaryId: string) => {
    // Route directly to the Entries/Karyvahi screen so users edit actual content
    router.push({ pathname: '/(app)/mukadma/[firId]/add-case-diary-karyvahi' as never, params: { firId: stableFirId, diaryId } });
  };

  // Phase 1: pre-sort once with useMemo — O(N log N) total, not O(N²) per render
  const sortedDiaries = useMemo(
    () => [...diaries].sort((a, b) => a.created_at - b.created_at),
    [diaries],
  );

  return (
    <View className="flex-1 bg-background">
      <AppHeader
        title={t('fir.caseDiary.title')}
        countLabel={diaries.length > 0 ? t('fir.caseDiary.entryCount_other', { count: diaries.length }) : undefined}
        rightActions={
          // Icon-only (owner): the wide "Export All" / "Add Diary" pills cut the tab title.
          <View className="flex-row items-center gap-2">
            {diaries.length > 0 && (
              <Pressable
                onPress={handleExportAll}
                disabled={!!exporting}
                accessibilityRole="button"
                accessibilityLabel={t('fir.caseDiary.exportAll')}
                hitSlop={6}
                className="items-center justify-center rounded-xl active:opacity-70"
                style={{ width: 38, height: 38, backgroundColor: GREEN }}
              >
                <Download size={18} color="#fff" />
              </Pressable>
            )}
            <Pressable
              onPress={() => router.push({ pathname: '/(app)/mukadma/[firId]/add-case-diary' as never, params: { firId: stableFirId } })}
              accessibilityRole="button"
              accessibilityLabel={t('fir.caseDiary.addDiary')}
              hitSlop={6}
              className="items-center justify-center rounded-xl active:opacity-70"
              style={{ width: 38, height: 38, backgroundColor: FIR_C }}
            >
              <Plus size={20} color="#fff" />
            </Pressable>
          </View>
        }
      />
      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color={FIR_C} />
        </View>
      ) : (
        <FlatList
          removeClippedSubviews={true}
          data={sortedDiaries}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingHorizontal: T.space.xl - 12, paddingTop: T.space.md, paddingBottom: 100 }}
          showsVerticalScrollIndicator={false}
          contentInsetAdjustmentBehavior="automatic"
          ListEmptyComponent={
            <View className="items-center justify-center py-20 gap-4">
              <View className="w-16 h-16 rounded-2xl bg-secondary items-center justify-center">
                <BookOpen size={28} color="#9CA3AF" />
              </View>
              <View className="items-center gap-1">
                <Text className="text-base font-bold text-foreground">{t('fir.caseDiary.noDiariesYet')}</Text>
                <Text className="text-sm text-muted-foreground text-center px-6">
                  {t('fir.caseDiary.noDiariesDesc')}
                </Text>
              </View>
              <Pressable
                onPress={() => router.push({ pathname: '/(app)/mukadma/[firId]/add-case-diary' as never, params: { firId: stableFirId } })}
                className="flex-row items-center gap-2 rounded-2xl px-5 py-3 active:opacity-70"
                style={{ backgroundColor: FIR_C }}
              >
                <Plus size={15} color="#fff" />
                <Text className="text-sm font-bold text-white">{t('fir.caseDiary.addFirstDiary')}</Text>
              </Pressable>
            </View>
          }
          renderItem={({ item, index }) => (
            <View>
              {index > 0 ? <DiaryGap first={index === 1} /> : null}
              <DiaryCard
                diary={item}
                diaryNumber={index + 1}
                karyvahiList={karyvahiMap[item.id] ?? []}
                onView={handleView}
                onEdit={handleEdit}
                onExport={handleExport}
                onDelete={(id) => setDeleteTarget(id)}
              />
            </View>
          )}
        />
      )}
      {/* FAB */}
      <View
        className="absolute right-5"
        style={{ bottom: fabBottom, pointerEvents: 'box-none' } as never}
      >

      </View>
      {/* Export loading overlay */}
      {exporting && (
        <View className="absolute inset-0 items-center justify-center" style={{ backgroundColor: 'rgba(0,0,0,0.15)' }}>
          <View className="bg-card rounded-2xl px-6 py-5 gap-3 items-center">
            <ActivityIndicator size="small" color={GREEN} />
            <Text className="text-sm font-medium text-foreground">दस्तावेज़ export हो रहा है…</Text>
          </View>
        </View>
      )}
      {/* Delete confirmation */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => { if (!o) setDeleteTarget(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('fir.caseDiary.deleteTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('fir.caseDiary.deleteDesc')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onPress={() => setDeleteTarget(null)}><Text>{t('fir.caseDiary.cancel')}</Text></AlertDialogCancel>
            <AlertDialogAction onPress={() => deleteTarget && handleDelete(deleteTarget)}>
              <Text>{t('fir.caseDiary.delete')}</Text>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </View>
  );
}

// One bad row / sidecar field must not take the whole app down (optimisation pass): this screen gets its own boundary.
export default function CaseDiaryTabWithBoundary() {
  return (
    <ErrorBoundary>
      <CaseDiaryTab />
    </ErrorBoundary>
  );
}
