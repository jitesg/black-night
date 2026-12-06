/**
 * New / edit reminder.
 * Params: id (edit) · title, firId, firLabel, category (prefill from other screens)
 */
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  AlertTriangle, Bell, BellRing, CalendarDays, ChevronRight, Clock, Flag, FolderOpen, Repeat, Trash2, Volume2, X,
} from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { useColorScheme } from 'nativewind';
import { AppHeader } from '@/components/ui/ds/AppHeader';
import { AppSheet } from '@/components/common/AppSheet';
import { FormLabel, FormSaveBar } from '@/components/common/FormParts';
import { DatePickerModal } from '@/components/common/DatePickerModal';
import { TimePickerModal, formatTime12 } from '@/components/common/TimePickerModal';
import { FirPickerModal } from '@/components/reminders/FirPickerModal';
import { CATEGORY_META, CATEGORY_ORDER, PRIORITY_META, dayLabel, dayNames, tint } from '@/components/reminders/reminderUi';
import { useSettingsStore } from '@/hooks/useSettingsStore';
import { THEME } from '@/lib/theme';
import { MODULE_COLORS, ROLES } from '@/lib/designTokens';
import * as reminderRepo from '@/lib/db/reminderRepo';
import type { ReminderCategory, ReminderPriority, ReminderRepeatMode } from '@/lib/db/reminderRepo';
import { requestReminderPermissions, sendTestReminder, type ReminderSound } from '@/lib/reminderNotifications';
import { dueMs, removeReminder, saveReminder } from '@/lib/reminderService';
import { SOUND_OPTION_KEYS } from '@/app/(app)/settings/reminders';
import { appAlert } from '@/lib/appAlert';

const pad = (n: number) => String(n).padStart(2, '0');
const toDateStr = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const toTimeStr = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

const EARLY_OPTIONS = [0, 5, 15, 30, 60, 1440];
const NAG_OPTIONS = [0, 5, 10, 15, 30];

/** Default for a new reminder: settings time today, or the next round hour. */
function defaultDue(settingsTime: string): Date {
  const [h, m] = (settingsTime || '09:00').split(':').map(Number);
  const d = new Date();
  d.setHours(h || 9, m || 0, 0, 0);
  if (d.getTime() <= Date.now() + 60000) {
    const n = new Date(Date.now() + 60 * 60000);
    n.setMinutes(Math.ceil(n.getMinutes() / 5) * 5, 0, 0);
    return n;
  }
  return d;
}

function earlyLabel(n: number, t: (k: string) => string): string {
  return t(n === 0 ? 'reminders.earlyOff' : `reminders.early${n}`);
}

type Theme = (typeof THEME)['light'];
type Roles = { [K in keyof (typeof ROLES)['light']]: string };

/** Plain M3 card (outlineVariant border, radius 16). */
function Card({ c, r, children }: { c: Theme; r: Roles; children: React.ReactNode }) {
  return (
    <View style={{ backgroundColor: c.card, borderWidth: 1, borderColor: r.outlineVariant, borderRadius: 16, padding: 16, marginBottom: 12 }}>
      {children}
    </View>
  );
}

/** M3 filter chip: height 36, radius 8; chosen = primaryContainer + "✓ " (or the option's own colour tint). */
function Chip({ c, r, isDark, active, label, onPress, color, icon }: {
  c: Theme; r: Roles; isDark: boolean; active: boolean; label: string; onPress: () => void; color?: string; icon?: React.ReactNode;
}) {
  const bg = active ? (color ? tint(color, isDark, true) : r.primaryContainer) : c.card;
  const fg = active ? (color ?? r.onPrimaryContainer) : c.foreground;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={{
        height: 36, paddingHorizontal: 12, borderRadius: 8, flexDirection: 'row', alignItems: 'center', gap: 5,
        backgroundColor: bg, borderWidth: 1, borderColor: active ? (color ?? bg) : r.outlineVariant,
      }}
    >
      {icon}
      <Text textBreakStrategy="simple" numberOfLines={1} style={{ color: fg, fontSize: 13.5, lineHeight: 18, fontWeight: '600', includeFontPadding: false }}>
        {active && !color ? '✓ ' : ''}{label}
      </Text>
    </Pressable>
  );
}

