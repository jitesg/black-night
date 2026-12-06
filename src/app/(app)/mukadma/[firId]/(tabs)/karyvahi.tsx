import { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import { ErrorBoundary } from '@/components/common/ErrorBoundary';
import { newDiaryDefaultDate } from '@/lib/caseDiaryTime';
import { getFIRById } from '@/lib/db/firRepo';
import { logger } from '@/lib/logger';
import { View, Text, Pressable, ActivityIndicator, TextInput, ScrollView, Modal, KeyboardAvoidingView, useWindowDimensions } from 'react-native';
import Svg, { Circle as SvgCircle } from 'react-native-svg';
import { useLocalSearchParams, router } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { useColorScheme } from 'nativewind';
import {
  Plus, CheckCircle2, Circle, Trash2, AlertTriangle, ChevronRight,
  Info, BookOpen, ChevronDown, ChevronUp, Ban, Pause,
  PlayCircle, Lock, CalendarDays, Search, X, ListChecks,
} from 'lucide-react-native';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  getKaryvahiByFIR, deleteKaryvahi, updateKaryvahiStatus, updateKaryvahiQueuedFlag, setKaryvahiSubSteps,
  nextKaryvahiInstanceId,
  type FIRKaryvahi, type KaryvahiPriority, type KaryvahiStatus,
} from '@/lib/db/firKaryvahiRepo';
import { getConditionsForFIR, type ActionCondition } from '@/lib/db/actionConditionsRepo';
import {
  getCaseDiariesByFIR, createCaseDiary, getNextDiaryNumber,
  getKaryvahiTimelineForFIR,
  type CaseDiary, type KaryvahiTimelineEntry,
} from '@/lib/db/caseDiaryRepo';
import { AppHeader } from '@/components/ui/ds/AppHeader';
import { useFIRContext } from '@/context/FIRContext';
import { THEME } from '@/lib/theme';
import { ROLES } from '@/lib/designTokens';
import { matchDefaultKaryvahi } from '@/lib/karyvahiNames';
import { getDefaultKnowledge } from '@/lib/defaultKaryvahiKnowledge';
import { matchesQuery } from '@/lib/searchUtils';
import { NAV_BAR_INSET } from '@/lib/navBarInset';
import {
  checklistOf, isKaryvahiDone, pmPendingInfo, parseSubSteps, subStepProgress, toggleSubStep, subStepNote, type ChecklistDef,
} from '@/lib/karyvahiSubSteps';
import { isoToDmy } from '@/lib/dateDisplay';
import { htmlToPlainText } from '@/lib/stringUtils';

type FilterMode = 'all' | 'pending' | 'completed';
type ActiveView = 'general' | 'diary';

// ── Semantic colours helper ───────────────────────────────────────────────────
type SemanticKey = KaryvahiPriority | 'COMPLETED_STATUS' | 'IN_PROGRESS_STATUS' | 'PENDING_STATUS';
type SemanticColor = { fg: string; bg: string; border: string };

function getSemanticColors(scheme: 'light' | 'dark'): Record<SemanticKey, SemanticColor> {
  const dark = scheme === 'dark';
  return {
    MANDATORY:         { fg: dark ? '#F87171' : '#DC2626', bg: dark ? '#F871711A' : '#FEF2F2', border: dark ? '#F8717140' : '#FECACA' },
    CONDITIONAL:       { fg: dark ? '#FBBF24' : '#D97706', bg: dark ? '#FBBF241A' : '#FFFBEB', border: dark ? '#FBBF2440' : '#FDE68A' },
    RECOMMENDED:       { fg: dark ? '#4ADE80' : '#16A34A', bg: dark ? '#4ADE801A' : '#F0FDF4', border: dark ? '#4ADE8040' : '#BBF7D0' },
    COMPLETED_STATUS:  { fg: dark ? '#4ADE80' : '#16A34A', bg: dark ? '#4ADE801A' : '#F0FDF4', border: dark ? '#4ADE8040' : '#BBF7D0' },
    IN_PROGRESS_STATUS:{ fg: dark ? '#60A5FA' : '#2563EB', bg: dark ? '#60A5FA1A' : '#EFF6FF', border: dark ? '#60A5FA40' : '#BFDBFE' },
    PENDING_STATUS:    { fg: dark ? '#94A3B8' : '#6B7280', bg: dark ? '#94A3B81A' : '#F9FAFB', border: dark ? '#334155'   : '#E5E7EB' },
  };
}

// ── Priority config — labels and emoji ───────────────────────────────────────
const PRIORITY_CONFIG: Record<KaryvahiPriority, { label: string; emoji: string }> = {
  MANDATORY:    { label: 'अनिवार्य',    emoji: '🔴' },
  CONDITIONAL:  { label: 'सशर्त',       emoji: '🟡' },
  RECOMMENDED:  { label: 'अनुशंसित',    emoji: '🟢' },
};

// ── Status config — icon is a factory fn taking dynamic color ────────────────
const STATUS_CONFIG: Record<KaryvahiStatus, { label: string; icon: (color: string) => React.ReactNode }> = {
  PENDING:        { label: 'लंबित',          icon: (c) => <Circle       size={12} color={c} /> },
  IN_PROGRESS:    { label: 'प्रगति में',     icon: (c) => <PlayCircle   size={12} color={c} /> },
  COMPLETED:      { label: 'पूर्ण',          icon: (c) => <CheckCircle2 size={12} color={c} /> },
  NOT_APPLICABLE: { label: 'लागू नहीं', icon: (c) => <Ban          size={12} color={c} /> },
  DEFERRED:       { label: 'स्थगित',         icon: (c) => <Pause        size={12} color={c} /> },
};

function getStatusColor(status: KaryvahiStatus, sem: Record<SemanticKey, SemanticColor>): SemanticColor {
  switch (status) {
    case 'COMPLETED':
      return sem.COMPLETED_STATUS;
    case 'IN_PROGRESS':
      return sem.IN_PROGRESS_STATUS;
    case 'PENDING':
    default:
      return sem.PENDING_STATUS;
  }
}

const STATUS_ORDER: KaryvahiStatus[] = ['PENDING', 'IN_PROGRESS', 'COMPLETED'];

// ── Reusable presentational card component ────────────────────────────────────
function KaryvahiRowCard({
  leftAccentColor,
  title,
  subtitle,
  statusSlot,
  badgeSlot,
  footerSlot,
  bannerSlot,
  onPress,
  dimmed,
}: {
  leftAccentColor: string;
  title: string;
  subtitle?: React.ReactNode;
  statusSlot?: React.ReactNode;
  badgeSlot?: React.ReactNode;
  footerSlot?: React.ReactNode;
  bannerSlot?: React.ReactNode;
  onPress: () => void;
  dimmed?: boolean;
}) {
  const { colorScheme } = useColorScheme();
  const R = colorScheme === 'dark' ? ROLES.dark : ROLES.light;

  // M3 चरण 5 ख (owner, design A): flat card, outlineVariant border, 4 dp priority edge, radius 16, no shadow
  return (
    <Pressable
      onPress={onPress}
      className={`bg-card mb-2.5 ${dimmed ? 'opacity-60' : ''}`}
      style={{
        borderWidth: 1,
        borderColor: R.outlineVariant,
        borderRadius: 16,
        paddingLeft: 14, paddingRight: 12, paddingTop: 12, paddingBottom: 4,
        borderLeftWidth: 4,
        borderLeftColor: leftAccentColor,
        borderCurve: 'continuous',
      }}
    >
      {bannerSlot && <View className="mb-2">{bannerSlot}</View>}

      <View className="flex-row items-start justify-between gap-2.5">
        <View className="flex-1 gap-1">
          <View className="flex-row items-center gap-1.5 flex-wrap">
            <Text className="text-foreground flex-1" style={{ fontSize: 15, fontWeight: '600' }} numberOfLines={2}>
              {title}
            </Text>
            {badgeSlot}
          </View>
          {subtitle}
        </View>

        {statusSlot && (
          <View className="items-end justify-start flex-shrink-0">
            {statusSlot}
          </View>
        )}
      </View>

      {footerSlot && (
        <View className="mt-2.5 pt-2.5">
          {footerSlot}
        </View>
      )}
    </Pressable>
  );
}

