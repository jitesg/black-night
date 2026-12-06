import { useState, useCallback, useEffect, useMemo, useRef, memo } from 'react';
import { logger } from '@/lib/logger';
import {
  BackHandler, View, Text, FlatList, Pressable, ActivityIndicator,
  Share, useWindowDimensions,
} from 'react-native';
import { router } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { useColorScheme } from 'nativewind';
import { AppHeader, HeaderIconBtn } from '@/components/ui/ds/AppHeader';
import { AppDrawer } from '@/components/common/AppDrawer';
import {
  Plus, FileText, Sparkles, NotebookPen,
} from 'lucide-react-native';
import { CardActionMenu, CardMenuButton, useCardMenu } from '@/components/common/CardActionMenu';
import { MODULE_COLORS, ROLES, moduleTint } from '@/lib/designTokens';
import { SearchBar } from '@/components/SearchBar';
import { ActiveFilterChips, FilterSearchButton, FilterSheet, activeFilterCount, type FilterGroupDef, type FilterValues } from '@/components/common/FilterSheet';
import { matchesQuery, fuzzyMatch } from '@/lib/searchUtils';
import { HighlightText } from '@/components/HighlightText';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { getAllFIRs, deleteFIR, searchFirIdsByLinkedText, type FIR } from '@/lib/db/firRepo';
import { cdGapDays, CD_ALERT_AFTER_DAYS, CD_MAX_GAP_DAYS } from '@/lib/caseDiaryGap';
import { SORT_OPTIONS, type SortOption } from '@/lib/mukadmaConstants';
import { useSettingsStore } from '@/hooks/useSettingsStore';
import { useListBottomPadding } from '@/hooks/useListBottomPadding';
import { THEME } from '@/lib/theme';
import { crimeTypeLabel } from '@/lib/db/checklistRepo';
import { useGoHome } from '@/lib/goHome';
import { dateToDmy } from '@/lib/dateDisplay';
import { splitView } from '@/lib/screenSize';

const ACCENT = '#6366F1';
const STATUS_FILTER_KEYS = ['All', 'Pending', 'Finished'] as const;
type StatusFilter = (typeof STATUS_FILTER_KEYS)[number];

// Status chip (owner, M3 चरण 2): warningContainer = विचाराधीन, primaryContainer + ✓ = समाप्त; radius 8 like every M3 chip.
function StatusBadge({ status, scheme }: { status: string; scheme: 'light' | 'dark' }) {
  const { t } = useTranslation();
  const R = ROLES[scheme];
  const done = status === 'Finished';
  return (
    <View style={{ borderRadius: 8, paddingHorizontal: 10, paddingVertical: 2, backgroundColor: done ? R.primaryContainer : R.warningContainer }}>
      <Text textBreakStrategy="simple" numberOfLines={1}
        style={{ fontSize: 12, fontWeight: '600', color: done ? R.onPrimaryContainer : R.onWarningContainer }}>
        {done ? `✓ ${t('fir.list.filterFinished')}` : t('fir.list.filterPending')}
      </Text>
    </View>
  );
}

// "केस डायरी लंबित" chip: amber from day 7, red after the 15-day limit (M3 warning / error containers).
function CdGapBadge({ fir, scheme }: { fir: FIR; scheme: 'light' | 'dark' }) {
  if (fir.status === 'Finished') return null;
  const days = cdGapDays(fir);
  if (days == null || days < CD_ALERT_AFTER_DAYS) return null;
  const R = ROLES[scheme];
  const over = days > CD_MAX_GAP_DAYS;
  const label = fir.last_diary_date
    ? `केस डायरी लंबित · ${days} दिन`
    : `कोई केस डायरी नहीं · ${days} दिन`;
  const fg = over ? R.onErrorContainer : R.onWarningContainer;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 2,
      backgroundColor: over ? R.errorContainer : R.warningContainer }}>
      <NotebookPen size={12} color={fg} />
      <Text textBreakStrategy="simple" numberOfLines={1} style={{ fontSize: 12, fontWeight: '600', color: fg }}>{label}</Text>
    </View>
  );
}

/**
 * मुकदमा list card (owner, M3 चरण 2 sample approved — same design as न्यायालय / प्रार्थना पत्र): 40dp module tile,
 * "FIR क्र." kicker + मु0अ0सं0 (16), status chip, ⋮ menu (देखें / संपादित करें / AI से पूछें / हटाएँ — was a 3-button row),
 * वादी (14) + अपराध · धारा (13 muted), thin divider, दर्ज date + केस डायरी chip.
 */
