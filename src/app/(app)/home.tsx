import { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import { clearAppLockSession } from '@/lib/appLockAuth';
import { T } from '@/lib/typography';
import {
  View, Text, ScrollView, Pressable, Keyboard,
  ActivityIndicator, SectionList,
  BackHandler, ToastAndroid, Platform, useWindowDimensions,
} from 'react-native';
import { splitView, SPLIT_HOME_SCALE } from '@/lib/screenSize';
import { setMenuCounts } from '@/lib/menuCounts';
import { HomeScaleContext, useHomeScale, useHomeType } from '@/components/home/HomeScale';
import { router } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { useColorScheme } from 'nativewind';
import { THEME } from '@/lib/theme';
import { useTranslation } from 'react-i18next';
import {
  BookOpen, FileText,
  BookMarked, ShieldAlert, Scroll, Scale,
  CalendarDays, MapPin,
  ChevronRight, CheckCircle2, History,
} from 'lucide-react-native';
import { ROLES, scaleType, MIN_TOUCH, SHAPE, moduleColor, moduleTint, touchSlop, type ModuleKey, type Scheme } from '@/lib/designTokens';
import { useWorkspace } from '@/context/WorkspaceContext';
import {
  loadDashboardData, universalSearch, SEARCH_MAX_PER_MODULE,
  type DashboardData,
  type RecentActivity, type UniversalSearchItem,
} from '@/lib/db/dashboardRepo';
import { AppDrawer } from '@/components/common/AppDrawer';
import { DashboardHeader } from '@/components/common/DashboardHeader';
import { loadNoticeBadgeCount } from '@/lib/db/noticeRepo';
import { reportRecordCounts } from '@/lib/db/reportRecordRepo';
import { warmKnowledgeSearch } from '@/lib/db/knowledgeRepo';
import { perfMarkOnce, perfSet } from '@/lib/perfLog';
import { SearchBar } from '@/components/SearchBar';
import { HighlightText } from '@/components/HighlightText';
import { EmptyState, SkeletonList } from '@/components/ui/ds';
import { Pill } from '@/components/ui/ds/Pill';
import { SummaryBento } from '@/components/home/SummaryBento';
import { ProductivityCard } from '@/components/home/ProductivityCard';
import { ReminderCard } from '@/components/home/ReminderCard';

// ── Semantic colour aliases — Trust Green palette ─────────────────────────────
const C_FIXED = {
  purple:    '#16A34A',
  blue:      '#15803D',
  amber:     '#D97706',
  red:       '#DC2626',
  teal:      '#0F766E',
  cyan:      '#0F766E',
  navy:      '#166534',
} as const;


// Shadow is applied via Tailwind className="shadow-sm shadow-black/5" — no legacy shadow* props.

// ── Palette ─────────────────────────────────────────────────────────────────
// Each sub-component that uses surface/text tokens calls useColorScheme()
// directly. This keeps them self-contained and avoids prop-drilling C.
function usePalette() {
  const { colorScheme } = useColorScheme();
  const p = colorScheme === 'dark' ? THEME.dark : THEME.light;
  return {
    ...C_FIXED,
    action:    p.primary,
    text:      p.foreground,
    textMuted: p.mutedForeground,
    bg:        p.background,
    surface:   p.card,
    border:    p.border,
    divider:   p.muted,
  };
}


// ── QuickAction — one tile of the "नया काम शुरू करें" grid (home v3, M3: no own card / shadow — the grid sits in one
//    surfaceContainer region; 48dp module-tinted icon tile + label; a button with a spoken name) ───────────────────
function QuickAction({ label, icon: Icon, mod, onPress, perRow = 3 }: {
  label: string; icon: typeof FileText; mod: ModuleKey; onPress: () => void;
  /** 3 = phone grid (3 × 2), 6 = tablet split (one line) */
  perRow?: number;
}) {
  const { colorScheme } = useColorScheme();
  const s: Scheme = colorScheme === 'dark' ? 'dark' : 'light';
  const TYPE = useHomeType();
  const k = useHomeScale();
  const tile = Math.round(48 * k);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{ width: `${100 / perRow}%`, alignItems: 'center', paddingVertical: 8, paddingHorizontal: 2, gap: 6, minHeight: MIN_TOUCH + 32 }}
    >
      <View style={{ width: tile, height: tile, borderRadius: SHAPE.large, backgroundColor: moduleTint(mod, s), alignItems: 'center', justifyContent: 'center' }}>
        <Icon size={Math.round(22 * k)} color={moduleColor(mod, s)} />
      </View>
      {/* Android measures Devanagari too wide: one line + "simple" + the full tile width (owner's tablet photo: "प्रार्थना…", "बीट बु…") */}
      <Text numberOfLines={1} textBreakStrategy="simple"
        style={{ ...TYPE.label, fontSize: Math.round(13 * k), color: THEME[s].foreground, textAlign: 'center', alignSelf: 'stretch' }}>{label}</Text>
    </Pressable>
  );
}

