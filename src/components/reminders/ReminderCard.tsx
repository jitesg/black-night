/**
 * ReminderCard — one reminder ROW inside a group surface (M3 design C, owner).
 *  - leading round type icon (red tint when missed, green ✓ when done, red dot = high priority)
 *  - title 15 / 600, note 13, ONE line of tonal chips: time (red missed / amber snoozed / blue),
 *    repeat, case (fir colour; tap opens the FIR — shrinks with "…" so the line never wraps)
 *  - ⋮ (top right) / long press → menu (done / snooze / delete); tap opens the editor
 *  - swipe right → "पूरा"; swipe left → "स्नूज़" / "हटाएँ"
 */
import React, { memo, useRef } from 'react';
import { Pressable, Text, View } from 'react-native';
import ReanimatedSwipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import { AlarmClock, BellOff, Check, Clock, FolderOpen, RefreshCw, Trash2, AlertTriangle, MoreVertical } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { useColorScheme } from 'nativewind';
import { THEME } from '@/lib/theme';
import { MODULE_COLORS, ROLES } from '@/lib/designTokens';
import type { Reminder } from '@/lib/db/reminderRepo';
import { dueMs } from '@/lib/reminderService';
import {
  CATEGORY_META, DONE_COLOR, dayLabel, fmtTime, relative, repeatSummary, sameDay, tint,
} from './reminderUi';

export interface ReminderCardProps {
  reminder: Reminder;
  /** Time to show (snooze / pending occurrence). */
  at: number;
  state: 'overdue' | 'pending' | 'done';
  showDay: boolean;
  onPress: (r: Reminder) => void;
  onToggleDone: (r: Reminder) => void;
  onDelete: (r: Reminder) => void;
  onSnooze: (r: Reminder, minutes: number | 'tomorrow') => void;
  onOpenCase: (r: Reminder) => void;
  /** ⋮ / long-press menu (done / snooze / delete). */
  onMenu: (r: Reminder) => void;
  /** Last row of its group surface → no divider under it. */
  last?: boolean;
}

function ActionButton({ color, icon, label, onPress }: { color: string; icon: React.ReactNode; label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{ width: 76, alignItems: 'center', justifyContent: 'center', backgroundColor: color, gap: 4 }}
    >
      {icon}
      <Text style={{ color: '#fff', fontSize: 12, fontWeight: '700' }}>{label}</Text>
    </Pressable>
  );
}

