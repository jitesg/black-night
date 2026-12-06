/**
 * Phase 5 — Pending Actions Screen
 *
 * Shows all PENDING + IN_PROGRESS MANDATORY karyvahi for a FIR,
 * sorted by due_date (overdue first, then by due_date asc, then undated).
 * Tapping a row navigates to karyvahi-detail for quick status update.
 */
import { useState, useCallback } from 'react';
import { View, Text, ScrollView, Pressable, ActivityIndicator, useColorScheme } from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { ChevronRight, CheckCircle2, AlertTriangle, CalendarDays } from 'lucide-react-native';
import {
  getKaryvahiByFIR,
  type FIRKaryvahi,
  type KaryvahiStatus,
  type KaryvahiPriority,
} from '@/lib/db/firKaryvahiRepo';
import { AppHeader } from '@/components/ui/ds/AppHeader';
import { useFIRContext } from '@/context/FIRContext';
import { logger } from '@/lib/logger';
import { isKaryvahiDone, pmPendingInfo } from '@/lib/karyvahiSubSteps';
import { isoToDmy } from '@/lib/dateDisplay';
import { getFIRById } from '@/lib/db/firRepo';
import { THEME } from '@/lib/theme';
import { MODULE_COLORS, ROLES } from '@/lib/designTokens';

type Group = 'over' | 'up' | 'none';

function isOverdue(due_date?: string): boolean {
  if (!due_date) return false;
  return new Date(due_date) < new Date();
}

/** Whole days between today and the due date (+ = days left, − = days late). */
function dayDiff(due_date: string): number {
  const [y, m, d] = due_date.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return 0;
  const now = new Date();
  const a = Date.UTC(y, m - 1, d);
  const b = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((a - b) / 86400000);
}

function groupOf(i: FIRKaryvahi): Group {
  if (!i.due_date) return 'none';
  return isOverdue(i.due_date) ? 'over' : 'up';
}

/** M3 colours for this screen (THEME / ROLES, light + dark). */
function usePaColors() {
  const dark = useColorScheme() === 'dark';
  const tc = dark ? THEME.dark : THEME.light;
  const R = dark ? ROLES.dark : ROLES.light;
  return { dark, tc, R, err: dark ? '#F87171' : '#DC2626', acc: dark ? MODULE_COLORS.fir.dark : MODULE_COLORS.fir.light };
}

function PendingRow({ item, firId, group, last }: { item: FIRKaryvahi; firId: string; group: Group; last: boolean }) {
  const { t } = useTranslation();
  const { tc, R, err } = usePaColors();
  const status = (item.status as KaryvahiStatus) ?? 'PENDING';
  const pm     = pmPendingInfo(item); // पंचनामा व पोस्टमार्टम: 3/6 + what is left
  const over   = group === 'over';

  let dateText = '';
  if (item.due_date) {
    const diff = dayDiff(item.due_date);
    dateText = over
      ? (diff < 0 ? `${isoToDmy(item.due_date)} · ${t('home.daysOver', { days: -diff })}` : `${isoToDmy(item.due_date)} · ${t('home.today')}`)
      : (diff > 0 && diff <= 14 ? `${isoToDmy(item.due_date)} · ${t('home.daysLeftShort', { days: diff })}` : isoToDmy(item.due_date));
  }
  const pre = [t(`fir.karyvahi.status.${status}`, status), pm ? `⏳ ${pm.done}/${pm.total}` : ''].filter(Boolean).join(' · ');

  return (
    <Pressable
      onPress={() => router.push(`/(app)/mukadma/${firId}/karyvahi-detail?karyvahiId=${item.id}` as never)}
      accessibilityRole="button"
      accessibilityLabel={`${item.name}, ${pre}${dateText ? `, ${dateText}` : ''}`}
      style={{
        flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 60, paddingHorizontal: 14, paddingVertical: 10,
        borderBottomWidth: last ? 0 : 1, borderBottomColor: R.outlineVariant,
      }}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontSize: 15, fontWeight: '600', color: over ? err : tc.foreground }} numberOfLines={2}>
          {item.name}
        </Text>
        <Text style={{ fontSize: 13, color: tc.mutedForeground, marginTop: 2 }}>
          {pre}
          {dateText ? (
            <Text style={over ? { color: err, fontWeight: '700' } : {}}>{` · ${dateText}`}</Text>
          ) : null}
        </Text>
        {pm && pm.done > 0 ? (
          <Text style={{ fontSize: 13, color: tc.mutedForeground, marginTop: 2 }}>{pm.remaining}</Text>
        ) : null}
      </View>
      <ChevronRight size={18} color={tc.mutedForeground} />
    </Pressable>
  );
}

