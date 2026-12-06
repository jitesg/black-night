/**
 * Data & Backup Screen
 */
import { useEffect, useState } from 'react';
import { View, Text, Pressable, ScrollView, ActivityIndicator } from 'react-native';
import { Database, RotateCcw } from 'lucide-react-native';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import { useTranslation } from 'react-i18next';
import { useSettingsStore } from '@/hooks/useSettingsStore';
import { AppHeader } from '@/components/ui/ds/AppHeader';
import { GroupHead, IconTile, ListSurface, useSettingColors } from '@/components/settings/SettingParts';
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
  const { c, r } = useSettingColors();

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

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
        {/* M3 बैच 3 (owner, 2B): info box — अंतिम बैकअप (green) + photos / PDF line + last message */}
        <View style={{ padding: 14, borderRadius: 16, borderWidth: 1, borderColor: r.outlineVariant, backgroundColor: c.card }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <IconTile icon={Database} color="#10B981" />
            <View className="flex-1">
              <Text className="text-foreground" style={{ fontSize: 15, fontWeight: '600' }}>{t('settings.backup.lastBackupTitle')}</Text>
              <Text style={{ fontSize: 13, fontWeight: '600', marginTop: 2, color: settings.lastBackupDate ? r.successText : r.warningText }}>
                {settings.lastBackupDate ?? t('settings.backup.never')}
              </Text>
            </View>
          </View>
          {stats ? (
            <Text className="text-muted-foreground" style={{ fontSize: 13, marginTop: 8 }}>
              {t('settings.backup.attachInfo', { n: stats.files, size: sizeText(stats.bytes) })}
            </Text>
          ) : null}
          {backupMsg ? (
            <Text style={{ fontSize: 13, fontWeight: '600', marginTop: 8, color: r.successText }}>{backupMsg}</Text>
          ) : null}
        </View>

        <GroupHead>{t('settings.backup.actions')}</GroupHead>
        <ListSurface>
          {/* Manual Backup — small filled "बनाएँ" on the right */}
          <Pressable
            onPress={handleBackup}
            disabled={backing || restoring}
            accessibilityRole="button"
            accessibilityLabel={t('settings.backup.manualBackup')}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 72, paddingHorizontal: 14, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: r.outlineVariant }}
          >
            <IconTile icon={Database} color="#10B981" />
            <View className="flex-1">
              <Text className="text-foreground" style={{ fontSize: 15, fontWeight: '600' }}>{t('settings.backup.manualBackup')}</Text>
              <Text className="text-muted-foreground" style={{ fontSize: 13, marginTop: 2 }}>{t('settings.backup.manualBackupDesc')}</Text>
              {backing && progress ? <BackupProgress label={t('settings.backup.progress', progress)} note={t('settings.backup.keepOpen')} {...progress} /> : null}
            </View>
            <View style={{ minWidth: 72, height: 36, paddingHorizontal: 12, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: c.primary, opacity: restoring ? 0.5 : 1 }}>
              {backing ? <ActivityIndicator size="small" color="#FFFFFF" /> : (
                <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '600' }}>{t('settings.backup.btnCreate')}</Text>
              )}
            </View>
          </Pressable>

          {/* Restore Backup — small outlined "चुनें" */}
          <Pressable
            onPress={() => setShowRestoreConfirm(true)}
            disabled={restoring || backing}
            accessibilityRole="button"
            accessibilityLabel={t('settings.backup.restoreBackup')}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 72, paddingHorizontal: 14, paddingVertical: 12 }}
          >
            <IconTile icon={RotateCcw} color="#D97706" />
            <View className="flex-1">
              <Text className="text-foreground" style={{ fontSize: 15, fontWeight: '600' }}>{t('settings.backup.restoreBackup')}</Text>
              <Text className="text-muted-foreground" style={{ fontSize: 13, marginTop: 2 }}>{t('settings.backup.restoreBackupDesc')}</Text>
              {restoring && progress ? <BackupProgress label={t('settings.backup.restoreProgress', progress)} {...progress} /> : null}
            </View>
            <View style={{ minWidth: 72, height: 36, paddingHorizontal: 12, borderRadius: 10, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: r.outlineVariant, opacity: backing ? 0.5 : 1 }}>
              {restoring ? <ActivityIndicator size="small" color={c.primary} /> : (
                <Text className="text-foreground" style={{ fontSize: 14, fontWeight: '600' }}>{t('settings.backup.btnPick')}</Text>
              )}
            </View>
          </Pressable>
        </ListSurface>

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
