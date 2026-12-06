/**
 * Tablet split view — मुकदमा list pane (owner, "सूची + विवरण" sample approved). Always open on the left while any मुकदमा screen
 * is on the right: header (← Home, title + count, + FIR जोड़ें), the same search / ⚙︎ filter (स्थिति + क्रम) rules as the phone list
 * (mukadma/index.tsx), and one compact row per मुकदमा — FIR tile, मु0अ0सं0 + स्थिति, वादी, अपराध · धारा, "केस डायरी लंबित" chip.
 * The open मुकदमा is marked (primary tint + module-colour bar). A tap swaps the right side to that मुकदमा in ONE action
 * (splitPane.firMove: replace while one is open, else push). The list re-reads on every route change (a save / delete on the right
 * shows at once). Phone / standing tablet never mount this.
 */
import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useColorScheme } from 'nativewind';
import { ArrowLeft, NotebookPen, Plus } from 'lucide-react-native';
import { THEME } from '@/lib/theme';
import { ROLES, TYPE, MIN_TOUCH, SHAPE, moduleColor, moduleTint, touchSlop, type Scheme } from '@/lib/designTokens';
import { getAllFIRs, searchFirIdsByLinkedText, type FIR } from '@/lib/db/firRepo';
import { crimeTypeLabel } from '@/lib/db/checklistRepo';
import { cdGapDays, CD_ALERT_AFTER_DAYS, CD_MAX_GAP_DAYS } from '@/lib/caseDiaryGap';
import { SORT_OPTIONS, type SortOption } from '@/lib/mukadmaConstants';
import { matchesQuery } from '@/lib/searchUtils';
import { firIdOfPath, firMove } from '@/lib/splitPane';
import { SearchBar } from '@/components/SearchBar';
import { ActiveFilterChips, FilterSearchButton, FilterSheet, activeFilterCount, type FilterGroupDef, type FilterValues } from '@/components/common/FilterSheet';
import { logger } from '@/lib/logger';
import { paneGo } from './paneNav';

type Status = 'Pending' | 'Finished';

const FirRow = memo(function FirRow({ fir, selected, s, onPress }: { fir: FIR; selected: boolean; s: Scheme; onPress: (id: string) => void }) {
  const { t } = useTranslation();
  const C = THEME[s];
  const R = ROLES[s];
  const done = fir.status === 'Finished';
  const crime = crimeTypeLabel(fir.crime_type) || fir.crime_type || '';
  const meta = [crime, fir.section ? `${t('fir.list.sectionLabel', { section: fir.section })}` : ''].filter(Boolean).join(' · ');
  const gap = done ? null : cdGapDays(fir);
  const showGap = gap != null && gap >= CD_ALERT_AFTER_DAYS;
  const late = showGap && (gap as number) > CD_MAX_GAP_DAYS;
  const fc = moduleColor('fir', s);
  return (
    <Pressable
      onPress={() => onPress(fir.id)}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`मु0अ0सं0 ${fir.fir_number}, ${fir.complainant_name || ''}`}
      style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 14, paddingVertical: 10, minHeight: MIN_TOUCH + 16,
        borderBottomWidth: 1, borderBottomColor: R.outlineVariant, backgroundColor: selected ? moduleTint('fir', s) : 'transparent' }}
    >
      {selected ? <View style={{ position: 'absolute', left: 0, top: 8, bottom: 8, width: 4, borderTopRightRadius: 4, borderBottomRightRadius: 4, backgroundColor: fc }} /> : null}
      <View style={{ width: 40, height: 40, borderRadius: SHAPE.medium, backgroundColor: moduleTint('fir', s), alignItems: 'center', justifyContent: 'center' }}>
        <Text numberOfLines={1} textBreakStrategy="simple" style={{ ...TYPE.label, color: fc }}>FIR</Text>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text numberOfLines={1} textBreakStrategy="simple" style={{ ...TYPE.itemTitle, fontSize: 15, flex: 1, color: C.foreground }}>
            {`मु0अ0सं0 ${fir.fir_number}`}
          </Text>
          <View style={{ borderRadius: 999, paddingHorizontal: 8, paddingVertical: 1, backgroundColor: done ? R.primaryContainer : R.warningContainer }}>
            <Text numberOfLines={1} textBreakStrategy="simple" style={{ ...TYPE.label, fontSize: 11, color: done ? R.onPrimaryContainer : R.onWarningContainer }}>
              {done ? t('fir.list.filterFinished') : t('fir.list.filterPending')}
            </Text>
          </View>
        </View>
        {fir.complainant_name ? (
          <Text numberOfLines={1} textBreakStrategy="simple" style={{ ...TYPE.bodySmall, color: C.foreground }}>{fir.complainant_name}</Text>
        ) : null}
        {meta ? <Text numberOfLines={1} textBreakStrategy="simple" style={{ ...TYPE.bodySmall, color: C.mutedForeground }}>{meta}</Text> : null}
        {showGap ? (
          <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3, borderRadius: 999,
            paddingHorizontal: 8, paddingVertical: 1, backgroundColor: late ? R.errorContainer : R.warningContainer }}>
            <NotebookPen size={11} color={late ? R.onErrorContainer : R.onWarningContainer} />
            <Text numberOfLines={1} textBreakStrategy="simple" style={{ ...TYPE.label, fontSize: 11, color: late ? R.onErrorContainer : R.onWarningContainer }}>
              {fir.last_diary_date ? `केस डायरी लंबित · ${gap} दिन` : `कोई केस डायरी नहीं · ${gap} दिन`}
            </Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
});