export const ReminderCard = memo(function ReminderCard({
  reminder: r, at, state, showDay, onPress, onToggleDone, onDelete, onSnooze, onOpenCase, onMenu, last,
}: ReminderCardProps) {
  const { t, i18n } = useTranslation();
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === 'dark';
  const c = THEME[colorScheme ?? 'light'];
  const R = isDark ? ROLES.dark : ROLES.light;
  const fir = isDark ? MODULE_COLORS.fir.dark : MODULE_COLORS.fir.light;
  const swipeRef = useRef<SwipeableMethods>(null);

  const cat = CATEGORY_META[r.category] ?? CATEGORY_META.general;
  const CatIcon = cat.icon;
  const isDone = state === 'done';
  const isOverdue = state === 'overdue';
  const snoozed = !isDone && r.snooze_until > Date.now();
  const high = r.priority === 'high' && !isDone;

  // Time chip colours: missed = error container, snoozed = warning container, else blue.
  const timeBg = isOverdue ? R.errorContainer : snoozed ? R.warningContainer : isDark ? '#172A45' : '#DBEAFE';
  const timeFg = isOverdue ? R.onErrorContainer : snoozed ? R.onWarningContainer : isDark ? '#93C5FD' : '#1D4ED8';
  // "आज," is left out for today's time (owner: keeps the time + case chips on one line).
  const dayPart = showDay && !sameDay(new Date(at), new Date()) ? `${dayLabel(at, t, i18n.language)}, ` : '';
  const timeLabel = `${dayPart}${fmtTime(at)}${isDone ? '' : ` · ${relative(at, t)}`}`;

  const close = (fn: () => void) => () => {
    swipeRef.current?.close();
    fn();
  };

  const chip = (bg: string, fg: string, icon: React.ReactNode, label: string, opts?: { onPress?: () => void; shrink?: boolean; border?: string }) => {
    const body = (
      <>
        {icon}
        <Text
          textBreakStrategy="simple"
          numberOfLines={1}
          style={{ color: fg, fontSize: 12, lineHeight: 16, fontWeight: '600', includeFontPadding: false, flexShrink: 1 }}
        >
          {label}
        </Text>
      </>
    );
    const style = {
      flexDirection: 'row' as const, alignItems: 'center' as const, gap: 4, height: 24, paddingHorizontal: 7, borderRadius: 8,
      backgroundColor: bg, flexShrink: opts?.shrink ? 1 : 0, minWidth: 0,
      ...(opts?.border ? { borderWidth: 1, borderColor: opts.border } : {}),
    };
    return opts?.onPress ? (
      <Pressable onPress={opts.onPress} hitSlop={6} style={style}>{body}</Pressable>
    ) : (
      <View style={style}>{body}</View>
    );
  };

  return (
    <ReanimatedSwipeable
      ref={swipeRef}
      friction={1.6}
      leftThreshold={60}
      rightThreshold={60}
      overshootLeft={false}
      overshootRight={false}
      renderLeftActions={() => (
        <ActionButton
          color={isDone ? '#64748B' : DONE_COLOR}
          icon={<Check size={20} color="#fff" strokeWidth={3} />}
          label={isDone ? t('reminders.undo') : t('reminders.tabDone')}
          onPress={close(() => onToggleDone(r))}
        />
      )}
      renderRightActions={() => (
        <View style={{ flexDirection: 'row' }}>
          {!isDone ? (
            <ActionButton
              color="#D97706"
              icon={<AlarmClock size={20} color="#fff" />}
              label={t('reminders.snooze')}
              onPress={close(() => onSnooze(r, 60))}
            />
          ) : null}
          <ActionButton
            color="#DC2626"
            icon={<Trash2 size={20} color="#fff" />}
            label={t('common.delete')}
            onPress={close(() => onDelete(r))}
          />
        </View>
      )}
    >
      {/* Row. The ⋮ button is a sibling (not nested) so every tap reaches the right button on Android. */}
      <View
        style={{
          backgroundColor: c.card,
          flexDirection: 'row',
          gap: 14,
          paddingVertical: 12,
          paddingLeft: 14,
          paddingRight: 12,
          minHeight: 72,
          ...(last ? {} : { borderBottomWidth: 1, borderBottomColor: R.outlineVariant }),
        }}
      >
        {/* Leading type icon */}
        <View
          style={{
            width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center',
            backgroundColor: isDone ? DONE_COLOR : isOverdue ? R.errorContainer : tint(cat.color, isDark),
          }}
        >
          {isDone ? <Check size={20} color="#FFFFFF" strokeWidth={3} /> : <CatIcon size={19} color={cat.color} />}
          {high ? (
            <View style={{ position: 'absolute', top: 0, right: 0, width: 11, height: 11, borderRadius: 6, backgroundColor: '#DC2626', borderWidth: 2, borderColor: c.card }} />
          ) : null}
        </View>

        {/* Body */}
        <View style={{ flex: 1, minWidth: 0, opacity: isDone ? 0.7 : 1 }}>
          <Pressable onPress={() => onPress(r)} onLongPress={() => onMenu(r)} delayLongPress={350}>
            <Text
              numberOfLines={2}
              style={{
                color: isDone ? c.mutedForeground : c.foreground, fontSize: 15, lineHeight: 21, fontWeight: '600', paddingRight: 32,
                textDecorationLine: isDone ? 'line-through' : 'none',
              }}
            >
              {r.title}
            </Text>
            {r.note ? (
              <Text numberOfLines={2} style={{ color: c.mutedForeground, fontSize: 13, lineHeight: 18, marginTop: 2, paddingRight: 32 }}>
                {r.note}
              </Text>
            ) : null}
          </Pressable>

          {/* One line of chips — the case chip shrinks with "…" so the line never wraps */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 }}>
            {chip(
              timeBg,
              timeFg,
              isOverdue ? <AlertTriangle size={11} color={timeFg} /> : snoozed ? <AlarmClock size={11} color={timeFg} /> : <Clock size={11} color={timeFg} />,
              timeLabel,
            )}
            {r.repeat_mode !== 'once'
              ? chip(c.secondary, c.secondaryForeground, <RefreshCw size={10} color={c.secondaryForeground} />, repeatSummary(r, dueMs(r), t), { border: R.outlineVariant })
              : null}
            {r.fir_label
              ? chip(tint(fir, isDark), fir, <FolderOpen size={11} color={fir} />, r.fir_label, { onPress: () => onOpenCase(r), shrink: true })
              : null}
            {r.sound === 'silent' ? <BellOff size={13} color={c.mutedForeground} /> : null}
            {r.nag_min > 0 && !isDone ? (
              <Text style={{ color: c.mutedForeground, fontSize: 11 }}>🔁 {r.nag_min}′</Text>
            ) : null}
          </View>
        </View>

        {/* ⋮ menu, top right */}
        <Pressable
          onPress={() => onMenu(r)}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={t('reminders.menu', 'विकल्प')}
          style={{ position: 'absolute', top: 8, right: 4, width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}
        >
          <MoreVertical size={20} color={c.mutedForeground} />
        </Pressable>
      </View>
    </ReanimatedSwipeable>
  );
});
