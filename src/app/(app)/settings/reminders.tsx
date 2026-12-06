/**
 * Reminders Settings Screen
 */
import { useState, type ComponentType, type ReactNode } from 'react';
import { View, Text, Pressable, ScrollView } from 'react-native';
import { useRouter, type RelativePathString } from 'expo-router';
import { Clock, Music, RefreshCw, Check, Bell, Volume2, BatteryCharging, ShieldCheck, EyeOff, Timer, Repeat } from 'lucide-react-native';
import { resyncReminderNotifications } from '@/lib/reminderService';
import { sendTestReminder, openBatterySettings } from '@/lib/reminderNotifications';
import { useTranslation } from 'react-i18next';
import { useSettingsStore, type SettingsState } from '@/hooks/useSettingsStore';
import { AppHeader } from '@/components/ui/ds/AppHeader';
import { AppSheet } from '@/components/common/AppSheet';
import { GroupHead, ListSurface, ToggleRow, ValueRow, IconTile, useSettingColors } from '@/components/settings/SettingParts';

// Generic picker row (M3 बैच 3, 4A): ONE row = icon + title + current value in green + ›; tap → AppSheet list (was a title row
// plus a separate blue "value ▾" row under it).
export function OptionPicker<T extends string | number>({
  label, value, options, onSelect, desc, title, icon, color, last, below,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onSelect: (v: T) => void;
  desc?: string;
  /** row title (defaults to label; label stays the sheet title) */
  title?: string;
  icon?: ComponentType<{ size?: number; color?: string }>;
  color?: string;
  last?: boolean;
  below?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const { c } = useSettingColors();
  const display = options.find((o) => o.value === value)?.label ?? String(value);
  return (
    <>
      <ValueRow
        icon={icon ?? Clock}
        color={color ?? c.primary}
        title={title ?? label}
        value={display}
        desc={desc}
        last={last}
        below={below}
        onPress={() => setOpen(true)}
      />
      <AppSheet visible={open} onClose={() => setOpen(false)} title={label} contentStyle={{ paddingTop: 4 }}>
            {options.map((opt) => (
              <Pressable
                key={String(opt.value)}
                onPress={() => { onSelect(opt.value); setOpen(false); }}
                accessibilityRole="radio"
                accessibilityState={{ selected: opt.value === value }}
                className="flex-row items-center border-b border-border"
                style={{ minHeight: 48 }}
              >
                <Text className="flex-1 text-foreground" style={{ fontSize: 15, ...(opt.value === value ? { color: c.primary, fontWeight: '600' } : {}) }}>{opt.label}</Text>
                {opt.value === value && <Check size={18} color={c.primary} />}
              </Pressable>
            ))}
      </AppSheet>
    </>
  );
}

type SnoozeVal = SettingsState['reminderSnooze'];
type SoundVal = SettingsState['reminderSound'];
type RepeatVal = SettingsState['reminderRepeat'];

export const SOUND_OPTIONS: { value: SoundVal; label: string }[] = [
  { value: 'default', label: 'Default' },
  { value: 'bell', label: 'Bell' },
  { value: 'chime', label: 'Chime' },
  { value: 'silent', label: 'Silent' },
];
export const SNOOZE_OPTIONS: { value: SnoozeVal; label: string }[] = [
  { value: 5, label: '5 minutes' },
  { value: 10, label: '10 minutes' },
  { value: 15, label: '15 minutes' },
  { value: 30, label: '30 minutes' },
];
export const REPEAT_OPTIONS: { value: RepeatVal; label: string }[] = [
  { value: 'once', label: 'Once' },
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
];

export const SOUND_OPTION_KEYS: { value: SoundVal; labelKey: string }[] = [
  { value: 'default', labelKey: 'settings.reminders.soundDefault' },
  { value: 'bell', labelKey: 'settings.reminders.soundBell' },
  { value: 'chime', labelKey: 'settings.reminders.soundChime' },
  { value: 'alarm', labelKey: 'settings.reminders.soundAlarm' },
  { value: 'silent', labelKey: 'settings.reminders.soundSilent' },
];
export const SNOOZE_OPTION_KEYS: { value: SnoozeVal; labelKey: string }[] = [
  { value: 5, labelKey: 'settings.reminders.snooze5Min' },
  { value: 10, labelKey: 'settings.reminders.snooze10Min' },
  { value: 15, labelKey: 'settings.reminders.snooze15Min' },
  { value: 30, labelKey: 'settings.reminders.snooze30Min' },
];
export const REPEAT_OPTION_KEYS: { value: RepeatVal; labelKey: string }[] = [
  { value: 'once', labelKey: 'settings.reminders.repeatOnce' },
  { value: 'daily', labelKey: 'settings.reminders.repeatDaily' },
  { value: 'weekly', labelKey: 'settings.reminders.repeatWeekly' },
  { value: 'monthly', labelKey: 'settings.reminders.repeatMonthly' },
];
const TIME_OPTIONS = Array.from({ length: 48 }, (_, i) => {
  const h = Math.floor(i / 2).toString().padStart(2, '0');
  const m = i % 2 === 0 ? '00' : '30';
  const val = `${h}:${m}`;
  const h12 = parseInt(h, 10) % 12 || 12;
  const ampm = parseInt(h, 10) < 12 ? 'AM' : 'PM';
  return { value: val, label: `${h12}:${m} ${ampm}` };
});

export default function RemindersScreen() {
  const { settings, update } = useSettingsStore();
  const router = useRouter();
  const { t } = useTranslation();
  const [testMsg, setTestMsg] = useState<string | null>(null);
  const { c, r } = useSettingColors();

  const soundOptions = SOUND_OPTION_KEYS.map((o) => ({ value: o.value, label: t(o.labelKey) }));
  const snoozeOptions = SNOOZE_OPTION_KEYS.map((o) => ({ value: o.value, label: t(o.labelKey) }));
  const repeatOptions = REPEAT_OPTION_KEYS.map((o) => ({ value: o.value, label: t(o.labelKey) }));

  return (
    <View className="flex-1 bg-background">
      <AppHeader title={t('settings.reminders.title')} showBack />

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
        {/* M3 बैच 3 (owner, 4A): 2 equal tiles मेरे रिमाइंडर / रिमाइंडर जाँच */}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {[
            { icon: Bell, color: '#2563EB', title: t('settings.reminders.myReminders'), desc: t('settings.reminders.myRemindersDesc'), to: '/(app)/reminders' },
            { icon: ShieldCheck, color: '#16A34A', title: t('reminders.health'), desc: t('reminders.healthDesc'), to: '/(app)/reminders/health' },
          ].map((tile) => (
            <Pressable
              key={tile.to}
              onPress={() => router.push(tile.to as RelativePathString)}
              accessibilityRole="button"
              accessibilityLabel={tile.title}
              style={{ flex: 1, padding: 12, borderRadius: 16, borderWidth: 1, borderColor: r.outlineVariant, backgroundColor: c.card }}
            >
              <IconTile icon={tile.icon} color={tile.color} size={36} />
              <Text className="text-foreground" numberOfLines={1} style={{ fontSize: 15, fontWeight: '600', marginTop: 8 }}>{tile.title}</Text>
              <Text className="text-muted-foreground" numberOfLines={2} style={{ fontSize: 13, marginTop: 2 }}>{tile.desc}</Text>
            </Pressable>
          ))}
        </View>

        <GroupHead>{t('settings.reminders.preferences')}</GroupHead>
        <ListSurface>
          <OptionPicker
            icon={Clock} color="#F59E0B"
            title={t('settings.reminders.defaultTime')}
            label={t('settings.reminders.timeLabel')}
            value={settings.reminderTime}
            options={TIME_OPTIONS}
            onSelect={(v) => update('reminderTime', v)}
          />
          <OptionPicker
            icon={Music} color="#1D4ED8"
            label={t('settings.reminders.sound')}
            value={settings.reminderSound}
            options={soundOptions}
            onSelect={(v) => update('reminderSound', v as SoundVal)}
            below={
              <View style={{ marginTop: 8 }}>
                <Pressable
                  onPress={async () => {
                    const ok = await sendTestReminder(settings.reminderSound, 5);
                    setTestMsg(ok ? t('reminders.testSent') : t('reminders.permDesc'));
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={t('settings.reminders.testSound')}
                  style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 12, borderRadius: 10, backgroundColor: r.primaryContainer }}
                >
                  <Volume2 size={16} color={r.onPrimaryContainer} />
                  <Text style={{ fontSize: 13, fontWeight: '600', color: r.onPrimaryContainer }}>{t('settings.reminders.testSound')}</Text>
                </Pressable>
                <Text className="text-muted-foreground" style={{ fontSize: 12, marginTop: 4 }}>{testMsg ?? t('settings.reminders.testSoundDesc')}</Text>
              </View>
            }
          />
          <OptionPicker
            icon={Clock} color="#10B981"
            label={t('settings.reminders.snooze')}
            value={settings.reminderSnooze}
            options={snoozeOptions}
            onSelect={(v) => update('reminderSnooze', v as SnoozeVal)}
          />
          <OptionPicker
            icon={RefreshCw} color="#7C3AED"
            label={t('settings.reminders.repeat')}
            value={settings.reminderRepeat}
            options={repeatOptions}
            onSelect={(v) => update('reminderRepeat', v as RepeatVal)}
          />
          <OptionPicker
            icon={Timer} color="#0891B2"
            title={t('reminders.defaultEarly')}
            label={t('reminders.early')}
            value={settings.reminderEarly ?? 0}
            options={[0, 5, 15, 30, 60, 1440].map((n) => ({ value: n, label: t(n === 0 ? 'reminders.earlyOff' : `reminders.early${n}`) }))}
            onSelect={(v) => update('reminderEarly', v)}
          />
          <OptionPicker
            icon={Repeat} color="#DC2626"
            title={t('reminders.defaultNag')}
            desc={t('reminders.nagHint')}
            label={t('reminders.nag')}
            value={settings.reminderNag ?? 0}
            options={[0, 5, 10, 15, 30].map((n) => ({ value: n, label: n === 0 ? t('reminders.nagOff') : t('reminders.nagEvery', { n }) }))}
            onSelect={(v) => update('reminderNag', v)}
          />
          <ToggleRow
            icon={EyeOff} color="#475569"
            title={t('reminders.privacy')}
            desc={t('reminders.privacyDesc')}
            value={!!settings.reminderPrivate}
            onChange={(v) => {
              update('reminderPrivate', v);
              resyncReminderNotifications({ hide: v }).catch(() => {});
            }}
            last
          />
        </ListSurface>

        {/* Battery tip — some phones delay alarms of apps in battery saver (4A: warning box) */}
        <Pressable
          onPress={openBatterySettings}
          accessibilityRole="button"
          accessibilityLabel={t('reminders.openSettings')}
          style={{ flexDirection: 'row', gap: 12, marginTop: 16, padding: 14, borderRadius: 16, backgroundColor: r.warningContainer }}
        >
          <BatteryCharging size={18} color={r.onWarningContainer} />
          <View className="flex-1">
            <Text style={{ fontSize: 13, color: r.onWarningContainer }}>{t('reminders.batteryTip')}</Text>
            <Text style={{ fontSize: 13, fontWeight: '700', marginTop: 6, color: r.onWarningContainer }}>{t('reminders.openSettings')} ›</Text>
          </View>
        </Pressable>
      </ScrollView>
    </View>
  );
}
