/**
 * Security & Privacy Screen
 */
import { useState } from 'react';
import { View, Text, Pressable, ScrollView } from 'react-native';
import { Lock, LockOpen, KeyRound, Fingerprint, Timer, EyeOff, Check } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { useSettingsStore, type SettingsState } from '@/hooks/useSettingsStore';
import { AppHeader } from '@/components/ui/ds/AppHeader';
import { hasAppLockPinSet, touchAppLockSession } from '@/lib/appLockAuth';
import { router } from 'expo-router';
import { AppSheet } from '@/components/common/AppSheet';
import { SecurityCheckCard } from '@/components/settings/SecurityCheckCard';
import { GroupHead, ListSurface, NoteBox, ToggleRow, ValueRow, useSettingColors } from '@/components/settings/SettingParts';

export type TimeoutVal = SettingsState['autoLockTimeout'];
export const TIMEOUT_OPTIONS: { value: TimeoutVal; labelKey: string }[] = [
  { value: 0, labelKey: 'settings.security.immediately' },
  { value: 1, labelKey: 'settings.security.minutes1' },
  { value: 5, labelKey: 'settings.security.minutes5' },
  { value: 15, labelKey: 'settings.security.minutes15' },
  { value: 30, labelKey: 'settings.security.minutes30' },
];

export default function SecurityScreen() {
  const { settings, update } = useSettingsStore();
  const [timeoutOpen, setTimeoutOpen] = useState(false);
  const { t } = useTranslation();
  const activeOpt = TIMEOUT_OPTIONS.find((o) => o.value === settings.autoLockTimeout);
  const timeoutLabel = activeOpt ? t(activeOpt.labelKey) : t('settings.security.minutes5');
  const { c, r } = useSettingColors();
  // 1A status line: "पिन + फिंगरप्रिंट · 5 मिनट बाद लॉक"
  const lockWays = [settings.pinLock ? t('settings.security.pinShort') : '', settings.biometric ? t('settings.security.bioShort') : '']
    .filter(Boolean).join(' + ');
  const lockWhen = settings.autoLockTimeout === 0 ? t('settings.security.lockNow') : t('settings.security.lockAfter', { time: timeoutLabel });

  // Turning a lock on must not lock the officer out of the screen they are
  // on, so start an unlocked session first. With no PIN yet, go to the
  // first-time PIN setup, which turns the PIN lock on when it's saved.
  const handleAppLockToggle = async (val: boolean) => {
    if (!val) { update('appLock', false); return; }
    touchAppLockSession();
    update('appLock', true);
    if (!(await hasAppLockPinSet())) {
      router.push('/(app)/app-lock/pin-setup' as never);
    } else if (!settings.pinLock) {
      update('pinLock', true);
    }
  };

  const handlePinLockToggle = async (val: boolean) => {
    if (val) {
      const hasPin = await hasAppLockPinSet();
      if (!hasPin) {
        router.push('/(app)/app-lock/pin-setup' as never);
        return;
      }
      touchAppLockSession();
      update('pinLock', true);
    } else {
      update('pinLock', false);
    }
  };

  // Fingerprint needs a PIN as the fallback if it fails.
  const handleBiometricToggle = async (val: boolean) => {
    if (val && !(await hasAppLockPinSet())) {
      update('biometric', true);
      router.push('/(app)/app-lock/pin-setup' as never);
      return;
    }
    update('biometric', val);
  };

  return (
    <View className="flex-1 bg-background">
      <AppHeader title={t('settings.security.title')} subtitle={t('settings.security.subtitle')} showBack />

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
        {/* M3 बैच 3 (owner, 1A): status box on top — primaryContainer when ऐप लॉक is on, else secondary */}
        <View
          style={{
            flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16,
            backgroundColor: settings.appLock ? r.primaryContainer : c.secondary,
          }}
        >
          <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: c.card }}>
            {settings.appLock ? <Lock size={18} color={c.primary} /> : <LockOpen size={18} color={c.mutedForeground} />}
          </View>
          <View className="flex-1">
            <Text style={{ fontSize: 15, fontWeight: '600', color: settings.appLock ? r.onPrimaryContainer : c.foreground }}>
              {settings.appLock ? t('settings.security.statusOn') : t('settings.security.statusOff')}
            </Text>
            <Text style={{ fontSize: 13, marginTop: 2, color: settings.appLock ? r.onPrimaryContainer : c.mutedForeground }}>
              {settings.appLock ? [lockWays, lockWhen].filter(Boolean).join(' · ') : t('settings.security.appLockDesc')}
            </Text>
          </View>
        </View>

        <GroupHead>{t('settings.security.appLock')}</GroupHead>
        <ListSurface>
          <ToggleRow icon={Lock} color="#1E3A5F" title={t('settings.security.appLock')} desc={t('settings.security.appLockDesc')}
            value={settings.appLock} onChange={handleAppLockToggle} />
          <ToggleRow icon={KeyRound} color="#1D4ED8" title={t('settings.security.pinLock')} desc={t('settings.security.pinLockDesc')}
            value={settings.pinLock} onChange={handlePinLockToggle} dim={!settings.appLock} />
          <ToggleRow icon={Fingerprint} color="#7C3AED" title={t('settings.security.biometric')} desc={t('settings.security.biometricDesc')}
            value={settings.biometric} onChange={handleBiometricToggle} dim={!settings.appLock} />
          <ValueRow icon={Timer} color="#D97706" title={t('settings.security.timeout')} value={timeoutLabel}
            onPress={() => setTimeoutOpen(true)} dim={!settings.appLock} last />
        </ListSurface>

        <GroupHead>{t('settings.security.privacy')}</GroupHead>
        <ListSurface>
          <ToggleRow icon={EyeOff} color="#0F766E" title={t('settings.security.hideSensitive')} desc={t('settings.security.hideSensitiveDesc')}
            value={settings.hideSensitive} onChange={(v) => update('hideSensitive', v)} last />
        </ListSurface>

        <GroupHead>सुरक्षा जाँच</GroupHead>
        <SecurityCheckCard />

        <NoteBox style={{ marginTop: 0 }}>{`ℹ ${t('settings.security.disclaimer')}`}</NoteBox>
      </ScrollView>

      {/* Timeout picker modal */}
      <AppSheet visible={timeoutOpen} onClose={() => setTimeoutOpen(false)} title={t('settings.security.timeout')} contentStyle={{ paddingTop: 4 }}>
            {TIMEOUT_OPTIONS.map((opt) => (
              <Pressable
                key={opt.value}
                onPress={() => { update('autoLockTimeout', opt.value as TimeoutVal); setTimeoutOpen(false); }}
                className="flex-row items-center border-b border-border"
                style={{ minHeight: 48 }}
              >
                <Text className="flex-1 text-foreground" style={{ fontSize: 15 }}>{t(opt.labelKey)}</Text>
                {opt.value === settings.autoLockTimeout && <Check size={18} color={c.primary} />}
              </Pressable>
            ))}
      </AppSheet>
    </View>
  );
}
