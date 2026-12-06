import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { logger } from '@/lib/logger';
import { stripHtmlTags } from '@/lib/stringUtils';
import { ActivityIndicator, FlatList, Pressable, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { Edit2, Plus, Trash2, BookOpen, ChevronRight, Gavel } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { SearchBar } from '@/components/SearchBar';
import { ActiveFilterChips, FilterSearchButton, FilterSheet, activeFilterCount, type FilterGroupDef, type FilterValues } from '@/components/common/FilterSheet';
import { HighlightText } from '@/components/HighlightText';
import {
  searchKnowledge, deleteKnowledgeEntry, getKnowledgeAnalytics, type KnowledgeEntry,
} from '@/lib/db/knowledgeRepo';
import { getAllKnowledgeNotesMap } from '@/lib/db/knowledgeNotesRepo';
import { getDisplayShortTitle, getCircularNumberChip, getEntryStatus, getEntryPreviewText } from '@/lib/knowledge/knowledgeDisplay';
import { getById as getSopIndexEntry, getSopStepCount } from '@/ai/sopIndex';
import { SopListHeader, SopQuickButtons } from '@/components/knowledge/SopListParts';
import { getSopDoneCounts } from '@/lib/db/sopChecklistRepo';
import { sopsInProgress } from '@/lib/knowledge/knowledgeVisitsCore';
import { circularDate, circularRows, isRecent, shortMonth, withGroupHeads, type GroupRow } from '@/lib/knowledge/knowledgeGroups';
import { hasExplain } from '@/ai/sopExplain';
import { seedReady, onSeedComplete } from '@/lib/db/seedManager';
import {
  KNOWLEDGE_CATEGORY_MAP, getCategoryLabel, getCanonicalCategory,
} from '@/lib/knowledgeConstants';
import { SourceBadge } from '@/components/common/SourceBadge';
import {
  AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle,
  AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction,
} from '@/components/ui/alert-dialog';
import { AppHeader, HeaderIconBtn } from '@/components/ui/ds/AppHeader';
import { useSettingsStore } from '@/hooks/useSettingsStore';
import { useColorScheme } from 'nativewind';
import { THEME } from '@/lib/theme';
import { getRegProgress, getWomenProgress } from '@/lib/regulations/regIndex';
import { isSensitiveId } from '@/lib/regulations/regCore';
import { buildCaseItems } from '@/lib/cases/caseCore';
import { getRegIndex } from '@/lib/regulations/regIndex';
import { tsToDmy as fmtTs } from '@/lib/dateDisplay';
import { ROLES } from '@/lib/designTokens';

export const KNOWLEDGE_DIAG_BUILD = 'L18D';

// Source filter options
const SOURCE_FILTERS = ['All', 'System', 'User'] as const;
type SourceFilter = (typeof SOURCE_FILTERS)[number];


// ─── Record Card ──────────────────────────────────────────────────────────
function RecordCard({
  item, userNote, color, query, highlight, typoTolerant, onPress, onEdit, onDelete, sopActions, showDate, first = true, last = true,
}: {
  /** M3 चरण 3 (owner): the rows of one group sit on ONE surface — first / last get the round corners, others a thin divider on top */
  first?: boolean;
  last?: boolean;
  /** परिपत्र (owner, new layout part 8): "📅 13 जन0 2013" + नया */
  showDate?: boolean;
  /** SOP list (owner, new layout part 5): पढ़ें / चेकलिस्ट / समझें buttons on the card */
  sopActions?: boolean;
  item: KnowledgeEntry;
  userNote?: string;
  color: string;
  query: string;
  highlight: boolean;
  typoTolerant?: boolean;
  onPress: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const { colorScheme } = useColorScheme();
  const scheme = colorScheme === 'dark' ? 'dark' : 'light';
  const C = THEME[scheme];
  const R = ROLES[scheme];
  const isSystem = item.source === 'system';
  const hasUserNote = Boolean(userNote && userNote.trim());
  const derivedStatus = getEntryStatus(item, hasUserNote);
  const circChip = getCircularNumberChip(item);
  const displayTitle = getDisplayShortTitle(item);
  const attachCount = (() => {
    try { return (JSON.parse(item.attachment_uris) as unknown[]).length; } catch { return 0; }
  })();
  const tagList = item.tags
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 3);

  // Kicker (owner, M3 चरण 3): परिपत्र number · date in the category colour, one small line over the title (was 2 chips / "📅")
  const cd = showDate ? circularDate(item) : null;
  const kicker = [circChip, cd ? `${cd.d} ${shortMonth(cd.m)} ${cd.y}` : ''].filter(Boolean).join(' · ');
  const isNew = showDate && !!cd && isRecent(item);

  return (
    <Pressable
      onPress={onPress}
      style={{
        backgroundColor: C.card, borderColor: C.border, borderLeftWidth: 1, borderRightWidth: 1,
        borderTopWidth: 1, borderTopColor: first ? C.border : R.outlineVariant, borderBottomWidth: last ? 1 : 0,
        borderTopLeftRadius: first ? 16 : 0, borderTopRightRadius: first ? 16 : 0,
        borderBottomLeftRadius: last ? 16 : 0, borderBottomRightRadius: last ? 16 : 0,
        padding: 16, gap: 10,
      }}
    >
      {/* Title row */}
      <View className="flex-row items-start gap-3">
        <View className="flex-1" style={{ minWidth: 0 }}>
          {kicker ? <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '600', color, marginBottom: 2 }}>{kicker}</Text> : null}
          <Text className="text-foreground" style={{ fontSize: 14, fontWeight: '600', lineHeight: 21 }} numberOfLines={2}>
            {highlight
              ? <HighlightText text={displayTitle} query={query} style={{ fontSize: 14, fontWeight: '600', lineHeight: 21 }} numberOfLines={2} typoTolerant={typoTolerant} />
              : displayTitle
            }
          </Text>
            <View className="flex-row items-center gap-1.5 mt-1.5 flex-wrap">
              {item.subcategory ? (
                <View
                  className="rounded-full px-2.5 py-1"
                  style={{ backgroundColor: `${color}15` }}
                >
                  <Text textBreakStrategy="simple" className="text-xs font-medium" style={{ color }}>
                    {item.subcategory}
                  </Text>
                </View>
              ) : null}
              {/* Crime Type Chip for SOP */}
              {item.crime_type ? (
                <View
                  className="rounded-full border px-2.5 py-1"
                  style={{ backgroundColor: `${color}10`, borderColor: `${color}35` }}
                >
                  <Text textBreakStrategy="simple" className="text-xs font-semibold" style={{ color }}>
                    {item.crime_type}
                  </Text>
                </View>
              ) : null}
              {/* N चरण Badge for SOP */}
              {(() => {
                const stepCount = getSopStepCount(item.id);
                if (stepCount > 0 && (item.content_type === 'sop' || Boolean(item.crime_type))) {
                  return (
                    <View
                      className="rounded-full bg-secondary border border-border px-2.5 py-1"
                    >
                      <Text textBreakStrategy="simple" className="text-xs font-medium text-foreground">
                        {stepCount} चरण
                      </Text>
                    </View>
                  );
                }
                return null;
              })()}
              {/* Explainer available (L32) */}
              {hasExplain(item.id) ? (
                <View className="rounded-full px-2.5 py-1" style={{ backgroundColor: '#2563EB18' }}>
                  <Text textBreakStrategy="simple" className="text-xs font-semibold" style={{ color: '#2563EB' }}>📚 समझाया गया</Text>
                </View>
              ) : null}
              <SourceBadge source={derivedStatus} size="xs" />
            </View>
        </View>
        {isNew ? (
          <View style={{ borderRadius: 8, paddingHorizontal: 10, paddingVertical: 2, backgroundColor: R.warningContainer }}>
            <Text textBreakStrategy="simple" numberOfLines={1} style={{ fontSize: 12, fontWeight: '600', color: R.onWarningContainer }}>नया</Text>
          </View>
        ) : null}
        <View className="flex-row gap-1 mt-0.5">
          {!isSystem ? (
            <>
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
            </>
          ) : null}
        </View>
      </View>

      {/* Description (POCSO / women-Act rows: title only — sensitive content) */}
      {item.description && !isSensitiveId(item.id) ? (
        highlight
          ? <HighlightText text={getEntryPreviewText(stripHtmlTags(item.description))} query={query} style={{ fontSize: 13, lineHeight: 20, color: C.mutedForeground }} numberOfLines={2} typoTolerant={typoTolerant} />
          : <Text style={{ fontSize: 13, lineHeight: 20, color: C.mutedForeground }} numberOfLines={2}>{getEntryPreviewText(stripHtmlTags(item.description))}</Text>
      ) : null}

      {/* मेरा नोट Card Indicator */}
      {hasUserNote ? (
        <View
          className="rounded-xl px-3 py-2 border border-border/80 gap-0.5"
          style={{ backgroundColor: `${C.primary}08` }}
        >
          <View className="flex-row items-center gap-1">
            <Text className="text-xs font-semibold text-foreground">📝 मेरा नोट</Text>
          </View>
          <Text className="text-[13px] text-muted-foreground" numberOfLines={1}>
            {userNote!.split('\n')[0]}
          </Text>
        </View>
      ) : null}

      {/* Tags */}
      {tagList.length > 0 && (
        <View className="flex-row flex-wrap gap-1.5">
          {tagList.map((tag, idx) => (
            <View key={`${idx}-${tag}`} className="bg-secondary rounded-full px-2.5 py-1">
              <Text textBreakStrategy="simple" className="text-xs text-muted-foreground">{tag}</Text>
            </View>
          ))}
        </View>
      )}

      {sopActions && getSopStepCount(item.id) > 0 ? <SopQuickButtons id={item.id} color={color} explain={hasExplain(item.id)} /> : null}

      {/* Footer */}
      <View className="flex-row items-center justify-between pt-1 border-t border-border/50">
        <Text className="text-xs text-muted-foreground">Updated {fmtTs(item.updated_at)}</Text>
        {attachCount > 0 && (
          <Text className="text-xs text-muted-foreground">{attachCount} file{attachCount !== 1 ? 's' : ''}</Text>
        )}
      </View>
    </Pressable>
  );
}