/** Home section title (M3 Title role) — the old small grey emoji / icon headings are gone (home v3). */
function HomeTitle({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  const { colorScheme } = useColorScheme();
  const s: Scheme = colorScheme === 'dark' ? 'dark' : 'light';
  const TYPE = useHomeType();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 24 }}>
      {/* one line + "simple": "मेरा काम" showed as "मेरा" (owner's tablet photo — Android's Hindi width bug) */}
      <Text accessibilityRole="header" numberOfLines={1} textBreakStrategy="simple"
        style={{ ...TYPE.title, color: THEME[s].foreground, flexShrink: 1 }}>{title}</Text>
      {action && onAction ? (
        <Pressable onPress={onAction} accessibilityRole="button" accessibilityLabel={action} hitSlop={touchSlop(24)} style={{ paddingHorizontal: 6, paddingVertical: 2 }}>
          <Text numberOfLines={1} textBreakStrategy="simple" style={{ ...TYPE.itemTitle, color: ROLES[s].successText }}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

// ── Hero date ────────────────────────────────────────────────────────────────
const HI_DAYS = ['रविवार', 'सोमवार', 'मंगलवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार'];
const HI_MONTHS = ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितम्बर', 'अक्टूबर', 'नवम्बर', 'दिसम्बर'];
/** "गुरुवार, 19 नवम्बर 2026" (built by hand — no Intl needed on the phone) / English "Thursday, 19 November 2026". */
function heroDate(d: Date, en: boolean): string {
  if (en) return d.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return `${HI_DAYS[d.getDay()]}, ${d.getDate()} ${HI_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

/** "/(app)/mukadma/…" → 'fir' … (the "कार्य जारी रखें" rows carry only a route) */
function routeModule(route: string): ModuleKey | null {
  if (route.includes('/mukadma')) return 'fir';
  if (route.includes('/nyayalay')) return 'court';
  if (route.includes('/prarthna-patra')) return 'pp';
  if (route.includes('/gd')) return 'gd';
  if (route.includes('/nirodhatmak')) return 'nk';
  if (route.includes('/halka')) return 'halka';
  return null;
}

// ── ContinueRow (home v3: list row, 40dp tile, "subtitle · time ago" on one line, chevron; a button with a spoken name) ──
function ContinueRow({ item, first }: { item: RecentActivity; first: boolean }) {
  const { t } = useTranslation();
  const { colorScheme } = useColorScheme();
  const s: Scheme = colorScheme === 'dark' ? 'dark' : 'light';
  const p = THEME[s];
  const TYPE = useHomeType();
  const timeAgo = useMemo(() => {
    const diff = Math.floor(Date.now() / 1000) - item.time;
    if (diff < 60) return t('home.justNow');
    if (diff < 3600) return t('home.minutesAgo', { count: Math.floor(diff / 60) });
    if (diff < 86400) return t('home.hoursAgo', { count: Math.floor(diff / 3600) });
    return t('home.daysAgo', { count: Math.floor(diff / 86400) });
  }, [item.time, t]);
  // module colour from the design tokens (theme-aware, readable on its tile) — the route says which module
  const mod = routeModule(item.route);
  const color = mod ? moduleColor(mod, s) : item.color;
  const tint = mod ? moduleTint(mod, s) : `${item.color}14`;
  return (
    <Pressable
      onPress={() => router.push(item.route as never)}
      accessibilityRole="button"
      accessibilityLabel={`${item.label}, ${item.subtitle}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: MIN_TOUCH + 12, paddingVertical: 10,
        borderTopWidth: first ? 0 : 1, borderTopColor: ROLES[s].outlineVariant }}
    >
      <View style={{
        width: 40, height: 40, borderRadius: SHAPE.medium,
        backgroundColor: tint,
        alignItems: 'center', justifyContent: 'center',
      }}>
        <Text numberOfLines={1} textBreakStrategy="simple" style={{ ...TYPE.label, color }}>
          {item.badge ?? item.label.slice(0, 2).toUpperCase()}
        </Text>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ ...TYPE.itemTitle, color: p.foreground }} numberOfLines={1} textBreakStrategy="simple">{item.label}</Text>
        <Text style={{ ...TYPE.bodySmall, color: p.mutedForeground }} numberOfLines={1} textBreakStrategy="simple">{`${item.subtitle} · ${timeAgo}`}</Text>
      </View>
      <ChevronRight size={16} color={p.mutedForeground} />
    </Pressable>
  );
}

