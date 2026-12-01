import { useCallback, useEffect, useMemo, useRef, useState, memo } from 'react';
import { useTranslation } from 'react-i18next';
import { logger } from '@/lib/logger';
import { stripHtmlTags } from '@/lib/stringUtils';
import {
  ActivityIndicator, BackHandler, FlatList, Pressable, Share, Text, View,
} from 'react-native';
import { router } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { useColorScheme } from 'nativewind';
import { HighlightText } from '@/components/HighlightText';
import { AppHeader, HeaderIconBtn } from '@/components/ui/ds/AppHeader';
import { AppDrawer } from '@/components/common/AppDrawer';
import { BookMarked, Calendar, Copy, Edit2, Plus, Share2, Star, Trash2 } from 'lucide-react-native';
import { SearchBar } from '@/components/SearchBar';
import { ActiveFilterChips, FilterSearchButton, FilterSheet, activeFilterCount, type FilterGroupDef, type FilterValues } from '@/components/common/FilterSheet';
import {
  getAllGdEntries, searchGdEntries, toggleGdFavorite,
  duplicateGdEntry, deleteGdEntry, getRawangiRows, type GdEntry,
} from '@/lib/db/gdRepo';
import {
  AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle,
  AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction,
} from '@/components/ui/alert-dialog';
import { useSettingsStore } from '@/hooks/useSettingsStore';
import { useListBottomPadding } from '@/hooks/useListBottomPadding';
import { THEME } from '@/lib/theme';
import { useGoHome } from '@/lib/goHome';
import { isoToDmy as fmtDate, tsToDmy as fmtTs } from '@/lib/dateDisplay';
import { closedBy, hhmm, mayCreateGd, openRawangis, sinceLabel, type RawangiGdRow } from '@/lib/rawangiAlert';
import { appAlert } from '@/lib/appAlert';

// ─── Design Tokens ────────────────────────────────────────────────────────
const ACCENT = '#6366F1';
const GD_COLOR = '#D97706';

const TYPE_COLORS: Record<string, string> = {
  'रवानगी': '#6366F1',
  'वापसी':  '#059669',
  'तस्करा': '#DC2626',
  'अन्य':   '#6B7280',
};

// ─── Chip theme tokens (inactive state — must be readable on bg-background) ──
// Light: #F1F5F9 bg (4.5:1 on #F4F7FE) + #475569 text (7.0:1 on #F1F5F9) ✓
// Dark:  #334155 bg (3.5:1 on #0F172A) + #CBD5E1 text (7.1:1 on #334155)  ✓

const GD_TYPE_KEYS: Record<string, string> = {
  'रवानगी': 'departure',
  'वापसी':  'return',
  'तस्करा': 'taskara',
  'अन्य':   'other',
};

const FILTER_OPTIONS: { value: string; labelKey: string }[] = [
  { value: 'All',            labelKey: 'common.all' },
  { value: 'रवानगी',        labelKey: 'gd.type.departure' },
  { value: 'वापसी',         labelKey: 'gd.type.return' },
  { value: 'तस्करा',        labelKey: 'gd.type.taskara' },
  { value: 'अन्य',          labelKey: 'gd.type.other' },
  { value: 'Today',          labelKey: 'filters.today' },
  { value: 'This Week',      labelKey: 'filters.thisWeek' },
  { value: 'This Month',     labelKey: 'filters.thisMonth' },
  { value: 'Favorites',      labelKey: 'filters.favorites' },
  { value: 'Recently Added', labelKey: 'filters.recentlyAdded' },
];