// ─── List Screen ──────────────────────────────────────────────────────────
const BNS_REF_CHIP = 'BNS संदर्भ';
const CASE_CHIP = 'न्यायिक निर्णय';
// Law chips that filter by content_type instead of subcategory.
const TYPE_CHIPS: Record<string, string> = { [BNS_REF_CHIP]: 'bns_ref', [CASE_CHIP]: 'case_note' };
const onlyRefIfChip = (data: KnowledgeEntry[], sub: string) =>
  TYPE_CHIPS[sub] ? data.filter((e) => e.content_type === TYPE_CHIPS[sub]) : data;
// ─── UP Police Regulations entry card (top of the Law list) ─────────────────
function RegulationsEntryCard() {
  const cards = [
    { act: 'uppr', title: 'UP Police Regulations', prog: getRegProgress('uppr'), unit: 'पैरा', color: '#4F46E5' },
    { act: 'pocso', title: 'POCSO Act 2012', prog: getRegProgress('pocso'), unit: 'धाराएँ', color: '#BE185D' },
    { act: 'women', title: 'महिला संरक्षण कानून', prog: getWomenProgress(), unit: 'धाराएँ', color: '#9333EA' },
  ];
  return (
    <View className="gap-3">
      {cards.map((cd) => (
        <Pressable
          key={cd.act}
          onPress={() => router.push(`/(app)/knowledge/regulations?act=${cd.act}` as never)}
          className="flex-row items-center gap-3 p-4 rounded-2xl border active:opacity-70"
          style={{ borderCurve: 'continuous', minHeight: 64, borderColor: `${cd.color}40`, backgroundColor: `${cd.color}12` }}
          accessibilityRole="button"
        >
          <View className="w-11 h-11 rounded-xl items-center justify-center" style={{ backgroundColor: `${cd.color}20` }}>
            <BookOpen size={22} color={cd.color} />
          </View>
          <View className="flex-1" style={{ minWidth: 0 }}>
            <Text className="text-[15px] font-bold text-foreground">{cd.title} ({cd.prog.total} {cd.unit})</Text>
            <Text className="text-xs text-muted-foreground mt-0.5">हिंदी तैयार: {cd.prog.done} / {cd.prog.total}</Text>
          </View>
          <ChevronRight size={18} color={cd.color} />
        </Pressable>
      ))}
    </View>
  );
}

