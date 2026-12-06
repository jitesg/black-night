/**
 * karyvahi-detail.tsx — Detail page for a single FIR Karyvahi.
 * Route: /(app)/mukadma/[firId]/karyvahi-detail?karyvahiId=<uuid>
 *
 * Look = M3 चरण 5 ख (owner, design A of 2 samples): hero card (priority kicker + status chip, title 20, "क्या करना है",
 * 2 fact boxes कितनी बार / अंतिम केस डायरी, ⓘ note), साक्ष्य = 3-column photo grid + "+ फ़ोटो" tile (कैमरा / गैलरी menu),
 * जानकारी = one card per section, निष्पादन इतिहास = one list surface. Colours = MODULE_COLORS.fir / ROLES / THEME.
 *
 * Shows:
 *   • Status summary card
 *   • Evidence section — attach photos / docs, view, delete (Phase 2)
 *   • Knowledge sections (Why, When, Legal, Steps, Docs, Best Practices, Mistakes)
 *   • Execution history
 *   • Delete karyvahi (user-added items only)
 */
import { isKaryvahiDone } from '@/lib/karyvahiSubSteps';
import { useState, useEffect, useCallback } from 'react';
import { persistPickedFile } from '@/lib/attachmentFiles';
import { View, Text, ScrollView, Pressable, ActivityIndicator, TextInput, KeyboardAvoidingView, Image } from 'react-native';
import { useColorScheme } from 'nativewind';
import { THEME } from '@/lib/theme';
import { MODULE_COLORS, ROLES } from '@/lib/designTokens';
import { appAlert } from '@/lib/appAlert';
import { AppSheet } from '@/components/common/AppSheet';
import { getFIRById } from '@/lib/db/firRepo';
import { getCaseDiariesByFIR } from '@/lib/db/caseDiaryRepo';
import { tsToDmy } from '@/lib/dateDisplay';
import { useLocalSearchParams, useFocusEffect, router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import * as ImagePicker from 'expo-image-picker';
import { BookOpen, AlertTriangle, Trash2, Info, Paperclip, FileText, X, Plus } from 'lucide-react-native';
import { AppHeader, HeaderIconBtn } from '@/components/ui/ds/AppHeader';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel,
  AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  getKaryvahiById, getExecutionsByKaryvahi, deleteKaryvahi,
  type FIRKaryvahi, type KaryvahiExecution, type KaryvahiPriority,
} from '@/lib/db/firKaryvahiRepo';
import {
  getChecklistItemByStepCode,
  type ChecklistItem,
} from '@/lib/db/checklistRepo';
import {
  addEvidence, getEvidenceByKaryvahi, updateEvidenceCaption, deleteEvidence,
  type KaryvahiEvidence,
} from '@/lib/db/karyvahiEvidenceRepo';


// ── Static knowledge sections ─────────────────────────────────────────────────

import { matchDefaultKaryvahi } from '@/lib/karyvahiNames';
import {
  getDefaultKnowledge,
  resolveKnowledgeSections,
  deriveKnowledgeSections,
  type KnowledgeSection,
} from '@/lib/defaultKaryvahiKnowledge';

export { resolveKnowledgeSections, deriveKnowledgeSections, type KnowledgeSection };

// ── Colours (owner, design A): मुकदमा purple + M3 roles, per theme ──────────────
function useDetailColors() {
  const dark = useColorScheme().colorScheme === 'dark';
  return {
    dark,
    tc: dark ? THEME.dark : THEME.light,
    R: dark ? ROLES.dark : ROLES.light,
    acc: dark ? MODULE_COLORS.fir.dark : MODULE_COLORS.fir.light,
    tint: dark ? `${MODULE_COLORS.fir.dark}29` : `${MODULE_COLORS.fir.light}14`,
  };
}

/** Priority kicker colour + label (same words / colours as the कार्यवाही tab sections). */
const PRIORITY_KICKER: Record<KaryvahiPriority, { label: string; light: string; dark: string }> = {
  MANDATORY:   { label: 'अनिवार्य', light: '#DC2626', dark: '#F87171' },
  CONDITIONAL: { label: 'सशर्त',    light: '#D97706', dark: '#FBBF24' },
  RECOMMENDED: { label: 'अनुशंसित', light: '#16A34A', dark: '#4ADE80' },
};

