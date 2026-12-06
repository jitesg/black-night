import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { stripHtmlTags } from '@/lib/stringUtils';
import { Pressable, ScrollView, Share, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { Copy, Edit2, Share2, Star, Trash2 } from 'lucide-react-native';
import { useColorScheme } from 'nativewind';
import { THEME } from '@/lib/theme';
import { MODULE_COLORS, ROLES } from '@/lib/designTokens';
import { BarButton, DetailBar, DetailCard, DetailHero, DetailSection, StatusChip } from '@/components/common/DetailParts';
import * as Clipboard from 'expo-clipboard';
import {
  getGdById, toggleGdFavorite, deleteGdEntry, type GdEntry,
} from '@/lib/db/gdRepo';
import {
  AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle,
  AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction,
} from '@/components/ui/alert-dialog';
import { AppHeader } from '@/components/ui/ds/AppHeader';
import { isoToDmy as fmtDate, tsToDmyTime as fmtTs } from '@/lib/dateDisplay';

const GD_TYPE_KEYS: Record<string, string> = {
  'रवानगी': 'departure',
  'वापसी':  'return',
  'तस्करा': 'taskara',
  'अन्य':   'other',
};



export default function GdDetailScreen() {
  const { gdId } = useLocalSearchParams<{ gdId: string }>();
  const { t } = useTranslation();
  const { colorScheme } = useColorScheme();
  const scheme = colorScheme === 'dark' ? 'dark' : 'light';
  const P = THEME[scheme];
  const accent = MODULE_COLORS.gd[scheme];

  const [entry, setEntry] = useState<GdEntry | null>(null);
  const [loading, setLoading] = useState(true);
  const [showDelete, setShowDelete] = useState(false);
  const [copied, setCopied] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (!gdId) return;
      let isMounted = true;
      (async () => {
        setLoading(true);
        const e = await getGdById(gdId);
        if (isMounted) { setEntry(e); setLoading(false); }
      })();
      return () => { isMounted = false; };
    }, [gdId])
  );

  const handleFavorite = async () => {
    if (!entry) return;
    await toggleGdFavorite(entry.id, entry.is_favorite);
    setEntry((prev) => prev ? { ...prev, is_favorite: prev.is_favorite ? 0 : 1 } : prev);
  };

  const handleCopy = async () => {
    if (!entry) return;
    const text = `GD Type: ${entry.gd_type}\nDate: ${fmtDate(entry.preparation_date)}\n\n${stripHtmlTags(entry.vivran_content)}`;
    if (process.env.EXPO_OS === 'web') {
      try { await navigator.clipboard.writeText(text); } catch { /* silent */ }
    } else {
      await Clipboard.setStringAsync(text);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleShare = async () => {
    if (!entry) return;
    const text = `GD Type: ${entry.gd_type}\nDate: ${fmtDate(entry.preparation_date)}\n\n${stripHtmlTags(entry.vivran_content)}`;
    try {
      await Share.share({ message: text, title: `GD – ${entry.gd_type}` });
    } catch { /* cancelled */ }
  };

  const handleDeleteConfirm = async () => {
    if (!entry) return;
    await deleteGdEntry(entry.id);
    setShowDelete(false);
    router.back();
  };

  if (loading) {
    return (
      <View className="flex-1 bg-background items-center justify-center">
        <Text className="text-muted-foreground">{t('common.loading')}</Text>
      </View>
    );
  }

  if (!entry) {
    return (
      <View className="flex-1 bg-background items-center justify-center gap-3 px-6">
        <Text className="text-base font-semibold text-foreground">{t('gd.detail.notFound')}</Text>
        <Pressable onPress={() => router.back()} className="active:opacity-70">
          <Text className="text-sm text-primary">{t('common.back')}</Text>
        </Pressable>
      </View>
    );
  }

  const typeWord = GD_TYPE_KEYS[entry.gd_type] ? t('gd.type.' + GD_TYPE_KEYS[entry.gd_type]) : entry.gd_type;
  const made = fmtTs(entry.created_at);
  const changed = fmtTs(entry.updated_at);
  const iconC = P.foreground;

  return (
    <View className="flex-1 bg-background">
      <AppHeader
        title="GD"
        subtitle={typeWord}
        showBack
        actions={
          <Pressable onPress={async () => { try { await toggleGdFavorite(entry.id, entry.is_favorite); setEntry((prev) => prev ? { ...prev, is_favorite: prev.is_favorite ? 0 : 1 } : prev); } catch {} }} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel={t('gd.card.toggleFavorite')}>
            <Star size={22} color={entry.is_favorite ? accent : P.mutedForeground} fill={entry.is_favorite ? accent : 'none'} />
          </Pressable>
        }
      />

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Main card (owner, M3 चरण 4): type (+ रपट नं0) · date-time once · TA/DA / प्रारूप chips */}
        <DetailHero
          kicker={[typeWord, entry.rapat_no ? `रपट ${entry.rapat_no}` : ''].filter(Boolean).join(' · ')}
          accent={accent}
          title={[fmtDate(entry.preparation_date), made ? made.split(', ')[1] : ''].filter(Boolean).join(', ')}
        >
          {entry.ta_da_flag === 1 || entry.format_id ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
              {entry.ta_da_flag === 1 ? <StatusChip text="TA/DA" kind="warn" /> : null}
              {entry.format_id ? <StatusChip text={t('gd.detail.fromTemplate')} kind="plain" /> : null}
            </View>
          ) : null}
        </DetailHero>

        {/* Vivran */}
        <DetailSection title={t('gd.detail.vivranLabel')}>
          <DetailCard padded>
            <Text style={{ fontSize: 15, lineHeight: 27, color: P.cardForeground }} selectable>
              {stripHtmlTags(entry.vivran_content)}
            </Text>
          </DetailCard>
        </DetailSection>

        {/* Audit info */}
        <Text style={{ fontSize: 13, color: P.mutedForeground, marginTop: 12 }}>
          {t('gd.detail.created', { date: made })}{changed && changed !== made ? `  ·  ${t('gd.detail.modified', { date: changed })}` : ''}
        </Text>
      </ScrollView>

      {/* Actions fixed at the bottom (owner, M3 चरण 4; were a row under the header) */}
      <DetailBar>
        <BarButton label="संपादित" icon={<Edit2 size={16} color="#fff" />} color={MODULE_COLORS.gd.light} onPress={() => router.push(`/(app)/gd/add-gd?editId=${entry.id}` as never)} />
        <BarButton
          label={copied ? '✓ कॉपी' : 'कॉपी'}
          icon={<Copy size={16} color={copied ? ROLES[scheme].successText : iconC} />}
          outline
          onPress={handleCopy}
        />
        <BarButton label="साझा" icon={<Share2 size={16} color={iconC} />} outline onPress={handleShare} />
        <Pressable
          onPress={() => setShowDelete(true)}
          accessibilityRole="button"
          accessibilityLabel={t('gd.card.deleteAccessibility')}
          style={{ width: 48, height: 48, borderRadius: 12, borderWidth: 1, borderColor: P.border, alignItems: 'center', justifyContent: 'center' }}
        >
          <Trash2 size={18} color={P.destructive} />
        </Pressable>
      </DetailBar>

      {/* Delete confirmation */}
      <AlertDialog open={showDelete} onOpenChange={setShowDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('gd.dialog.deleteTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('gd.dialog.deleteDesc', {
                type: GD_TYPE_KEYS[entry.gd_type] ? t('gd.type.' + GD_TYPE_KEYS[entry.gd_type]) : entry.gd_type,
                date: fmtDate(entry.preparation_date),
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onPress={() => setShowDelete(false)}>
              <Text>{t('common.cancel')}</Text>
            </AlertDialogCancel>
            <AlertDialogAction onPress={handleDeleteConfirm} className="bg-destructive">
              <Text className="text-destructive-foreground font-semibold">{t('common.delete')}</Text>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </View>
  );
}