/** Court Judgment category: the police case-notes hub (न्यायिक निर्णय) on top. */
function CasesEntryCard() {
  const total = buildCaseItems(getRegIndex(), []).length;
  const color = '#7C3AED';
  return (
    <Pressable
      onPress={() => router.push('/(app)/knowledge/cases' as never)}
      className="flex-row items-center gap-3 p-4 rounded-2xl border active:opacity-70"
      style={{ borderCurve: 'continuous', minHeight: 64, borderColor: `${color}40`, backgroundColor: `${color}12` }}
      accessibilityRole="button"
    >
      <View className="w-11 h-11 rounded-xl items-center justify-center" style={{ backgroundColor: `${color}20` }}>
        <Gavel size={22} color={color} />
      </View>
      <View className="flex-1" style={{ minWidth: 0 }}>
        <Text className="text-[15px] font-bold text-foreground">न्यायिक निर्णय — पुलिस ({total} निर्णय)</Text>
        <Text className="text-xs text-muted-foreground mt-0.5" numberOfLines={1}>SC/HC के फ़ैसले · गिरफ़्तारी, FIR, तलाशी, रिमांड…</Text>
      </View>
      <ChevronRight size={18} color={color} />
    </Pressable>
  );
}

export default function KnowledgeListScreen() {
  const { t } = useTranslation();
  const { colorScheme } = useColorScheme();
  const C = colorScheme === 'dark' ? THEME.dark : THEME.light;
  const { settings } = useSettingsStore();
  const { category: rawCategoryParam } = useLocalSearchParams<{ category: string }>();
  const category = getCanonicalCategory(rawCategoryParam);
  const cat = KNOWLEDGE_CATEGORY_MAP[category] ?? KNOWLEDGE_CATEGORY_MAP[rawCategoryParam ?? ''];
  const color = cat?.color ?? '#0F766E';
  const isSopCategory = category === 'SOP';
  const SOP_SUBCATEGORIES = [
    '22 मानक प्रक्रियाएँ — विवेचना',
    'UP पुलिस विवेचना हस्त-पुस्तिका (DGP O.P. Singh)',
    'FSL/तकनीकी सेवाएँ — Crime Scene SOP',
  ];
  const baseSubcategories = isSopCategory ? SOP_SUBCATEGORIES : (cat?.subcategories ?? []);
  const isLawCategory = category === 'Law';

  const [allEntries, setAllEntries] = useState<KnowledgeEntry[]>([]);
  const [entries, setEntries] = useState<KnowledgeEntry[]>([]);
  // Law: also offer subcategories that exist in the data (e.g. UP Police
  // Regulations chapters), after the fixed act list.
  const subcategories = useMemo(() => {
    if (!isLawCategory) return baseSubcategories;
    // "BNS संदर्भ" chip = all content_type 'bns_ref' rows (both handbook subcategories).
    const typeChips = Object.keys(TYPE_CHIPS).filter((k) => allEntries.some((e) => e.content_type === TYPE_CHIPS[k]));
    const extra = Array.from(new Set(allEntries.map((e) => e.subcategory).filter(Boolean)))
      .filter((sub) => !baseSubcategories.includes(sub))
      .sort((a, b) => a.localeCompare(b));
    return [...baseSubcategories, ...typeChips, ...extra];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLawCategory, allEntries, category]);
  const [query, setQuery] = useState('');
  const [activeSubcat, setActiveSubcat] = useState('All');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('All');
  const [showFilter, setShowFilter] = useState(false);
  const [loading, setLoading] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState<KnowledgeEntry | null>(null);

  const searchTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Stable refs so the stable loadData closure can always read the latest values
  // without closing over volatile state (which would change the ref on every
  // keystroke and re-fire useFocusEffect — the scroll-reset bug).
  const queryRef = useRef(query);
  const activeSubcatRef = useRef(activeSubcat);
  const sourceFilterRef = useRef(sourceFilter);
  useEffect(() => { queryRef.current = query; }, [query]);
  useEffect(() => { activeSubcatRef.current = activeSubcat; }, [activeSubcat]);
  useEffect(() => { sourceFilterRef.current = sourceFilter; }, [sourceFilter]);

  // hasLoadedRef: skip the useFocusEffect reload on back-navigation so the
  // FlatList keeps its scroll position. needsRefreshRef: set to true by
  // mutating actions (delete, duplicate) so the next focus does reload.
  const hasLoadedRef = useRef(false);
  const needsRefreshRef = useRef(false);
  const loadedCategoryRef = useRef<string | null>(null);

  const [notesMap, setNotesMap] = useState<Map<string, string>>(new Map());
  const notesMapRef = useRef(notesMap);
  useEffect(() => { notesMapRef.current = notesMap; }, [notesMap]);

  const applySourceFilter = (data: KnowledgeEntry[], sf: SourceFilter, nMap: Map<string, string>) => {
    if (sf === 'System') return data.filter((e) => getEntryStatus(e, Boolean(nMap.get(e.id)?.trim())) === 'system');
    if (sf === 'User') return data.filter((e) => getEntryStatus(e, Boolean(nMap.get(e.id)?.trim())) === 'user');
    return data;
  };

  // Stable loadData: reads current values from refs, no volatile deps.
  const loadData = useCallback(
    async (q?: string, sub?: string, sf?: SourceFilter, showSpinner = true) => {
      const targetCategory = category || getCanonicalCategory(rawCategoryParam);
      if (!targetCategory) return;
      const resolvedQ = q ?? queryRef.current;
      const resolvedSub = sub ?? activeSubcatRef.current;
      const resolvedSf = sf ?? sourceFilterRef.current;
      if (showSpinner) setLoading(true);
      try {
        const [res, loadedNotes] = await Promise.all([
          searchKnowledge(
            targetCategory,
            resolvedQ,
            resolvedSub === 'All' || TYPE_CHIPS[resolvedSub] ? undefined : resolvedSub,
            undefined,
            settings.typoTolerance ? { typoTolerance: true } : undefined,
          ),
          getAllKnowledgeNotesMap(),
        ]);
        setNotesMap(loadedNotes);

        if (targetCategory === 'Circular') {
          res.sort((a, b) => {
            const dateA = a.last_updated || '';
            const dateB = b.last_updated || '';
            if (dateA && dateB) return dateB.localeCompare(dateA);
            return (b.updated_at || 0) - (a.updated_at || 0);
          });
        }
        setAllEntries(res);
        const shown = onlyRefIfChip(res, resolvedSub);
        setEntries(applySourceFilter(shown, resolvedSf, loadedNotes));

        // Requirement 5: tiny dev diagnostic log line (logger.debug only)
        // printing per category: count source value vs list result length
        try {
          const analytics = await getKnowledgeAnalytics();
          const expectedCount = analytics[targetCategory] ?? analytics[rawCategoryParam ?? ''] ?? 0;
          logger.debug(
            `[KnowledgeDiagnostic] category="${targetCategory}" (raw="${rawCategoryParam}") | badge/analytics count=${expectedCount} | list length=${res.length}`
          );
        } catch {
          // ignore diagnostic error
        }
      } catch (e) {
        logger.warn('[KnowledgeList] load error:', e);
      } finally {
        setLoading(false);
      }
    },
    [category, rawCategoryParam, settings.typoTolerance]
  );

  useFocusEffect(
    useCallback(() => {
      let isMounted = true;
      const targetCategory = category || getCanonicalCategory(rawCategoryParam);
      if (
        targetCategory &&
        (!hasLoadedRef.current || needsRefreshRef.current || loadedCategoryRef.current !== targetCategory)
      ) {
        hasLoadedRef.current = true;
        needsRefreshRef.current = false;
        loadedCategoryRef.current = targetCategory;
        (async () => {
          await Promise.race([
            seedReady,
            new Promise((resolve) => setTimeout(resolve, 800)),
          ]);
          if (isMounted) loadData();
        })();
      } else if (targetCategory && hasLoadedRef.current) {
        // Refresh notes map on return so any edited note updates status and card indicator immediately
        (async () => {
          try {
            const freshNotes = await getAllKnowledgeNotesMap();
            if (isMounted) {
              setNotesMap(freshNotes);
              setEntries(applySourceFilter(onlyRefIfChip(allEntriesRef.current, activeSubcatRef.current), sourceFilterRef.current, freshNotes));
            }
          } catch {
            // ignore
          }
        })();
      }

      const unsubscribe = onSeedComplete(() => {
        if (!isMounted) return;
        needsRefreshRef.current = true;
        loadData();
      });

      return () => {
        isMounted = false;
        unsubscribe();
      };
    }, [category, rawCategoryParam, loadData])
  );

  const allEntriesRef = useRef(allEntries);
  useEffect(() => { allEntriesRef.current = allEntries; }, [allEntries]);

  useEffect(() => {
    const targetCategory = category || getCanonicalCategory(rawCategoryParam);
    if (targetCategory && loadedCategoryRef.current !== targetCategory) {
      hasLoadedRef.current = true;
      needsRefreshRef.current = false;
      loadedCategoryRef.current = targetCategory;
      loadData();
    }
  }, [category, rawCategoryParam, loadData]);

  const handleSearch = (text: string) => {
    setQuery(text);
    if (searchTimeout.current) clearTimeout(searchTimeout.current);
    if (!settings.instantSearch) return; // submit-only: search fires on Enter
    searchTimeout.current = setTimeout(() => loadData(text), 300);
  };

  const handleSearchSubmit = useCallback(() => {
    if (searchTimeout.current) clearTimeout(searchTimeout.current);
    loadData(query);
  }, [query, loadData]);

  const handleSubcat = (sub: string) => {
    setActiveSubcat(sub);
    if (!isSopCategory) {
      setShowFilter(false);
    }
    loadData(undefined, sub);
  };

  const handleSourceFilter = (sf: SourceFilter) => {
    setSourceFilter(sf);
    setEntries(applySourceFilter(onlyRefIfChip(allEntries, activeSubcatRef.current), sf, notesMapRef.current));
  };

  // ── Design C filter sheet: उप-श्रेणी (with counts for SOP, as before) + System / User ──
  const filterGroups = useMemo<FilterGroupDef[]>(() => [
    {
      key: 'sub', label: t('knowledge.list.filterBtn'),
      options: subcategories.map((sub) => {
        const count = TYPE_CHIPS[sub] ? allEntries.filter((e) => e.content_type === TYPE_CHIPS[sub]).length
          : allEntries.filter((e) => e.subcategory === sub).length;
        return { value: sub, label: isSopCategory ? `${sub} (${count})` : sub };
      }),
    },
    {
      key: 'source', label: t('filter.type', 'प्रकार'),
      options: [{ value: 'System', label: t('knowledge.list.filterSystem') }, { value: 'User', label: t('knowledge.list.filterUser') }],
    },
  ], [t, subcategories, allEntries, isSopCategory]);
  // SOP "जारी हैं" (owner, new layout part 5): checklist started, not finished — re-read on every focus
  const [sopDone, setSopDone] = useState<Map<string, number>>(new Map());
  useFocusEffect(useCallback(() => {
    if (!isSopCategory) return;
    let alive = true;
    getSopDoneCounts().then((m) => { if (alive) setSopDone(m); }).catch(() => {});
    return () => { alive = false; };
  }, [isSopCategory]));
  const sopProgress = useMemo(() => (isSopCategory ? sopsInProgress(allEntries, (e) => {
    const ix = getSopIndexEntry(e.id);
    return ix ? { sopId: ix.id, total: ix.steps.length } : null;
  }, sopDone).map((x) => ({ id: x.item.id, title: getDisplayShortTitle(x.item), done: x.done, total: x.total })) : []), [isSopCategory, allEntries, sopDone]);

  const filterValues = useMemo<FilterValues>(
    () => ({ sub: activeSubcat === 'All' ? null : activeSubcat, source: sourceFilter === 'All' ? null : sourceFilter }),
    [activeSubcat, sourceFilter],
  );
  const applyFilters = (v: FilterValues) => {
    const sub = (v.sub as string | null) ?? 'All';
    const sf = ((v.source as SourceFilter | null) ?? 'All');
    setActiveSubcat(sub);
    setSourceFilter(sf);
    loadData(undefined, sub, sf);
  };
  const removeFilter = (key: string) => {
    if (key === 'sub') handleSubcat('All');
    else handleSourceFilter('All');
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    await deleteKnowledgeEntry(deleteTarget.id);
    // Remove in-place — no full reload; scroll position is preserved.
    setEntries((prev) => prev.filter((e) => e.id !== deleteTarget.id));
    setAllEntries((prev) => prev.filter((e) => e.id !== deleteTarget.id));
    setDeleteTarget(null);
  };

  // परिपत्र = month groups, पुलिस प्रारूप = उप-श्रेणी groups (owner, new layout part 8); other categories as before
  const isCircular = category === 'Circular';
  const listRows = useMemo<GroupRow<KnowledgeEntry>[]>(() => {
    if (isCircular) return circularRows(entries);
    if (category === 'Police Format') return withGroupHeads(entries, (e) => ({ key: e.subcategory || '-', label: e.subcategory || 'अन्य' }));
    return entries.map((item) => ({ kind: 'item' as const, key: item.id, item }));
  }, [entries, isCircular, category]);

  return (
    <View className="flex-1 bg-background">
      <AppHeader
        title={cat ? getCategoryLabel(cat.id, t) : category ?? t('knowledge.title')}
        subtitle={__DEV__ ? `build: ${KNOWLEDGE_DIAG_BUILD}` : undefined}
        showBack
        actions={
          <HeaderIconBtn icon={Plus} onPress={() => router.push(`/(app)/knowledge/add-knowledge?category=${encodeURIComponent(category ?? '')}` as never)} label={t('knowledge.list.addArticle')} color={color} />
        }
      />
      <View className="px-4 pt-3 pb-2 gap-2 border-b border-border bg-background">
        {/* Search + filter (design C, owner): ⚙︎ in the box, chosen filters as chips, sheet from the bottom */}
        <SearchBar
          value={query}
          noResults={!loading && !!query.trim() && entries.length === 0}
          onChangeText={handleSearch}
          onSubmitEditing={handleSearchSubmit}
          placeholder={t('knowledge.list.searchPlaceholder')}
          variant="light"
          returnKeyType="search"
          accessibilityLabel={t('knowledge.list.searchAccessibility')}
          trailing={<FilterSearchButton count={activeFilterCount(filterValues)} onPress={() => setShowFilter(true)} accent={color} />}
        />
        <ActiveFilterChips groups={filterGroups} values={filterValues} onRemove={removeFilter} accent={color} />
      </View>

      <FilterSheet
        visible={showFilter}
        groups={filterGroups}
        values={filterValues}
        onApply={applyFilters}
        onClose={() => setShowFilter(false)}
        accent={color}
      />

      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color={color} />
        </View>
      ) : (
        <FlatList keyboardShouldPersistTaps="handled"
          removeClippedSubviews={true}
          data={listRows}
          keyExtractor={(row) => row.key}
          contentContainerClassName="px-6 py-4 pb-10"
          showsVerticalScrollIndicator={false}
          contentInsetAdjustmentBehavior="automatic"
          refreshing={false}
          onRefresh={() => loadData()}
          ListHeaderComponent={(isLawCategory || category === 'Court Judgment' || isSopCategory) ? (
            <View style={{ marginBottom: 12 }}>
              {isLawCategory ? <RegulationsEntryCard /> : category === 'Court Judgment' ? <CasesEntryCard /> : isSopCategory ? (
            <SopListHeader
              color={color}
              chips={(filterGroups[0]?.options ?? []) as { value: string; label: string }[]}
              active={activeSubcat}
              onPick={handleSubcat}
              inProgress={query.trim() ? [] : sopProgress}
            />
          ) : null}
            </View>
          ) : null}
          renderItem={({ item: row, index }) => row.kind === 'head' ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: index === 0 ? 0 : 20, paddingBottom: 8 }}>
              <Text accessibilityRole="header" style={{ fontSize: 16, fontWeight: '600', color: C.foreground }}>{row.label}</Text>
              <Text style={{ fontSize: 13, color: C.mutedForeground }}>· {row.count}</Text>
            </View>
          ) : ((item: KnowledgeEntry) => (
            <RecordCard
              item={item}
              userNote={notesMap.get(item.id)}
              color={color}
              query={query}
              highlight={settings.highlightMatches}
              typoTolerant={settings.typoTolerance}
              onPress={() => router.push(`/(app)/knowledge/${item.id}` as never)}
              onEdit={() =>
                router.push(
                  `/(app)/knowledge/add-knowledge?editId=${item.id}&category=${encodeURIComponent(category ?? '')}` as never
                )
              }
              onDelete={() => setDeleteTarget(item)}
              sopActions={isSopCategory}
              showDate={isCircular}
              first={index === 0 || listRows[index - 1]?.kind === 'head'}
              last={index === listRows.length - 1 || listRows[index + 1]?.kind === 'head'}
            />
          ))(row.item)}
          ListEmptyComponent={
            <View className="items-center justify-center py-24 gap-4">
              {cat && (
                <View
                  className="w-16 h-16 rounded-2xl items-center justify-center"
                  style={{ backgroundColor: `${color}15` }}
                >
                  <cat.icon size={30} color={color} />
                </View>
              )}
              <Text className="text-base font-semibold text-foreground">
                {query.trim() || activeSubcat !== 'All' ? t('knowledge.list.noRecordsFound') : t('knowledge.list.noRecordsYet')}
              </Text>
              <Text className="text-sm text-muted-foreground text-center px-10">
                {query.trim() || activeSubcat !== 'All'
                  ? t('knowledge.list.tryAdjust')
                  : t('knowledge.list.tapAdd')}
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
            <AlertDialogTitle>{t('knowledge.list.deleteTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('knowledge.list.deleteDesc', { title: deleteTarget?.title ?? '' })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onPress={() => setDeleteTarget(null)}>
              <Text>{t('knowledge.list.cancel')}</Text>
            </AlertDialogCancel>
            <AlertDialogAction onPress={handleDeleteConfirm} className="bg-destructive">
              <Text className="text-destructive-foreground font-semibold">{t('knowledge.list.delete')}</Text>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </View>
  );
}