export const FirListPane = memo(function FirListPane({ width }: { width: number }) {
  const { t } = useTranslation();
  const { colorScheme } = useColorScheme();
  const s: Scheme = colorScheme === 'dark' ? 'dark' : 'light';
  const C = THEME[s];
  const R = ROLES[s];
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const selectedId = firIdOfPath(pathname);
  const [firs, setFirs] = useState<FIR[]>([]);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<Status | null>(null);
  const [sort, setSort] = useState<SortOption>('newest');
  const [showFilter, setShowFilter] = useState(false);
  const [linkedIds, setLinkedIds] = useState<Set<string>>(new Set());
  const accent = moduleColor('fir', s);

  // re-read on every route change: a FIR added / edited / deleted on the right shows here at once (one cheap query)
  useEffect(() => {
    let alive = true;
    getAllFIRs().then((all) => { if (alive) setFirs(all); }).catch((e) => logger.warn('[FirListPane] load', e));
    return () => { alive = false; };
  }, [pathname]);

  // like the phone list: accused names / case diary text found too (debounced)
  useEffect(() => {
    if (!query.trim()) { setLinkedIds(new Set()); return; }
    let alive = true;
    const id = setTimeout(() => { searchFirIdsByLinkedText(query).then((ids) => { if (alive) setLinkedIds(ids); }).catch(() => {}); }, 300);
    return () => { alive = false; clearTimeout(id); };
  }, [query]);

  const groups = useMemo<FilterGroupDef[]>(() => [
    { key: 'status', label: t('filter.status', 'स्थिति'), options: [
      { value: 'Pending', label: t('fir.list.filterPending') }, { value: 'Finished', label: t('fir.list.filterFinished') },
    ] },
    { key: 'sort', label: t('fir.list.sortBtn'), noAll: true, defaultValue: 'newest', options: SORT_OPTIONS.map((o) => ({ value: o.value, label: o.label })) },
  ], [t]);
  const values = useMemo<FilterValues>(() => ({ status, sort }), [status, sort]);

  const shown = useMemo(() => firs
    .filter((f) => (!status || f.status === status) && (matchesQuery(query,
      f.fir_number, f.complainant_name, f.crime_type, crimeTypeLabel(f.crime_type), f.section,
      f.complainant_address, f.complainant_mobile, f.ghatnasthal, f.nakal_chick, f.nakal_rapat) || linkedIds.has(f.id)))
    .sort((a, b) => {
      if (sort === 'oldest') return a.created_at - b.created_at;
      if (sort === 'fir_number') return a.fir_number.localeCompare(b.fir_number);
      if (sort === 'complainant') return a.complainant_name.localeCompare(b.complainant_name);
      return b.created_at - a.created_at;
    }), [firs, status, sort, query, linkedIds]);

  const open = useCallback((id: string) => {
    if (id === selectedId) return;
    paneGo(firMove(pathname), `/(app)/mukadma/${id}/details`);
  }, [pathname, selectedId]);

  const renderItem = useCallback(({ item }: { item: FIR }) => (
    <FirRow fir={item} selected={item.id === selectedId} s={s} onPress={open} />
  ), [selectedId, s, open]);

  return (
    <View style={{ width, backgroundColor: C.card, borderRightWidth: 1, borderRightColor: R.outlineVariant, paddingTop: insets.top }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingTop: 8, paddingBottom: 6 }}>
        <Pressable onPress={() => paneGo('dismissTo', '/(app)/home')} accessibilityRole="button" accessibilityLabel={t('common.back', 'वापस')}
          hitSlop={touchSlop(36)} style={{ width: 36, height: 36, borderRadius: SHAPE.medium, alignItems: 'center', justifyContent: 'center' }}>
          <ArrowLeft size={20} color={C.foreground} />
        </Pressable>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text accessibilityRole="header" numberOfLines={1} textBreakStrategy="simple" style={{ ...TYPE.title, fontSize: 17, color: C.foreground }}>
            {t('fir.list.title')}
          </Text>
          <Text numberOfLines={1} textBreakStrategy="simple" style={{ ...TYPE.label, fontWeight: '400', color: C.mutedForeground }}>
            {t(shown.length === 1 ? 'fir.list.caseCount_one' : 'fir.list.caseCount_other', { count: shown.length })}
          </Text>
        </View>
        <Pressable onPress={() => paneGo(selectedId ? 'replace' : 'push', '/(app)/mukadma/add-fir')} accessibilityRole="button"
          accessibilityLabel={t('fir.list.addFIR')} hitSlop={touchSlop(36)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 4, height: 36, paddingHorizontal: 12, borderRadius: SHAPE.medium, backgroundColor: C.primary }}>
          <Plus size={16} color={C.primaryForeground} />
          <Text numberOfLines={1} textBreakStrategy="simple" style={{ ...TYPE.label, fontSize: 13, color: C.primaryForeground }}>{t('fir.list.addFIR')}</Text>
        </Pressable>
      </View>
      <View style={{ paddingHorizontal: 12, paddingBottom: 8, gap: 6 }}>
        <SearchBar
          value={query}
          onChangeText={setQuery}
          placeholder={t('fir.list.searchPlaceholder')}
          variant="light"
          historyKey="mukadma-pane"
          accessibilityLabel={t('fir.list.searchAccessibility')}
          noResults={!!query.trim() && shown.length === 0}
          trailing={<FilterSearchButton count={activeFilterCount(values, groups)} onPress={() => setShowFilter(true)} accent={accent} />}
        />
        <ActiveFilterChips groups={groups} values={values}
          onRemove={(k) => { if (k === 'status') setStatus(null); else setSort('newest'); }} accent={accent} />
      </View>
      <FilterSheet
        visible={showFilter}
        groups={groups}
        values={values}
        onApply={(v) => { setStatus((v.status as Status | null) ?? null); setSort(((v.sort as SortOption | null) ?? 'newest')); }}
        onClose={() => setShowFilter(false)}
        accent={accent}
      />
      <FlatList
        data={shown}
        keyExtractor={(f) => f.id}
        renderItem={renderItem}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={12}
        windowSize={10}
        style={{ borderTopWidth: 1, borderTopColor: R.outlineVariant }}
        contentContainerStyle={{ paddingBottom: 24 }}
        ListEmptyComponent={
          <View style={{ padding: 24, alignItems: 'center', gap: 4 }}>
            <Text style={{ ...TYPE.itemTitle, color: C.foreground }}>{t('fir.list.noFIRsFound')}</Text>
            <Text style={{ ...TYPE.bodySmall, color: C.mutedForeground, textAlign: 'center' }}>
              {query || status ? t('fir.list.emptySearch') : t('fir.list.emptyDefault')}
            </Text>
          </View>
        }
      />
    </View>
  );
});