// ── Knowledge card (one per section) ──────────────────────────────────────────

function InfoSection({ section }: { section: KnowledgeSection }) {
  const { R } = useDetailColors();
  return (
    <View className="bg-card" style={{ borderWidth: 1, borderColor: R.outlineVariant, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 12, gap: 4, borderCurve: 'continuous' }}>
      <Text className="text-foreground" style={{ fontSize: 15, fontWeight: '600' }}>{section.title}</Text>
      <Text className="text-foreground" style={{ fontSize: 14, lineHeight: 22 }}>{section.body}</Text>
    </View>
  );
}

/** Section heading 16 / 600 + optional "· n". */
function SectionTitle({ title, count }: { title: string; count?: number }) {
  return (
    <View className="flex-row items-center gap-1.5" style={{ marginTop: 8 }}>
      <Text className="text-foreground" accessibilityRole="header" style={{ fontSize: 16, fontWeight: '600' }}>{title}</Text>
      {count ? <Text className="text-muted-foreground" style={{ fontSize: 13 }}>· {count}</Text> : null}
    </View>
  );
}

// ── Execution history row (inside one list surface) ───────────────────────────

function ExecutionRow({ exec, idx, last }: { exec: KaryvahiExecution; idx: number; last: boolean }) {
  const { t } = useTranslation();
  const { R, acc, tint } = useDetailColors();
  const dt = tsToDmy(exec.created_at);
  return (
    <View className="flex-row items-center gap-3" style={{ paddingHorizontal: 12, paddingVertical: 10, borderBottomWidth: last ? 0 : 1, borderBottomColor: R.outlineVariant }}>
      <View className="items-center justify-center" style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: tint }}>
        <Text style={{ fontSize: 12, fontWeight: '700', color: acc }}>{idx + 1}</Text>
      </View>
      <View className="flex-1">
        <Text className="text-foreground" style={{ fontSize: 14, fontWeight: '600' }}>{t('fir.karyvahiDetail.execLabel', { n: exec.execution_number })}</Text>
        <Text className="text-muted-foreground" style={{ fontSize: 12.5 }}>{dt}</Text>
      </View>
      {exec.template_used ? (
        <View style={{ borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3, backgroundColor: tint, maxWidth: '45%' }}>
          <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '600', color: acc }}>{exec.template_used}</Text>
        </View>
      ) : null}
    </View>
  );
}

// ── Evidence tile (grid) — tap = caption sheet, ✕ = delete ───────────────────

function EvidenceTile({ item, size, onDelete, onOpen }: {
  item: KaryvahiEvidence;
  size: number;
  onDelete: (id: string) => void;
  onOpen: (item: KaryvahiEvidence) => void;
}) {
  const { t } = useTranslation();
  const { tc } = useDetailColors();
  const isImage = item.mime_type.startsWith('image/');
  return (
    <Pressable
      onPress={() => onOpen(item)}
      accessibilityRole="button"
      accessibilityLabel={item.caption || t('fir.karyvahiDetail.evidence.addCaption')}
      style={{ width: size, height: size, borderRadius: 12, overflow: 'hidden', backgroundColor: tc.secondary }}
    >
      {isImage ? (
        <Image source={{ uri: item.local_uri }} style={{ width: size, height: size }} resizeMode="cover" />
      ) : (
        <View className="flex-1 items-center justify-center gap-1">
          <FileText size={26} color={tc.mutedForeground} />
          <Text className="text-muted-foreground" numberOfLines={1} style={{ fontSize: 11 }}>{item.mime_type}</Text>
        </View>
      )}
      {item.caption ? (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 6, paddingVertical: 4, backgroundColor: 'rgba(0,0,0,0.45)' }}>
          <Text numberOfLines={1} style={{ fontSize: 11, fontWeight: '600', color: '#FFFFFF' }}>{item.caption}</Text>
        </View>
      ) : null}
      <Pressable
        onPress={() => onDelete(item.id)}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={t('fir.karyvahiDetail.delete')}
        style={{ position: 'absolute', top: 4, right: 4, width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.5)' }}
      >
        <X size={14} color="#FFFFFF" />
      </Pressable>
    </Pressable>
  );
}

