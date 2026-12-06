/**
 * Reminders — list screen.
 * M3 design C (owner): tabs under the header (सभी / आज / आगे / पूरे, count badge, green indicator) ·
 * today summary (ring n/m + "अगला …") · search · groups (छूटे, आज, कल, अगले 7 दिन, बाद में) as ONE
 * surface each with ReminderCard rows · undo bar · tonal add button.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { useFocusEffect, useRouter, type RelativePathString } from 'expo-router';
import { AlarmClock, AlertTriangle, BellOff, Plus, Search, ShieldCheck, Undo2, X } from 'lucide-react-native';
import Svg, { Circle } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { useColorScheme } from 'nativewind';
import { AppHeader, HeaderIconBtn } from '@/components/ui/ds/AppHeader';
import { THEME } from '@/lib/theme';
import { ROLES } from '@/lib/designTokens';
import * as reminderRepo from '@/lib/db/reminderRepo';
import { hasNotificationPermission, requestReminderPermissions, openAppNotificationSettings } from '@/lib/reminderNotifications';
import {
  clearCompletedReminders, completeReminder, reminderTime, removeReminder, restoreRemovedReminder,
  restoreSnapshot, snoozeReminderUntil,
} from '@/lib/reminderService';
import { navigateToFIRTab } from '@/lib/firNavigation';
import { ReminderCard } from '@/components/reminders/ReminderCard';
import { OVERDUE_COLOR, dayLabel, fmtTime, sameDay } from '@/components/reminders/reminderUi';
import { matchesQuery } from '@/lib/searchUtils';
import { appAlert } from '@/lib/appAlert';

type Reminder = reminderRepo.Reminder;
type Tab = 'today' | 'upcoming' | 'all' | 'done';
type GroupKey = 'overdue' | 'today' | 'tomorrow' | 'week' | 'later' | 'done';

interface Row { r: Reminder; at: number; group: GroupKey }

interface UndoState {
  message: string;
  undo: () => Promise<void>;
}

const GROUP_ORDER: GroupKey[] = ['overdue', 'today', 'tomorrow', 'week', 'later', 'done'];
const GROUP_LABEL: Record<GroupKey, string> = {
  overdue: 'reminders.groupOverdue',
  today: 'reminders.groupToday',
  tomorrow: 'reminders.groupTomorrow',
  week: 'reminders.groupWeek',
  later: 'reminders.groupLater',
  done: 'reminders.groupDone',
};

function groupOf(r: Reminder, at: number, now: number): GroupKey {
  if (r.is_completed) return 'done';
  if (at <= now) return 'overdue';
  const today = new Date(now);
  const d = new Date(at);
  if (sameDay(d, today)) return 'today';
  const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  if (sameDay(d, tomorrow)) return 'tomorrow';
  if (at - now < 7 * 86400000) return 'week';
  return 'later';
}

export default function RemindersScreen() {
  const router = useRouter();
  const { t, i18n } = useTranslation();
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === 'dark';
  const c = THEME[colorScheme ?? 'light'];
  const R = isDark ? ROLES.dark : ROLES.light;

  const [items, setItems] = useState<Reminder[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState<Tab>('all');
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [permOk, setPermOk] = useState(true);
  const [undo, setUndo] = useState<UndoState | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [tick, setTick] = useState(0);

  const loadData = useCallback(async () => {
    try {
      setItems(await reminderRepo.getAllReminders());
      setPermOk(await hasNotificationPermission());
    } catch (e) {
      console.error('[Reminders] load failed:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadData();
      const id = setInterval(() => setTick((n) => n + 1), 30000);
      return () => clearInterval(id);
    }, [loadData])
  );

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') loadData();
    });
    return () => sub.remove();
  }, [loadData]);

  useEffect(() => () => {
    if (undoTimer.current) clearTimeout(undoTimer.current);
  }, []);

  const showUndo = (u: UndoState) => {
    if (undoTimer.current) clearTimeout(undoTimer.current);
    setUndo(u);
    undoTimer.current = setTimeout(() => setUndo(null), 5000);
  };

  const rows = useMemo<Row[]>(() => {
    void tick;
    const now = Date.now();
    return items.map((r) => {
      const at = reminderTime(r, now);
      return { r, at, group: groupOf(r, at, now) };
    });
  }, [items, tick]);

  const stats = useMemo(() => {
    const today = new Date();
    const todayRows = rows.filter((x) => x.group === 'today' || (x.group === 'done' && x.r.completed_at && sameDay(new Date(x.r.completed_at), today)));
    const overdue = rows.filter((x) => x.group === 'overdue').length;
    const doneToday = todayRows.filter((x) => x.group === 'done').length;
    const next = rows.filter((x) => x.group !== 'done' && x.group !== 'overdue').sort((a, b) => a.at - b.at)[0];
    return { total: todayRows.length, doneToday, overdue, next };
  }, [rows]);

  const counts = useMemo(() => ({
    today: rows.filter((x) => x.group === 'overdue' || x.group === 'today').length,
    upcoming: rows.filter((x) => ['tomorrow', 'week', 'later'].includes(x.group)).length,
    all: rows.filter((x) => x.group !== 'done').length,
    done: rows.filter((x) => x.group === 'done').length,
  }), [rows]);

  const sections = useMemo(() => {
    const q = query.trim().toLowerCase();
    const visible = rows.filter((x) => {
      if (q && !matchesQuery(q, x.r.title, x.r.note, x.r.fir_label)) return false;
      if (tab === 'today') return x.group === 'overdue' || x.group === 'today';
      if (tab === 'upcoming') return ['tomorrow', 'week', 'later'].includes(x.group);
      if (tab === 'done') return x.group === 'done';
      return q ? true : x.group !== 'done';
    });
    return GROUP_ORDER.map((g) => {
      const list = visible.filter((x) => x.group === g);
      if (g === 'overdue') list.sort((a, b) => b.at - a.at);
      else if (g === 'done') list.sort((a, b) => (b.r.completed_at ?? 0) - (a.r.completed_at ?? 0));
      else list.sort((a, b) => (a.r.priority === 'high' ? 0 : 1) - (b.r.priority === 'high' ? 0 : 1) || a.at - b.at);
      return { g, list };
    }).filter((s) => s.list.length > 0);
  }, [rows, tab, query]);

  // ── actions ──────────────────────────────────────────────────────────────
  const handleToggleDone = useCallback(async (r: Reminder) => {
    const snapshot = { ...r };
    try {
      if (r.is_completed) {
        await restoreSnapshot({ ...r, is_completed: 0, completed_at: null });
      } else {
        // optimistic: hide it from pending right away
        setItems((list) => list.map((x) => (x.id === r.id && x.repeat_mode === 'once' ? { ...x, is_completed: 1, completed_at: Date.now() } : x)));
        const res = await completeReminder(r);
        let message = t('reminders.completed');
        if (res === 'advanced') {
          const fresh = await reminderRepo.getReminderById(r.id);
          if (fresh) message = t('reminders.advanced', { when: `${dayLabel(reminderTime(fresh), t, i18n.language)} ${fmtTime(reminderTime(fresh))}` });
        }
        showUndo({ message, undo: () => restoreSnapshot(snapshot) });
      }
    } catch (e) {
      console.error('[Reminders] toggle failed:', e);
    }
    loadData();
  }, [i18n.language, loadData, t]);

  const handleDelete = useCallback(async (r: Reminder) => {
    setItems((list) => list.filter((x) => x.id !== r.id));
    try {
      await removeReminder(r);
      showUndo({ message: t('reminders.deleted'), undo: () => restoreRemovedReminder(r.id) });
    } catch (e) {
      console.error('[Reminders] delete failed:', e);
      // Tell the user instead of failing silently.
      appAlert(t('reminders.deleteFailed'), String((e as Error)?.message ?? e));
    }
    loadData();
  }, [loadData, t]);


  const handleSnooze = useCallback(async (r: Reminder, m: number | 'tomorrow') => {
    const snapshot = { ...r };
    let at: number;
    if (m === 'tomorrow') {
      const d = new Date();
      d.setDate(d.getDate() + 1);
      d.setHours(9, 0, 0, 0);
      at = d.getTime();
    } else {
      at = Date.now() + m * 60000;
    }
    try {
      await snoozeReminderUntil(r.id, at);
      showUndo({ message: t('reminders.snoozedTo', { time: `${m === 'tomorrow' ? `${t('reminders.tomorrow')} ` : ''}${fmtTime(at)}` }), undo: () => restoreSnapshot(snapshot) });
    } catch (e) {
      console.error('[Reminders] snooze failed:', e);
    }
    loadData();
  }, [loadData, t]);

  const handleMenu = useCallback((r: Reminder) => {
    appAlert(r.title, undefined, [
      { text: r.is_completed ? t('reminders.undo') : t('reminders.tabDone'), onPress: () => handleToggleDone(r) },
      ...(r.is_completed ? [] : [{ text: t('reminders.snooze') + ' 1h', onPress: () => handleSnooze(r, 60) }]),
      { text: t('common.delete'), style: 'destructive' as const, onPress: () => handleDelete(r) },
      { text: t('common.cancel'), style: 'cancel' as const },
    ]);
  }, [handleDelete, handleSnooze, handleToggleDone, t]);

  const handleUndo = async () => {
    if (!undo) return;
    const u = undo;
    setUndo(null);
    if (undoTimer.current) clearTimeout(undoTimer.current);
    try {
      await u.undo();
    } catch (e) {
      console.error('[Reminders] undo failed:', e);
    }
    loadData();
  };

  const handleClearDone = async () => {
    const ids = items.filter((x) => x.is_completed).map((x) => x.id);
    const n = await clearCompletedReminders();
    showUndo({
      message: t('reminders.cleared', { n }),
      undo: async () => {
        for (const id of ids) await reminderRepo.restoreReminder(id);
      },
    });
    loadData();
  };

  const openEdit = useCallback((r: Reminder) =>
    router.push({ pathname: '/(app)/reminders/add', params: { id: r.id } } as unknown as RelativePathString), [router]);
  const openCase = useCallback((r: Reminder) => {
    if (r.fir_id) navigateToFIRTab('details', r.fir_id, 'push');
  }, []);
  const openAdd = () => router.push('/(app)/reminders/add' as RelativePathString);

  const fixPermission = async () => {
    const ok = await requestReminderPermissions();
    if (!ok) await openAppNotificationSettings();
    setPermOk(ok);
  };

  // ── UI ───────────────────────────────────────────────────────────────────
  const progress = stats.total > 0 ? stats.doneToday / stats.total : 0;
  const tabs: { key: Tab; label: string; n: number }[] = [
    { key: 'all', label: t('reminders.tabAll'), n: counts.all },
    { key: 'today', label: t('reminders.tabToday'), n: counts.today },
    { key: 'upcoming', label: t('reminders.tabUpcoming'), n: counts.upcoming },
    { key: 'done', label: t('reminders.tabDone'), n: counts.done },
  ];
  const emptyText = query ? t('reminders.noResults')
    : tab === 'today' ? t('reminders.emptyToday')
      : tab === 'upcoming' ? t('reminders.emptyUpcoming')
        : tab === 'done' ? t('reminders.emptyDone') : '';

  return (
    <View className="flex-1 bg-background">
      <AppHeader
        title={t('reminders.title')}
        showBack
        actions={
          <View style={{ flexDirection: 'row', gap: 4 }}>
            <HeaderIconBtn icon={Search} label={t('reminders.search')} onPress={() => { setSearchOpen((v) => !v); if (searchOpen) setQuery(''); }} />
            <HeaderIconBtn icon={ShieldCheck} label={t('reminders.health')} onPress={() => router.push('/(app)/reminders/health' as RelativePathString)} />
          </View>
        }
      />

      {/* M3 primary tabs (count badge, green indicator) */}
      {items.length > 0 ? (
        <View style={{ flexDirection: 'row', backgroundColor: c.card, borderBottomWidth: 1, borderBottomColor: R.outlineVariant }}>
          {tabs.map((x) => {
            const active = tab === x.key;
            return (
              <Pressable
                key={x.key}
                onPress={() => setTab(x.key)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                style={{ flex: 1, height: 48, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6 }}
              >
                <Text textBreakStrategy="simple" numberOfLines={1} style={{ color: active ? c.primary : c.mutedForeground, fontWeight: active ? '700' : '600', fontSize: 14 }}>
                  {x.label}
                </Text>
                {x.n > 0 ? (
                  <View style={{ minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: active ? c.primary : c.secondary }}>
                    <Text style={{ color: active ? c.primaryForeground : c.foreground, fontWeight: '700', fontSize: 11, lineHeight: 14 }}>{x.n}</Text>
                  </View>
                ) : null}
                {active ? (
                  <View style={{ position: 'absolute', bottom: 0, left: '22%', right: '22%', height: 3, borderTopLeftRadius: 3, borderTopRightRadius: 3, backgroundColor: c.primary }} />
                ) : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}

      <ScrollView
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadData(); }} tintColor={c.primary} />}
        contentContainerStyle={{ padding: 16, paddingBottom: 120 }}
        keyboardShouldPersistTaps="handled"
      >
        {!permOk ? (
          <Pressable
            onPress={fixPermission}
            className="mb-3 rounded-2xl p-3.5 flex-row items-center gap-3 active:opacity-80"
            style={{ backgroundColor: isDark ? '#7F1D1D55' : '#FEE2E2', borderWidth: 1, borderColor: isDark ? '#F8717155' : '#FCA5A5' }}
          >
            <BellOff size={20} color={isDark ? '#FCA5A5' : '#B91C1C'} />
            <View className="flex-1">
              <Text style={{ color: isDark ? '#FCA5A5' : '#991B1B', fontWeight: '700', fontSize: 14 }}>{t('reminders.permTitle')}</Text>
              <Text style={{ color: isDark ? '#FECACA' : '#B91C1C', fontSize: 12, marginTop: 2 }}>{t('reminders.permDesc')}</Text>
            </View>
          </Pressable>
        ) : null}

        {/* Today summary: ring n/m + "अगला …" (M3 surfaceContainer) */}
        {items.length > 0 ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 12, padding: 14, marginBottom: 14, backgroundColor: R.surfaceContainer }}>
            {stats.total > 0 ? (
              <View style={{ width: 46, height: 46, alignItems: 'center', justifyContent: 'center' }}>
                <Svg width={46} height={46} style={{ position: 'absolute' }}>
                  <Circle cx={23} cy={23} r={19} stroke={R.primaryContainer} strokeWidth={5} fill="none" />
                  <Circle
                    cx={23} cy={23} r={19} stroke={c.primary} strokeWidth={5} fill="none" strokeLinecap="round"
                    strokeDasharray={`${2 * Math.PI * 19}`} strokeDashoffset={2 * Math.PI * 19 * (1 - progress)}
                    transform="rotate(-90 23 23)"
                  />
                </Svg>
                <Text style={{ color: c.foreground, fontSize: 12, fontWeight: '700' }}>{stats.doneToday}/{stats.total}</Text>
              </View>
            ) : (
              <View style={{ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: R.primaryContainer }}>
                <AlarmClock size={22} color={c.primary} />
              </View>
            )}
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ color: c.foreground, fontSize: 15, fontWeight: '600' }}>
                {stats.total > 0 ? `${t('reminders.tabToday')} ${t('reminders.heroDone', { done: stats.doneToday, total: stats.total })}` : t('reminders.heroFree')}
              </Text>
              {stats.next ? (
                <Text numberOfLines={1} style={{ color: c.mutedForeground, fontSize: 13, marginTop: 2 }}>
                  {t('reminders.heroNext')} {dayLabel(stats.next.at, t, i18n.language)} {fmtTime(stats.next.at)} · {stats.next.r.title}
                </Text>
              ) : null}
            </View>
          </View>
        ) : null}

        {/* Search */}
        {searchOpen ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, borderRadius: 14, paddingHorizontal: 12, backgroundColor: c.secondary, marginBottom: 12 }}>
            <Search size={16} color={c.mutedForeground} />
            <TextInput
              autoFocus
              value={query}
              onChangeText={setQuery}
              placeholder={t('reminders.search')}
              placeholderTextColor={c.mutedForeground}
              style={{ flex: 1, color: c.foreground, fontSize: 15, paddingVertical: 0 }}
            />
            {query ? (
              <Pressable onPress={() => setQuery('')} hitSlop={8}><X size={16} color={c.mutedForeground} /></Pressable>
            ) : null}
          </View>
        ) : null}

        {/* Empty states */}
        {!loading && items.length === 0 ? (
          <View className="py-16 items-center justify-center">
            <View style={{ width: 72, height: 72, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: isDark ? '#1E293B' : '#EEF2FF', marginBottom: 16 }}>
              <AlarmClock size={34} color={c.primary} />
            </View>
            <Text className="text-lg font-bold text-foreground mb-1 text-center">{t('reminders.noneYet')}</Text>
            <Text className="text-sm text-muted-foreground text-center mb-6" style={{ maxWidth: 300 }}>{t('reminders.emptyDesc')}</Text>
            <Pressable onPress={openAdd} className="bg-primary px-5 h-11 rounded-xl flex-row items-center gap-2 active:opacity-80">
              <Plus size={18} color="#FFFFFF" />
              <Text className="text-sm font-semibold text-white">{t('reminders.createReminder')}</Text>
            </Pressable>
          </View>
        ) : null}
        {!loading && items.length > 0 && sections.length === 0 ? (
          <Text style={{ color: c.mutedForeground, textAlign: 'center', marginTop: 32, fontSize: 14 }}>{emptyText}</Text>
        ) : null}

        {/* Sections: heading + ONE surface of rows per group */}
        {sections.map(({ g, list }) => (
          <View key={g} style={{ marginBottom: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8, paddingHorizontal: 2 }}>
              {g === 'overdue' ? <AlertTriangle size={15} color={OVERDUE_COLOR} /> : null}
              <Text style={{ color: g === 'overdue' ? OVERDUE_COLOR : c.primary, fontSize: 14, fontWeight: '600', flex: 1 }}>
                {t(GROUP_LABEL[g])} · {list.length}
              </Text>
              {g === 'done' ? (
                <Pressable onPress={handleClearDone} hitSlop={10}>
                  <Text style={{ color: c.destructive, fontSize: 13, fontWeight: '600' }}>{t('reminders.clearDone')}</Text>
                </Pressable>
              ) : null}
            </View>
            <View
              style={{
                borderRadius: 16, overflow: 'hidden', borderWidth: 1, backgroundColor: c.card,
                borderColor: g === 'overdue' ? `${OVERDUE_COLOR}73` : R.outlineVariant,
              }}
            >
              {list.map(({ r, at }, i) => (
                <ReminderCard
                  key={r.id}
                  reminder={r}
                  at={at}
                  state={g === 'done' ? 'done' : g === 'overdue' ? 'overdue' : 'pending'}
                  showDay={g !== 'today'}
                  last={i === list.length - 1}
                  onPress={openEdit}
                  onToggleDone={handleToggleDone}
                  onDelete={handleDelete}
                  onSnooze={handleSnooze}
                  onOpenCase={openCase}
                  onMenu={handleMenu}
                />
              ))}
            </View>
          </View>
        ))}
      </ScrollView>

      {/* Add button */}
      <Pressable
        onPress={openAdd}
        accessibilityRole="button"
        accessibilityLabel={t('reminders.addReminder')}
        className="active:opacity-85"
        style={{
          position: 'absolute', right: 20, bottom: 32,
          height: 56, paddingHorizontal: 20, borderRadius: 16, backgroundColor: R.primaryContainer,
          flexDirection: 'row', alignItems: 'center', gap: 8, elevation: 4,
          shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 8, shadowOffset: { width: 0, height: 3 },
        }}
      >
        <Plus size={22} color={R.onPrimaryContainer} strokeWidth={2.5} />
        <Text style={{ color: R.onPrimaryContainer, fontWeight: '700', fontSize: 15 }}>{t('reminders.newReminder')}</Text>
      </Pressable>

      {/* Undo bar */}
      {undo ? (
        <View
          style={{
            position: 'absolute', left: 16, right: 16, bottom: 100, borderRadius: 14,
            backgroundColor: isDark ? '#F1F5F9' : '#1F2937', flexDirection: 'row', alignItems: 'center',
            paddingLeft: 16, paddingRight: 6, minHeight: 50, elevation: 8,
          }}
        >
          <Text style={{ flex: 1, color: isDark ? '#0F172A' : '#F9FAFB', fontSize: 14, fontWeight: '500', paddingVertical: 8 }} numberOfLines={2}>
            {undo.message}
          </Text>
          <Pressable onPress={handleUndo} className="flex-row items-center gap-1.5 px-3 h-10 rounded-xl active:opacity-70">
            <Undo2 size={16} color={isDark ? '#2563EB' : '#93C5FD'} />
            <Text style={{ color: isDark ? '#2563EB' : '#93C5FD', fontWeight: '700', fontSize: 14 }}>{t('reminders.undo')}</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}
