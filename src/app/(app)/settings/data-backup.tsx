/**
 * Data & Backup Screen
 */
import { useEffect, useState } from 'react';
import { View, Text, Pressable, ScrollView, ActivityIndicator } from 'react-native';
import { Database, RotateCcw, Info } from 'lucide-react-native';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import { useTranslation } from 'react-i18next';
import { useSettingsStore } from '@/hooks/useSettingsStore';
import { AppHeader } from '@/components/ui/ds/AppHeader';
import { clearStubCache } from '@/lib/db/database';
import { BackupError, attachmentStats, createBackupZip, restoreBackup } from '@/lib/backupZip';
import { sizeText } from '@/lib/backupZipCore';
import { dcClearAll } from '@/lib/devContentPersistence';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from '@/components/ui/alert-dialog';

export default function DataBackupScreen() {
  const { settings, update } = useSettingsStore();
  const [backing, setBacking] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [backupMsg, setBackupMsg] = useState('');
  const [showRestoreConfirm, setShowRestoreConfirm] = useState(false);
  // photos / PDF the backup carries (owner, audit step 2) + "n / m" while a backup / restore runs
  const [stats, setStats] = useState<{ files: number; bytes: number } | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const { t } = useTranslation();

  useEffect(() => {
    if (process.env.EXPO_OS !== 'web') setStats(attachmentStats());
  }, []);

  /** A BackupError → the officer's message; anything else → the old "विफल: …" text. */
  const errorText = (e: unknown, failKey: string): string => {
    if (e instanceof BackupError) {
      if (e.code === 'no-space') return t('settings.backup.errNoSpace', { need: sizeText(e.need), free: sizeText(e.free) });
      return t(`settings.backup.err_${e.code.replace('-', '_')}`);
    }
    return t(failKey, { error: e instanceof Error ? e.message : 'Unknown error' });
  };

  const handleBackup = async () => {
    setBacking(true);
    setBackupMsg('');
    try {
      if (process.env.EXPO_OS === 'web') {
        setBackupMsg(t('settings.backup.backupWebMsg'));
        return;
      }
      // database + every photo / PDF in one .zip (src/lib/backupZip.ts)
      const r = await createBackupZip((done, total) => setProgress({ done, total }));
      setProgress(null);
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(r.uri, {
          mimeType: 'application/zip',
          dialogTitle: 'Save InvestSuite Backup',
        });
      }
      const now = new Date().toLocaleString('en-IN');
      update('lastBackupDate', now);
      setStats(attachmentStats());
      setBackupMsg(t('settings.backup.backupDoneFiles', { date: now, n: r.files, size: sizeText(r.bytes) }));
    } catch (e) {
      setBackupMsg(errorText(e, 'settings.backup.backupFailed'));
    } finally {
      setProgress(null);
      setBacking(false);
    }
  };

  const handleRestore = async () => {
    setRestoring(true);
    setBackupMsg('');
    try {
      if (process.env.EXPO_OS === 'web') {
        setBackupMsg(t('settings.backup.restoreWebMsg'));
        return;
      }
      // Android labels .db files with various types (or none), so a
      // strict 'application/octet-stream' filter greyed the backup out.
      const result = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        copyToCacheDirectory: true,
      });
      if (result.canceled || !result.assets?.[0]) return;
      const src = result.assets[0].uri;
      // new .zip = data + photos / PDF; old .db = data only (src/lib/backupZip.ts checks the whole file before touching data)
      const r = await restoreBackup(src, (done, total) => setProgress({ done, total }));
      setProgress(null);
      setStats(attachmentStats());
      setBackupMsg(r.kind === 'zip' ? t('settings.backup.restoreZipDone', { n: r.files }) : t('settings.backup.restoreOldDone'));
    } catch (e) {
      setBackupMsg(errorText(e, 'settings.backup.restoreFailed'));
    } finally {
      setProgress(null);
      setRestoring(false);
    }
  };

  const handleClearCache = async () => {
    setClearing(true);
    setBackupMsg('');
    await new Promise((r) => setTimeout(r, 300)); // allow UI to update
    clearStubCache();           // wipe Web SQLite stub _mem + localStorage
    await dcClearAll();         // wipe devContentPersistence keys
    setBackupMsg(t('settings.backup.cacheCleared'));
    setClearing(false);
  };

  return (
    <View className="flex-1 bg-background">
      <AppHeader title={t('settings.backup.title')} subtitle={t('settings.backup.subtitle')} showBack />

      <ScrollView contentContainerStyle={{ padding: 18 }} showsVerticalScrollIndicator={false}>
        {/* Backup info card */}
        <View className="bg-card border border-border rounded-2xl p-4 mb-5 flex-row items-start gap-3" style={{ borderCurve: 'continuous' }}>
          <Info size={16} color="#6B7280" />
          <View className="flex-1">
            <Text className="text-sm font-semibold text-foreground">{t('settings.backup.infoCardTitle')}</Text>
            <Text className="text-xs text-muted-foreground mt-1">
              {t('settings.backup.lastBackup', { date: settings.lastBackupDate ?? t('settings.backup.never') })}
            </Text>
            {stats ? (
              <Text className="text-xs text-muted-foreground mt-0.5">
                {t('settings.backup.attachInfo', { n: stats.files, size: sizeText(stats.bytes) })}
              </Text>
            ) : null}
            {backupMsg ? (
              <Text className="text-xs mt-1.5 font-medium" style={{ color: '#10B981' }}>{backupMsg}</Text>
            ) : null}
          </View>
        </View>

        <Text className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-3">{t('settings.backup.actions')}</Text>
        <View className="bg-card border border-border rounded-2xl overflow-hidden mb-5" style={{ borderCurve: 'continuous' }}>
          {/* Manual Backup */}
          <Pressable
            onPress={handleBackup}
            disabled={backing}
            className="flex-row items-center gap-3 px-4 py-4 border-b border-border active:opacity-70"
          >
            <View className="w-9 h-9 rounded-xl items-center justify-center" style={{ backgroundColor: `${'#F59E0B'}15` }}>
              {backing ? <ActivityIndicator size="small" color='#2563EB' /> : <Database size={16} color='#2563EB' />}
            </View>
            <View className="flex-1">
              <Text className="text-sm font-semibold text-foreground">{t('settings.backup.manualBackup')}</Text>
              <Text className="text-xs text-muted-foreground mt-0.5">{t('settings.backup.manualBackupDesc')}</Text>
              {backing && progress ? <BackupProgress label={t('settings.backup.progress', progress)} note={t('settings.backup.keepOpen')} {...progress} /> : null}
            </View>
          </Pressable>

          {/* Restore Backup */}
          <Pressable
            onPress={() => setShowRestoreConfirm(true)}
            disabled={restoring}
            className="flex-row items-center gap-3 px-4 py-4 active:opacity-70"
          >
            <View className="w-9 h-9 rounded-xl items-center justify-center" style={{ backgroundColor: '#1D4ED815' }}>
              {restoring ? <ActivityIndicator size="small" color="#1D4ED8" /> : <RotateCcw size={16} color="#1D4ED8" />}
            </View>
            <View className="flex-1">
              <Text className="text-sm font-semibold text-foreground">{t('settings.backup.restoreBackup')}</Text>
              <Text className="text-xs text-muted-foreground mt-0.5">{t('settings.backup.restoreBackupDesc')}</Text>
              {restoring && progress ? <BackupProgress label={t('settings.backup.restoreProgress', progress)} {...progress} /> : null}
            </View>
          </Pressable>
        </View>

        {/* Restore Confirmation Dialog */}
        <AlertDialog open={showRestoreConfirm} onOpenChange={setShowRestoreConfirm}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{t('settings.backup.restoreDialogTitle')}</AlertDialogTitle>
              <AlertDialogDescription>
                {t('settings.backup.restoreDialogDesc')}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel onPress={() => setShowRestoreConfirm(false)}>
                <Text className="text-foreground">{t('common.cancel')}</Text>
              </AlertDialogCancel>
              <AlertDialogAction
                onPress={() => {
                  setShowRestoreConfirm(false);
                  handleRestore();
                }}
                className="bg-destructive"
              >
                <Text className="text-destructive-foreground">{t('settings.backup.replaceData')}</Text>
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </ScrollView>
    </View>
  );
}

/** "फ़ाइलें जोड़ रहे हैं… 27 / 42" + a thin bar (THEME colours via className). */
function BackupProgress({ label, note, done, total }: { label: string; note?: string; done: number; total: number }) {
  const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 100;
  return (
    <View className="mt-1.5 gap-1">
      <Text className="text-xs text-foreground">{label}</Text>
      <View className="h-1.5 rounded-full bg-secondary overflow-hidden">
        <View className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
      </View>
      {note ? <Text className="text-xs text-muted-foreground">{note}</Text> : null}
    </View>
  );
}
