import { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, FlatList, Pressable, ScrollView, Text, TextInput, View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { router } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { ChevronDown, ClipboardList, Edit2, Plus, Trash2, X } from 'lucide-react-native';
import { useColorScheme } from 'nativewind';
import { THEME } from '@/lib/theme';
import { SearchBar } from '@/components/SearchBar';
import { ActiveFilterChips, FilterSearchButton, FilterSheet, activeFilterCount, type FilterGroupDef, type FilterValues } from '@/components/common/FilterSheet';
import { HighlightText } from '@/components/HighlightText';
import { AppHeader, HeaderIconBtn } from '@/components/ui/ds/AppHeader';
import {
  getAllChecklistItems, deleteChecklistItemM2M,
  type ChecklistItemM2M,
} from '@/lib/db/checklistRepo';
import { SourceBadge } from '@/components/common/SourceBadge';
import {
  AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle,
  AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction,
} from '@/components/ui/alert-dialog';
import { matchesQuery } from '@/lib/searchUtils';
import { crimeTypeLabel, getFlatCrimeTypes } from '@/lib/db/checklistRepo';
import { crimeEmoji, crimeShortName, crimeTypeCounts, itemCrimePills, itemsOfCrime } from '@/lib/knowledge/crimeTypeGrid';
import { tsToDmy } from '@/lib/dateDisplay';
import { AppSheet } from '@/components/common/AppSheet';
import {
  PRIORITY_KINDS, PRIORITY_LABEL, checklistRows, groupCrimes, priorityCounts, priorityOf, stepFormatOf,
  type ChecklistRow, type PriorityKind,
} from '@/lib/knowledge/checklistView';

const COLOR = '#0891B2';
// Priority colours (strip, badge, pills) — light / dark.
const PRIORITY_LIGHT: Record<PriorityKind, string> = { MANDATORY: '#DC2626', CONDITIONAL: '#D97706', RECOMMENDED: '#2563EB' };
const PRIORITY_DARK: Record<PriorityKind, string> = { MANDATORY: '#F87171', CONDITIONAL: '#FBBF24', RECOMMENDED: '#60A5FA' };
const PRIORITY_EMOJI: Record<PriorityKind, string> = { MANDATORY: '🔴', CONDITIONAL: '🟠', RECOMMENDED: '🔵' };
/** description longer than this gets "और पढ़ें" (2 lines ≈ 80 letters on a phone) */
const DESC_MORE_AT = 80;

const SOURCE_FILTERS = ['All', 'System', 'User'] as const;
type SourceFilter = (typeof SOURCE_FILTERS)[number];

// ─── Item card ─────────────────────────────────────────────────────────────────
// Owner (sample of 8 ideas approved): priority strip on the left + badge, ⚖️ धारा chip, "⚠ कब:" line, 2-line description with
// "और पढ़ें ▾", "📄 प्रारूप भरें" when the step has a format; crime-type pills only while no crime type is chosen.
function ItemCard({
  item, query, hideCrimes, onEdit, onDelete,
}: {
  item: ChecklistItemM2M;
  query: string;
  hideCrimes: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { colorScheme } = useColorScheme();
  const dark = colorScheme === 'dark';
  const C = dark ? THEME.dark : THEME.light;
  const COLOR = dark ? '#22D3EE' : '#0891B2';
  const P = dark ? PRIORITY_DARK : PRIORITY_LIGHT;
  const isSystem = item.source === 'system';
  const pri = priorityOf(item.priority);
  const priColor = pri ? P[pri] : C.border;
  const cond = String(item.condition_note ?? '').trim();
  const law = String(item.legal_basis ?? '').trim();
  const desc = String(item.brief_description ?? '').trim();
  const fmt = stepFormatOf(item);
  const [descOpen, setDescOpen] = useState(false);
  // Group pairs by crime_type for compact display
  const grouped = item.pairs.reduce<Record<string, string[]>>((acc, p) => {
    if (!acc[p.crimeType]) acc[p.crimeType] = [];
    if (p.subType) acc[p.crimeType].push(p.subType);
    return acc;
  }, {});
  const crimeTypes = Object.keys(grouped);
  // Owner (design B): crime types as short-name pills in 2 equal columns, first 6 + "+n और ▾"; every type → "🌐 सभी अपराध प्रकार"
  const [showAllTypes, setShowAllTypes] = useState(false);
  const pillSet = itemCrimePills(crimeTypes, getFlatCrimeTypes().length);
  const visibleTypes = showAllTypes ? [...pillSet.shown, ...pillSet.more] : pillSet.shown;

  return (
    <View
      className="bg-card border border-border rounded-2xl"
      style={{ borderCurve: 'continuous', borderLeftWidth: 4, borderLeftColor: priColor, paddingVertical: 12, paddingRight: 14, paddingLeft: 12, gap: 8 }}
    >
      <View className="flex-row items-start gap-3">
        <View className="flex-1" style={{ minWidth: 0, gap: 5 }}>
          <HighlightText text={item.task_name} query={query} style={{ fontSize: 14.5, fontWeight: '700', lineHeight: 21 }} numberOfLines={2} />
          {(pri || law) ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {pri ? (
                <View style={{ borderRadius: 999, paddingHorizontal: 8, paddingVertical: 1, backgroundColor: `${P[pri]}22` }}>
                  <Text style={{ fontSize: 11, fontWeight: '800', color: P[pri] }}>{PRIORITY_LABEL[pri]}</Text>
                </View>
              ) : null}
              {law ? (
                <View style={{ borderRadius: 999, paddingHorizontal: 8, paddingVertical: 1, borderWidth: 1, borderColor: C.border }}>
                  <Text style={{ fontSize: 11, fontWeight: '700', color: C.mutedForeground }}>{`⚖️ ${law}`}</Text>
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
        {!isSystem && (
          <View className="flex-row gap-1">
            <Pressable
              onPress={onEdit}
              className="w-7 h-7 rounded-lg items-center justify-center active:opacity-60"
              style={{ backgroundColor: `${C.primary}15` }}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            >
              <Edit2 size={13} color={C.primary} />
            </Pressable>
            <Pressable
              onPress={onDelete}
              className="w-7 h-7 rounded-lg items-center justify-center active:opacity-60"
              style={{ backgroundColor: `${C.destructive}15` }}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            >
              <Trash2 size={13} color={C.destructive} />
            </Pressable>
          </View>
        )}
      </View>

      {cond ? (
        <View style={{ borderRadius: 8, paddingHorizontal: 9, paddingVertical: 5, backgroundColor: `${P.CONDITIONAL}22` }}>
          <Text style={{ fontSize: 12.5, fontWeight: '700', color: P.CONDITIONAL }}>{`⚠ कब: ${cond}`}</Text>
        </View>
      ) : null}

      {desc ? (
        <View>
          <Text className="text-muted-foreground" style={{ fontSize: 13, lineHeight: 20 }} numberOfLines={descOpen ? undefined : 2}>{desc}</Text>
          {desc.length > DESC_MORE_AT ? (
            <Pressable onPress={() => setDescOpen((v) => !v)} hitSlop={{ top: 6, bottom: 6 }} style={{ alignSelf: 'flex-start', marginTop: 2 }}>
              <Text style={{ fontSize: 12, fontWeight: '800', color: COLOR }}>{descOpen ? 'कम दिखाएँ ▴' : 'और पढ़ें ▾'}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {fmt ? (
        <Pressable
          onPress={() => router.push(`/(app)/formats/fill?formatId=${encodeURIComponent(fmt.id)}` as never)}
          accessibilityRole="button"
          style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderColor: C.primary, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 }}
        >
          <Text style={{ fontSize: 12.5, fontWeight: '800', color: C.primary }}>{fmt.label ? `📄 प्रारूप भरें · ${fmt.label}` : '📄 प्रारूप भरें'}</Text>
        </Pressable>
      ) : null}

      {/* Linked crime types (owner, design B): short names in 2 equal columns, first 6 + "+n और ▾" — hidden while one type is chosen */}
      {!hideCrimes && crimeTypes.length > 0 && (
        <View style={{ gap: 6 }}>
          <Text className="text-muted-foreground" style={{ fontSize: 11.5, fontWeight: '700' }}>
            {`🔗 ${String(crimeTypes.length).padStart(2, '0')} अपराध प्रकारों में`}
          </Text>
          {pillSet.all ? (
            <View style={{ alignSelf: 'flex-start', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: `${C.primary}18` }}>
              <Text textBreakStrategy="simple" numberOfLines={1} style={{ fontSize: 12, fontWeight: '600', color: C.primary }}>🌐 सभी अपराध प्रकार</Text>
            </View>
          ) : (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 6 }}>
              {visibleTypes.map((ct) => {
                const subs = grouped[ct] ?? [];
                const name = crimeShortName(ct) || crimeTypeLabel(ct);
                return (
                  <View
                    key={ct}
                    style={{ width: '49%', flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: `${COLOR}15` }}
                  >
                    <Text style={{ fontSize: 12 }}>{crimeEmoji(ct)}</Text>
                    <Text textBreakStrategy="simple" numberOfLines={1} ellipsizeMode="tail" style={{ flex: 1, fontSize: 12, fontWeight: '600', color: COLOR }}>
                      {subs.length > 0 ? `${name} · ${subs.join(', ')}` : name}
                    </Text>
                  </View>
                );
              })}
              {pillSet.more.length > 0 && (
                <Pressable
                  onPress={() => setShowAllTypes((v) => !v)}
                  style={{ width: '49%', alignItems: 'center', justifyContent: 'center', borderRadius: 10, paddingVertical: 4, borderWidth: 1, borderStyle: 'dashed', borderColor: COLOR }}
                  accessibilityLabel={showAllTypes ? 'कम दिखाएँ' : `${pillSet.more.length} और अपराध प्रकार`}
                >
                  <Text style={{ fontSize: 12, fontWeight: '600', color: COLOR }}>
                    {showAllTypes ? 'कम दिखाएँ ▴' : `+${pillSet.more.length} और ▾`}
                  </Text>
                </Pressable>
              )}
            </View>
          )}
        </View>
      )}

      <View className="flex-row items-center justify-between border-t border-border/50 pt-2">
        <SourceBadge source={item.source ?? 'user'} size="xs" />
        <Text className="text-xs text-muted-foreground">
          {tsToDmy(item.updated_at)}
        </Text>
      </View>
    </View>
  );
}

// ─── Main screen ───────────────────────────────────────────────────────────────
export default function ChecklistsIndexScreen() {
  const { t } = useTranslation();
  const { colorScheme } = useColorScheme();
  const C = colorScheme === 'dark' ? THEME.dark : THEME.light;
  const COLOR = colorScheme === 'dark' ? '#22D3EE' : '#0891B2';
  const [allItems, setAllItems]         = useState<ChecklistItemM2M[]>([]);
  const [filtered, setFiltered]         = useState<ChecklistItemM2M[]>([]);
  const [loading, setLoading]           = useState(true);
  const [query, setQuery]               = useState('');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('All');
  const [deleteTarget, setDeleteTarget] = useState<ChecklistItemM2M | null>(null);
  // अपराध प्रकार grid (owner, ज्ञानकोष new layout part 7): one type → only its items, shown as numbered steps
  const [crime, setCrime] = useState<string | null>(null);
  const [prioFilter, setPrioFilter] = useState<PriorityKind | ''>('');
  const [crimeSheet, setCrimeSheet] = useState(false);
  const [crimeQuery, setCrimeQuery] = useState('');
  const crimes = useMemo(() => crimeTypeCounts(allItems), [allItems]);
  const shown = useMemo(() => itemsOfCrime(filtered, crime), [filtered, crime]);

  const applyFilters = (data: ChecklistItemM2M[], q: string, sf: SourceFilter) => {
    let result = data;
    if (sf === 'System') result = result.filter((i) => i.source === 'system');
    else if (sf === 'User') result = result.filter((i) => i.source !== 'system');
    if (q.trim()) {
      result = result.filter((i) => matchesQuery(q, i.task_name, i.brief_description,
        i.pairs.map((p) => `${p.crimeType} ${p.subType}`).join(' ')));
    }
    return result;
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const items = await getAllChecklistItems();
      setAllItems(items);
      setFiltered(applyFilters(items, query, sourceFilter));
    } finally {
      setLoading(false);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handleSearch = (text: string) => {
    setQuery(text);
    if (searchTimer.current) clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => {
      setFiltered(applyFilters(allItems, text, sourceFilter));
    }, 300);
  };

  const handleSourceFilter = (sf: SourceFilter) => {
    setSourceFilter(sf);
    setFiltered(applyFilters(allItems, query, sf));
  };

  // Design C filter sheet: System / User (same rule as the old chips).
  const [showFilterSheet, setShowFilterSheet] = useState(false);
  const filterGroups: FilterGroupDef[] = [{
    key: 'source', label: t('filter.type', 'प्रकार'),
    options: [{ value: 'System', label: t('knowledge.checklist.filterSystem') }, { value: 'User', label: t('knowledge.checklist.filterUser') }],
  }];
  const filterValues: FilterValues = { source: sourceFilter === 'All' ? null : sourceFilter };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    await deleteChecklistItemM2M(deleteTarget.id);
    const next = allItems.filter((i) => i.id !== deleteTarget.id);
    setAllItems(next);
    setFiltered(applyFilters(next, query, sourceFilter));
    setDeleteTarget(null);
  };

  // Rows: a chosen crime → phase heads ① ② ③ ④ + numbered steps; priority pill filter on top (owner's sample).
  const rows = useMemo(() => checklistRows(shown, crime, prioFilter), [shown, crime, prioFilter]);
  const prioCounts = useMemo(() => priorityCounts(shown), [shown]);
  const crimeTotal = (id: string | null) => (id ? crimes.find((c) => c.id === id)?.count ?? 0 : allItems.length);

  const renderItem = useCallback(
    ({ item: row }: { item: ChecklistRow<ChecklistItemM2M> }) => {
      if (row.kind === 'head') {
        return (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 }}>
            <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: COLOR, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontSize: 13, fontWeight: '800', color: '#FFFFFF' }}>{row.num}</Text>
            </View>
            <Text style={{ flex: 1, fontSize: 14.5, fontWeight: '800', color: C.foreground }}>{row.title}</Text>
            <Text style={{ fontSize: 12, fontWeight: '600', color: C.mutedForeground }}>{`${row.count} काम`}</Text>
          </View>
        );
      }
      const item = row.item;
      const card = (
        <ItemCard
          item={item}
          query={query}
          hideCrimes={!!crime}
          onEdit={() => router.push(`/(app)/knowledge/checklists/add-checklist?editId=${item.id}` as never)}
          onDelete={() => setDeleteTarget(item)}
        />
      );
      if (!row.step) return card;
      // timeline: step number (inside its phase) + line down to the next step
      return (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ alignItems: 'center', width: 28 }}>
            <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: COLOR, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center', marginTop: 12 }}>
              <Text style={{ fontSize: 11.5, fontWeight: '800', color: COLOR }}>{row.step}</Text>
            </View>
            <View style={{ flex: 1, width: 2, backgroundColor: C.border, marginTop: 4, marginBottom: -16 }} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>{card}</View>
        </View>
      );
    },
    [query, crime, COLOR, C.border, C.card, C.foreground, C.mutedForeground]
  );

  const P = colorScheme === 'dark' ? PRIORITY_DARK : PRIORITY_LIGHT;
  const pill = (key: string, label: string, n: number, on: boolean, color: string, onPress: () => void) => (
    <Pressable
      key={key}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, borderWidth: 1, paddingHorizontal: 11, paddingVertical: 5,
        borderColor: on ? color : C.border, backgroundColor: on ? `${color}1F` : C.card }}
    >
      <Text numberOfLines={1} style={{ fontSize: 12.5, fontWeight: '700', color: on ? color : C.foreground }}>{label}</Text>
      <Text style={{ fontSize: 12.5, fontWeight: '800', color: on ? color : C.mutedForeground }}>{n}</Text>
    </Pressable>
  );

  // Sticky part under the search box: crime dropdown (owner chose C) + priority pills.
  const stickyControls = (
    <View style={{ gap: 8 }}>
      {crimes.length ? (
        <Pressable
          onPress={() => { setCrimeQuery(''); setCrimeSheet(true); }}
          accessibilityRole="button"
          accessibilityLabel="अपराध प्रकार चुनें"
          style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: crime ? COLOR : C.border, backgroundColor: C.card, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 }}
        >
          <Text style={{ fontSize: 12.5, fontWeight: '600', color: C.mutedForeground }}>🔎 अपराध प्रकार:</Text>
          <Text numberOfLines={1} style={{ flex: 1, fontSize: 14, fontWeight: '700', color: C.foreground }}>
            {`${crime ? crimeEmoji(crime) : '📋'} ${crime ? crimeTypeLabel(crime) : 'सभी'} · ${crimeTotal(crime)}`}
          </Text>
          {crime ? (
            <Pressable onPress={() => setCrime(null)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} accessibilityLabel="अपराध प्रकार हटाएँ">
              <X size={16} color={C.mutedForeground} />
            </Pressable>
          ) : null}
          <ChevronDown size={18} color={C.mutedForeground} />
        </Pressable>
      ) : null}
      {shown.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 6 }}>
          {pill('all', 'सभी', shown.length, !prioFilter, COLOR, () => setPrioFilter(''))}
          {PRIORITY_KINDS.map((k) => pill(k, `${PRIORITY_EMOJI[k]} ${PRIORITY_LABEL[k]}`, prioCounts[k], prioFilter === k, P[k], () => setPrioFilter(prioFilter === k ? '' : k)))}
        </ScrollView>
      ) : null}
    </View>
  );

  const crimeGroups = useMemo(() => {
    const q = crimeQuery.trim();
    const list = q ? crimes.filter((c) => matchesQuery(q, crimeTypeLabel(c.id), crimeShortName(c.id))) : crimes;
    return groupCrimes(list);
  }, [crimes, crimeQuery]);
  const crimeRow = (id: string, count: number) => {
    const on = (crime ?? '') === id;
    return (
      <Pressable
        key={id || 'all'}
        onPress={() => { setCrime(id || null); setCrimeSheet(false); }}
        accessibilityRole="button"
        accessibilityState={{ selected: on }}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11, paddingHorizontal: 10, borderRadius: 10, backgroundColor: on ? `${COLOR}1A` : 'transparent' }}
      >
        <Text style={{ fontSize: 16 }}>{id ? crimeEmoji(id) : '📋'}</Text>
        <Text style={{ flex: 1, fontSize: 14, fontWeight: on ? '700' : '500', color: on ? COLOR : C.foreground }}>{id ? crimeTypeLabel(id) : 'सभी'}</Text>
        <View style={{ borderRadius: 999, paddingHorizontal: 8, paddingVertical: 1, backgroundColor: C.muted }}>
          <Text style={{ fontSize: 12, color: C.mutedForeground }}>{count}</Text>
        </View>
      </Pressable>
    );
  };

  return (
    <View className="flex-1 bg-background">
      <AppHeader
        title={t('knowledge.checklist.listTitle')}
        subtitle={t('knowledge.checklist.listSubtitle')}
        showBack
        actions={
          <HeaderIconBtn
            icon={Plus}
            onPress={() => router.push('/(app)/knowledge/checklists/add-checklist' as never)}
            label={t('knowledge.checklist.addItem')}
            color={C.primary}
          />
        }
      />

      <View className="px-4 pt-3 pb-2 gap-2 border-b border-border bg-background">
        {/* Search + filter (design C, owner) */}
        <SearchBar
          value={query}
          onChangeText={handleSearch}
          placeholder={t('knowledge.checklist.searchPlaceholder')}
          variant="navy"
          accessibilityLabel={t('knowledge.checklist.searchAccessibility')}
          trailing={<FilterSearchButton count={activeFilterCount(filterValues)} onPress={() => setShowFilterSheet(true)} accent={COLOR} />}
        />
        <ActiveFilterChips groups={filterGroups} values={filterValues} onRemove={() => handleSourceFilter('All')} accent={COLOR} />
        {stickyControls}
      </View>

      <AppSheet visible={crimeSheet} onClose={() => setCrimeSheet(false)} title="अपराध प्रकार चुनें" height={0.8}>
        <TextInput
          value={crimeQuery}
          onChangeText={setCrimeQuery}
          placeholder="खोजें… जैसे दहेज"
          placeholderTextColor={C.mutedForeground}
          style={{ borderWidth: 1, borderColor: C.border, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, fontSize: 14, color: C.foreground, backgroundColor: C.background, marginBottom: 6 }}
        />
        {crimeQuery.trim() ? null : crimeRow('', allItems.length)}
        {crimeGroups.map((g) => (
          <View key={g.title}>
            <Text style={{ fontSize: 11.5, fontWeight: '800', color: C.mutedForeground, paddingHorizontal: 10, paddingTop: 10, paddingBottom: 4 }}>{g.title}</Text>
            {g.items.map((c) => crimeRow(c.id, c.count))}
          </View>
        ))}
        {crimeGroups.length === 0 ? (
          <Text style={{ textAlign: 'center', color: C.mutedForeground, paddingVertical: 20 }}>कुछ नहीं मिला</Text>
        ) : null}
      </AppSheet>

      <FilterSheet
        visible={showFilterSheet}
        groups={filterGroups}
        values={filterValues}
        onApply={(v) => handleSourceFilter(((v.source as SourceFilter | null) ?? 'All'))}
        onClose={() => setShowFilterSheet(false)}
        accent={COLOR}
      />

      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color={COLOR} />
        </View>
      ) : shown.length === 0 && (query.trim() || !crimes.length) ? (
        <View className="flex-1 items-center justify-center gap-4 px-8">
          <View
            className="w-16 h-16 rounded-2xl items-center justify-center"
            style={{ backgroundColor: `${COLOR}15` }}
          >
            <ClipboardList size={30} color={COLOR} />
          </View>
          <Text className="text-base font-semibold text-foreground text-center">
            {query.trim() ? t('knowledge.checklist.noItemsFound') : t('knowledge.checklist.noItemsYet')}
          </Text>
          <Text className="text-sm text-muted-foreground text-center">
            {query.trim()
              ? t('knowledge.checklist.tryKeywords')
              : t('knowledge.checklist.tapToCreate')}
          </Text>
        </View>
      ) : (
        <FlatList keyboardShouldPersistTaps="handled"
          data={rows}
          keyExtractor={(row) => row.key}
          ListEmptyComponent={<Text style={{ textAlign: 'center', color: C.mutedForeground, paddingVertical: 30 }}>इस छाँट में कोई काम नहीं</Text>}
          renderItem={renderItem}
          contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 48, gap: 12 }}
          showsVerticalScrollIndicator={false}
          contentInsetAdjustmentBehavior="automatic"
          initialNumToRender={10}
          maxToRenderPerBatch={8}
          windowSize={5}
          removeClippedSubviews
        />
      )}

      <AlertDialog
        open={deleteTarget !== null}
        onOpenChange={(v) => { if (!v) setDeleteTarget(null); }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('knowledge.checklist.deleteTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('knowledge.checklist.deleteDesc', { name: deleteTarget?.task_name ?? '' })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onPress={() => setDeleteTarget(null)}>
              <Text>{t('knowledge.checklist.cancel')}</Text>
            </AlertDialogCancel>
            <AlertDialogAction onPress={handleDeleteConfirm} className="bg-destructive">
              <Text className="text-destructive-foreground font-semibold">{t('knowledge.checklist.delete')}</Text>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </View>
  );
}