/** One row of the "और विकल्प" list: icon tile · label · current value · ›. */
function OptionRow({ c, r, icon, label, value, onPress, last, right }: {
  c: Theme; r: Roles; icon: React.ReactNode; label: string; value: string; onPress: () => void; last?: boolean; right?: React.ReactNode;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}`}
      style={{ minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, borderBottomWidth: last ? 0 : 1, borderBottomColor: r.outlineVariant }}
    >
      <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: c.secondary, alignItems: 'center', justifyContent: 'center' }}>{icon}</View>
      <View style={{ flex: 1, paddingVertical: 10 }}>
        <Text numberOfLines={1} textBreakStrategy="simple" style={{ color: c.foreground, fontSize: 15, fontWeight: '600' }}>{label}</Text>
        <Text numberOfLines={1} style={{ color: r.successText, fontSize: 14, marginTop: 2 }}>{value}</Text>
      </View>
      {right}
      <ChevronRight size={18} color={c.mutedForeground} />
    </Pressable>
  );
}

type SheetKind = 'repeat' | 'early' | 'nag' | 'category' | 'priority' | 'sound' | null;

export default function ReminderEditorScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string; title?: string; firId?: string; firLabel?: string; category?: string }>();
  const editId = params.id ? String(params.id) : undefined;
  const { t, i18n } = useTranslation();
  const { settings } = useSettingsStore();
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === 'dark';
  const c = THEME[colorScheme ?? 'light'];
  const r = ROLES[isDark ? 'dark' : 'light'];

  const [init] = useState(() => defaultDue(settings.reminderTime));
  const [title, setTitle] = useState(params.title ? String(params.title) : '');
  const [note, setNote] = useState('');
  const [dateStr, setDateStr] = useState(toDateStr(init));
  const [timeStr, setTimeStr] = useState(toTimeStr(init));
  const [repeat, setRepeat] = useState<ReminderRepeatMode>(settings.reminderRepeat || 'once');
  const [days, setDays] = useState<number[]>([]);
  const [earlyMin, setEarlyMin] = useState<number>(settings.reminderEarly ?? 0);
  const [nagMin, setNagMin] = useState<number>(settings.reminderNag ?? 0);
  const [sound, setSound] = useState<ReminderSound>((settings.reminderSound as ReminderSound) || 'default');
  const [category, setCategory] = useState<ReminderCategory>(
    (CATEGORY_ORDER as string[]).includes(String(params.category)) ? (params.category as ReminderCategory) : 'general',
  );
  const [priority, setPriority] = useState<ReminderPriority>('normal');
  const [fir, setFir] = useState<{ id: string; label: string } | null>(
    params.firId ? { id: String(params.firId), label: String(params.firLabel ?? '') } : null,
  );

  const [showDate, setShowDate] = useState(false);
  const [showTime, setShowTime] = useState(false);
  const [showFir, setShowFir] = useState(false);
  const [loaded, setLoaded] = useState(!editId);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!editId) return;
    reminderRepo.getReminderById(editId).then((r) => {
      if (r) {
        const d = new Date(dueMs(r));
        setTitle(r.title);
        setNote(r.note);
        setDateStr(toDateStr(d));
        setTimeStr(toTimeStr(d));
        setRepeat(r.repeat_mode);
        setDays(r.repeat_days);
        setEarlyMin(r.early_min);
        setNagMin(r.nag_min);
        setSound((r.sound as ReminderSound) || 'default');
        setCategory(r.category);
        setPriority(r.priority);
        setFir(r.fir_id ? { id: r.fir_id, label: r.fir_label } : null);
      }
      setLoaded(true);
    }).catch(() => setLoaded(true));
  }, [editId]);

  const target = useMemo(() => {
    const [y, mo, d] = dateStr.split('-').map(Number);
    const [h, mi] = timeStr.split(':').map(Number);
    if ([y, mo, d, h, mi].some((n) => n == null || isNaN(n))) return null;
    return new Date(y, mo - 1, d, h, mi, 0, 0);
  }, [dateStr, timeStr]);

  const names = dayNames(t);
  const soundOptions = SOUND_OPTION_KEYS.map((o) => ({ value: o.value as ReminderSound, label: t(o.labelKey) }));
  const canSave = title.trim().length > 0 && !!target && loaded && !saving;

  const quick = [
    { key: 'q10m', make: () => new Date(Date.now() + 10 * 60000) },
    { key: 'q1h', make: () => new Date(Date.now() + 60 * 60000) },
    { key: 'qEvening', make: () => { const d = new Date(); d.setHours(18, 0, 0, 0); return d; }, hide: new Date().getHours() >= 18 },
    { key: 'qTomorrow', make: () => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(9, 0, 0, 0); return d; } },
  ].filter((q) => !q.hide);

  const applyDate = (d: Date) => {
    setDateStr(toDateStr(d));
    setTimeStr(toTimeStr(d));
    setError(null);
  };

  const handleSave = async () => {
    if (!title.trim()) { setError(t('reminders.titleRequired')); return; }
    if (!canSave || !target) return;
    if (repeat === 'once' && target.getTime() <= Date.now()) {
      setError(t('reminders.errorPastTime'));
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await requestReminderPermissions();
      await saveReminder({
        title: title.trim(),
        note: note.trim(),
        due_at: target.getTime(),
        repeat_mode: repeat,
        repeat_days: repeat === 'weekly' ? (days.length ? days : [target.getDay()]) : [],
        sound,
        category,
        priority,
        fir_id: fir?.id ?? '',
        fir_label: fir?.label ?? '',
        early_min: earlyMin,
        nag_min: nagMin,
      }, editId);
      router.back();
    } catch (e) {
      console.error('[ReminderEditor] save failed:', e);
      setError(t('reminders.errorSchedule'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editId) return;
    try {
      const r = await reminderRepo.getReminderById(editId);
      if (r) await removeReminder(r);
      router.back();
    } catch (e) {
      appAlert(t('reminders.deleteFailed'), String((e as Error)?.message ?? e));
    }
  };

  const row = { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8 };
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [focus, setFocus] = useState<'title' | 'note' | null>(null);
  const boxStyle = (on: boolean) => ({
    minHeight: 48, borderRadius: 12, borderWidth: on ? 2 : 1, borderColor: on ? c.primary : r.outlineVariant,
    backgroundColor: c.card, paddingHorizontal: on ? 13 : 14, color: c.foreground, fontSize: 15,
  });
  const pickBox = { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8, height: 48, borderRadius: 12, borderWidth: 1, borderColor: r.outlineVariant, backgroundColor: c.card, paddingHorizontal: 12 };

  // Current value shown on each "और विकल्प" row.
  const repeatValue = repeat === 'weekly'
    ? `${t('reminders.repeat.weekly')} · ${(days.length ? days : target ? [target.getDay()] : []).map((d) => names[d]).join(', ')}`
    : t(`reminders.repeat.${repeat}`);
  const nagValue = nagMin === 0 ? t('reminders.nagOff') : t('reminders.nagEvery', { n: nagMin });
  const soundValue = soundOptions.find((o) => o.value === sound)?.label ?? '';
  const CatIcon = CATEGORY_META[category].icon;
  const sheetTitle: Record<Exclude<SheetKind, null>, string> = {
    repeat: t('reminders.repeatEvery'), early: t('reminders.early'), nag: t('reminders.nag'),
    category: t('reminders.category'), priority: t('reminders.priority'), sound: t('reminders.soundLabel'),
  };

  return (
    <View className="flex-1 bg-background">
      <AppHeader title={editId ? t('reminders.editReminder') : t('reminders.newReminder')} showBack />

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 24 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {error ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12, marginBottom: 12, backgroundColor: r.errorContainer }}>
            <AlertTriangle size={18} color={r.onErrorContainer} />
            <Text style={{ flex: 1, color: r.onErrorContainer, fontWeight: '600', fontSize: 13.5 }}>{error}</Text>
          </View>
        ) : null}

        {/* What */}
        <Card c={c} r={r}>
          <FormLabel label={t('reminders.whatToRemind')} required />
          <TextInput
            value={title}
            onChangeText={(v) => { setTitle(v); if (error) setError(null); }}
            placeholder={t('reminders.fieldTitlePlaceholder')}
            placeholderTextColor={c.mutedForeground}
            autoFocus={!editId && !params.title}
            onFocus={() => setFocus('title')}
            onBlur={() => setFocus(null)}
            style={[boxStyle(focus === 'title'), { fontWeight: '600' }]}
          />
          <View style={{ height: 14 }} />
          <FormLabel label={t('reminders.noteLabel')} />
          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder={t('reminders.fieldNotePlaceholder')}
            placeholderTextColor={c.mutedForeground}
            multiline
            onFocus={() => setFocus('note')}
            onBlur={() => setFocus(null)}
            style={[boxStyle(focus === 'note'), { minHeight: 72, paddingVertical: 12, textAlignVertical: 'top', textAlign: 'justify' }]}
          />
        </Card>

        {/* When */}
        <Card c={c} r={r}>
          <FormLabel label={t('reminders.when')} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Pressable onPress={() => setShowDate(true)} accessibilityRole="button" accessibilityLabel={t('reminders.fieldDate')} style={[pickBox, { flex: 1 }]}>
              <CalendarDays size={18} color={c.primary} />
              <Text numberOfLines={1} textBreakStrategy="simple" style={{ flex: 1, color: c.foreground, fontSize: 15, fontWeight: '600' }}>
                {target ? dayLabel(target.getTime(), t, i18n.language, true) : t('reminders.pickDate')}
              </Text>
            </Pressable>
            <Pressable onPress={() => setShowTime(true)} accessibilityRole="button" accessibilityLabel={t('reminders.pickTime')} style={[pickBox, { minWidth: 124 }]}>
              <Clock size={18} color={c.primary} />
              <Text numberOfLines={1} textBreakStrategy="simple" style={{ color: c.foreground, fontSize: 15, fontWeight: '600' }}>{formatTime12(timeStr)}</Text>
            </Pressable>
          </View>
          <View style={[row, { marginTop: 10 }]}>
            {quick.map((q) => (
              <Chip c={c} r={r} isDark={isDark} key={q.key} active={false} label={t(`reminders.${q.key}`)} onPress={() => applyDate(q.make())} />
            ))}
          </View>
        </Card>

        {/* More options — one list surface, each row opens a sheet */}
        <Text accessibilityRole="header" style={{ color: c.primary, fontSize: 14, fontWeight: '600', marginTop: 4, marginBottom: 8, marginLeft: 4 }}>
          {t('reminders.moreOptions')}
        </Text>
        <View style={{ backgroundColor: c.card, borderWidth: 1, borderColor: r.outlineVariant, borderRadius: 16, overflow: 'hidden', marginBottom: 16 }}>
          <OptionRow c={c} r={r} icon={<Repeat size={16} color={c.foreground} />} label={t('reminders.repeatEvery')} value={repeatValue} onPress={() => setSheet('repeat')} />
          <OptionRow c={c} r={r} icon={<Bell size={16} color={c.foreground} />} label={t('reminders.early')} value={earlyLabel(earlyMin, t)} onPress={() => setSheet('early')} />
          <OptionRow c={c} r={r} icon={<BellRing size={16} color={c.foreground} />} label={t('reminders.nag')} value={nagValue} onPress={() => setSheet('nag')} />
          <OptionRow c={c} r={r} icon={<CatIcon size={16} color={CATEGORY_META[category].color} />} label={t('reminders.category')} value={t(CATEGORY_META[category].labelKey)} onPress={() => setSheet('category')} />
          <OptionRow c={c} r={r} icon={<Flag size={16} color={PRIORITY_META[priority].color} />} label={t('reminders.priority')} value={t(PRIORITY_META[priority].labelKey)} onPress={() => setSheet('priority')} />
          <OptionRow
            c={c} r={r}
            icon={<FolderOpen size={16} color={MODULE_COLORS.fir[isDark ? 'dark' : 'light']} />}
            label={t('reminders.linkCase')}
            value={fir ? fir.label : t('reminders.pickCase')}
            onPress={() => setShowFir(true)}
            right={fir ? (
              <Pressable onPress={() => setFir(null)} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('common.delete')}>
                <X size={18} color={c.mutedForeground} />
              </Pressable>
            ) : undefined}
          />
          <OptionRow c={c} r={r} last icon={<Volume2 size={16} color={c.foreground} />} label={t('reminders.soundLabel')} value={soundValue} onPress={() => setSheet('sound')} />
        </View>

        {editId ? (
          <Pressable
            onPress={handleDelete}
            accessibilityRole="button"
            style={{ height: 48, borderRadius: 12, borderWidth: 1, borderColor: `${c.destructive}66`, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}
          >
            <Trash2 size={17} color={c.destructive} />
            <Text style={{ color: c.destructive, fontSize: 15, fontWeight: '600' }}>{t('reminders.deleteReminder')}</Text>
          </Pressable>
        ) : null}
      </ScrollView>

      {saving ? (
        <View style={{ paddingVertical: 24, alignItems: 'center', backgroundColor: c.card, borderTopWidth: 1, borderTopColor: c.border }}>
          <ActivityIndicator color={c.primary} />
        </View>
      ) : (
        <FormSaveBar
          label={`🔔 ${editId ? t('reminders.saveChanges') : t('reminders.saveReminder')}`}
          onPress={handleSave}
          disabled={!canSave}
        />
      )}

      <AppSheet
        visible={sheet !== null}
        onClose={() => setSheet(null)}
        title={sheet ? sheetTitle[sheet] : ''}
        footer={
          <Pressable onPress={() => setSheet(null)} accessibilityRole="button" style={{ height: 48, borderRadius: 12, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: c.primaryForeground, fontSize: 15, fontWeight: '700' }}>{t('common.ok')}</Text>
          </Pressable>
        }
      >
        {sheet === 'repeat' ? (
          <View>
            <View style={row}>
              {(['once', 'daily', 'weekly', 'monthly'] as const).map((m) => (
                <Chip c={c} r={r} isDark={isDark} key={m} active={repeat === m} label={t(`reminders.repeat.${m}`)} onPress={() => setRepeat(m)} />
              ))}
            </View>
            {repeat === 'weekly' ? (
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 14 }}>
                {names.map((n, d) => {
                  const on = days.length ? days.includes(d) : target?.getDay() === d;
                  return (
                    <Pressable
                      key={d}
                      onPress={() => {
                        const base = days.length ? days : target ? [target.getDay()] : [];
                        setDays(base.includes(d) ? base.filter((x) => x !== d) : [...base, d].sort());
                      }}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                      style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.primary : c.secondary }}
                    >
                      <Text style={{ color: on ? c.primaryForeground : c.secondaryForeground, fontWeight: '700', fontSize: 13 }}>{n}</Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </View>
        ) : null}

        {sheet === 'early' ? (
          <View style={row}>
            {EARLY_OPTIONS.map((n) => (
              <Chip c={c} r={r} isDark={isDark} key={n} active={earlyMin === n} label={earlyLabel(n, t)} onPress={() => setEarlyMin(n)} />
            ))}
          </View>
        ) : null}

        {sheet === 'nag' ? (
          <View>
            <View style={row}>
              {NAG_OPTIONS.map((n) => (
                <Chip c={c} r={r} isDark={isDark} key={n} active={nagMin === n} label={n === 0 ? t('reminders.nagOff') : t('reminders.nagEvery', { n })} onPress={() => setNagMin(n)} />
              ))}
            </View>
            <Text style={{ color: c.mutedForeground, fontSize: 13, marginTop: 10 }}>{t('reminders.nagHint')}</Text>
          </View>
        ) : null}

        {sheet === 'category' ? (
          <View style={row}>
            {CATEGORY_ORDER.map((k) => {
              const meta = CATEGORY_META[k];
              const Icon = meta.icon;
              return (
                <Chip c={c} r={r} isDark={isDark} key={k} active={category === k} color={meta.color} label={t(meta.labelKey)} icon={<Icon size={14} color={category === k ? meta.color : c.mutedForeground} />} onPress={() => setCategory(k)} />
              );
            })}
          </View>
        ) : null}

        {sheet === 'priority' ? (
          <View style={row}>
            {(['high', 'normal', 'low'] as const).map((p) => (
              <Chip c={c} r={r} isDark={isDark} key={p} active={priority === p} color={PRIORITY_META[p].color} label={t(PRIORITY_META[p].labelKey)} onPress={() => setPriority(p)} />
            ))}
          </View>
        ) : null}

        {sheet === 'sound' ? (
          <View>
            <View style={row}>
              {soundOptions.map((o) => (
                <Chip c={c} r={r} isDark={isDark} key={o.value} active={sound === o.value} label={o.label} onPress={() => setSound(o.value)} />
              ))}
            </View>
            <Pressable
              onPress={async () => setInfo((await sendTestReminder(sound, 5)) ? t('reminders.testSent') : t('reminders.permDesc'))}
              accessibilityRole="button"
              style={{ marginTop: 14, height: 44, borderRadius: 12, borderWidth: 1, borderColor: r.outlineVariant, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}
            >
              <Volume2 size={16} color={c.primary} />
              <Text style={{ color: c.primary, fontSize: 14, fontWeight: '600' }}>{t('reminders.testSound')}</Text>
            </Pressable>
            {info ? <Text style={{ color: c.mutedForeground, fontSize: 13, marginTop: 8 }}>{info}</Text> : null}
          </View>
        ) : null}
      </AppSheet>

      <DatePickerModal
        visible={showDate}
        value={dateStr}
        label={t('reminders.fieldDate')}
        onConfirm={(v) => { setDateStr(v); setShowDate(false); setError(null); }}
        onClose={() => setShowDate(false)}
      />
      <TimePickerModal
        visible={showTime}
        value={timeStr}
        title={t('reminders.pickTime')}
        accentColor={c.primary}
        onConfirm={(v) => { setTimeStr(v); setShowTime(false); setError(null); }}
        onClose={() => setShowTime(false)}
      />
      <FirPickerModal
        visible={showFir}
        onClose={() => setShowFir(false)}
        onPick={(f) => { setFir(f); setShowFir(false); if (category === 'general') setCategory('case'); }}
      />
    </View>
  );
}