// ── EmptyNote — a small card in place of an empty list (tablet split Home: no blank right column, owner's sample) ──
function EmptyNote({ icon: Icon, title, desc, good }: { icon: typeof FileText; title: string; desc: string; good?: boolean }) {
  const { colorScheme } = useColorScheme();
  const s: Scheme = colorScheme === 'dark' ? 'dark' : 'light';
  const p = THEME[s];
  const R = ROLES[s];
  const TYPE = useHomeType();
  const k = useHomeScale();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: p.card, borderRadius: SHAPE.large, padding: 16 }}>
      <View style={{ width: Math.round(44 * k), height: Math.round(44 * k), borderRadius: 999, alignItems: 'center', justifyContent: 'center',
        backgroundColor: good ? R.primaryContainer : R.surfaceContainer }}>
        <Icon size={Math.round(22 * k)} color={good ? R.onPrimaryContainer : p.mutedForeground} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ ...TYPE.itemTitle, color: p.foreground }}>{title}</Text>
        <Text style={{ ...TYPE.bodySmall, color: p.mutedForeground }}>{desc}</Text>
      </View>
    </View>
  );
}

// ── SearchResultRow ───────────────────────────────────────────────────────────
function SearchResultRow({ item, query, onPress }: { item: UniversalSearchItem; query: string; onPress: () => void }) {
  const C = usePalette();
  return (
    <Pressable
      onPress={onPress}
      className="flex-row items-center gap-3 py-3.5 active:opacity-70"
      style={{ borderBottomWidth: 1, borderBottomColor: C.divider }}
    >
      <View style={{
        width: 36, height: 36, borderRadius: 10,
        backgroundColor: `${item.color}15`,
        alignItems: 'center', justifyContent: 'center',
      }}>
        <Text style={{ fontSize: 11, fontWeight: '700', color: item.color }}>
          {item.module === 'Law' ? '§' : item.module.slice(0, 2).toUpperCase()}
        </Text>
      </View>
      <View style={{ flex: 1 }}>
        <HighlightText
          text={item.title}
          query={query}
          style={{ ...T.footnote, fontWeight: '600', color: C.text }}
          numberOfLines={1}
        />
        <HighlightText
          text={item.subtitle}
          query={query}
          style={{ ...T.caption1, color: C.textMuted, marginTop: 2 }}
          numberOfLines={1}
        />
      </View>
    </Pressable>
  );
}

// ── ProductivityBar ───────────────────────────────────────────────────────────

