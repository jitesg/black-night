/**
 * Reminder check — the "troubleshoot reminders" page found in apps like
 * TickTick / Galarm. Shows what could stop reminders from ringing and opens
 * the right phone setting for each. Look = M3 (owner, design 1A): status box with the fix button on top,
 * then ONE list of phone settings, test button at the end.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { AppState, Pressable, ScrollView, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import {
  AlarmClock, AlertTriangle, BatteryCharging, Bell, BellRing, CheckCircle2, PlayCircle, Power, RefreshCw, XCircle,
} from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { useColorScheme } from 'nativewind';
import { AppHeader } from '@/components/ui/ds/AppHeader';
import { THEME } from '@/lib/theme';
import { ROLES } from '@/lib/designTokens';
import { useSettingsStore } from '@/hooks/useSettingsStore';
import {
  hasNotificationPermission, openAppInfo, openAppNotificationSettings, openBatterySettings, openExactAlarmSettings,
  requestReminderPermissions, sendTestReminder,
} from '@/lib/reminderNotifications';
import { checkReminderHealth, resyncReminderNotifications, type ReminderHealth } from '@/lib/reminderService';

type Status = 'ok' | 'bad' | 'info';

export default function ReminderHealthScreen() {
  const { t } = useTranslation();
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === 'dark';
  const c = THEME[colorScheme ?? 'light'];
  const { settings } = useSettingsStore();

  const [perm, setPerm] = useState<boolean | null>(null);
  const [health, setHealth] = useState<ReminderHealth | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setPerm(await hasNotificationPermission());
    setHealth(await checkReminderHealth());
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') load(); });
    return () => sub.remove();
  }, [load]);

  const repair = async () => {
    setBusy(true);
    try {
      await requestReminderPermissions();
      await resyncReminderNotifications();
      await load();
      setMsg(t('reminders.hRepaired'));
    } finally {
      setBusy(false);
    }
  };

  const test = async () => {
    const ok = await sendTestReminder(settings.reminderSound, 30);
    setMsg(ok ? t('reminders.hTestSent') : t('reminders.hNotifOff'));
  };

  const r = ROLES[isDark ? 'dark' : 'light'];
  const schedStatus: Status = !health || health.pending === 0 ? 'info' : health.missing.length === 0 ? 'ok' : 'bad';
  const problems = (perm === false ? 1 : 0) + (schedStatus === 'bad' ? 1 : 0);
  const scheduledLine = health && health.pending > 0 ? t('reminders.hScheduled', { ok: health.scheduled, n: health.pending }) : t('reminders.hNone');

  /** One row of the "फ़ोन की सेटिंग" list (M3, owner design 1A): icon tile · title + line · small outlined button. */
  const Row = ({ icon, tile, title, desc, descColor, action, onAction, last }: {
    icon: React.ReactNode; tile: string; title: string; desc: string; descColor?: string; action: string; onAction: () => void; last?: boolean;
  }) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12, minHeight: 64, borderBottomWidth: last ? 0 : 1, borderBottomColor: r.outlineVariant }}>
      <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: tile }}>{icon}</View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: c.foreground, fontWeight: '600', fontSize: 15 }}>{title}</Text>
        <Text style={{ color: descColor ?? c.mutedForeground, fontSize: 13, lineHeight: 19, marginTop: 2 }}>{desc}</Text>
      </View>
      <Pressable
        onPress={onAction}
        accessibilityRole="button"
        accessibilityLabel={`${title}: ${action}`}
        hitSlop={8}
        style={{ height: 32, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, borderColor: r.outlineVariant, justifyContent: 'center' }}
      >
        <Text numberOfLines={1} textBreakStrategy="simple" style={{ color: c.foreground, fontWeight: '600', fontSize: 13 }}>{action}</Text>
      </Pressable>
    </View>
  );

  const bad = problems > 0;
  return (
    <View className="flex-1 bg-background">
      <AppHeader title={t('reminders.health')} subtitle={t('reminders.healthDesc')} showBack />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32 }}>
        {/* Status box: what is wrong + the one big fix */}
        <View style={{ borderRadius: 16, padding: 14, backgroundColor: bad ? r.errorContainer : r.primaryContainer }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: c.card }}>
              {bad ? <AlertTriangle size={20} color={c.destructive} /> : <CheckCircle2 size={20} color={r.successText} />}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '700', fontSize: 16, color: bad ? r.onErrorContainer : r.onPrimaryContainer }}>
                {bad ? t('reminders.hProblems', { n: problems }) : t('reminders.hAllOk')}
              </Text>
              <Text style={{ fontSize: 13, marginTop: 2, color: bad ? r.onErrorContainer : r.onPrimaryContainer }}>
                {perm === false ? t('reminders.hNotifOff') : scheduledLine}
              </Text>
            </View>
          </View>
          <Pressable
            onPress={busy ? undefined : repair}
            disabled={busy}
            accessibilityRole="button"
            style={{ marginTop: 12, height: 44, borderRadius: 12, backgroundColor: c.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: busy ? 0.6 : 1 }}
          >
            <RefreshCw size={17} color={c.primaryForeground} />
            <Text style={{ color: c.primaryForeground, fontWeight: '700', fontSize: 15 }}>{busy ? '…' : t('reminders.hRepair')}</Text>
          </Pressable>
        </View>

        {msg ? (
          <View style={{ padding: 12, borderRadius: 12, backgroundColor: r.primaryContainer, marginTop: 12 }}>
            <Text style={{ color: r.onPrimaryContainer, fontWeight: '600' }}>{msg}</Text>
          </View>
        ) : null}

        <Text accessibilityRole="header" style={{ color: c.primary, fontSize: 14, fontWeight: '600', marginTop: 18, marginBottom: 8, marginLeft: 4 }}>
          {t('reminders.hPhoneSettings')}
        </Text>
        <View style={{ backgroundColor: c.card, borderWidth: 1, borderColor: perm === false ? c.destructive : r.outlineVariant, borderRadius: 16, overflow: 'hidden' }}>
          <Row
            icon={perm === false ? <XCircle size={18} color={c.destructive} /> : <Bell size={18} color={r.successText} />}
            tile={perm === false ? r.errorContainer : r.primaryContainer}
            title={t('reminders.hNotif')}
            desc={perm === false ? t('reminders.hNotifOff') : perm ? t('reminders.hOk') : '…'}
            descColor={perm === false ? c.destructive : perm ? r.successText : undefined}
            action={perm === false ? t('reminders.allow') : t('reminders.open')}
            onAction={async () => {
              if (perm === false && (await requestReminderPermissions())) return load();
              openAppNotificationSettings();
            }}
          />
          <Row icon={<AlarmClock size={18} color={c.foreground} />} tile={c.secondary} title={t('reminders.hExact')} desc={t('reminders.hExactDesc')} action={t('reminders.open')} onAction={openExactAlarmSettings} />
          <Row icon={<BatteryCharging size={18} color={r.warningText} />} tile={r.warningContainer} title={t('reminders.hBattery')} desc={t('reminders.hBatteryDesc')} action={t('reminders.open')} onAction={openBatterySettings} />
          <Row icon={<Power size={18} color={r.warningText} />} tile={r.warningContainer} title={t('reminders.hAutostart')} desc={t('reminders.hAutostartDesc')} action={t('reminders.open')} onAction={openAppInfo} />
          <Row last icon={<BellRing size={18} color={c.foreground} />} tile={c.secondary} title={t('reminders.hChannel')} desc={t('reminders.hChannelDesc')} action={t('reminders.open')} onAction={openAppNotificationSettings} />
        </View>

        {/* Test */}
        <Pressable
          onPress={test}
          accessibilityRole="button"
          style={{ marginTop: 16, minHeight: 48, borderRadius: 12, backgroundColor: r.primaryContainer, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 16 }}
        >
          <PlayCircle size={18} color={r.onPrimaryContainer} />
          <Text style={{ color: r.onPrimaryContainer, fontWeight: '700', fontSize: 15 }}>{t('reminders.hTest')}</Text>
        </Pressable>
        <Text style={{ color: c.mutedForeground, fontSize: 13, textAlign: 'center', marginTop: 8 }}>{t('reminders.hTestDesc')}</Text>
      </ScrollView>
    </View>
  );
}