/** One group: heading "⚠ समय निकला · 2" + rows on ONE surface (red border for overdue). */
function PendingGroup({ group, items, firId }: { group: Group; items: FIRKaryvahi[]; firId: string }) {
  const { t } = useTranslation();
  const { tc, R, err } = usePaColors();
  if (items.length === 0) return null;
  const over = group === 'over';
  const title = group === 'over' ? t('fir.pendingActions.groupOver') : group === 'up' ? t('fir.pendingActions.groupUp') : t('fir.pendingActions.groupNone');
  return (
    <View style={{ gap: 8 }}>
      <View accessibilityRole="header" style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 }}>
        {over ? <AlertTriangle size={18} color={err} /> : group === 'up' ? <CalendarDays size={18} color={tc.foreground} /> : null}
        <Text style={{ fontSize: 16, fontWeight: '600', color: over ? err : tc.foreground }}>{title}</Text>
        <Text style={{ fontSize: 13, color: tc.mutedForeground }}>· {items.length}</Text>
      </View>
      <View style={{ backgroundColor: tc.card, borderWidth: 1, borderColor: over ? err : R.outlineVariant, borderRadius: 16, overflow: 'hidden' }}>
        {items.map((it, i) => (
          <PendingRow key={it.id} item={it} firId={firId} group={group} last={i === items.length - 1} />
        ))}
      </View>
    </View>
  );
}

/** Top strip: 3 count boxes समय निकला / आने वाले / बिना तारीख. */
function CountStrip({ over, up, none }: { over: number; up: number; none: number }) {
  const { t } = useTranslation();
  const { tc, R } = usePaColors();
  const box = (label: string, n: number, red: boolean) => (
    <View style={{ flex: 1, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 10, backgroundColor: red ? R.errorContainer : tc.secondary }}>
      <Text numberOfLines={1} textBreakStrategy="simple" style={{ fontSize: 12, color: red ? R.onErrorContainer : tc.mutedForeground }}>{label}</Text>
      <Text style={{ fontSize: 22, fontWeight: '700', color: red ? R.onErrorContainer : tc.foreground }}>{n}</Text>
    </View>
  );
  return (
    <View style={{ flexDirection: 'row', gap: 8, paddingTop: 12 }}>
      {box(t('fir.pendingActions.groupOver'), over, over > 0)}
      {box(t('fir.pendingActions.groupUp'), up, false)}
      {box(t('fir.pendingActions.groupNone'), none, false)}
    </View>
  );
}

export default function PendingActionsScreen() {
  const { firId: paramFirId } = useLocalSearchParams<{ firId: string }>();
  const { activeFirId } = useFIRContext();
  const { t } = useTranslation();

  const firId = (paramFirId?.trim() && paramFirId !== 'undefined')
    ? paramFirId
    : activeFirId ?? '';

  const [items, setItems]   = useState<FIRKaryvahi[]>([]);
  const [loading, setLoading] = useState(true);
  const [firNo, setFirNo]     = useState('');
  const { tc, acc } = usePaColors();

  const load = useCallback(async () => {
    if (!firId) { setLoading(false); return; }
    try {
      setLoading(true);
      const all = await getKaryvahiByFIR(firId, 'PendingActions');
      // Filter: MANDATORY + not COMPLETED (execution_count=0 AND status ≠ COMPLETED)
      const pending = all.filter(i => {
        const pri    = ((i.priority as KaryvahiPriority) ?? 'MANDATORY') === 'MANDATORY';
        const done   = isKaryvahiDone(i) || (i.status as KaryvahiStatus) === 'COMPLETED'; // PM karyvahi: 6/6
        return pri && !done;
      });
      // Sort: overdue first → has due_date asc → no due_date last
      pending.sort((a, b) => {
        const aOver = isOverdue(a.due_date);
        const bOver = isOverdue(b.due_date);
        if (aOver !== bOver) return aOver ? -1 : 1;
        if (a.due_date && b.due_date) return a.due_date.localeCompare(b.due_date);
        if (a.due_date) return -1;
        if (b.due_date) return 1;
        return 0;
      });
      setItems(pending);
      // Header subtitle मु0अ0सं0 — display only; a failure keeps the old subtitle.
      try { const fir = await getFIRById(firId); setFirNo(fir?.fir_number ?? ''); } catch { /* keep old subtitle */ }
    } catch (e) {
      logger.warn('[PendingActions] load error:', e);
    } finally {
      setLoading(false);
    }
  }, [firId]);

  useFocusEffect(useCallback(() => { load(); return () => {}; }, [load]));

  const over = items.filter(i => groupOf(i) === 'over');
  const up   = items.filter(i => groupOf(i) === 'up');
  const none = items.filter(i => groupOf(i) === 'none');

  return (
    <View className="flex-1 bg-background">
      <AppHeader
        title={t('fir.pendingActions.title')}
        subtitle={firNo ? t('fir.pendingActions.subtitleFir', { no: firNo }) : t('fir.pendingActions.subtitle')}
        showBack
      />

      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color={acc} />
        </View>
      ) : items.length === 0 ? (
        <View className="flex-1 items-center justify-center gap-3 px-8">
          <CheckCircle2 size={40} color={tc.primary} />
          <Text className="text-base font-semibold text-foreground text-center">
            {t('fir.pendingActions.allDone')}
          </Text>
          <Text className="text-sm text-muted-foreground text-center">
            {t('fir.pendingActions.allDoneDesc')}
          </Text>
        </View>
      ) : (
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 48, gap: 8 }}
        >
          <CountStrip over={over.length} up={up.length} none={none.length} />
          <PendingGroup group="over" items={over} firId={firId} />
          <PendingGroup group="up"   items={up}   firId={firId} />
          <PendingGroup group="none" items={none} firId={firId} />
        </ScrollView>
      )}
    </View>
  );
}