// ── Evidence section ──────────────────────────────────────────────────────────

interface EvidenceSectionProps {
  karyvahiId: string;
  firId: string;
}

function EvidenceSection({ karyvahiId, firId }: EvidenceSectionProps) {
  const { t } = useTranslation();
  const { tc, R, acc } = useDetailColors();
  const [items, setItems]     = useState<KaryvahiEvidence[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState('');
  const [width, setWidth]     = useState(0);
  const [editing, setEditing] = useState<KaryvahiEvidence | null>(null);
  const [caption, setCaption] = useState('');

  const loadEvidence = useCallback(async () => {
    try {
      const rows = await getEvidenceByKaryvahi(karyvahiId);
      setItems(rows);
    } catch {
      /* ignore */
    } finally {
      setLoading(false);
    }
  }, [karyvahiId]);

  useEffect(() => { loadEvidence(); }, [loadEvidence]);

  const handleAttach = async () => {
    setError('');
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      setError(t('fir.karyvahiDetail.evidence.permissionDenied'));
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.85,
      allowsEditing: false,
      allowsMultipleSelection: true,
    });
    if (result.canceled) return;

    for (const asset of result.assets) {
      try {
        const added = await addEvidence({
          karyvahi_id: karyvahiId,
          fir_id:      firId,
          local_uri:   await persistPickedFile(asset.uri, asset.fileName ?? 'evidence.jpg'),
          mime_type:   asset.mimeType ?? 'image/jpeg',
        });
        setItems((prev) => [added, ...prev]);
      } catch { /* ignore individual failure */ }
    }
  };

  const handleCamera = async () => {
    setError('');
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      setError(t('fir.karyvahiDetail.evidence.permissionDenied'));
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.85,
    });
    if (result.canceled) return;

    const asset = result.assets[0];
    try {
      const added = await addEvidence({
        karyvahi_id: karyvahiId,
        fir_id:      firId,
        local_uri:   await persistPickedFile(asset.uri, asset.fileName ?? 'evidence.jpg'),
        mime_type:   asset.mimeType ?? 'image/jpeg',
      });
      setItems((prev) => [added, ...prev]);
    } catch { /* ignore */ }
  };

  // "+ फ़ोटो" tile → कैमरा / गैलरी (the same two handlers as the old two buttons)
  const askAdd = () => appAlert(t('fir.karyvahiDetail.evidence.addPhoto'), undefined, [
    { text: t('fir.karyvahiDetail.evidence.camera'), onPress: handleCamera },
    { text: t('fir.karyvahiDetail.evidence.attach'), onPress: handleAttach },
    { text: t('fir.karyvahiDetail.cancel'), style: 'cancel' },
  ]);

  const handleDelete = async (id: string) => {
    await deleteEvidence(id);
    setItems((prev) => prev.filter((e) => e.id !== id));
  };

  const openCaption = (item: KaryvahiEvidence) => { setCaption(item.caption ?? ''); setEditing(item); };
  const saveCaption = async () => {
    if (!editing) return;
    const id = editing.id;
    setEditing(null);
    await updateEvidenceCaption(id, caption);
    setItems((prev) => prev.map((e) => e.id === id ? { ...e, caption } : e));
  };

  const GAP = 8;
  const tile = width > 0 ? Math.floor((width - GAP * 2) / 3) : 0;

  return (
    <View className="gap-2.5">
      <SectionTitle title={t('fir.karyvahiDetail.evidence.title')} count={items.length} />

      {error ? <Text className="text-destructive" style={{ fontSize: 13 }}>{error}</Text> : null}

      {loading ? (
        <ActivityIndicator size="small" color={acc} />
      ) : (
        <View
          onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
          className="flex-row flex-wrap"
          style={{ gap: GAP }}
        >
          {tile > 0 && items.map((item) => (
            <EvidenceTile key={item.id} item={item} size={tile} onDelete={handleDelete} onOpen={openCaption} />
          ))}
          {tile > 0 && (
            <Pressable
              onPress={askAdd}
              accessibilityRole="button"
              accessibilityLabel={t('fir.karyvahiDetail.evidence.addPhoto')}
              className="items-center justify-center"
              style={{ width: tile, height: tile, borderRadius: 12, borderWidth: 2, borderStyle: 'dashed', borderColor: acc, gap: 2 }}
            >
              <Plus size={22} color={acc} />
              <Text style={{ fontSize: 12.5, fontWeight: '700', color: acc }}>{t('fir.karyvahiDetail.evidence.photo')}</Text>
            </Pressable>
          )}
        </View>
      )}
      {!loading && items.length === 0 ? (
        <View className="flex-row items-center gap-2">
          <Paperclip size={14} color={tc.mutedForeground} />
          <Text className="text-muted-foreground flex-1" style={{ fontSize: 12.5 }}>{t('fir.karyvahiDetail.evidence.empty')}</Text>
        </View>
      ) : null}

      {/* Caption sheet (tap on a photo) */}
      <AppSheet
        visible={!!editing}
        onClose={() => setEditing(null)}
        title={t('fir.karyvahiDetail.evidence.captionTitle')}
        footer={(
          <Pressable
            onPress={saveCaption}
            accessibilityRole="button"
            className="items-center justify-center active:opacity-80"
            style={{ height: 48, borderRadius: 12, backgroundColor: tc.primary }}
          >
            <Text style={{ fontSize: 15, fontWeight: '700', color: tc.primaryForeground }}>{t('fir.karyvahiDetail.evidence.save')}</Text>
          </Pressable>
        )}
      >
        {editing?.mime_type.startsWith('image/') ? (
          <Image source={{ uri: editing.local_uri }} style={{ width: '100%', height: 180, borderRadius: 12 }} resizeMode="cover" />
        ) : null}
        <TextInput
          value={caption}
          onChangeText={setCaption}
          placeholder={t('fir.karyvahiDetail.evidence.captionPlaceholder')}
          placeholderTextColor={tc.mutedForeground}
          className="text-foreground bg-card"
          style={{ marginTop: 12, minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: R.outlineVariant, paddingHorizontal: 12, fontSize: 15 }}
          returnKeyType="done"
          onSubmitEditing={saveCaption}
        />
        {editing ? <Text className="text-muted-foreground" style={{ fontSize: 12.5, marginTop: 6 }}>{tsToDmy(editing.created_at)}</Text> : null}
      </AppSheet>
    </View>
  );
}