// ── Main Dashboard ────────────────────────────────────────────────────────────
// Home search: results shown per module before "सब देखें", and module names.
const SEARCH_PREVIEW = 5;
const SEARCH_MODULE_LABEL: Record<string, string> = {
  Law: 'धारा (BNS / BNSS / BSA)', FIR: 'मुकदमा', GD: 'GD', Nyayalay: 'न्यायालय', 'Prarthna Patra': 'प्रार्थना पत्र',
  Knowledge: 'कानूनी ज्ञान', Nirodhatmak: 'निरोधात्मक', Halka: 'मेरा हल्का',
};

export default function HomeScreen() {
  // Theme-reactive surface tokens — must live inside the component so they
  // re-evaluate when the user switches theme in Appearance settings.
  const { colorScheme: scheme } = useColorScheme();
  const palette = scheme === 'dark' ? THEME.dark : THEME.light;
  const C = {
    ...C_FIXED,
    action:    palette.primary,
    text:      palette.foreground,
    textMuted: palette.mutedForeground,
    bg:        palette.background,
    surface:   palette.card,
    border:    palette.border,
    divider:   palette.muted,
  };
  const statusBarStyle = scheme === 'dark' ? 'light' : 'dark';
  const { t, i18n } = useTranslation();
  const { workspace } = useWorkspace();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<UniversalSearchItem[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  // Home search: module filter chip and modules opened with "सब देखें".
  const [searchModule, setSearchModule] = useState<string>('all');
  const [expandedModules, setExpandedModules] = useState<Set<string>>(new Set());
  const [drawerOpen, setDrawerOpen] = useState(false);
  /** कार्य जारी रखें: 3 rows unless opened (home v3) */
  const [continueOpen, setContinueOpen] = useState(false);
  // Bell badge = सूचनाएँ that need action (overdue / due soon / केस डायरी लंबित).
  const [noticeCount, setNoticeCount] = useState(0);
  useFocusEffect(useCallback(() => {
    let alive = true;
    const t0 = Date.now();
    loadNoticeBadgeCount().then((n) => { perfSet('noticeCountMs', Date.now() - t0); if (alive) setNoticeCount(n); }).catch(() => {});
    return () => { alive = false; };
  }, []));
  // "हाल के कार्य" tile (owner): reports made from predefined formats today / this week.
  const [recentCounts, setRecentCounts] = useState({ today: 0, week: 0 });
  useFocusEffect(useCallback(() => {
    let alive = true;
    reportRecordCounts().then((r) => { if (alive) setRecentCounts(r); }).catch(() => {});
    return () => { alive = false; };
  }, []));
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastBackPressTime = useRef(0);
  /** Home's main scroll list — back-exit puts it back at the top. */
  const homeScrollRef = useRef<ScrollView>(null);
  // Tablet lying down (owner, "सूची + विवरण" sample): the app menu is the left pane ((app)/_layout), Home = the right side —
  // 6 quick actions in one line, two equal columns, text / icons ~15 % bigger, no ☰ (the menu is always open). Phones: unchanged.
  const win = useWindowDimensions();
  const split = splitView(win.width, win.height);
  const homeK = split ? SPLIT_HOME_SCALE : 1;
  const TYPE = useMemo(() => scaleType(homeK), [homeK]);
  /** Filled further down (after clearSearch): Home's "fresh start" for the next open. */
  const exitResetRef = useRef<() => void>(() => {});


  // Double-tap back to exit — Android only, active only on this screen
  useFocusEffect(useCallback(() => {
    if (Platform.OS !== 'android') return;
    const onBackPress = () => {
      const now = Date.now();
      if (now - lastBackPressTime.current < 2000) {
        // Exiting ends the App Lock session; the PIN is asked on next open.
        clearAppLockSession();
        // Owner: after a back-exit the app reopens instantly (same JS session), so Home kept its old scroll place and search.
        // Reset it first so the next open starts fresh at the top. Never blocks the exit.
        try { exitResetRef.current(); } catch { /* exit anyway */ }
        BackHandler.exitApp();
        return true;
      }
      lastBackPressTime.current = now;
      ToastAndroid.show(t('home.pressBackToExit'), ToastAndroid.SHORT);
      return true;
    };
    const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => sub.remove();
  }, [t]));

  // Show the loading state only on the first visit; afterwards refresh in
  // the background so coming back to Home doesn't flash and re-lay out.
  const dashboardLoadedRef = useRef(false);
  useFocusEffect(useCallback(() => {
    let cancelled = false;
    (async () => {
      if (!dashboardLoadedRef.current) setLoading(true);
      try {
        const t0 = Date.now();
        const d = await loadDashboardData({ home: true });
        perfSet('homeLoadMs', Date.now() - t0);
        if (!cancelled) { setData(d); dashboardLoadedRef.current = true; }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
    // the rows carry words in the app language (owner) — a language change reloads them while Home is open
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i18n.language]));

  // tablet app menu counts (split view) — from the data Home already has, no extra query
  useEffect(() => {
    if (!data) return;
    const late = (m: string) => data.overdue.some((o) => o.module === m);
    setMenuCounts({
      mukadma: { n: data.today.activeCase },
      nyayalay: { n: data.today.activeCourtDocs, late: late('Nyayalay') },
      'prarthna-patra': { n: data.today.pendingPrarthnaPatra, late: late('Prarthna Patra') },
    });
  }, [data]);

  const searchSeqRef = useRef(0);
  useEffect(() => { perfMarkOnce('firstScreenMs'); }, []);

  const handleSearchChange = useCallback((text: string) => {
    setSearchQuery(text);
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    setExpandedModules(new Set());
    const seq = ++searchSeqRef.current; // also cancels a search still running when the box is cleared
    if (!text.trim()) { setSearchResults([]); setSearchModule('all'); setSearchLoading(false); return; }
    searchTimerRef.current = setTimeout(async () => {
      setSearchLoading(true);
      try {
        const t0 = Date.now();
        const results = await universalSearch(text);
        perfSet('lastSearchMs', Date.now() - t0);
        // A slower, older search must not overwrite the newer one (list jumped while typing fast).
        if (seq === searchSeqRef.current) setSearchResults(results);
      } finally {
        if (seq === searchSeqRef.current) setSearchLoading(false);
      }
    }, 350);
  }, []);

  const clearSearch = useCallback(() => {
    searchSeqRef.current += 1;
    setSearchQuery('');
    setSearchResults([]);
  }, []);

  // Back-exit (owner): next open = Home from the top, search box empty, side menu closed. Home button / app switch keep their place.
  exitResetRef.current = () => {
    if (searchTimerRef.current) { clearTimeout(searchTimerRef.current); searchTimerRef.current = null; }
    clearSearch();
    setSearchModule('all');
    setExpandedModules(new Set());
    setSearchLoading(false);
    setDrawerOpen(false);
    Keyboard.dismiss();
    homeScrollRef.current?.scrollTo({ y: 0, animated: false });
  };

  // Hero card (owner, design C): date in the app language + a greeting by the time of day
  const lang = i18n.language;
  const todayFmt = useMemo(() => heroDate(new Date(), String(lang || '').startsWith('en')), [lang]);
  const hour = new Date().getHours();
  const greeting = t(hour < 12 ? 'home.greetingMorning' : hour < 17 ? 'home.helloWord' : 'home.greetingEvening');

  // ── Group search results by module for SectionList ─────────────────────
  const searchSections = useMemo(() => {
    const map = new Map<string, UniversalSearchItem[]>();
    for (const item of searchResults) {
      const bucket = map.get(item.module) ?? [];
      bucket.push(item);
      map.set(item.module, bucket);
    }
    const groups = Array.from(map.entries()).map(([module, items]) => ({ module, items }));
    const visible = searchModule === 'all' ? groups : groups.filter((g) => g.module === searchModule);
    return visible.map(({ module, items }) => {
      const open = searchModule !== 'all' || expandedModules.has(module) || items.length <= SEARCH_PREVIEW;
      return {
        title: `${SEARCH_MODULE_LABEL[module] ?? module} (${items.length}${items.length >= SEARCH_MAX_PER_MODULE ? '+' : ''})`,
        module, total: items.length, more: open ? 0 : items.length - SEARCH_PREVIEW,
        data: open ? items : items.slice(0, SEARCH_PREVIEW),
      };
    });
  }, [searchResults, searchModule, expandedModules]);
  const searchModuleCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of searchResults) counts.set(item.module, (counts.get(item.module) ?? 0) + 1);
    return Array.from(counts.entries());
  }, [searchResults]);

  // ── Loading skeleton ───────────────────────────────────────────────────────
  if (loading || !data) {
    return (
      <View className="flex-1 bg-background">
        <StatusBar style={statusBarStyle} backgroundColor={C.surface} />
        <DashboardHeader
          onMenuPress={split ? undefined : () => setDrawerOpen(true)}
          onBellPress={() => router.push('/(app)/notifications' as never)}
          unreadCount={noticeCount}
        />
        <View style={{
          paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8,
          borderBottomWidth: 1, borderBottomColor: C.border,
          backgroundColor: C.surface,
        }}>
          <View style={{ height: 44, borderRadius: 12, backgroundColor: C.surface }} />
        </View>
        <SkeletonList rows={8} />
      </View>
    );
  }

  const { today, reminders, recentActivity, nirodhatmak } = data;
  const goRoute = (route: string) => router.push(route as never);
  const showSearch = searchQuery.length > 0;

  // ── Home v3 parts (owner, Material Design 3 sample approved) — used by both layouts ──
  const R = ROLES[scheme === 'dark' ? 'dark' : 'light'];
  const heroTitle = workspace.officer_name
    ? t('home.greetName', { greeting, name: workspace.officer_name })
    : t('home.greetOfficer', { greeting });
  const placeLine = workspace.police_station
    ? `${workspace.police_station}${workspace.district ? `, ${workspace.district}` : ''}`
    : '';
  const quickItems: { label: string; icon: typeof FileText; mod: ModuleKey; route: string }[] = [
    { label: t('home.newFir'), icon: FileText, mod: 'fir', route: '/(app)/mukadma/add-fir' },
    { label: t('home.newGd'), icon: BookMarked, mod: 'gd', route: '/(app)/gd/add-gd' },
    { label: t('home.courtWork'), icon: Scale, mod: 'court', route: '/(app)/nyayalay/add' },
    { label: t('home.petition'), icon: Scroll, mod: 'pp', route: '/(app)/prarthna-patra/add' },
    { label: t('home.bnss'), icon: ShieldAlert, mod: 'nk', route: '/(app)/nirodhatmak' },
    { label: t('home.beatBook'), icon: BookOpen, mod: 'halka', route: '/(app)/halka' },
  ];
  // all 6 visible at once (was a sideways row that hid 2), one surfaceContainer region, no inner cards / shadows
  const quickGrid = (
    <View style={{ gap: 10 }}>
      <HomeTitle title={t('home.startNew')} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', backgroundColor: R.surfaceContainer, borderRadius: SHAPE.large, paddingVertical: 8 }}>
        {quickItems.map((q) => (
          <QuickAction key={q.route} label={q.label} icon={q.icon} mod={q.mod} perRow={split ? 6 : 3} onPress={() => router.push(q.route as never)} />
        ))}
      </View>
    </View>
  );
  const productivity = (
    <ProductivityCard
      stats={data.prod}
      pending={{ fir: today.activeCase, firTotal: data.mukadma?.total ?? 0, court: today.activeCourtDocs, pp: today.pendingPrarthnaPatra }}
      go={goRoute}
    />
  );
  const moreWork = (
    <View style={{ gap: 10 }}>
      <HomeTitle title={t('home.summary.title')} />
      <SummaryBento
        nkTotal={nirodhatmak?.total ?? 0}
        reportsWeek={recentCounts.week}
        reportsToday={recentCounts.today}
        gdToday={today.todayGD}
        go={goRoute}
      />
    </View>
  );
  // कार्य जारी रखें: 3 rows, "सब देखें" opens the rest here (up to 6, as before) — "कम दिखाएँ" folds it again
  const shownActivity = recentActivity.slice(0, continueOpen ? 6 : 3);
  const continueList = recentActivity.length > 0 ? (
    <View style={{ gap: 10 }}>
      <HomeTitle
        title={t('home.continueWorking')}
        action={recentActivity.length > 3 ? (continueOpen ? t('home.showLess') : t('home.seeAll')) : undefined}
        onAction={() => setContinueOpen((o) => !o)}
      />
      <View style={{ backgroundColor: C.surface, borderRadius: SHAPE.large, paddingHorizontal: 16 }}>
        {shownActivity.map((a, idx) => <ContinueRow key={`${a.id}-${idx}`} item={a} first={idx === 0} />)}
      </View>
    </View>
  ) : null;

  return (
    <View className="flex-1 bg-background">
      <StatusBar style={statusBarStyle} backgroundColor={C.surface} />

      {split ? null : <AppDrawer visible={drawerOpen} onClose={() => setDrawerOpen(false)} />}

      {/* ── Dashboard Header ────────────────────────────────────── */}
      <DashboardHeader
        onMenuPress={split ? undefined : () => setDrawerOpen(true)}
        onBellPress={() => router.push('/(app)/notifications' as never)}
        unreadCount={noticeCount}
      />

      {/* ── Universal Search bar ────────────────────────────────── */}
      <View style={{
        paddingHorizontal: 16, paddingVertical: 10,
        backgroundColor: C.surface,
        borderBottomWidth: 1, borderBottomColor: C.border,
      }}>
        <SearchBar
          value={searchQuery}
          noResults={!searchLoading && !!searchQuery.trim() && searchResults.length === 0}
          onChangeText={handleSearchChange}
          onFocus={() => { warmKnowledgeSearch().catch(() => {}); }}
          placeholder={t('home.searchPlaceholder')}
          variant="light"
        />
      </View>

      {/* ── Search overlay ─────────────────────────────────────── */}
      {showSearch ? (
        <View className="flex-1 bg-background">
          {searchLoading ? (
            <View className="flex-1 items-center justify-center">
              <ActivityIndicator size="small" color={C.action} />
            </View>
          ) : searchSections.length === 0 ? (
            <EmptyState
              title={t('home.noResultsFor', { query: searchQuery })}
              description={t('home.noResultsDesc')}
            />
          ) : (
            <SectionList
              removeClippedSubviews
              sections={searchSections}
              keyboardShouldPersistTaps="handled"
              ListHeaderComponent={
                <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 6, paddingTop: 10 }}>
                  {[['all', searchResults.length] as [string, number], ...searchModuleCounts].map(([m, n]) => (
                    <Pill
                      key={m}
                      size="sm"
                      label={m === 'all' ? t('common.all', 'सभी') : (SEARCH_MODULE_LABEL[m] ?? m)}
                      count={n}
                      selected={searchModule === m}
                      outline={searchModule !== m}
                      tone="primary"
                      onPress={() => setSearchModule(m)}
                    />
                  ))}
                </ScrollView>
              }
              renderSectionFooter={({ section }) => section.more > 0 ? (
                <Pressable
                  onPress={() => setExpandedModules((prev) => new Set(prev).add(section.module))}
                  style={{ paddingVertical: 8, alignItems: 'flex-start' }}
                  accessibilityRole="button"
                >
                  <Text style={{ ...T.caption1, fontWeight: '700', color: C.action }}>
                    {t('home.searchSeeAll', 'सब देखें')} (+{section.more}) →
                  </Text>
                </Pressable>
              ) : null}
              keyExtractor={(item) => `${item.module}-${item.id}`}
              contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 40 }}
              showsVerticalScrollIndicator={false}
              renderSectionHeader={({ section }) => (
                <View style={{ paddingTop: 14, paddingBottom: 4, backgroundColor: C.bg }}>
                  <Text style={{ ...T.caption1, fontWeight: '700', color: C.textMuted, letterSpacing: 0.6, textTransform: 'uppercase' }}>
                    {section.title}
                  </Text>
                </View>
              )}
              renderItem={({ item }) => (
                <SearchResultRow
                  item={item}
                  query={searchQuery}
                  onPress={() => { clearSearch(); router.push(item.route as never); }}
                />
              )}
            />
          )}
        </View>
      ) : (
        // ── Dashboard body ───────────────────────────────────────
        <ScrollView
          ref={homeScrollRef}
          showsVerticalScrollIndicator={false}
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={{ paddingHorizontal: split ? 24 : 16, paddingTop: 20, paddingBottom: 60, gap: 24 }}
        >
          <HomeScaleContext.Provider value={homeK}>

          {/* ── Hero (home v3, owner): primaryContainer + onPrimaryContainer (M3 — no big saturated area; text 9:1+), greeting =
               Headline, date and थाना on their own lines with plain icons (decorative, hidden from TalkBack).
               Tablet split: greeting left, date + थाना on the right (owner's sample). ── */}
          <View
            accessible
            accessibilityLabel={`${heroTitle}. ${todayFmt}${placeLine ? `. ${placeLine}` : ''}`}
            style={{ backgroundColor: R.primaryContainer, borderRadius: SHAPE.large, paddingHorizontal: split ? 20 : 16, paddingVertical: 14, gap: split ? 16 : 2,
              ...(split ? { flexDirection: 'row' as const, alignItems: 'center' as const } : {}) }}
          >
            <Text style={{ ...TYPE.headline, color: R.onPrimaryContainer, ...(split ? { flex: 1 } : {}) }}>{heroTitle}</Text>
            <View style={{ gap: 2, ...(split ? { alignItems: 'flex-end' as const } : {}) }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <CalendarDays size={Math.round(15 * homeK)} color={R.onPrimaryContainer} />
                <Text style={{ ...TYPE.body, color: R.onPrimaryContainer }}>{todayFmt}</Text>
              </View>
              {placeLine ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <MapPin size={Math.round(15 * homeK)} color={R.onPrimaryContainer} />
                  <Text style={{ ...TYPE.body, color: R.onPrimaryContainer }}>{placeLine}</Text>
                </View>
              ) : null}
            </View>
          </View>

          {split ? (
            // ── Tablet split (owner's sample): नया काम (6 in one line) on top, then two equal columns — left मेरा काम + और काम,
            //    right स्मरणपत्र + कार्य जारी रखें; an empty right column shows small "nothing pending" cards instead of a blank area ──
            <>
              {quickGrid}
              <View style={{ flexDirection: 'row', gap: 20, alignItems: 'flex-start' }}>
                <View style={{ flex: 1, minWidth: 0, gap: 24 }}>
                  {productivity}
                  {moreWork}
                </View>
                <View style={{ flex: 1, minWidth: 0, gap: 24 }}>
                  {reminders.length ? <ReminderCard reminders={reminders} /> : (
                    <EmptyNote icon={CheckCircle2} title={t('home.allClearTitle')} desc={t('home.allClearDesc')} good />
                  )}
                  {continueList ?? (
                    <View style={{ gap: 10 }}>
                      <HomeTitle title={t('home.continueWorking')} />
                      <EmptyNote icon={History} title={t('home.noContinueTitle')} desc={t('home.noContinueDesc')} />
                    </View>
                  )}
                </View>
              </View>
            </>
          ) : (
            <>
              {/* phone order (home v3): नया काम → स्मरणपत्र (समय निकला / आज / आने वाले) → मेरा काम → और काम → कार्य जारी रखें */}
              {quickGrid}
              <ReminderCard reminders={reminders} />
              {productivity}
              {moreWork}
              {continueList}
            </>
          )}

          </HomeScaleContext.Provider>
        </ScrollView>
      )}
    </View>
  );
}