const FIRCard = memo(function FIRCard({
  fir, query, onDelete, highlight, scheme, typoTolerant,
}: {
  fir: FIR; query: string; onDelete: (id: string) => void; highlight: boolean;
  scheme: 'light' | 'dark'; typoTolerant?: boolean;
}) {
  const { t } = useTranslation();
  const palette = THEME[scheme];
  const accent = MODULE_COLORS.fir[scheme];
  const menu = useCardMenu();
  const crimeLabel = crimeTypeLabel(fir.crime_type);
  // created_at is stored in seconds (older rows may be in ms).
  const createdMs = fir.created_at < 10000000000 ? fir.created_at * 1000 : fir.created_at;
  const registrationDate = dateToDmy(new Date(createdMs));
  const meta = [crimeLabel, fir.section ? t('fir.list.sectionLabel', { section: fir.section }) : ''].filter(Boolean).join(' · ');
  const openFir = () => router.push({ pathname: '/(app)/mukadma/[firId]/(tabs)/details' as never, params: { firId: fir.id } });

  const handleAskAI = async () => {
    const prompt = `Suggest an important investigation checklist for a "${crimeLabel || fir.crime_type}" case.`;
    try {
      await Share.share({ message: prompt });
    } catch {
      // user cancelled the share sheet - no action needed
    }
  };

  const nameStyle = { fontSize: 16, fontWeight: '600' as const, lineHeight: 24, color: palette.cardForeground };
  const bodyStyle = { fontSize: 14, color: palette.cardForeground };
  const metaStyle = { fontSize: 13, color: palette.mutedForeground };

  return (
    <Pressable
      onPress={openFir}
      accessibilityRole="button"
      accessibilityLabel={`${t('fir.list.firNoLabel')} ${fir.fir_number}`}
      className="bg-card border border-border rounded-2xl p-4 mb-3"
      style={{ borderCurve: 'continuous', gap: 10 }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: moduleTint('fir', scheme) }}>
          <Text textBreakStrategy="simple" numberOfLines={1} style={{ fontSize: 13, fontWeight: '700', color: accent }}>मु</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '600', color: accent }}>{t('fir.list.firNoLabel')}</Text>
          {highlight ? (
            <HighlightText text={fir.fir_number} query={query} style={nameStyle} typoTolerant={typoTolerant} />
          ) : (
            <Text style={nameStyle}>{fir.fir_number}</Text>
          )}
        </View>
        <StatusBadge status={fir.status} scheme={scheme} />
        <CardMenuButton btnRef={menu.btnRef} onPress={menu.openAt} />
      </View>

      <View>
        {highlight ? (
          <HighlightText text={fir.complainant_name} query={query} style={bodyStyle} numberOfLines={1} typoTolerant={typoTolerant} />
        ) : (
          <Text style={bodyStyle} numberOfLines={1}>{fir.complainant_name}</Text>
        )}
        {meta ? (
          highlight ? (
            <HighlightText text={meta} query={query} style={metaStyle} numberOfLines={2} typoTolerant={typoTolerant} />
          ) : (
            <Text style={metaStyle} numberOfLines={2}>{meta}</Text>
          )
        ) : null}
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, borderTopWidth: 1, borderTopColor: palette.border, paddingTop: 10 }}>
        <Text style={metaStyle}>{t('fir.list.registeredLabel', { date: registrationDate })}</Text>
        <View style={{ flex: 1 }} />
        <CdGapBadge fir={fir} scheme={scheme} />
      </View>

      <CardActionMenu
        anchor={menu.anchor}
        onClose={menu.close}
        onView={openFir}
        onEdit={openFir}
        onDelete={() => onDelete(fir.id)}
        extra={{ icon: <Sparkles size={16} color={palette.primary} />, label: 'AI से पूछें', onPress: () => { void handleAskAI(); } }}
      />
    </Pressable>
  );
});