// ─── GD Card ──────────────────────────────────────────────────────────────
const GdCard = memo(function GdCard({
  entry, query, highlight, typoTolerant, onPress, onFavorite, onEdit, onDuplicate, onShare, onDelete, rawangiNote,
}: {
  entry: GdEntry;
  /** रवानगी only (owner): "✓ वापसी 14:45" or "⏳ वापसी बाकी" */
  rawangiNote?: { done: boolean; text: string } | null;
  query: string;
  highlight: boolean;
  typoTolerant?: boolean;
  onPress: () => void;
  onFavorite: () => void;
  onEdit: () => void;
  onDuplicate: () => void;
  onShare: () => void;
  onDelete: () => void;
}) {
  const { colorScheme } = useColorScheme();
  const { t } = useTranslation();
  const palette = THEME[colorScheme === 'dark' ? 'dark' : 'light'];
  const typeColor = TYPE_COLORS[entry.gd_type] ?? '#6B7280';
  const rawPreview = stripHtmlTags(entry.vivran_content);
  const preview = rawPreview.replace(/\s+/g, ' ').trim().slice(0, 100);

  return (
    <Pressable
      onPress={onPress}
      className="bg-card border border-border rounded-2xl p-4 gap-3 active:opacity-75"
      style={{ borderCurve: 'continuous' }}
    >
      {/* Top row */}
      <View className="flex-row items-start gap-3">
        <View
          className="w-10 h-10 rounded-xl items-center justify-center mt-0.5"
          style={{ backgroundColor: `${typeColor}15` }}
        >
          <BookMarked size={17} color={typeColor} />
        </View>
        <View className="flex-1 gap-1" style={{ minWidth: 0 }}>
          <View className="flex-row items-center gap-2">
            <View
              className="self-start rounded-full px-2.5 py-1"
              style={{ backgroundColor: `${typeColor}15` }}
            >
              <Text textBreakStrategy="simple" className="text-xs font-semibold" style={{ color: typeColor }}>
                {GD_TYPE_KEYS[entry.gd_type] ? t('gd.type.' + GD_TYPE_KEYS[entry.gd_type]) : entry.gd_type}
              </Text>
            </View>
            {rawangiNote ? (
              <View className="rounded-full px-2.5 py-1" style={{ backgroundColor: rawangiNote.done ? '#16A34A1A' : '#D977061F' }}>
                <Text textBreakStrategy="simple" className="text-xs font-semibold" style={{ color: rawangiNote.done ? (colorScheme === 'dark' ? '#4ADE80' : '#15803D') : (colorScheme === 'dark' ? '#FBBF24' : '#B45309') }}>
                  {rawangiNote.text}
                </Text>
              </View>
            ) : null}
            {entry.ta_da_flag === 1 && (
              <View className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-1 dark:bg-amber-500/15 dark:border-amber-500/30">
                <Text textBreakStrategy="simple" className="text-xs font-medium text-amber-700 dark:text-amber-300">TA/DA</Text>
              </View>
            )}
          </View>
          <View className="flex-row items-center gap-1">
            <Calendar size={11} color={palette.mutedForeground} />
            <Text className="text-xs text-muted-foreground">{fmtDate(entry.preparation_date)}</Text>
          </View>
        </View>
        {/* Star: 36×36dp container + hitSlop 4 = 44dp minimum touch target */}
        <Pressable
          onPress={onFavorite}
          className="items-center justify-center active:opacity-60"
          style={{ width: 36, height: 36 }}
          hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
          accessibilityRole="button"
          accessibilityLabel={entry.is_favorite ? t('gd.card.removeFromFavorites') : t('gd.card.addToFavorites')}
        >
          <Star
            size={18}
            color={entry.is_favorite ? GD_COLOR : palette.mutedForeground}
            fill={entry.is_favorite ? GD_COLOR : 'none'}
          />
        </Pressable>
      </View>

      {/* Vivran preview */}
      {preview.length > 0 && (
        highlight ? (
          <HighlightText
            text={preview + (rawPreview.length > 100 ? '…' : '')}
            query={query}
            style={{ fontSize: 14, lineHeight: 20, color: palette.cardForeground }}
            numberOfLines={2}
            typoTolerant={typoTolerant}
          />
        ) : (
          <Text style={{ fontSize: 14, lineHeight: 20, color: palette.cardForeground }} numberOfLines={2}>
            {preview + (rawPreview.length > 100 ? '…' : '')}
          </Text>
        )
      )}

      {/* Footer */}
      <View className="flex-row items-center justify-between pt-1 border-t border-border/50">
        <Text className="text-xs text-muted-foreground">
          {t('gd.card.modified', { date: fmtTs(entry.updated_at) })}
        </Text>
        {/* Action buttons: 36×36dp + hitSlop 4 = 44dp minimum touch target each */}
        <View className="flex-row items-center gap-1">
          <Pressable
            onPress={onEdit}
            className="w-9 h-9 rounded-lg items-center justify-center active:opacity-60"
            style={{ backgroundColor: '#6366F110' }}
            hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
            accessibilityRole="button"
            accessibilityLabel={t('gd.card.editAccessibility')}
          >
            <Edit2 size={14} color="#6366F1" />
          </Pressable>
          <Pressable
            onPress={onDuplicate}
            className="w-9 h-9 rounded-lg items-center justify-center active:opacity-60"
            style={{ backgroundColor: '#05966910' }}
            hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
            accessibilityRole="button"
            accessibilityLabel={t('gd.card.duplicateAccessibility')}
          >
            <Copy size={14} color="#059669" />
          </Pressable>
          <Pressable
            onPress={onShare}
            className="w-9 h-9 rounded-lg items-center justify-center active:opacity-60"
            style={{ backgroundColor: '#0891B210' }}
            hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
            accessibilityRole="button"
            accessibilityLabel={t('gd.card.shareAccessibility')}
          >
            <Share2 size={14} color="#0891B2" />
          </Pressable>
          <Pressable
            onPress={onDelete}
            className="w-9 h-9 rounded-lg items-center justify-center active:opacity-60"
            style={{ backgroundColor: '#DC262610' }}
            hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
            accessibilityRole="button"
            accessibilityLabel={t('gd.card.deleteAccessibility')}
          >
            <Trash2 size={14} color={palette.destructive} />
          </Pressable>
        </View>
      </View>
    </Pressable>
  );
});