// ── Execution info modal content ──────────────────────────────────────────────
function ExecutionInfoContent({ item }: { item: FIRKaryvahi }) {
  const { t } = useTranslation();
  const { colorScheme } = useColorScheme();
  const sem = getSemanticColors(colorScheme ?? 'light');
  const count = item.execution_count ?? 0;
  return (
    <View className="gap-3">
      <Text className="text-sm text-foreground leading-6">
        {count === 0
          ? t('fir.karyvahi.executionInfo_zero')
          : count === 1
            ? t('fir.karyvahi.executionInfo_one')
            : t('fir.karyvahi.executionInfo_other', { count })}
      </Text>
      {count > 1 && (
        <View
          className="flex-row items-start gap-2 rounded-xl px-3 py-2"
          style={{ backgroundColor: sem.CONDITIONAL.bg, borderWidth: 1, borderColor: sem.CONDITIONAL.border }}
        >
          <AlertTriangle size={13} color={sem.CONDITIONAL.fg} style={{ marginTop: 1 }} />
          <Text className="text-xs flex-1" style={{ color: sem.CONDITIONAL.fg }}>
            {t('fir.karyvahi.executionMultiWarning', { count })}
          </Text>
        </View>
      )}
      <Text className="text-xs text-muted-foreground">
        {t('fir.karyvahi.completionAutoNote')}
      </Text>
    </View>
  );
}