export default function MukadmaHomeScreen() {
  const { t } = useTranslation();
  const { colorScheme } = useColorScheme();
  const scheme = colorScheme === 'dark' ? 'dark' : 'light';
  const palette = THEME[scheme];
  const listPaddingBottom = useListBottomPadding();
  const win = useWindowDimensions();
  const split = splitView(win.width, win.height);
  const { settings } = useSettingsStore();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [firs, setFirs] = useState<FIR[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All');
  const [sort, setSort] = useState<SortOption>('newest');
  const [showFilter, setShowFilter] = useState(false);
  const [showSort, setShowSort] = useState(false);
  // Design C (owner): स्थिति + क्रम in the filter sheet (same rules as the old chips / sort menu).
  const filterGroups = useMemo<FilterGroupDef[]>(() => [
    { key: 'status', label: t('filter.status', 'स्थिति'), options: [
      { value: 'Pending', label: t('fir.list.filterPending') }, { value: 'Finished', label: t('fir.list.filterFinished') },
    ] },
    { key: 'sort', label: t('fir.list.sortBtn'), noAll: true, defaultValue: 'newest', options: SORT_OPTIONS.map((o) => ({ value: o.value, label: o.label })) },
  ], [t]);
  const filterValues = useMemo<FilterValues>(() => ({ status: statusFilter === 'All' ? null : statusFilter, sort }), [statusFilter, sort]);
  const applyFilters = (v: FilterValues) => {
    setStatusFilter(((v.status as StatusFilter | null) ?? 'All'));
    setSort(((v.sort as SortOption | null) ?? 'newest'));
  };
  const removeFilter = (key: string) => { if (key === 'status') setStatusFilter('All'); else setSort('newest'); };
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);

  // hasLoadedRef: true once data has been fetched at least once.
  // needsRefreshRef: set to true by actions that mutate data (delete, add) so
  //   the next focus re-fetch is intentional — all other back-navigations skip
  //   the reload and preserve the FlatList scroll position.
  const hasLoadedRef = useRef(false);
  const needsRefreshRef = useRef(false);

  const load = useCallback(async (showSpinner = true) => {
    if (showSpinner) setLoading(true);
    try {
      const all = await getAllFIRs();
      setFirs(all);
    } catch (e) {
      logger.warn('[Mukadma] load error:', e);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    if (!hasLoadedRef.current || needsRefreshRef.current) {
      hasLoadedRef.current = true;
      needsRefreshRef.current = false;
      load();
    }
  }, [load]));

  const goHome = useGoHome();
  // Back → Dashboard: module root screens always return to home, never exit app.
  useFocusEffect(useCallback(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      goHome(); // back to the Home below (no new Home) — src/lib/goHome.ts
      return true;
    });
    return () => sub.remove();
  }, [goHome]));

  // Search inside accused names and case diary text too (debounced DB lookup).
  const [linkedIds, setLinkedIds] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (!query.trim()) { setLinkedIds(new Set()); return; }
    let alive = true;
    const id = setTimeout(() => {
      searchFirIdsByLinkedText(query).then((ids) => { if (alive) setLinkedIds(ids); }).catch(() => {});
    }, 300);
    return () => { alive = false; clearTimeout(id); };
  }, [query, firs]);

  const filtered = firs
    .filter((f) => {
      const matchStatus = statusFilter === 'All' || f.status === statusFilter;
      // typoTolerance: when on, fall back to fuzzyMatch if exact substring doesn't match
      const exactMatch = matchesQuery(query,
        f.fir_number, f.complainant_name, f.crime_type, crimeTypeLabel(f.crime_type), f.section,
        f.complainant_address, f.complainant_mobile, f.ghatnasthal,
        f.nakal_chick, f.nakal_rapat,
      );
      const matchSearch = exactMatch || (
        settings.typoTolerance &&
        fuzzyMatch(query, [
          f.fir_number, f.complainant_name, f.crime_type, crimeTypeLabel(f.crime_type), f.section ?? '',
          f.complainant_address ?? '', f.complainant_mobile ?? '',
          f.ghatnasthal ?? '', f.nakal_chick ?? '', f.nakal_rapat ?? '',
        ].join(' '))
      );
      // Also FIRs whose accused / case diary text matches (loaded below).
      return matchStatus && (matchSearch || linkedIds.has(f.id));
    })
    .sort((a, b) => {
      if (sort === 'oldest') return a.created_at - b.created_at;
      if (sort === 'fir_number') return a.fir_number.localeCompare(b.fir_number);
      if (sort === 'complainant') return a.complainant_name.localeCompare(b.complainant_name);
      return b.created_at - a.created_at; // newest
    });

  const handleDelete = useCallback(async (id: string) => {
    await deleteFIR(id);
    setDeleteTarget(null);
    // Remove the deleted item in-place so the list doesn't jump to top.
    // No full reload needed — scroll position is preserved.
    setFirs((prev) => prev.filter((f) => f.id !== id));
  }, []);

  // HOOKS RULE FIX: useCallback must be called unconditionally at the top level of
  // the component — never inside JSX props (renderItem={useCallback(...)}) where it
  // sits inside a conditional branch (loading ? ... : <FlatList renderItem={...}>).
  // When `loading` is true that branch is skipped, causing "Rendered more hooks than
  // during the previous render". Hoisted to a stable const here.
  const renderFIRItem = useCallback(({ item }: { item: FIR }) => (
    <FIRCard
      fir={item}
      query={query}
      onDelete={setDeleteTarget}
      highlight={settings.highlightMatches}
      typoTolerant={settings.typoTolerance}
      scheme={scheme}
    />
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ), [query, settings.highlightMatches, settings.typoTolerance, scheme]);

  // Tablet lying down (owner, "सूची + विवरण"): the list is the left pane ((app)/_layout → FirListPane), so this screen is the empty
  // right side until a मुकदमा is picked there. Phones / standing tablets: the list as before.
  if (split) {
    return (
      <View className="flex-1 bg-background items-center justify-center" style={{ padding: 32, gap: 10 }}>
        <View className="w-16 h-16 rounded-2xl bg-secondary items-center justify-center">
          <FileText size={28} color={palette.mutedForeground} />
        </View>
        <Text className="text-lg font-semibold text-foreground text-center">{t('fir.list.splitPickTitle')}</Text>
        <Text className="text-sm text-muted-foreground text-center">{t('fir.list.splitPickDesc')}</Text>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-background">
      <AppDrawer visible={drawerOpen} onClose={() => setDrawerOpen(false)} />
      <AppHeader
        title={t('fir.list.title')}
        subtitle={t(filtered.length === 1 ? 'fir.list.caseCount_one' : 'fir.list.caseCount_other', { count: filtered.length })}
        onMenuPress={() => setDrawerOpen(true)}
        actions={
          <HeaderIconBtn
            icon={Plus}
            onPress={() => router.push('/(app)/mukadma/add-fir' as never)}
            label={t('fir.list.addFIR')}
            color="#2563EB"
          />
        }
      />

      {/* Search + filter toolbar */}
      <View className="px-4 pt-3 pb-2 gap-2 bg-background border-b border-border">
        <SearchBar
          value={query}
          noResults={!loading && !!query.trim() && filtered.length === 0}
          onChangeText={setQuery}
          placeholder={t('fir.list.searchPlaceholder')}
          variant="light"
          accessibilityLabel={t('fir.list.searchAccessibility')}
          trailing={<FilterSearchButton count={activeFilterCount(filterValues, filterGroups)} onPress={() => setShowSort(true)} accent={ACCENT} />}
        />
        <ActiveFilterChips groups={filterGroups} values={filterValues} onRemove={removeFilter} accent={ACCENT} />
      </View>
      <FilterSheet
        visible={showSort}
        groups={filterGroups}
        values={filterValues}
        onApply={applyFilters}
        onClose={() => setShowSort(false)}
        accent={ACCENT}
      />

      {/* List */}
      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#6366F1" />
        </View>
      ) : (
        <FlatList keyboardShouldPersistTaps="handled"
          data={filtered}
          keyExtractor={(item) => item.id}
          initialNumToRender={10}
          maxToRenderPerBatch={5}
          windowSize={10}
          removeClippedSubviews
          contentContainerStyle={{ paddingBottom: listPaddingBottom }}
          contentContainerClassName="px-6 pt-4"
          showsVerticalScrollIndicator={false}
          contentInsetAdjustmentBehavior="automatic"
          ListEmptyComponent={
            <View className="items-center justify-center py-16 gap-3">
              <View className="w-14 h-14 rounded-2xl bg-secondary items-center justify-center">
                <FileText size={24} color={palette.mutedForeground} />
              </View>
              <Text className="text-base font-semibold text-foreground">{t('fir.list.noFIRsFound')}</Text>
              <Text className="text-sm text-muted-foreground text-center">
                {query || statusFilter !== 'All' ? t('fir.list.emptySearch') : t('fir.list.emptyDefault')}
              </Text>
            </View>
          }
          renderItem={renderFIRItem}
        />
      )}

      {/* Delete confirmation */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => { if (!o) setDeleteTarget(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('fir.list.deleteTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('fir.list.deleteDesc')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onPress={() => setDeleteTarget(null)}>
              <Text>{t('fir.list.cancel')}</Text>
            </AlertDialogCancel>
            <AlertDialogAction onPress={() => deleteTarget && handleDelete(deleteTarget)}>
              <Text>{t('fir.list.delete')}</Text>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </View>
  );
}