// ─── Main Screen ──────────────────────────────────────────────────────────
export default function GdScreen() {
  const { colorScheme } = useColorScheme();
  const { t } = useTranslation();
  const palette = THEME[colorScheme === 'dark' ? 'dark' : 'light'];
  const listPaddingBottom = useListBottomPadding();
  const { settings } = useSettingsStore();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [entries, setEntries] = useState<GdEntry[]>([]);
  const [query, setQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState('All');
  const [showFilters, setShowFilters] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<GdEntry | null>(null);
  // रवानगी → वापसी (owner): open रवानगी strip + "✓ वापसी hh:mm" on रवानगी cards
  const [rawRows, setRawRows] = useState<RawangiGdRow[]>([]);
  const openRaw = useMemo(() => openRawangis(rawRows), [rawRows]);
  const closedMap = useMemo(() => closedBy(rawRows), [rawRows]);
  const openIds = useMemo(() => new Set(openRaw.map((o) => o.id)), [openRaw]);

  const searchTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadData = useCallback(async (q = query, filter = activeFilter) => {
    try {
      const results = q.trim() || filter !== 'All'
        ? await searchGdEntries(q, filter, settings.typoTolerance ? { typoTolerance: true } : undefined)
        : await getAllGdEntries();
      setEntries(results);
      setRawRows(await getRawangiRows().catch(() => []));
    } catch (e) {
      logger.warn('[GD] Load error:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [settings.typoTolerance]);

  // BUG-C2a FIX: useFocusEffect must NOT depend on query/activeFilter.
  // Previously [loadData, query, activeFilter] caused a new loadData ref on
  // every keystroke, re-registering useFocusEffect and firing a second DB
  // load alongside the debounced handleSearch — double-load per keystroke.
  // Now useFocusEffect depends only on the stable loadData (empty deps),
  // and always reads the current values via function arguments from state.
  const queryRef = useRef(query);
  const activeFilterRef = useRef(activeFilter);
  useEffect(() => { queryRef.current = query; }, [query]);
  useEffect(() => { activeFilterRef.current = activeFilter; }, [activeFilter]);

  const firstLoadRef = useRef(true);
  useFocusEffect(useCallback(() => {
    // Spinner only on the first load; later visits refresh in place so the
    // list isn't torn down (keeps scroll position, no flash).
    if (firstLoadRef.current) { firstLoadRef.current = false; setLoading(true); }
    loadData(queryRef.current, activeFilterRef.current);
  }, [loadData]));

  const goHome = useGoHome();
  // Back → Dashboard: module root screens always return to home, never exit app.
  useFocusEffect(useCallback(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      goHome(); // back to the Home below (no new Home) — src/lib/goHome.ts
      return true;
    });
    return () => sub.remove();
  }, [goHome]));

  const handleSearch = (text: string) => {
    setQuery(text);
    if (searchTimeout.current) clearTimeout(searchTimeout.current);
    if (settings.instantSearch) {
      searchTimeout.current = setTimeout(() => loadData(text, activeFilter), 300);
    }
  };

  // Submit-only mode (instantSearch OFF): fires immediately on Enter/Done,
  // bypassing the debounce — same pattern as nyayalay handleSubmitSearch.
  const handleSearchSubmit = useCallback(async () => {
    if (!query.trim()) return;
    if (searchTimeout.current) clearTimeout(searchTimeout.current);
    try {
      const results = await searchGdEntries(
        query,
        activeFilter,
        settings.typoTolerance ? { typoTolerance: true } : undefined,
      );
      setEntries(results);
    } catch (e) {
      logger.warn('[GD] Submit search error:', e);
    }
  }, [query, activeFilter, settings.typoTolerance]);

  const handleFilter = (f: string) => {
    setActiveFilter(f);
    setShowFilters(false);
    loadData(query, f);
  };

  // Design C (owner): the same single filter (one choice at a time) in the filter sheet.
  const filterGroups = useMemo<FilterGroupDef[]>(() => [{
    key: 'f', label: t('common.filter'),
    options: FILTER_OPTIONS.filter((o) => o.value !== 'All').map((o) => ({ value: o.value, label: t(o.labelKey) })),
  }], [t]);
  const filterValues = useMemo<FilterValues>(() => ({ f: activeFilter === 'All' ? null : activeFilter }), [activeFilter]);

  const handleFavorite = async (entry: GdEntry) => {
    await toggleGdFavorite(entry.id, entry.is_favorite);
    setEntries((prev) =>
      prev.map((e) => e.id === entry.id ? { ...e, is_favorite: entry.is_favorite ? 0 : 1 } : e)
    );
  };

  const handleDuplicate = async (entry: GdEntry) => {
    // रवानगी चल रही हो तो नई GD सिर्फ़ वापसी (owner) — a copy is a new GD too
    if (!mayCreateGd(entry.gd_type, openRaw)) {
      appAlert('⚠️ रवानगी चल रही है — पहले वापसी करें', `${hhmm(openRaw[0].at)} बजे की रवानगी की वापसी GD अभी नहीं लिखी। रवानगी के बाद अगली GD सिर्फ़ "वापसी" ही सेव होगी।`, [
        { text: 'रद्द करें', style: 'cancel' },
        { text: 'वापसी लिखें', onPress: () => router.push('/(app)/gd/add-gd?type=वापसी' as never) },
      ]);
      return;
    }
    await duplicateGdEntry(entry.id);
    loadData(query, activeFilter);
  };

  const handleShare = async (entry: GdEntry) => {
    const text = `GD Type: ${entry.gd_type}\nDate: ${fmtDate(entry.preparation_date)}\n\n${stripHtmlTags(entry.vivran_content)}`;
    try {
      await Share.share({ message: text, title: `GD – ${entry.gd_type}` });
    } catch { /* cancelled */ }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    await deleteGdEntry(deleteTarget.id);
    setEntries((prev) => prev.filter((e) => e.id !== deleteTarget.id));
    setDeleteTarget(null);
  };

  // renderGdItem: hoisted from renderItem prop (Rules of Hooks fix).
  // stripHtmlTags is now applied inside GdCard on vivran_content before slicing
  // for preview text (rawPreview), so the list card always shows clean plain text.
  const renderGdItem = useCallback(({ item }: { item: GdEntry }) => (
    <GdCard
      entry={item}
      query={query}
      highlight={settings.highlightMatches}
      typoTolerant={settings.typoTolerance}
      onPress={() => router.push(`/(app)/gd/${item.id}` as never)}
      onFavorite={() => handleFavorite(item)}
      onEdit={() => router.push(`/(app)/gd/add-gd?editId=${item.id}` as never)}
      onDuplicate={() => handleDuplicate(item)}
      onShare={() => handleShare(item)}
      onDelete={() => setDeleteTarget(item)}
      rawangiNote={item.gd_type !== 'रवानगी' ? null
        : openIds.has(item.id) ? { done: false, text: '⏳ वापसी बाकी' }
        : closedMap.get(item.id) ? { done: true, text: `✓ वापसी ${hhmm(closedMap.get(item.id)!)}` } : null}
    />
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ), [query, settings.highlightMatches, settings.typoTolerance, handleFavorite, handleDuplicate, handleShare, openIds, closedMap]);

  return (
    <View className="flex-1 bg-background">
      <AppDrawer visible={drawerOpen} onClose={() => setDrawerOpen(false)} />
      <AppHeader
        title={t('gd.list.title')}
        subtitle={loading ? t('common.loading') : t('gd.list.entryCount', { count: entries.length })}
        onMenuPress={() => setDrawerOpen(true)}
        actions={
          <HeaderIconBtn
            icon={Plus}
            onPress={() => router.push('/(app)/gd/add-gd' as never)}
            label={t('gd.list.addGd')}
            color={GD_COLOR}
          />
        }
      />

      {/* Toolbar */}
      <View className="px-4 pt-3 pb-2 gap-2 bg-background border-b border-border">
        <SearchBar
          value={query}
          noResults={!loading && !!query.trim() && entries.length === 0}
          onChangeText={handleSearch}
          onSubmitEditing={handleSearchSubmit}
          placeholder={t('gd.list.searchPlaceholder')}
          variant="light"
          returnKeyType="search"
          accessibilityLabel={t('gd.list.searchAccessibility')}
          trailing={<FilterSearchButton count={activeFilterCount(filterValues)} onPress={() => setShowFilters(true)} accent={GD_COLOR} />}
        />
        <ActiveFilterChips groups={filterGroups} values={filterValues} onRemove={() => handleFilter('All')} accent={GD_COLOR} />
        {openRaw[0] ? (
          <Pressable
            onPress={() => router.push('/(app)/gd/add-gd?type=वापसी' as never)}
            accessibilityRole="button"
            accessibilityLabel="रवानगी जारी, वापसी लिखें"
            style={{
              flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10,
              borderColor: colorScheme === 'dark' ? '#FBBF2499' : '#F59E0B', backgroundColor: colorScheme === 'dark' ? '#78350F55' : '#FEF3C7',
            }}
          >
            <Text style={{ fontSize: 16 }}>🚓</Text>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontSize: 14, fontWeight: '700', color: colorScheme === 'dark' ? '#FBBF24' : '#B45309' }}>
                {`रवानगी जारी · ${sinceLabel(openRaw[0].at, new Date())}`}
              </Text>
              {openRaw[0].heading ? (
                <Text numberOfLines={1} style={{ fontSize: 12, color: palette.mutedForeground }}>{`${hhmm(openRaw[0].at)} बजे · ${openRaw[0].heading}`}</Text>
              ) : null}
            </View>
            <Text style={{ fontSize: 13, fontWeight: '700', color: colorScheme === 'dark' ? '#60A5FA' : '#2563EB' }}>वापसी लिखें ›</Text>
          </Pressable>
        ) : null}
      </View>

      <FilterSheet
        visible={showFilters}
        groups={filterGroups}
        values={filterValues}
        onApply={(v) => handleFilter((v.f as string | null) ?? 'All')}
        onClose={() => setShowFilters(false)}
        accent={GD_COLOR}
      />

      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color={GD_COLOR} />
        </View>
      ) : (
        <FlatList keyboardShouldPersistTaps="handled"
          data={entries}
          keyExtractor={(item) => item.id}
          initialNumToRender={10}
          maxToRenderPerBatch={5}
          windowSize={10}
          removeClippedSubviews
          contentContainerStyle={{ paddingBottom: listPaddingBottom }}
          contentContainerClassName="px-6 py-4 gap-3"
          showsVerticalScrollIndicator={false}
          contentInsetAdjustmentBehavior="automatic"
          refreshing={refreshing}
          onRefresh={() => { setRefreshing(true); loadData(); }}
          renderItem={renderGdItem}
          ListEmptyComponent={
            <View className="items-center justify-center py-24 gap-4">
              <View
                className="w-16 h-16 rounded-2xl items-center justify-center"
                style={{ backgroundColor: `${GD_COLOR}15` }}
              >
                <BookMarked size={30} color={GD_COLOR} />
              </View>
              <Text className="text-base font-semibold text-foreground">
                {query.trim() || activeFilter !== 'All' ? t('gd.list.noEntriesFound') : t('gd.list.noEntriesYet')}
              </Text>
              <Text className="text-sm text-muted-foreground text-center px-10">
                {query.trim() || activeFilter !== 'All'
                  ? t('gd.list.noEntriesFoundHint')
                  : t('gd.list.noEntriesYetHint')}
              </Text>
            </View>
          }
        />
      )}

      {/* Delete confirmation */}
      <AlertDialog
        open={deleteTarget !== null}
        onOpenChange={(v) => { if (!v) setDeleteTarget(null); }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('gd.dialog.deleteTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('gd.dialog.deleteDesc', {
                type: GD_TYPE_KEYS[deleteTarget?.gd_type ?? ''] ? t('gd.type.' + GD_TYPE_KEYS[deleteTarget?.gd_type ?? '']) : (deleteTarget?.gd_type ?? ''),
                date: deleteTarget ? fmtDate(deleteTarget.preparation_date) : '',
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onPress={() => setDeleteTarget(null)}>
              <Text>{t('common.cancel')}</Text>
            </AlertDialogCancel>
            <AlertDialogAction onPress={handleDeleteConfirm} className="bg-destructive">
              <Text className="text-destructive-foreground font-semibold">{t('common.delete')}</Text>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </View>
  );
}