// ── StatusDropdown — Modal-anchored with theme tokens & index-based borders ───
function StatusDropdown({
  current,
  onSelect,
}: {
  current: KaryvahiStatus;
  onSelect: (s: KaryvahiStatus) => void;
}) {
  const [open, setOpen]       = useState(false);
  const [anchor, setAnchor]   = useState({ x: 0, y: 0, w: 0, h: 0 });
  const triggerRef            = useRef<View>(null);
  const { colorScheme }       = useColorScheme();
  const isDark                = colorScheme === 'dark';
  const c                     = THEME[colorScheme ?? 'light'];
  const sem                   = getSemanticColors(colorScheme ?? 'light');

  const cfg = STATUS_CONFIG[current] ?? STATUS_CONFIG.PENDING;
  // M3 चरण 5 ख (owner, design A): tonal chip — लंबित = warning container, प्रगति में = blue tint
  const R = isDark ? ROLES.dark : ROLES.light;
  const chip = current === 'IN_PROGRESS'
    ? { bg: isDark ? '#172A45' : '#DBEAFE', fg: isDark ? '#93C5FD' : '#1D4ED8' }
    : { bg: R.warningContainer, fg: R.onWarningContainer };

  const openDropdown = (e: { stopPropagation: () => void }) => {
    e.stopPropagation();
    triggerRef.current?.measure((_fx, _fy, width, height, px, py) => {
      setAnchor({ x: px, y: py, w: width, h: height });
      setOpen(true);
    });
  };

  const PANEL_WIDTH = 160;
  const panelLeft   = anchor.x + anchor.w - PANEL_WIDTH;
  const panelTop    = anchor.y + anchor.h + 4;

  return (
    <View>
      <Pressable
        ref={triggerRef}
        onPress={openDropdown}
        className="flex-row items-center gap-1 active:opacity-70"
        style={{ borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, backgroundColor: chip.bg }}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel={`स्थिति: ${cfg.label}`}
      >
        <Text style={{ fontSize: 12, fontWeight: '700', color: chip.fg }}>{cfg.label}</Text>
        {open ? <ChevronUp size={12} color={chip.fg} /> : <ChevronDown size={12} color={chip.fg} />}
      </Pressable>

      <Modal
        visible={open}
        transparent
        animationType="none"
        onRequestClose={() => setOpen(false)}
        statusBarTranslucent
      >
        <Pressable
          style={{ paddingBottom: NAV_BAR_INSET, flex: 1 }}
          onPress={() => setOpen(false)}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={{
              position: 'absolute',
              left: panelLeft,
              top: panelTop,
              width: PANEL_WIDTH,
              backgroundColor: c.card,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: c.border,
              ...(isDark ? {} : {
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 4 },
                shadowOpacity: 0.10,
                shadowRadius: 12,
                elevation: 8,
              }),
            }}
          >
            {STATUS_ORDER.map((s, idx) => {
              const isFirst = idx === 0;
              const isLast = idx === STATUS_ORDER.length - 1;
              const sCfg = STATUS_CONFIG[s];
              const sColor = getStatusColor(s, sem);
              return (
                <Pressable
                  key={s}
                  onPress={(e) => { e.stopPropagation(); setOpen(false); onSelect(s); }}
                  className="flex-row items-center gap-2 px-3 py-2.5 active:bg-secondary"
                  style={{
                    borderBottomWidth: !isLast ? 0.5 : 0,
                    borderBottomColor: c.border,
                    borderTopLeftRadius: isFirst ? 12 : 0,
                    borderTopRightRadius: isFirst ? 12 : 0,
                    borderBottomLeftRadius: isLast ? 12 : 0,
                    borderBottomRightRadius: isLast ? 12 : 0,
                  }}
                >
                  {sCfg.icon(sColor.fg)}
                  <Text className="text-xs font-medium" style={{ color: sColor.fg }}>{sCfg.label}</Text>
                </Pressable>
              );
            })}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

// ── Reason modal (for N.A. / Deferred) ────────────────────────────────────────
function ReasonModal({
  visible,
  statusLabel,
  onConfirm,
  onCancel,
}: {
  visible: boolean;
  statusLabel: string;
  onConfirm: (reason: string) => void;
  onCancel: () => void;
}) {
  const [reason, setReason] = useState('');
  const { colorScheme } = useColorScheme();
  const c = THEME[colorScheme ?? 'light'];

  useEffect(() => { if (visible) setReason(''); }, [visible]);
  if (!visible) return null;
  return (
    <AlertDialog open={visible} onOpenChange={(o) => { if (!o) onCancel(); }}>
      <AlertDialogContent>
        <KeyboardAvoidingView
          behavior={process.env.EXPO_OS === 'ios' ? 'padding' : process.env.EXPO_OS === 'web' ? undefined : 'height'}
          style={{ width: '100%' }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>कारण लिखें</AlertDialogTitle>
            <AlertDialogDescription>
              Please provide a reason for marking this action as &quot;{statusLabel}&quot;.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <TextInput
            value={reason}
            onChangeText={setReason}
            placeholder="कारण लिखें…"
            multiline
            numberOfLines={3}
            className="border border-border rounded-xl px-3 py-2 text-sm text-foreground bg-card"
            style={{ minHeight: 72, textAlignVertical: 'top' }}
            placeholderTextColor={c.mutedForeground}
          />
          <AlertDialogFooter>
            <AlertDialogCancel onPress={onCancel}><Text>रद्द करें</Text></AlertDialogCancel>
            <AlertDialogAction
              onPress={() => { if (reason.trim()) onConfirm(reason.trim()); }}
              disabled={!reason.trim()}
            >
              <Text>पुष्टि करें</Text>
            </AlertDialogAction>
          </AlertDialogFooter>
        </KeyboardAvoidingView>
      </AlertDialogContent>
    </AlertDialog>
  );
}

// ── Karyvahi card (General tab) ───────────────────────────────────────────────
// ── पंचनामा व पोस्टमार्टम: inner checklist (6 parts, owner) ──────────────────────
function PmSubStepsPanel({ item, def, onWrite, onChange }: {
  item: FIRKaryvahi;
  /** पंचनामा व पोस्टमार्टम (6 parts) / घटनास्थल निरीक्षण (5 parts, 3 optional) */
  def: ChecklistDef;
  onWrite: (item: FIRKaryvahi) => void;
  onChange: (item: FIRKaryvahi, json: string) => void;
}) {
  const { colorScheme } = useColorScheme();
  const c = THEME[colorScheme ?? 'light'];
  const sem = getSemanticColors(colorScheme ?? 'light');
  const [open, setOpen] = useState(false);
  const map = useMemo(() => parseSubSteps(item.sub_steps_json, def), [item.sub_steps_json, def]);
  const prog = subStepProgress(map, def);
  const barColor = prog.complete ? sem.COMPLETED_STATUS.fg : sem.CONDITIONAL.fg;

  const onToggle = (id: string) => onChange(item, JSON.stringify(toggleSubStep(map, id, Date.now(), def)));

  return (
    <View className="mb-2.5">
      <Pressable
        onPress={(e) => { e.stopPropagation(); setOpen((v) => !v); }}
        className="flex-row items-center gap-2 bg-secondary"
        style={{ borderRadius: 10, paddingHorizontal: 10, minHeight: 40 }}
        hitSlop={4}
        accessibilityLabel={`चेकलिस्ट ${prog.done} में से ${prog.total}`}
      >
        <ListChecks size={14} color={barColor} />
        <Text className="text-xs font-semibold" style={{ color: barColor }}>
          चेकलिस्ट {prog.done}/{prog.total} {prog.complete ? '✓' : ''}
        </Text>
        {prog.optionalTotal > 0 ? (
          <Text className="text-xs text-muted-foreground" numberOfLines={1}>+ वैकल्पिक {prog.optionalDone}/{prog.optionalTotal}</Text>
        ) : null}
        <View className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: c.border }}>
          <View style={{ width: `${Math.round((prog.done / prog.total) * 100)}%`, height: '100%', backgroundColor: barColor }} />
        </View>
        {open ? <ChevronUp size={14} color={c.mutedForeground} /> : <ChevronDown size={14} color={c.mutedForeground} />}
      </Pressable>

      {open && (
        <View className="mt-1.5 gap-0.5">
          {def.steps.map((s) => {
            const st = map[s.id];
            const isDone = !!st?.done;
            const note = subStepNote(st);
            return (
              <Pressable
                key={s.id}
                onPress={(e) => { e.stopPropagation(); onToggle(s.id); }}
                className="flex-row items-center gap-2 px-1.5 py-1.5 rounded-md"
                accessibilityRole="checkbox"
                accessibilityState={{ checked: isDone }}
              >
                {isDone
                  ? <CheckCircle2 size={16} color={sem.COMPLETED_STATUS.fg} />
                  : <Circle size={16} color={c.mutedForeground} />}
                <Text className={`text-xs flex-1 ${isDone ? 'text-muted-foreground' : 'text-foreground'}`}>
                  {s.label}
                  {s.optional ? <Text className="text-xs text-muted-foreground"> (वैकल्पिक)</Text> : null}
                </Text>
                {note ? (
                  <Text className="text-xs font-medium" style={{ color: sem.COMPLETED_STATUS.fg }}>{note}</Text>
                ) : null}
                {/* वाहन card: GD / RTO / प्रार्थना पत्र / न्यायालय format for this part — generating it ticks the part */}
                {!isDone && s.openFormat ? (
                  <Pressable
                    onPress={(e) => {
                      e.stopPropagation();
                      router.push(`/(app)/formats/fill?formatId=${encodeURIComponent(s.openFormat!)}&callingModule=KARYVAHI&firId=${encodeURIComponent(item.fir_id)}&ckK=${encodeURIComponent(item.id)}&ckP=${encodeURIComponent(s.id)}` as never);
                    }}
                    hitSlop={6}
                    accessibilityRole="button"
                    accessibilityLabel={`${s.label} — प्रारूप भरें`}
                    style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, borderWidth: 1, borderColor: `${c.primary}66`, backgroundColor: `${c.primary}14` }}
                  >
                    <Text className="text-xs font-semibold" style={{ color: c.primary }}>📄 प्रारूप</Text>
                  </Pressable>
                ) : null}
              </Pressable>
            );
          })}
          {!prog.complete && (
            <Pressable
              onPress={(e) => { e.stopPropagation(); onWrite(item); }}
              className="self-start flex-row items-center gap-1 mt-1 px-2.5 py-1.5 rounded-lg"
              style={{ backgroundColor: `${c.primary}18` }}
            >
              <BookOpen size={13} color={c.primary} />
              <Text className="text-xs font-semibold" style={{ color: c.primary }}>बाकी {prog.total - prog.done} लिखें →</Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

function KaryvahiCard({
  item,
  firId,
  diaries,
  onDelete,
  onCircleInfo,
  onStatusChange,
  onQueueToggle,
  onWriteDiary,
  onSubStepsChange,
  blockerName,
}: {
  item: FIRKaryvahi;
  firId: string;
  diaries: CaseDiary[];
  onDelete: (id: string) => void;
  onCircleInfo: (item: FIRKaryvahi) => void;
  onStatusChange: (item: FIRKaryvahi, newStatus: KaryvahiStatus) => void;
  onQueueToggle: (item: FIRKaryvahi) => void;
  onWriteDiary: (item: FIRKaryvahi) => void;
  onSubStepsChange: (item: FIRKaryvahi, json: string) => void;
  blockerName?: string;
}) {
  const { t } = useTranslation();
  const { colorScheme } = useColorScheme();
  const c = THEME[colorScheme ?? 'light'];
  const sem = getSemanticColors(colorScheme ?? 'light');

  const count        = item.execution_count ?? 0;
  const done         = isKaryvahiDone(item); // पंचनामा व पोस्टमार्टम: only at 6/6
  const multipleExec = count > 1 && done;
  const locked       = (item.is_locked ?? 0) === 1 && !done;
  const status: KaryvahiStatus = done ? 'COMPLETED' : ((item.status as KaryvahiStatus) ?? 'PENDING');
  const priority     = (item.priority as KaryvahiPriority) ?? 'MANDATORY';
  const queued       = (item.queued_for_diary ?? 0) === 1;
  const R            = colorScheme === 'dark' ? ROLES.dark : ROLES.light;

  const defKey       = matchDefaultKaryvahi(item.name);
  const defKnowledge = defKey ? getDefaultKnowledge(defKey) : null;
  const subtitleWhat = defKnowledge?.what;

  const leftAccentColor = multipleExec
    ? sem.CONDITIONAL.fg
    : done
      ? sem.COMPLETED_STATUS.fg
      : sem[priority].fg;

  const diaryNumber = useMemo(() => {
    if (!done || !item.completed_by_diary_id) return null;
    const idx = diaries.findIndex((d) => d.id === item.completed_by_diary_id);
    return idx >= 0 ? idx + 1 : null;
  }, [done, item.completed_by_diary_id, diaries]);

  const banner = locked ? (
    <View
      className="flex-row items-center gap-1.5 rounded-lg px-2.5 py-1"
      style={{ backgroundColor: c.secondary }}
    >
      <Lock size={12} color={c.mutedForeground} />
      <Text className="text-xs text-muted-foreground flex-1" numberOfLines={1}>
        {blockerName
          ? t('fir.karyvahi.lockedWaiting', { name: blockerName })
          : t('fir.karyvahi.locked')}
      </Text>
    </View>
  ) : undefined;

  const checklistDef = checklistOf(item); // पंचनामा व पोस्टमार्टम / घटनास्थल निरीक्षण
  const pmPending = pmPendingInfo(item); // checklist card not yet complete
  // M3 चरण 5 ख (owner, design A): checklist card still open → warning chip "⏳ n/6" at the top right
  // (the old "Done ×n" pill is gone — "✓ पूर्ण" + the "n× किया" line say the same).
  const pendingChip = pmPending ? (
    <View style={{ borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, backgroundColor: R.warningContainer }}>
      <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '700', color: R.onWarningContainer }}>
        ⏳ {pmPending.done}/{pmPending.total}
      </Text>
    </View>
  ) : null;

  const subtitleContent = (
    <View className="gap-0.5">
      {subtitleWhat ? (
        <Text className="text-xs text-muted-foreground mt-0.5" numberOfLines={1}>
          {subtitleWhat}
        </Text>
      ) : null}
      {pmPending && pmPending.done > 0 ? (
        <Text className="text-xs mt-0.5" style={{ color: sem.CONDITIONAL.fg }}>
          {pmPending.remaining}
        </Text>
      ) : null}
      {done && diaryNumber !== null && (
        <View className="flex-row items-center gap-1 mt-0.5">
          <BookOpen size={11} color={c.mutedForeground} />
          <Text className="text-xs text-muted-foreground">
            {t('fir.karyvahi.performedInDiary', { n: String(diaryNumber).padStart(2, '0') })}
          </Text>
        </View>
      )}

      {multipleExec && (
        <View className="flex-row items-center gap-1 mt-0.5">
          <AlertTriangle size={11} color={sem.CONDITIONAL.fg} />
          <Text className="text-xs font-medium" style={{ color: sem.CONDITIONAL.fg }}>
            {t('fir.karyvahi.performedTimes', { count })}
          </Text>
        </View>
      )}
    </View>
  );

  const statusControl = done ? (
    <View
      className="flex-row items-center gap-1"
      style={{ borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, backgroundColor: R.primaryContainer }}
    >
      <Text style={{ fontSize: 12, fontWeight: '700', color: R.onPrimaryContainer }}>✓ {t('fir.karyvahi.filterCompleted')}</Text>
    </View>
  ) : pendingChip ?? (
    <StatusDropdown
      current={status}
      onSelect={(s) => onStatusChange(item, s)}
    />
  );

  // M3 चरण 5 ख (owner, design A): 40 dp action row under a thin divider — जानकारी · डायरी में जोड़ें (tonal green
  // "डायरी में ✓" while queued) · 🗑 at the right.
  const actionsRow = (
    <View className="flex-row items-center gap-1.5" style={{ borderTopWidth: 1, borderTopColor: R.outlineVariant, paddingTop: 4 }}>
      <Pressable
        onPress={(e) => { e.stopPropagation(); onCircleInfo(item); }}
        className="flex-row items-center gap-1.5 active:opacity-70"
        style={{ height: 40, paddingHorizontal: 10, borderRadius: 10 }}
        accessibilityRole="button"
        accessibilityLabel={t('fir.karyvahi.actionInfo')}
      >
        <Info size={15} color={c.mutedForeground} />
        <Text style={{ fontSize: 13, fontWeight: '600', color: c.mutedForeground }}>
          {t('fir.karyvahi.actionInfo')}
        </Text>
      </Pressable>

      <Pressable
        onPress={(e) => { e.stopPropagation(); onQueueToggle(item); }}
        className="flex-row items-center gap-1.5 active:opacity-70"
        style={{ height: 40, paddingHorizontal: 10, borderRadius: 10, backgroundColor: queued ? R.primaryContainer : 'transparent' }}
        accessibilityRole="button"
        accessibilityState={{ selected: queued }}
        accessibilityLabel={queued ? t('fir.karyvahi.actionDiaryQueued') : t('fir.karyvahi.actionDiaryAdd')}
      >
        <BookOpen size={15} color={queued ? R.onPrimaryContainer : c.mutedForeground} />
        <Text style={{ fontSize: 13, fontWeight: '600', color: queued ? R.onPrimaryContainer : c.mutedForeground }}>
          {queued ? t('fir.karyvahi.actionDiaryQueued') : t('fir.karyvahi.actionDiaryAdd')}
        </Text>
      </Pressable>

      <Pressable
        onPress={(e) => { e.stopPropagation(); onDelete(item.id); }}
        className="items-center justify-center active:opacity-70 ml-auto"
        style={{ width: 40, height: 40, borderRadius: 10 }}
        accessibilityRole="button"
        accessibilityLabel={t('fir.karyvahi.delete')}
      >
        <Trash2 size={16} color={c.destructive} style={{ opacity: 0.75 }} />
      </Pressable>
    </View>
  );

  return (
    <KaryvahiRowCard
      leftAccentColor={leftAccentColor}
      title={item.name}
      subtitle={subtitleContent}
      statusSlot={statusControl}
      footerSlot={checklistDef
        ? <><PmSubStepsPanel item={item} def={checklistDef} onWrite={onWriteDiary} onChange={onSubStepsChange} />{actionsRow}</>
        : actionsRow}
      bannerSlot={banner}
      dimmed={locked}
      onPress={() => router.push(`/(app)/mukadma/${firId}/karyvahi-detail?karyvahiId=${item.id}` as never)}
    />
  );
}

// ── Radial progress ring ──────────────────────────────────────────────────────
function RadialRing({
  completed, total, color, trackColor, size = 34, stroke = 3,
}: {
  completed: number; total: number; color: string; trackColor: string;
  size?: number; stroke?: number;
}) {
  const pct    = total > 0 ? completed / total : 0;
  const radius = (size - stroke) / 2;
  const circ   = 2 * Math.PI * radius;
  const arc    = pct * circ;
  const cx     = size / 2;
  const cy     = size / 2;
  const pctInt = Math.round(pct * 100);
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <SvgCircle cx={cx} cy={cy} r={radius} stroke={trackColor} strokeWidth={stroke} fill="none" />
        <SvgCircle
          cx={cx} cy={cy} r={radius} stroke={color} strokeWidth={stroke} fill="none"
          strokeDasharray={`${arc} ${circ}`} strokeLinecap="round"
          rotation={-90} originX={cx} originY={cy}
        />
      </Svg>
      <View style={{ position: 'absolute', width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontSize: 8, fontWeight: '700', color, lineHeight: 10 }}>{pctInt}%</Text>
      </View>
    </View>
  );
}

function PrioritySection({
  priority, items, firId, diaries, onDelete, onCircleInfo, onStatusChange,
  onQueueToggle, onWriteDiary, onSubStepsChange, conditions, allItems,
}: {
  priority: KaryvahiPriority;
  items: FIRKaryvahi[];
  firId: string;
  diaries: CaseDiary[];
  onDelete: (id: string) => void;
  onCircleInfo: (item: FIRKaryvahi) => void;
  onStatusChange: (item: FIRKaryvahi, newStatus: KaryvahiStatus) => void;
  onQueueToggle: (item: FIRKaryvahi) => void;
  onWriteDiary: (item: FIRKaryvahi) => void;
  onSubStepsChange: (item: FIRKaryvahi, json: string) => void;
  conditions: ActionCondition[];
  allItems: FIRKaryvahi[];
}) {
  const [expanded, setExpanded] = useState(true);
  const { colorScheme } = useColorScheme();
  const c = THEME[colorScheme ?? 'light'];
  const sem = getSemanticColors(colorScheme ?? 'light');

  const cfg = PRIORITY_CONFIG[priority];
  const completedCount = items.filter(
    (i) => (i.status as KaryvahiStatus) === 'COMPLETED' || isKaryvahiDone(i)
  ).length;

  const nameById = useMemo(() => {
    const m: Record<string, string> = {};
    for (const it of allItems) m[it.id] = it.name;
    return m;
  }, [allItems]);

  return (
    <View className="mb-2">
      <Pressable
        onPress={() => setExpanded((v) => !v)}
        className="flex-row items-center justify-between mb-2 active:opacity-70"
        style={{ minHeight: 44 }}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={`${cfg.label} ${completedCount}/${items.length}`}
      >
        {/* M3 चरण 5 ख (owner, design A): plain heading 16 / 600 with the ring — no grey strip */}
        <View className="flex-row items-center gap-2.5">
          <RadialRing
            completed={completedCount}
            total={items.length}
            color={sem[priority].fg}
            trackColor={sem[priority].bg}
            size={30}
          />
          <Text style={{ fontSize: 16, fontWeight: '600', color: sem[priority].fg }}>
            {cfg.label}
          </Text>
          <Text style={{ fontSize: 13, color: c.mutedForeground }}>
            {completedCount}/{items.length}
          </Text>
        </View>
        {expanded
          ? <ChevronUp size={16} color={c.mutedForeground} />
          : <ChevronDown size={16} color={c.mutedForeground} />}
      </Pressable>
      {expanded && items.map((item) => {
        const blocker = conditions
          .filter((cnd) => cnd.dependent_id === item.id)
          .map((cnd) => nameById[cnd.blocker_id])
          .find(Boolean);
        return (
          <KaryvahiCard
            key={item.id}
            item={item}
            firId={firId}
            diaries={diaries}
            onDelete={onDelete}
            onCircleInfo={onCircleInfo}
            onStatusChange={onStatusChange}
            onQueueToggle={onQueueToggle}
            onWriteDiary={onWriteDiary}
            onSubStepsChange={onSubStepsChange}
            blockerName={blocker}
          />
        );
      })}
    </View>
  );
}

// ── Diary action sheet (AlertDialog with 2 options) ───────────────────────────
function DiaryActionSheet({
  visible,
  item,
  latestDiary,
  firId,
  onClose,
}: {
  visible: boolean;
  item: FIRKaryvahi | null;
  latestDiary: CaseDiary | null;
  firId: string;
  onClose: () => void;
}) {
  const [creating, setCreating] = useState(false);
  const { width: winW } = useWindowDimensions();
  const { colorScheme } = useColorScheme();
  const c = THEME[colorScheme ?? 'light'];
  const sem = getSemanticColors(colorScheme ?? 'light');

  const handleAddToExisting = () => {
    if (!item || !latestDiary) return;
    onClose();
    router.push({
      pathname: '/(app)/mukadma/[firId]/add-case-diary-karyvahi' as never,
      params: { firId, diaryId: latestDiary.id, karyvahiId: item.id },
    });
  };

  const handleCreateNew = async () => {
    if (!item || creating) return;
    setCreating(true);
    try {
      await getNextDiaryNumber(firId);
      const today = (() => {
        const d = new Date();
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
      })();
      // पहली केस डायरी: तारीख = FIR दर्ज होने की तारीख (owner)
      const [firRow, existing] = await Promise.all([getFIRById(firId), getCaseDiariesByFIR(firId)]);
      const newDiary = await createCaseDiary({
        fir_id: firId,
        preparation_date: newDiaryDefaultDate(existing.length, firRow, today),
      });
      onClose();
      router.push({
        pathname: '/(app)/mukadma/[firId]/add-case-diary-karyvahi' as never,
        params: { firId, diaryId: newDiary.id, karyvahiId: item.id },
      });
    } catch (e) {
      logger.warn('[DiaryActionSheet] createCaseDiary failed:', e);
    } finally {
      setCreating(false);
    }
  };

  return (
    <AlertDialog open={visible} onOpenChange={(o) => { if (!o) onClose(); }}>
      {/* full width (owner): the dialog overlay shrink-wraps its content, so w-full alone stayed narrow */}
      <AlertDialogContent className="max-w-none" style={{ width: winW - 32, maxWidth: winW - 32 }}>
        <AlertDialogHeader>
          <AlertDialogTitle numberOfLines={2}>{item?.name ?? ''}</AlertDialogTitle>
          <AlertDialogDescription>केस डायरी में दर्ज करने का तरीका चुनें</AlertDialogDescription>
        </AlertDialogHeader>

        {/* Option 1: add to latest diary */}
        <Pressable
          onPress={latestDiary ? handleAddToExisting : undefined}
          className="flex-row items-center gap-3 rounded-xl px-4 py-3 border border-border bg-card active:opacity-70"
          style={{ opacity: latestDiary ? 1 : 0.4 }}
        >
          <View
            className="w-9 h-9 rounded-lg items-center justify-center"
            style={{ backgroundColor: latestDiary ? `${c.primary}18` : c.secondary }}
          >
            <BookOpen size={18} color={latestDiary ? c.primary : c.mutedForeground} />
          </View>
          <View className="flex-1">
            <Text className="text-sm font-semibold text-foreground">
              {latestDiary ? 'वर्तमान केस डायरी में जोड़ें' : 'अभी कोई केस डायरी नहीं है'}
            </Text>
            {latestDiary && (
              <Text className="text-xs text-muted-foreground">{isoToDmy(latestDiary.preparation_date)}</Text>
            )}
          </View>
          {latestDiary && <ChevronRight size={16} color={c.mutedForeground} />}
        </Pressable>

        {/* Option 2: create new diary */}
        <Pressable
          onPress={creating ? undefined : handleCreateNew}
          className="flex-row items-center gap-3 rounded-xl px-4 py-3 border border-border bg-card active:opacity-70"
          style={{ opacity: creating ? 0.5 : 1 }}
        >
          <View
            className="w-9 h-9 rounded-lg items-center justify-center"
            style={{ backgroundColor: sem.COMPLETED_STATUS.bg }}
          >
            {creating
              ? <ActivityIndicator size="small" color={sem.COMPLETED_STATUS.fg} />
              : <Plus size={18} color={sem.COMPLETED_STATUS.fg} />}
          </View>
          <View className="flex-1">
            <Text className="text-sm font-semibold text-foreground">नई केस डायरी बनाएं और जोड़ें</Text>
            <Text className="text-xs text-muted-foreground">आज की तारीख से नई डायरी शुरू होगी</Text>
          </View>
          <ChevronRight size={16} color={c.mutedForeground} />
        </Pressable>

        <AlertDialogFooter>
          <AlertDialogCancel onPress={onClose}><Text>रद्द करें</Text></AlertDialogCancel>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

// ── Diary view (activeView === 'diary') ────────────────────────────────────────
function DiaryView({
  firId,
  items,
  diaries,
  timeline,
  onItemPress,
}: {
  firId: string;
  items: FIRKaryvahi[];
  diaries: CaseDiary[];
  timeline: KaryvahiTimelineEntry[];
  onItemPress: (item: FIRKaryvahi) => void;
}) {
  const { colorScheme } = useColorScheme();
  const c = THEME[colorScheme ?? 'light'];
  const sem = getSemanticColors(colorScheme ?? 'light');

  // Section A: queued + not yet completed
  const queued = items.filter(
    (i) =>
      (i.queued_for_diary ?? 0) === 1 &&
      ['PENDING', 'IN_PROGRESS', 'DEFERRED'].includes((i.status as KaryvahiStatus) ?? 'PENDING') &&
      !isKaryvahiDone(i),
  );

  // Section B: chronological serial numbers then group newest-first
  const { grouped, serialMap } = useMemo(() => {
    const ascending = [...timeline].sort((a, b) => {
      const d = a.preparation_date.localeCompare(b.preparation_date);
      return d !== 0 ? d : (a.sequence_order ?? 0) - (b.sequence_order ?? 0);
    });
    const _serialMap: Record<string, number> = {};
    ascending.forEach((e, idx) => { _serialMap[e.id] = idx + 1; });

    const sortedDiaries = [...diaries].sort((a, b) => a.created_at - b.created_at);
    const cdNumberForDiaryId = (diaryId: string): number => {
      const idx = sortedDiaries.findIndex((d) => d.id === diaryId);
      return idx >= 0 ? idx + 1 : 0;
    };

    const map = new Map<string, { cdNumber: number; entries: KaryvahiTimelineEntry[] }>();
    for (const e of timeline) {
      const key = e.preparation_date;
      if (!map.has(key)) {
        map.set(key, { cdNumber: cdNumberForDiaryId(e.case_diary_id), entries: [] });
      }
      map.get(key)!.entries.push(e);
    }
    return { grouped: Array.from(map.entries()), serialMap: _serialMap };
  }, [timeline, diaries]);

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 96 }}
    >
      {/* ── Section A: लंबित कार्यवाही ─────────────────────────────────── */}
      <Text className="text-xs font-bold text-muted-foreground uppercase tracking-wider mt-4 mb-2">
        लंबित कार्यवाही
      </Text>

      {queued.length === 0 ? (
        <View className="rounded-2xl bg-secondary/50 border border-border px-4 py-5 mb-2">
          <View className="flex-row items-center gap-2 mb-1">
            <BookOpen size={14} color={c.mutedForeground} />
            <Text className="text-sm font-semibold text-muted-foreground">
              कोई चिह्नित कार्यवाही नहीं
            </Text>
          </View>
          <Text className="text-xs text-muted-foreground leading-5">
            {'\'सामान्य कार्यवाही\' में जाकर किसी कार्यवाही को'}
            {' '}
            <Text style={{ color: c.primary, fontWeight: '600' }}>डायरी बटन</Text>
            {' से केस डायरी में जोड़ें'}
          </Text>
        </View>
      ) : (
        queued.map((item) => {
          const priority = (item.priority as KaryvahiPriority) ?? 'MANDATORY';
          const priCfg = PRIORITY_CONFIG[priority];
          const priColor = sem[priority];

          return (
            <KaryvahiRowCard
              key={item.id}
              leftAccentColor={priColor.fg}
              title={item.name}
              badgeSlot={
                <View
                  className="rounded-full px-2.5 py-1"
                  style={{
                    backgroundColor: priColor.bg,
                    borderWidth: 1,
                    borderColor: priColor.border,
                  }}
                >
                  <Text textBreakStrategy="simple" className="text-[10px] font-semibold" style={{ color: priColor.fg }}>
                    {priCfg.label}
                  </Text>
                </View>
              }
              statusSlot={
                <View
                  className="w-7 h-7 rounded-lg items-center justify-center"
                  style={{ backgroundColor: `${c.primary}18` }}
                >
                  <BookOpen size={14} color={c.primary} />
                </View>
              }
              onPress={() => onItemPress(item)}
            />
          );
        })
      )}

      {/* ── Divider ──────────────────────────────────────────────────────── */}
      <View className="my-4 border-t border-border" />

      {/* ── Section B: दर्ज कार्यवाही ────────────────────────────────────── */}
      <Text className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-2">
        दर्ज कार्यवाही
      </Text>

      {grouped.length === 0 ? (
        <View className="rounded-2xl bg-secondary/50 border border-border px-4 py-5">
          <View className="flex-row items-center gap-2 mb-1">
            <CalendarDays size={14} color={c.mutedForeground} />
            <Text className="text-sm font-semibold text-muted-foreground">
              अभी तक कोई दर्ज कार्यवाही नहीं
            </Text>
          </View>
          <Text className="text-xs text-muted-foreground">
            केस डायरी में दर्ज की गई कार्यवाहियाँ यहाँ दिखेंगी।
          </Text>
        </View>
      ) : (
        grouped.map(([date, { cdNumber, entries }]) => (
          <View key={date} className="mb-4">
            {/* CD number + date header */}
            <View className="flex-row items-center gap-2 mb-2">
              <CalendarDays size={13} color={c.primary} />
              <Text className="text-xs font-bold" style={{ color: c.primary }}>
                {cdNumber > 0
                  ? `CD No. ${String(cdNumber).padStart(2, '0')} · ${isoToDmy(date)}`
                  : isoToDmy(date)}
              </Text>
            </View>
            {entries.map((entry) => {
              const priority = entry.priority as KaryvahiPriority | undefined;
              const priCfg = priority ? PRIORITY_CONFIG[priority] : null;
              const priColor = priority ? sem[priority] : null;
              const serial = serialMap[entry.id];

              return (
                <KaryvahiRowCard
                  key={entry.id}
                  leftAccentColor={sem.COMPLETED_STATUS.fg}
                  title={entry.karyvahi_name}
                  subtitle={
                    entry.vivran && htmlToPlainText(entry.vivran).trim() ? (
                      // entry text is editor HTML (owner's bug: "<div>hhhu</div>" on the card) → plain text
                      <Text className="text-xs text-muted-foreground leading-5 mt-0.5" numberOfLines={2}>
                        {htmlToPlainText(entry.vivran).trim()}
                      </Text>
                    ) : undefined
                  }
                  badgeSlot={
                    <View className="flex-row items-center gap-1.5">
                      {serial != null && (
                        <View
                          className="rounded-full items-center justify-center"
                          style={{ width: 18, height: 18, backgroundColor: `${c.primary}20` }}
                        >
                          <Text style={{ fontSize: 9, fontWeight: '700', color: c.primary }}>
                            {serial}
                          </Text>
                        </View>
                      )}
                      {priCfg && priColor && (
                        <View
                          className="rounded-full px-2.5 py-1"
                          style={{
                            backgroundColor: priColor.bg,
                            borderWidth: 1,
                            borderColor: priColor.border,
                          }}
                        >
                          <Text textBreakStrategy="simple" className="text-[10px] font-semibold" style={{ color: priColor.fg }}>
                            {priCfg.label}
                          </Text>
                        </View>
                      )}
                    </View>
                  }
                  statusSlot={
                    <View className="w-7 h-7 rounded-lg items-center justify-center bg-secondary">
                      <CheckCircle2 size={14} color={sem.COMPLETED_STATUS.fg} />
                    </View>
                  }
                  onPress={() =>
                    router.push({
                      pathname: '/(app)/mukadma/[firId]/view-case-diary' as never,
                      params: { firId, diaryId: entry.case_diary_id },
                    })
                  }
                />
              );
            })}
          </View>
        ))
      )}
    </ScrollView>
  );
}