// ── Main screen ───────────────────────────────────────────────────────────────

export default function KaryvahiDetailScreen() {
  const { firId, karyvahiId } = useLocalSearchParams<{ firId: string; karyvahiId: string }>();
  const { t } = useTranslation();
  const { dark, tc, R, acc } = useDetailColors();

  const [karyvahi, setKaryvahi]         = useState<FIRKaryvahi | null>(null);
  const [playbookItem, setPlaybookItem] = useState<ChecklistItem | null>(null);
  const [executions, setExecutions]     = useState<KaryvahiExecution[]>([]);
  const [loading, setLoading]           = useState(true);
  const [showDelete, setShowDelete]     = useState(false);
  const [firNo, setFirNo]               = useState('');
  const [diaryNo, setDiaryNo]           = useState<number | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!karyvahiId || !firId) { setLoading(false); return; }
      (async () => {
        try {
          const [k, execs] = await Promise.all([
            getKaryvahiById(karyvahiId, firId),
            getExecutionsByKaryvahi(karyvahiId),
          ]);
          setKaryvahi(k);
          setExecutions(execs);
          if (k?.step_code) {
            try {
              const pi = await getChecklistItemByStepCode(k.step_code);
              setPlaybookItem(pi);
            } catch {
              setPlaybookItem(null);
            }
          } else {
            setPlaybookItem(null);
          }
          // Header subtitle (मु0अ0सं0) + "अंतिम: केस डायरी NN" fact — display only; a failure just hides them.
          try {
            const [fir, diaries] = await Promise.all([getFIRById(firId), getCaseDiariesByFIR(firId)]);
            setFirNo(fir?.fir_number ?? '');
            const pos = k?.completed_by_diary_id
              ? [...diaries].sort((a, b) => a.created_at - b.created_at).findIndex((d) => d.id === k.completed_by_diary_id)
              : -1;
            setDiaryNo(pos >= 0 ? pos + 1 : null);
          } catch { /* ignore */ }
        } catch { /* ignore */ }
        finally { setLoading(false); }
      })();
    }, [karyvahiId, firId]),
  );

  const handleDelete = async () => {
    if (!karyvahi || !firId) return;
    await deleteKaryvahi(karyvahi.id, firId);
    setShowDelete(false);
    router.back();
  };

  if (loading) {
    return (
      <View className="flex-1 bg-background items-center justify-center">
        <ActivityIndicator size="large" color={acc} />
      </View>
    );
  }

  if (!karyvahi) {
    return (
      <View className="flex-1 bg-background items-center justify-center gap-3 px-8">
        <BookOpen size={32} color={tc.mutedForeground} />
        <Text className="text-base font-bold text-foreground text-center">{t('fir.karyvahiDetail.notFound')}</Text>
        <Pressable onPress={() => router.back()} className="rounded-xl px-5 py-3 mt-2 active:opacity-70" style={{ backgroundColor: MODULE_COLORS.fir.light }}>
          <Text className="text-white text-sm font-bold">{t('fir.karyvahiDetail.goBack')}</Text>
        </Pressable>
      </View>
    );
  }

  const execCount   = karyvahi.execution_count ?? 0;
  const done        = isKaryvahiDone(karyvahi); // checklist cards (पंचनामा / घटनास्थल): required parts done
  const isUserAdded = karyvahi.source === 'user';
  const sections    = resolveKnowledgeSections(karyvahi.name, karyvahi.precautions, playbookItem, t, undefined, { step_code: karyvahi.step_code, merged_codes: karyvahi.merged_codes });
  const defKey      = matchDefaultKaryvahi(karyvahi.name);
  const defKnowledge = defKey ? getDefaultKnowledge(defKey) : null;
  const headerDescription = defKnowledge ? defKnowledge.what : (karyvahi.precautions || undefined);
  const pri = PRIORITY_KICKER[(karyvahi.priority as KaryvahiPriority) ?? 'MANDATORY'] ?? PRIORITY_KICKER.MANDATORY;
  const priColor = dark ? pri.dark : pri.light;
  const facts = [
    ...(execCount > 0 ? [{ l: t('fir.karyvahiDetail.factTimes'), v: t('fir.karyvahiDetail.factTimesValue', { count: execCount }) }] : []),
    ...(diaryNo ? [{ l: t('fir.karyvahiDetail.factLast'), v: t('fir.karyvahiDetail.factDiary', { n: String(diaryNo).padStart(2, '0') }) }] : []),
  ];

  return (
    <View className="flex-1 bg-background">
      <AppHeader
        title={karyvahi.name}
        subtitle={firNo ? t('fir.karyvahiDetail.subtitleFir', { no: firNo }) : t('fir.karyvahiDetail.subtitle')}
        showBack
        actions={
          isUserAdded ? (
            <HeaderIconBtn icon={Trash2} onPress={() => setShowDelete(true)} label={t('fir.karyvahiDetail.delete')} color={tc.destructive} />
          ) : undefined
        }
      />

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 48, gap: 10 }}
        showsVerticalScrollIndicator={false}
        contentInsetAdjustmentBehavior="automatic"
      >
        {/* Hero (owner, design A) */}
        <View className="bg-card" style={{ borderWidth: 1, borderColor: R.outlineVariant, borderRadius: 16, padding: 14, gap: 8, borderCurve: 'continuous' }}>
          <View className="flex-row items-center gap-2">
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: priColor }} />
            <Text style={{ fontSize: 12.5, fontWeight: '700', color: priColor }}>{pri.label}</Text>
            <View
              className="ml-auto"
              style={{ borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3, backgroundColor: done ? R.primaryContainer : R.warningContainer }}
            >
              <Text style={{ fontSize: 12, fontWeight: '700', color: done ? R.onPrimaryContainer : R.onWarningContainer }}>
                {done ? `✓ ${t('fir.karyvahi.filterCompleted')}` : t('fir.karyvahiDetail.pending')}
              </Text>
            </View>
          </View>
          <Text className="text-foreground" style={{ fontSize: 20, fontWeight: '700', lineHeight: 28 }}>{karyvahi.name}</Text>
          {headerDescription ? (
            <Text className="text-muted-foreground" style={{ fontSize: 14, lineHeight: 22 }}>{headerDescription}</Text>
          ) : null}
          {facts.length > 0 ? (
            <View className="flex-row" style={{ gap: 8 }}>
              {facts.map((f) => (
                <View key={f.l} className="flex-1" style={{ backgroundColor: tc.secondary, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 8 }}>
                  <Text className="text-muted-foreground" style={{ fontSize: 12 }}>{f.l}</Text>
                  <Text className="text-foreground" numberOfLines={1} style={{ fontSize: 14, fontWeight: '700' }}>{f.v}</Text>
                </View>
              ))}
            </View>
          ) : null}
          {execCount > 1 && (
            <View className="flex-row items-start gap-2" style={{ backgroundColor: R.warningContainer, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8 }}>
              <AlertTriangle size={13} color={R.onWarningContainer} style={{ marginTop: 2 }} />
              <Text className="flex-1" style={{ fontSize: 12.5, color: R.onWarningContainer }}>
                {t('fir.karyvahiDetail.multiExecWarning', { count: execCount })}
              </Text>
            </View>
          )}
          <View className="flex-row items-start gap-1.5">
            <Info size={13} color={tc.mutedForeground} style={{ marginTop: 2 }} />
            <Text className="text-muted-foreground flex-1" style={{ fontSize: 12.5 }}>
              {t('fir.karyvahiDetail.completionNote')}
            </Text>
          </View>
        </View>

        <EvidenceSection karyvahiId={karyvahi.id} firId={firId!} />

        {/* जानकारी — one card per section */}
        {sections.length > 0 ? <SectionTitle title={t('fir.karyvahi.actionInfo')} /> : null}
        {sections.map((s) => (
          <InfoSection key={s.title} section={s} />
        ))}

        {/* Execution history — one list surface */}
        {executions.length > 0 && (
          <>
            <SectionTitle title={t('fir.karyvahiDetail.execHistoryTitle')} count={executions.length} />
            <View className="bg-card" style={{ borderWidth: 1, borderColor: R.outlineVariant, borderRadius: 16, overflow: 'hidden' }}>
              {executions.map((ex, i) => (
                <ExecutionRow key={ex.id} exec={ex} idx={i} last={i === executions.length - 1} />
              ))}
            </View>
          </>
        )}
      </ScrollView>

      <AlertDialog open={showDelete} onOpenChange={(o) => { if (!o) setShowDelete(false); }}>
        <AlertDialogContent>
          <KeyboardAvoidingView
            behavior={process.env.EXPO_OS === 'ios' ? 'padding' : process.env.EXPO_OS === 'web' ? undefined : 'height'}
            style={{ width: '100%' }}
          >
            <AlertDialogHeader>
              <AlertDialogTitle>{t('fir.karyvahiDetail.deleteTitle')}</AlertDialogTitle>
              <AlertDialogDescription>
                {t('fir.karyvahiDetail.deleteDesc', { name: karyvahi.name })}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel onPress={() => setShowDelete(false)}><Text>{t('fir.karyvahiDetail.cancel')}</Text></AlertDialogCancel>
              <AlertDialogAction onPress={handleDelete}><Text>{t('fir.karyvahiDetail.delete')}</Text></AlertDialogAction>
            </AlertDialogFooter>
          </KeyboardAvoidingView>
        </AlertDialogContent>
      </AlertDialog>
    </View>
  );
}