// ── Main Tab ──────────────────────────────────────────────────────────────────
function KaryvahiTab() {
  const params = useLocalSearchParams<{ firId: string }>();
  const { activeFirId } = useFIRContext();
  const { t } = useTranslation();
  const { colorScheme } = useColorScheme();
  const c = THEME[colorScheme ?? 'light'];
  const sem = getSemanticColors(colorScheme ?? 'light');
  const R = colorScheme === 'dark' ? ROLES.dark : ROLES.light;

  const stableFirId = useMemo((): string | undefined => {
    const fromParams  = params.firId?.trim();
    const fromContext = activeFirId?.trim();
    const paramsOk    = !!fromParams  && fromParams  !== 'undefined';
    const contextOk   = !!fromContext && fromContext !== 'undefined';
    const final       = paramsOk ? fromParams : contextOk ? fromContext : undefined;
    logger.warn(
      `[KARYVAHI_ID_RESOLVE] params="${params.firId ?? 'undefined'}"` +
      ` context="${activeFirId ?? 'undefined'}" finalStable="${final ?? 'undefined'}" t=${Date.now()}`
    );
    return final;
  }, [params.firId, activeFirId]);

  const instanceId = useRef(nextKaryvahiInstanceId()).current;

  // ── View state ──────────────────────────────────────────────────────────────
  const [activeView, setActiveView] = useState<ActiveView>('general');

  const [items, setItems]               = useState<FIRKaryvahi[]>([]);
  const [diaries, setDiaries]           = useState<CaseDiary[]>([]);
  const [timeline, setTimeline]         = useState<KaryvahiTimelineEntry[]>([]);
  const [conditions, setConditions]     = useState<ActionCondition[]>([]);
  const [loading, setLoading]           = useState(true);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [infoTarget, setInfoTarget]     = useState<FIRKaryvahi | null>(null);
  const [query, setQuery]               = useState('');
  const [filterMode, setFilterMode]     = useState<FilterMode>('all');

  // Diary action sheet
  const [diarySheetItem, setDiarySheetItem] = useState<FIRKaryvahi | null>(null);

  // Phase 1: reason modal state
  const [reasonModal, setReasonModal]   = useState<{
    item: FIRKaryvahi; status: KaryvahiStatus;
  } | null>(null);
  // Phase 4: prompt to open auto-linked format after COMPLETED
  const [formatPrompt, setFormatPrompt] = useState<{ karyvahiName: string; formatId: string } | null>(null);

  const mountedRef       = useRef(true);
  const hasDataRef       = useRef(false);
  const loadedFirIdRef   = useRef<string | undefined>(undefined);
  const inFlightFirIdRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    mountedRef.current = true;
    logger.warn(`[KARYVAHI_MOUNT] instance=${instanceId} t=${Date.now()}`);
    return () => { mountedRef.current = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const load = useCallback(async () => {
    const t0 = Date.now();
    if (!stableFirId) { if (mountedRef.current) setLoading(false); return; }
    if (inFlightFirIdRef.current === stableFirId) return;
    const requestedId = stableFirId;
    inFlightFirIdRef.current = requestedId;
    if (!hasDataRef.current && mountedRef.current) setLoading(true);
    try {
      const [data, diaryData, condData, timelineData] = await Promise.all([
        getKaryvahiByFIR(requestedId, `KaryvahiTab#${instanceId}`),
        getCaseDiariesByFIR(requestedId),
        getConditionsForFIR(requestedId),
        getKaryvahiTimelineForFIR(requestedId),
      ]);
      if (!mountedRef.current) return;
      if (stableFirId === requestedId) {
        setItems(data);
        setDiaries(diaryData);
        setConditions(condData);
        setTimeline(timelineData);
        hasDataRef.current     = true;
        loadedFirIdRef.current = requestedId;
      }
    } catch (e) {
      logger.warn(`[KARYVAHI_LOAD] ERROR instance=${instanceId} elapsed=${Date.now()-t0}ms`, e);
    } finally {
      inFlightFirIdRef.current = undefined;
      if (mountedRef.current) setLoading(false);
    }
  }, [stableFirId, instanceId]);

  useEffect(() => {
    if (!stableFirId) return;
    if (stableFirId !== loadedFirIdRef.current) {
      hasDataRef.current       = false;
      loadedFirIdRef.current   = undefined;
      inFlightFirIdRef.current = undefined;
    }
    load();
  }, [stableFirId, load]);

  useFocusEffect(useCallback(() => { load(); return () => {}; }, [load]));

  const handleDelete = async (id: string) => {
    if (!stableFirId) return;
    await deleteKaryvahi(id, stableFirId);
    setDeleteTarget(null);
    load();
  };

  const handleStatusChange = useCallback((item: FIRKaryvahi, newStatus: KaryvahiStatus) => {
    if (newStatus === 'NOT_APPLICABLE' || newStatus === 'DEFERRED') {
      setReasonModal({ item, status: newStatus });
    } else {
      applyStatusChange(item.id, newStatus, undefined, newStatus === 'COMPLETED' ? item : undefined);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stableFirId]);

  const applyStatusChange = useCallback(async (
    id: string,
    status: KaryvahiStatus,
    opts?: { not_applicable_reason?: string; deferred_reason?: string },
    completedItem?: FIRKaryvahi,
  ) => {
    if (!stableFirId) return;
    await updateKaryvahiStatus(id, stableFirId, status, opts);
    load();
    if (status === 'COMPLETED' && completedItem?.auto_generate_format_id) {
      setFormatPrompt({ karyvahiName: completedItem.name, formatId: completedItem.auto_generate_format_id });
    }
  }, [stableFirId, load]);

  const handleReasonConfirm = useCallback(async (reason: string) => {
    if (!reasonModal) return;
    const { item, status } = reasonModal;
    setReasonModal(null);
    await applyStatusChange(
      item.id, status,
      status === 'NOT_APPLICABLE'
        ? { not_applicable_reason: reason }
        : { deferred_reason: reason },
    );
  }, [reasonModal, applyStatusChange]);

  const handleQueueToggle = useCallback(async (item: FIRKaryvahi) => {
    if (!stableFirId) return;
    const nowQueued = (item.queued_for_diary ?? 0) === 1;
    setItems((prev) =>
      prev.map((i) => i.id === item.id ? { ...i, queued_for_diary: nowQueued ? 0 : 1 } : i)
    );
    await updateKaryvahiQueuedFlag(item.id, stableFirId, !nowQueued);
  }, [stableFirId]);

  // पंचनामा व पोस्टमार्टम checklist tick on the card → row updated at once, saved (completion follows 6/6)
  const handleSubStepsChange = useCallback((item: FIRKaryvahi, json: string) => {
    if (!stableFirId) return;
    setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, sub_steps_json: json } : i)));
    setKaryvahiSubSteps(item.id, stableFirId, json).catch((e) => logger.warn('[PmSubSteps] save failed:', e));
  }, [stableFirId]);

  const effectiveStatus = (item: FIRKaryvahi): KaryvahiStatus =>
    isKaryvahiDone(item) ? 'COMPLETED' : ((item.status as KaryvahiStatus) ?? 'PENDING');

  const filtered = useMemo(() => items.filter((it) => {
    const matchesSearch = matchesQuery(query, it.name, it.precautions);
    const s = effectiveStatus(it);
    const matchesFilter =
      filterMode === 'all' ||
      (filterMode === 'completed' && s === 'COMPLETED') ||
      (filterMode === 'pending'   && s !== 'COMPLETED');
    return matchesSearch && matchesFilter;
  }), [items, query, filterMode]);

  const mandatory   = filtered.filter((i) => ((i.priority as KaryvahiPriority) ?? 'MANDATORY') === 'MANDATORY');
  const conditional = filtered.filter((i) => (i.priority as KaryvahiPriority) === 'CONDITIONAL');
  const recommended = filtered.filter((i) => (i.priority as KaryvahiPriority) === 'RECOMMENDED');

  const completed = items.filter((i) => effectiveStatus(i) === 'COMPLETED').length;
  const total     = items.length;
  const progress  = total > 0 ? completed / total : 0;

  const FILTERS: { label: string; value: FilterMode }[] = [
    { label: t('fir.karyvahi.filterAll'),       value: 'all'       },
    { label: t('fir.karyvahi.filterPending'),   value: 'pending'   },
    { label: t('fir.karyvahi.filterCompleted'), value: 'completed' },
  ];

  const sharedSectionProps = {
    firId: stableFirId!,
    diaries,
    conditions,
    allItems: items,
    onDelete:       (id: string) => setDeleteTarget(id),
    onCircleInfo:   (it: FIRKaryvahi) => setInfoTarget(it),
    onStatusChange: handleStatusChange,
    onQueueToggle:  handleQueueToggle,
    onWriteDiary:   (it: FIRKaryvahi) => setDiarySheetItem(it),
    onSubStepsChange: handleSubStepsChange,
  };

  const latestDiary = diaries.length > 0 ? diaries[0] : null;

  const VIEWS: { label: string; value: ActiveView }[] = [
    { label: 'सामान्य कार्यवाही',       value: 'general' },
    { label: 'केस डायरी की कार्यवाही', value: 'diary'   },
  ];

  const queuedCount = items.filter((i) => (i.queued_for_diary ?? 0) === 1).length;
  const [searchExpanded, setSearchExpanded] = useState(false);

  return (
    <View className="flex-1 bg-background">
      {/* ── Header ─────────────────────────────────────────────────────── */}
      <AppHeader
        title={t('fir.karyvahi.title')}
        showBack
      />

      {/* ── सामान्य / केस डायरी की कार्यवाही (owner): moved out of the header onto the screen — full width, bigger, stays
          under the header while the list scrolls (it sits outside the list). ── */}
      <View className="px-4 pt-3 pb-1 bg-background">
        <View className="flex-row rounded-xl bg-secondary p-1 gap-1" style={{ borderWidth: 1, borderColor: R.outlineVariant }}>
          {VIEWS.map((v) => {
            const isActive = activeView === v.value;
            return (
              <Pressable
                key={v.value}
                onPress={() => setActiveView(v.value)}
                accessibilityRole="tab"
                accessibilityState={{ selected: isActive }}
                className="flex-1 flex-row items-center justify-center gap-1.5 py-2.5 rounded-lg active:opacity-70"
                style={{
                  backgroundColor: isActive ? c.card : 'transparent',
                  ...(isActive ? { shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 1 } : {}),
                }}
              >
                <Text
                  style={{ fontSize: 14, fontWeight: isActive ? '700' : '600', color: isActive ? c.primary : c.mutedForeground }}
                  numberOfLines={1}
                >
                  {v.label}
                </Text>
                {v.value === 'diary' && queuedCount > 0 && (
                  <View
                    className="rounded-full items-center justify-center"
                    style={{ minWidth: 20, height: 20, paddingHorizontal: 4, backgroundColor: c.primary }}
                  >
                    <Text style={{ fontSize: 11, color: c.primaryForeground, fontWeight: '700' }}>
                      {queuedCount > 9 ? '9+' : queuedCount}
                    </Text>
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
      </View>

      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color={c.primary} />
        </View>
      ) : activeView === 'general' ? (
        /* ── General view ──────────────────────────────────────────────────── */
        <>
          {/* ── Compact toolbar: [progress · bar · 🔍] + [filter chips] ──── */}
          <View className="px-4 pt-2.5 pb-2.5 bg-background gap-2.5" style={{ borderBottomWidth: 1, borderBottomColor: R.outlineVariant }}>

            {/* Row 1: progress + search icon / expanded search input */}
            {searchExpanded ? (
              /* Expanded: full-width search input */
              <View className="flex-row items-center gap-2">
                <View className="flex-1 flex-row items-center bg-card px-3 gap-2" style={{ height: 44, borderRadius: 12, borderWidth: 1, borderColor: R.outlineVariant }}>
                  <Search size={14} color={c.mutedForeground} />
                  <TextInput
                    value={query}
                    onChangeText={setQuery}
                    placeholder={t('fir.karyvahi.searchPlaceholder')}
                    placeholderTextColor={c.mutedForeground}
                    autoFocus
                    className="flex-1 text-foreground"
                    style={{ height: 44, fontSize: 14 }}
                  />
                </View>
                <Pressable
                  onPress={() => { setSearchExpanded(false); setQuery(''); }}
                  className="items-center justify-center active:opacity-60"
                  style={{ width: 44, height: 44 }}
                  accessibilityRole="button"
                  accessibilityLabel="✕"
                >
                  <X size={18} color={c.mutedForeground} />
                </Pressable>
              </View>
            ) : (
              /* Collapsed: progress text + bar + search icon */
              <View className="flex-row items-center gap-3">
                {total > 0 && (
                  <View className="flex-1 gap-1">
                    <Text style={{ fontSize: 13, fontWeight: '600', color: c.foreground }}>
                      {total} में से {completed} पूर्ण · {Math.round(progress * 100)}%
                    </Text>
                    <View className="h-1.5 bg-secondary rounded-full overflow-hidden">
                      <View
                        className="h-full rounded-full"
                        style={{
                          width: `${progress * 100}%`,
                          backgroundColor: progress === 1 ? sem.COMPLETED_STATUS.fg : c.primary,
                        }}
                      />
                    </View>
                  </View>
                )}
                <Pressable
                  onPress={() => setSearchExpanded(true)}
                  className="items-center justify-center bg-card active:opacity-60 ml-auto"
                  style={{ width: 44, height: 44, borderRadius: 12, borderWidth: 1, borderColor: R.outlineVariant }}
                  accessibilityRole="button"
                  accessibilityLabel={t('fir.karyvahi.searchAccessibility')}
                >
                  <Search size={18} color={c.mutedForeground} />
                </Pressable>
              </View>
            )}

            {/* Row 2: compact filter chips */}
            {/* M3 चरण 5 ख (owner, design A): filter chips 36 dp, radius 8; chosen = primaryContainer + "✓ " */}
            <View className="flex-row gap-2">
              {FILTERS.map((f) => {
                const isSelected = filterMode === f.value;
                return (
                  <Pressable
                    key={f.value}
                    onPress={() => setFilterMode(f.value)}
                    className="items-center justify-center active:opacity-70"
                    style={{
                      height: 36, paddingHorizontal: 14, borderRadius: 8, borderWidth: 1,
                      borderColor: isSelected ? R.primaryContainer : R.outlineVariant,
                      backgroundColor: isSelected ? R.primaryContainer : c.card,
                    }}
                    hitSlop={6}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                  >
                    <Text textBreakStrategy="simple" numberOfLines={1}
                      style={{
                        fontSize: 13,
                        fontWeight: '600',
                        color: isSelected ? R.onPrimaryContainer : c.mutedForeground,
                      }}
                    >
                      {isSelected ? '✓ ' : ''}{f.label}
                      {f.value === 'pending'   && !loading ? ` (${items.filter(i => effectiveStatus(i) !== 'COMPLETED').length})` : ''}
                      {f.value === 'completed' && !loading ? ` (${completed})` : ''}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentInsetAdjustmentBehavior="automatic"
            contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 12, paddingBottom: 96 }}
          >
            {filtered.length === 0 ? (
              <View className="items-center justify-center py-16 gap-2">
                <Text className="text-sm text-muted-foreground">
                  {query.trim() || filterMode !== 'all' ? t('fir.karyvahi.noTasksFilter') : t('fir.karyvahi.noTasksYet')}
                </Text>
              </View>
            ) : (
              <>
                {mandatory.length > 0 && (
                  <PrioritySection priority="MANDATORY" items={mandatory} {...sharedSectionProps} />
                )}
                {conditional.length > 0 && (
                  <PrioritySection priority="CONDITIONAL" items={conditional} {...sharedSectionProps} />
                )}
                {recommended.length > 0 && (
                  <PrioritySection priority="RECOMMENDED" items={recommended} {...sharedSectionProps} />
                )}
              </>
            )}

            {/* Add actions: Add from Checklist + Add custom */}
            <View className="gap-2.5 mt-2">
              <Pressable
                onPress={() => router.push(`/(app)/mukadma/${stableFirId}/add-karyvahi-checklist` as never)}
                className="flex-row items-center justify-between border border-dashed border-border bg-card rounded-2xl px-4 py-3.5 active:opacity-70"
                style={{ borderCurve: 'continuous' }}
              >
                <View className="flex-row items-center gap-3">
                  <View
                    className="w-8 h-8 rounded-lg items-center justify-center"
                    style={{ backgroundColor: `${c.primary}18` }}
                  >
                    <ListChecks size={16} color={c.primary} />
                  </View>
                  <View>
                    <Text className="text-sm font-semibold text-foreground">
                      {t('fir.karyvahi.addFromChecklist', 'चेकलिस्ट से जोड़ें')}
                    </Text>
                    <Text className="text-xs text-muted-foreground">
                      {t('fir.karyvahi.addFromChecklistSub', 'मानक विवेचना चेकलिस्ट से कार्य चुनें')}
                    </Text>
                  </View>
                </View>
                <ChevronRight size={16} color={c.mutedForeground} />
              </Pressable>

              <Pressable
                onPress={() => router.push(`/(app)/mukadma/${stableFirId}/add-karyvahi` as never)}
                className="flex-row items-center justify-between border border-dashed border-border bg-card rounded-2xl px-4 py-3.5 active:opacity-70"
                style={{ borderCurve: 'continuous' }}
              >
                <View className="flex-row items-center gap-3">
                  <View
                    className="w-8 h-8 rounded-lg items-center justify-center"
                    style={{ backgroundColor: `${c.primary}18` }}
                  >
                    <Plus size={16} color={c.primary} />
                  </View>
                  <Text className="text-sm font-semibold text-foreground">{t('fir.karyvahi.addCustom')}</Text>
                </View>
                <ChevronRight size={16} color={c.mutedForeground} />
              </Pressable>
            </View>
          </ScrollView>
        </>
      ) : (
        /* ── Diary view ────────────────────────────────────────────────────── */
        <DiaryView
          firId={stableFirId!}
          items={items}
          diaries={diaries}
          timeline={timeline}
          onItemPress={(item) => setDiarySheetItem(item)}
        />
      )}

      {/* ── Modals ──────────────────────────────────────────────────────────── */}

      {/* Delete confirmation */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => { if (!o) setDeleteTarget(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('fir.karyvahi.deleteTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('fir.karyvahi.deleteDesc')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onPress={() => setDeleteTarget(null)}><Text>{t('fir.karyvahi.cancel')}</Text></AlertDialogCancel>
            <AlertDialogAction onPress={() => deleteTarget && handleDelete(deleteTarget)}><Text>{t('fir.karyvahi.delete')}</Text></AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Execution info dialog */}
      <AlertDialog open={!!infoTarget} onOpenChange={(o) => { if (!o) setInfoTarget(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle numberOfLines={2}>{infoTarget?.name}</AlertDialogTitle>
          </AlertDialogHeader>
          {infoTarget && <ExecutionInfoContent item={infoTarget} />}
          <AlertDialogFooter>
            <AlertDialogAction onPress={() => setInfoTarget(null)}><Text>{t('fir.karyvahi.ok')}</Text></AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* N.A. / Deferred reason modal */}
      <ReasonModal
        visible={!!reasonModal}
        statusLabel={reasonModal ? STATUS_CONFIG[reasonModal.status].label : ''}
        onConfirm={handleReasonConfirm}
        onCancel={() => setReasonModal(null)}
      />

      {/* Phase 4: auto-generate format prompt */}
      <AlertDialog open={!!formatPrompt} onOpenChange={(o) => { if (!o) setFormatPrompt(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('fir.karyvahi.formatPromptTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('fir.karyvahi.formatPromptDesc', { name: formatPrompt?.karyvahiName ?? '' })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onPress={() => setFormatPrompt(null)}>
              <Text>{t('fir.karyvahi.formatPromptSkip')}</Text>
            </AlertDialogCancel>
            <AlertDialogAction
              onPress={() => {
                const fid = formatPrompt!.formatId;
                setFormatPrompt(null);
                router.push(
                  `/(app)/formats/fill?formatId=${encodeURIComponent(fid)}&callingModule=KARYVAHI&firId=${encodeURIComponent(stableFirId ?? '')}` as never
                );
              }}
            >
              <Text>{t('fir.karyvahi.formatPromptOpen')}</Text>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Diary action sheet */}
      <DiaryActionSheet
        visible={!!diarySheetItem}
        item={diarySheetItem}
        latestDiary={latestDiary}
        firId={stableFirId!}
        onClose={() => setDiarySheetItem(null)}
      />
    </View>
  );
}

// One bad row / sidecar field must not take the whole app down (optimisation pass): this screen gets its own boundary.
export default function KaryvahiTabWithBoundary() {
  return (
    <ErrorBoundary>
      <KaryvahiTab />
    </ErrorBoundary>
  );
}
