/**
 * add-case-diary-karyvahi.tsx — Add timeline entries to a Case Diary.
 *
 * Supports two entry types:
 *   - 'karyvahi': links to a FIRKaryvahi, creates an Execution record, and records vivran.
 *   - 'narrative': free-text observation with optional format template.
 *
 * Entries are added in user-defined order (sequence_order = index).
 * No forced narrative-before-karyvahi rule.
 * Route: /(app)/mukadma/[firId]/add-case-diary-karyvahi?diaryId=<uuid>
 */
import { roleConfigOf } from '@/lib/ppPeople';
import { PersonGroupInput, initPersonGroup } from '@/components/ui/PersonGroupInput';
import { FirPeopleContext } from '@/components/formats/FirPeopleButton';
import { resolveContextDefaults } from '@/lib/contextDefaultResolver';
import { useState, useEffect, useCallback, useRef, memo } from 'react';
import { logger } from '@/lib/logger';
import { stripHtmlTags } from '@/lib/stringUtils';
import {
  BackHandler, View, Text, ScrollView, Pressable, KeyboardAvoidingView, ActivityIndicator,
} from 'react-native';
import { DocumentEditor } from '@/components/common/DocumentEditor';
import { FormatKeyInput, keyHint } from '@/components/ui/input';
import { LiveTemplateProvider } from '@/components/formats/LiveSentence';
import { saveReportRecord } from '@/lib/db/reportRecordRepo';
import { useLocalSearchParams, useFocusEffect, router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import {
  AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle,
  AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction,
} from '@/components/ui/alert-dialog';
import { Plus, X, ChevronDown, LayoutTemplate, Zap, AlertCircle, FileText, CheckSquare, CheckCircle2, CalendarDays } from 'lucide-react-native';
import {
  getCaseDiaryById, addEntry, updateEntry as updateEntryInDB, deleteEntry as deleteEntryInDB,
  getNextSequenceOrder, getEntriesByDiary,
  getCaseDiariesByFIR, getParchaNumber, type CaseDiary,
} from '@/lib/db/caseDiaryRepo';
import { getKaryvahiByFIR, addExecution, syncEntryChecklist, getChecklistPrefill, type FIRKaryvahi } from '@/lib/db/firKaryvahiRepo';
import { checklistForFormat, checklistOf, parseSubSteps, partEntryName, partByEntryName, pmPendingInfo } from '@/lib/karyvahiSubSteps';
import { OPENING_LABEL, SARANSH_LABEL, openingLine } from '@/lib/caseDiaryParcha';
import { getFIRById, type FIR } from '@/lib/db/firRepo';
import { FirBasisHintsView } from '@/components/caseDiary/FirBasisHintsView';
import { FardCheckButton } from '@/components/fard/FardCheckButton';
import {
  getFormatKeys, type FormatWithMeta, type FormatKey,
} from '@/lib/db/predefinedFormatRepo';
import { getPublishedFormatsByType } from '@/lib/db/sysFormatRepo';
import { generateReport } from '@/lib/templateEngine';
import { filterDynamicKeys, fillWorkspaceDefault, resolveGlobalKeys } from '@/lib/globalKeyEngine';
import { validateRequiredFields, clearFieldError } from '@/lib/templateValidation';
import { isKeyVisible } from '@/lib/formatShowIf';
import { useWorkspace } from '@/context/WorkspaceContext';
import { AppHeader } from '@/components/ui/ds/AppHeader';
import { isoToDmy } from '@/lib/dateDisplay';
import { FormLabel, FormSaveBar } from '@/components/common/FormParts';
import { MODULE_COLORS, ROLES } from '@/lib/designTokens';
import { THEME } from '@/lib/theme';
import { useColorScheme } from 'nativewind';

// ─── Design tokens ───────────────────────────────────────────────────────────
// मुकदमा module colour (M3 चरण 5 ख, owner design A) — was indigo #6366F1.
const INDIGO = MODULE_COLORS.fir.light;

/** Theme colours for this screen's cards (light / dark). */
function useEntryColors() {
  const dark = useColorScheme().colorScheme === 'dark';
  const tc = dark ? THEME.dark : THEME.light;
  const R = dark ? ROLES.dark : ROLES.light;
  const acc = dark ? MODULE_COLORS.fir.dark : MODULE_COLORS.fir.light;
  return { dark, tc, R, acc, tint: `${acc}${dark ? '29' : '14'}`, red: dark ? '#F87171' : '#C81E1E' };
}

// ── Types ─────────────────────────────────────────────────────────────────────

type EntryKind = 'karyvahi' | 'narrative';

interface DiaryEntry {
  uid: string;
  kind: EntryKind;
  isExpanded: boolean;
  isDone: boolean;       // green tick: user marks entry as finalized
  // karyvahi fields
  firKaryvahiId: string;
  karyvahiName: string;
  vivran: string;
  formatUsed: string;
  // narrative fields
  narrativeText: string;
  narrativeTemplate: string;
  /** पंचनामा व पोस्टमार्टम format generated in this session → the parts it printed (undefined = untouched) */
  /** format generated in this session (undefined = untouched) — checklist formats tick the karyvahi card on save */
  ckFormatId?: string;
  /** …and the values typed in it (ticks + instant filling next time) */
  ckValues?: Record<string, string>;
  /** "हिस्सा चुनें": part of the card this entry writes (null = the whole card) */
  ckPart?: string | null;
  /** checklist ticks must be re-synced on save (format generated / part or karyvahi changed in this session) */
  ckDirty?: boolean;
}

function mkEntry(kind: EntryKind = 'karyvahi'): DiaryEntry {
  return {
    uid: Math.random().toString(36).slice(2),
    kind,
    isExpanded: true,
    isDone: false,
    firKaryvahiId: '', karyvahiName: '', vivran: '', formatUsed: '',
    narrativeText: '', narrativeTemplate: '',
  };
}

// ── Inline Format Fill Panel ──────────────────────────────────────────────────

function FormatFillPanel({
  format,
  firId,
  workspace,
  initialDraftValues,
  onGenerated,
  onSaveDraft,
  onClose,
}: {
  format: FormatWithMeta;
  firId: string | undefined;
  workspace: ReturnType<typeof useWorkspace>['workspace'];
  /** Pre-filled values from a previous draft save for this panel. */
  initialDraftValues?: Record<string, string>;
  onGenerated: (report: string, formatTitle: string, formatId: string, values: Record<string, string>) => void;
  /** Called when the user picks "ड्राफ्ट सेव करें" — passes current values up to parent. */
  onSaveDraft: (values: Record<string, string>) => void;
  onClose: () => void;
}) {
  const [dynKeys, setDynKeys]       = useState<FormatKey[]>([]);
  const [values, setValues]         = useState<Record<string, string>>({});
  const [missingWs, setMissingWs]   = useState<string[]>([]);
  const [loadingKeys, setLoadingKeys] = useState(true);
  const [genError, setGenError]     = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [showPanelDiscardDialog, setShowPanelDiscardDialog] = useState(false);

  // Phase 4: isMounted guard for FormatFillPanel key loading
  useEffect(() => {
    let isMounted = true;
    (async () => {
      try {
        const allKeys = await getFormatKeys(format.id);
        const { autoValues: resolved, missingWorkspaceFields: missing } =
          resolveGlobalKeys(format.vivran, workspace);
        const dyn = filterDynamicKeys(allKeys);

        const defaults: Record<string, string> = {};
        for (const k of dyn) {
          if (
            k.default_value &&
            !k.default_value.startsWith('@') &&
            !(k.default_value.startsWith('__FROM_') && k.default_value.endsWith('__'))
          ) {
            defaults[k.key_name] = fillWorkspaceDefault(k.default_value, workspace);
          }
        }
        const contextDefaults = await resolveContextDefaults(dyn, firId);
        // पंचनामा व पोस्टमार्टम again for this FIR → last values, only the parts still left ticked (owner, चरण 5)
        // checklist format (पंचनामा व पोस्टमार्टम / निरीक्षण घटना स्थल) again for this FIR → last values (owner, चरण 5)
        const pmPrefill = checklistForFormat(format.id) && firId ? (await getChecklistPrefill(firId, format.id)) ?? {} : {};

        if (isMounted) {
          setMissingWs(missing);
          setDynKeys(dyn);
          // Draft values (if any) win over defaults — restores officer's prior input
          setValues({ ...defaults, ...contextDefaults, ...resolved, ...pmPrefill, ...(initialDraftValues ?? {}) });
        }
      } catch (e) { logger.warn('[FormatFillPanel] load error:', e); }
      finally { if (isMounted) setLoadingKeys(false); }
    })();
    return () => { isMounted = false; };
  }, [format.id, format.vivran, workspace, firId, initialDraftValues]);

  /** True if the officer has typed anything beyond auto-filled defaults. */
  const isPanelDirty = Object.values(values).some((v) => v.trim() !== '');

  /** Handle the panel × close: if dirty, show 3-option dialog; else close immediately. */
  const handlePanelClose = () => {
    if (isPanelDirty) { setShowPanelDiscardDialog(true); } else { onClose(); }
  };

  const handleGenerate = () => {
    if (missingWs.length > 0) { setGenError(`Workspace incomplete — fill in: ${missingWs.join(', ')}`); return; }
    const { fieldErrors: errs, firstErrorKey, hasErrors } = validateRequiredFields(dynKeys, values);
    if (hasErrors) {
      setFieldErrors(errs);
      setGenError(firstErrorKey
        ? `"${dynKeys.find(k => k.key_name === firstErrorKey)?.label ?? firstErrorKey}" is required`
        : 'Please fill all mandatory fields.');
      return;
    }
    void saveReportRecord({ formatId: format.id, formatTitle: format.title, module: 'Case Diary', markedText: generateReport(format.vivran, values, dynKeys, { keepMarkers: true }), values });
    onGenerated(generateReport(format.vivran, values, dynKeys), format.title, format.id, values);
  };

  return (
    // "📁 मुकदमे से भरें" (owner): this diary's मुकदमा for the group fields' button
    <FirPeopleContext.Provider value={{ firId: firId ?? null }}>
    <View className="bg-card border border-border rounded-2xl mt-2 overflow-hidden" style={{ borderCurve: 'continuous' }}>
      {/* ── Panel-level 3-option discard dialog ────────────────────────── */}
      <AlertDialog open={showPanelDiscardDialog} onOpenChange={setShowPanelDiscardDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>अधूरा डेटा</AlertDialogTitle>
            <AlertDialogDescription>आपने कुछ फ़ील्ड भरे हैं। आप क्या करना चाहेंगे?</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-col gap-2">
            <AlertDialogAction
              onPress={() => { setShowPanelDiscardDialog(false); onClose(); }}
              className="bg-destructive"
            >
              <Text className="text-white font-semibold text-sm">छोड़ें (Discard)</Text>
            </AlertDialogAction>
            <AlertDialogAction
              onPress={() => { onSaveDraft(values); setShowPanelDiscardDialog(false); onClose(); }}
              className="bg-primary"
            >
              <Text className="text-primary-foreground font-semibold text-sm">ड्राफ्ट सेव करें</Text>
            </AlertDialogAction>
            <AlertDialogCancel onPress={() => setShowPanelDiscardDialog(false)}>
              <Text className="font-semibold text-sm">वापस जाएं (Stay)</Text>
            </AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <View className="flex-row items-center justify-between px-4 py-3 border-b border-border">
        <View className="flex-row items-center gap-2">
          <LayoutTemplate size={14} color="#7C3AED" />
          <Text className="text-sm font-bold text-foreground" numberOfLines={1}>{format.title}</Text>
        </View>
        <Pressable onPress={handlePanelClose} className="p-1 active:opacity-60">
          <X size={15} color="#6B7280" />
        </Pressable>
      </View>
      {loadingKeys ? (
        <View className="py-8 items-center"><ActivityIndicator size="small" color="#7C3AED" /></View>
      ) : (
        // टाइप करते समय वाक्य (owner): fields show their report sentence while typed in
        <LiveTemplateProvider template={format.vivran ?? ''} title={format.title}>
        <View className="px-4 py-4 gap-4">
          {dynKeys.length === 0 ? (
            <Text className="text-xs text-muted-foreground text-center py-2">No variable fields — tap Generate to use as-is.</Text>
          ) : (
            dynKeys.filter((key) => isKeyVisible(key, values)).map((key) => key.field_type === 'person_group' ? (
              // person cards (owner: every person's details as a card, with "📁 मुकदमे से भरें")
              <View key={key.id} className="gap-1">
                <PersonGroupInput
                  hint={keyHint(key.dropdown_options)}
                  role={roleConfigOf(key.key_name, key.dropdown_options)?.role}
                  formatOptions={key.dropdown_options}
                  keyName={key.key_name}
                  label={key.label || key.key_name}
                  value={values[key.key_name] ?? initPersonGroup()}
                  single={/"single"\s*:\s*true/.test(key.dropdown_options ?? '')}
                  addressOptional={/"addressOptional"\s*:\s*true/.test(key.dropdown_options ?? '')}
                  onChange={(kn, v) => {
                    setValues((p) => ({ ...p, [kn]: v }));
                    setFieldErrors((prev) => clearFieldError(prev, kn));
                    setGenError('');
                  }}
                  error={fieldErrors[key.key_name]}
                />
              </View>
            ) : (
              <FormatKeyInput
                key={key.id}
                keyDef={key}
                value={values[key.key_name] ?? ''}
                onChange={(kn, v) => {
                  setValues((p) => ({ ...p, [kn]: v }));
                  setFieldErrors((prev) => clearFieldError(prev, kn));
                  setGenError('');
                }}
                error={fieldErrors[key.key_name]}
                allValues={values}
                allKeys={dynKeys}
              />
            ))
          )}
          {genError ? (
            <View className="flex-row items-center gap-2 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
              <AlertCircle size={13} color="#DC2626" />
              <Text className="text-xs text-destructive flex-1">{genError}</Text>
            </View>
          ) : null}
          <Pressable
            onPress={handleGenerate}
            className="flex-row items-center justify-center gap-2 rounded-xl py-3 active:opacity-80"
            style={{ backgroundColor: '#7C3AED' }}
          >
            <Zap size={14} color="#fff" />
            <Text className="text-white text-sm font-bold">Generate &amp; Fill</Text>
          </Pressable>
        </View>
        </LiveTemplateProvider>
      )}
    </View>
    </FirPeopleContext.Provider>
  );
}

// ── Format picker list ────────────────────────────────────────────────────────

function FormatPickerList({ formats, label, onSelect, onClose }: {
  formats: FormatWithMeta[];
  label: string;
  onSelect: (fmt: FormatWithMeta) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  if (formats.length === 0) {
    return (
      <View className="bg-card border border-border rounded-2xl mt-2 px-4 py-6 items-center gap-2" style={{ borderCurve: 'continuous' }}>
        <Text className="text-sm text-muted-foreground text-center">
          {t('fir.addCaseDiaryEntry.noFormat', { label })}{'\n'}{t('fir.addCaseDiaryEntry.noFormatSelected')}
        </Text>
        <Pressable onPress={onClose} className="mt-1">
          <Text className="text-xs text-muted-foreground underline">{t('fir.addCaseDiaryEntry.cancel') ?? 'Close'}</Text>
        </Pressable>
      </View>
    );
  }
  return (
    <View className="bg-card border border-border rounded-2xl mt-2 overflow-hidden" style={{ borderCurve: 'continuous' }}>
      <View className="flex-row items-center justify-between px-4 py-3 border-b border-border">
        <Text className="text-sm font-bold text-foreground">{t('fir.addCaseDiaryEntry.formatPickerTitle')} — {label}</Text>
        <Pressable onPress={onClose} className="p-1 active:opacity-60"><X size={15} color="#6B7280" /></Pressable>
      </View>
      {formats.map((fmt, idx) => (
        <Pressable
          key={fmt.id}
          onPress={() => onSelect(fmt)}
          className="px-4 py-3 active:bg-secondary"
          style={{ borderBottomWidth: idx < formats.length - 1 ? 1 : 0, borderColor: '#E5E7EB' }}
        >
          <Text className="text-sm font-semibold text-foreground">{fmt.title}</Text>
          {fmt.tags.length > 0 && (
            <Text className="text-xs text-muted-foreground mt-0.5">{fmt.tags.join(' · ')}</Text>
          )}
        </Pressable>
      ))}
    </View>
  );
}

// ── Entry type toggle ─────────────────────────────────────────────────────────

function EntryTypeToggle({ kind, onChange }: { kind: EntryKind; onChange: (k: EntryKind) => void }) {
  const { t } = useTranslation();
  const c = useEntryColors();
  // Segment bar (owner, design A): grey bar, the chosen part a raised card-coloured segment with mukadma-colour text.
  return (
    <View
      className="flex-row"
      style={{ backgroundColor: c.dark ? c.tc.background : c.tc.secondary, borderWidth: 1, borderColor: c.R.outlineVariant, borderRadius: 10, padding: 3 }}
    >
      {(['karyvahi', 'narrative'] as EntryKind[]).map((k) => {
        const on = kind === k;
        const col = on ? c.acc : c.tc.mutedForeground;
        return (
          <Pressable
            key={k}
            onPress={() => onChange(k)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            className="flex-1 flex-row items-center justify-center gap-1.5"
            style={{ height: 38, borderRadius: 8, ...(on ? { backgroundColor: c.tc.card, elevation: 1 } : {}) }}
          >
            {k === 'karyvahi' ? <CheckSquare size={14} color={col} /> : <FileText size={14} color={col} />}
            <Text style={{ fontSize: 13.5, fontWeight: on ? '700' : '600', color: col }}>
              {k === 'karyvahi' ? t('fir.addCaseDiaryEntry.tabKaryvahi') : t('fir.addCaseDiaryEntry.tabNarrative')}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// ── Phase 2: Extracted & memoized diary entry card ────────────────────────────

interface DiaryEntryCardProps {
  entry: DiaryEntry;
  idx: number;
  totalEntries: number;
  firKaryvahi: ReturnType<typeof import('@/lib/db/firKaryvahiRepo').getKaryvahiByFIR> extends Promise<infer R> ? R : never[];
  caseDiaryFormats: FormatWithMeta[];
  narrativeFormats: FormatWithMeta[];
  showKaryvahiDropdown: string | null;
  showFormatList: string | null;
  activeFillPanel: { uid: string; fmt: FormatWithMeta; openedAt: number } | null;
  firId: string | undefined;
  fir?: Partial<FIR> | null;
  diaryDate?: string | null;
  workspace: ReturnType<typeof useWorkspace>['workspace'];
  /** Draft values keyed by "entryUid::formatId" — persisted across panel open/close. */
  draftFormats: Record<string, Record<string, string>>;
  updateEntry: (uid: string, patch: Partial<DiaryEntry>) => void;
  removeEntry: (uid: string) => void;
  setShowKaryvahiDropdown: (uid: string | null) => void;
  setShowFormatList: (uid: string | null) => void;
  setActiveFillPanel: (val: { uid: string; fmt: FormatWithMeta; openedAt: number } | null) => void;
  savePanelDraft: (entryUid: string, formatId: string, values: Record<string, string>) => void;
}

const DiaryEntryCard = memo(function DiaryEntryCard({
  entry,
  idx,
  totalEntries,
  firKaryvahi,
  caseDiaryFormats,
  narrativeFormats,
  showKaryvahiDropdown,
  showFormatList,
  activeFillPanel,
  firId,
  fir,
  diaryDate,
  workspace,
  draftFormats,
  updateEntry,
  removeEntry,
  setShowKaryvahiDropdown,
  setShowFormatList,
  setActiveFillPanel,
  savePanelDraft,
}: DiaryEntryCardProps) {
  const { t } = useTranslation();
  const formatPool  = entry.kind === 'narrative' ? narrativeFormats : caseDiaryFormats;
  const lockedLabel = entry.kind === 'narrative'
    && (entry.narrativeTemplate === SARANSH_LABEL || entry.narrativeTemplate === OPENING_LABEL);
  const formatLabel = entry.kind === 'narrative' ? 'Narrative' : 'Case Diary';

  const c = useEntryColors();

  // ── Collapsed card (owner, design A): 4 dp left edge (green = done, else mukadma purple), number circle, small
  //    "कार्यवाही / नैरेटिव" kicker, name, 2-line preview; ✓ / ✕ on the right. Tap = open.
  if (!entry.isExpanded) {
    const entryTitle = entry.kind === 'karyvahi'
      ? (entry.karyvahiName || 'अनाम कार्यवाही')
      : (entry.narrativeTemplate || 'Narrative Entry');
    const entryPreview = entry.kind === 'karyvahi'
      ? stripHtmlTags(entry.vivran || '...')
      : stripHtmlTags(entry.narrativeText || '...');
    return (
      <View
        className="bg-card flex-row items-stretch overflow-hidden"
        style={{
          borderCurve: 'continuous', borderRadius: 16, borderWidth: 1, borderColor: c.R.outlineVariant,
          borderLeftWidth: 4, borderLeftColor: entry.isDone ? c.tc.primary : c.acc,
        }}
      >
        <Pressable
          onPress={() => updateEntry(entry.uid, { isExpanded: true })}
          accessibilityRole="button"
          accessibilityLabel={entryTitle}
          className="flex-1 flex-row items-start gap-3"
          style={{ paddingVertical: 12, paddingLeft: 12, paddingRight: 4 }}
        >
          <View className="items-center justify-center" style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: c.tint, marginTop: 2 }}>
            <Text style={{ fontSize: 12, fontWeight: '700', color: c.acc }}>{idx + 1}</Text>
          </View>
          <View className="flex-1" style={{ minWidth: 0 }}>
            <Text style={{ fontSize: 12, fontWeight: '600', color: c.acc }}>
              {entry.kind === 'karyvahi' ? t('fir.addCaseDiaryEntry.tabKaryvahi') : t('fir.addCaseDiaryEntry.tabNarrative')}
            </Text>
            <Text className="text-foreground" numberOfLines={1} style={{ fontSize: 14, fontWeight: '600' }}>{entryTitle}</Text>
            <Text className="text-muted-foreground" numberOfLines={2} style={{ fontSize: 13 }}>{entryPreview}</Text>
          </View>
        </Pressable>

        {/* Right: done tick + delete */}
        <View className="items-center justify-center" style={{ paddingHorizontal: 4, gap: 2 }}>
          <Pressable
            onPress={() => updateEntry(entry.uid, { isDone: !entry.isDone })}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: !!entry.isDone }}
            accessibilityLabel="पूरी"
            className="items-center justify-center"
            style={{ width: 40, height: 40, borderRadius: 10, ...(entry.isDone ? { backgroundColor: c.R.primaryContainer } : {}) }}
          >
            <CheckCircle2 size={18} color={entry.isDone ? c.tc.primary : c.tc.mutedForeground} />
          </Pressable>
          {totalEntries > 1 && (
            <Pressable
              onPress={() => removeEntry(entry.uid)}
              accessibilityRole="button"
              accessibilityLabel="हटाएँ"
              className="items-center justify-center"
              style={{ width: 40, height: 40 }}
            >
              <X size={16} color={c.red} />
            </Pressable>
          )}
        </View>
      </View>
    );
  }

  // ── Expanded full form ────────────────────────────────────────────────
  return (
    <View
      key={entry.uid}
      className="bg-card gap-3"
      style={{ borderCurve: 'continuous', borderRadius: 16, borderWidth: 1, borderColor: c.R.outlineVariant, padding: 14 }}
    >
      {/* Header */}
      <View className="flex-row items-center gap-3">
        <View className="items-center justify-center" style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: c.tint }}>
          <Text style={{ fontSize: 12, fontWeight: '700', color: c.acc }}>{idx + 1}</Text>
        </View>
        <Text className="flex-1 text-foreground" style={{ fontSize: 16, fontWeight: '700' }}>
          {t('fir.addCaseDiaryEntry.entryNo', { n: idx + 1 })}
        </Text>
        {totalEntries > 1 && (
          <Pressable
            onPress={() => removeEntry(entry.uid)}
            accessibilityRole="button"
            accessibilityLabel="हटाएँ"
            className="items-center justify-center"
            style={{ width: 40, height: 40 }}
          >
            <X size={18} color={c.red} />
          </Pressable>
        )}
      </View>

      {/* Entry type toggle */}
      <EntryTypeToggle
        kind={entry.kind}
        onChange={(k) => updateEntry(entry.uid, { kind: k })}
      />

      {/* Karyvahi picker */}
      {entry.kind === 'karyvahi' && (
        <View className="gap-1.5">
          <FormLabel label={t('fir.addCaseDiaryEntry.tabKaryvahi')} />
          <Pressable
            onPress={() => setShowKaryvahiDropdown(
              showKaryvahiDropdown === entry.uid ? null : entry.uid
            )}
            className="flex-row items-center justify-between bg-card px-4"
            style={{ minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: c.R.outlineVariant }}
          >
            <Text
              className={`text-sm flex-1 ${entry.karyvahiName ? 'text-foreground font-medium' : 'text-muted-foreground'}`}
              numberOfLines={1}
            >
              {entry.karyvahiName || t('fir.addCaseDiaryEntry.karyvahiPlaceholder')}
            </Text>
            <ChevronDown size={16} color="#6B7280" />
          </Pressable>

          {showKaryvahiDropdown === entry.uid && (
            <View className="bg-card border border-border rounded-2xl mt-1 overflow-hidden max-h-56" style={{ borderCurve: 'continuous' }}>
              <ScrollView nestedScrollEnabled showsVerticalScrollIndicator={false}>
                {firKaryvahi.length === 0 ? (
                  <View className="px-4 py-4 items-center">
                    <Text className="text-sm text-muted-foreground">{t('fir.addCaseDiaryEntry.noKaryvahi')}</Text>
                  </View>
                ) : (
                  firKaryvahi.map((k) => (
                    <Pressable
                      key={k.id}
                      onPress={() => {
                        updateEntry(entry.uid, { firKaryvahiId: k.id, karyvahiName: k.name, ckPart: null, ckDirty: true });
                        setShowKaryvahiDropdown(null);
                      }}
                      className="px-4 py-3 border-b border-border active:bg-secondary"
                    >
                      <View className="flex-row items-center justify-between">
                        <Text
                          className="text-sm flex-1 text-foreground"
                          style={{
                            ...(entry.firKaryvahiId === k.id ? { color: INDIGO } : {}),
                            fontWeight: entry.firKaryvahiId === k.id ? '700' : '400',
                          }}
                        >
                          {k.name}
                        </Text>
                        {(() => {
                          // पंचनामा व पोस्टमार्टम not yet 6/6 → "⏳ 2/6 · 4 बाकी"
                          const pm = pmPendingInfo(k);
                          return pm ? (
                            <View className="bg-amber-50 rounded-full ml-2 px-2.5 py-1 dark:bg-amber-500/15">
                              <Text className="text-xs" numberOfLines={1} style={{ color: '#B45309' }}>
                                ⏳ {pm.done}/{pm.total} · {pm.total - pm.done} बाकी
                              </Text>
                            </View>
                          ) : null;
                        })()}
                        {(k.execution_count ?? 0) > 0 && !pmPendingInfo(k) && (
                          <View className="bg-green-50 rounded-full ml-2 px-2.5 py-1 dark:bg-green-500/15">
                            <Text textBreakStrategy="simple" className="text-xs" style={{ color: '#15803D' }}>×{k.execution_count}</Text>
                          </View>
                        )}
                      </View>
                    </Pressable>
                  ))
                )}
                <Pressable onPress={() => setShowKaryvahiDropdown(null)} className="px-4 py-3 active:bg-secondary">
                  <Text className="text-xs text-muted-foreground">{t('fir.addCaseDiaryEntry.cancel') ?? 'Cancel'}</Text>
                </Pressable>
              </ScrollView>
            </View>
          )}

          {/* "हिस्सा चुनें" (owner): a card with a checklist → which part this entry writes; the part name is printed in the पर्चा
              and the part is ticked (with the पर्चा number) on save */}
          {(() => {
            const card = firKaryvahi.find((k) => k.id === entry.firKaryvahiId);
            const def = card ? checklistOf(card) : null;
            if (!card || !def) return null;
            const map = parseSubSteps(card.sub_steps_json, def);
            return (
              <View className="gap-1.5 mt-1">
                <Text className="text-xs text-muted-foreground">कौन सा हिस्सा लिख रहे हैं? (पर्चे में यही नाम छपेगा)</Text>
                <View className="flex-row flex-wrap gap-1.5">
                  {def.steps.map((st) => {
                    const sel = entry.ckPart === st.id;
                    const done = !!map[st.id]?.done;
                    return (
                      <Pressable
                        key={st.id}
                        onPress={() => updateEntry(entry.uid, sel
                          ? { ckPart: null, ckDirty: true, karyvahiName: card.name }
                          : { ckPart: st.id, ckDirty: true, karyvahiName: partEntryName(st) })}
                        className="rounded-full px-3 py-1.5 border border-border bg-secondary"
                        style={sel ? { backgroundColor: c.tint, borderColor: c.acc } : {}}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: sel }}
                      >
                        <Text className="text-xs text-foreground" style={sel ? { color: c.acc, fontWeight: '700' } : {}}>
                          {done ? '✓ ' : ''}{st.label}{st.optional ? ' (वैकल्पिक)' : ''}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            );
          })()}
        </View>
      )}

      {/* Format picker — locked on the diary's own सारांश / प्रारम्भिक पंक्ति entries: their name is how the पर्चा knows
          them; removing or replacing it would print the line twice (owner). */}
      <View className="gap-2">
        <Pressable
          disabled={lockedLabel}
          onPress={() => { setActiveFillPanel(null); setShowFormatList(showFormatList === entry.uid ? null : entry.uid); }}
          className="flex-row items-center gap-2 px-4"
          style={{ minHeight: 44, borderRadius: 12, borderWidth: 1, borderStyle: 'dashed', borderColor: c.acc }}
        >
          <LayoutTemplate size={14} color={c.acc} />
          <Text className="text-sm font-semibold flex-1" style={{ color: c.acc }}>
            {entry.formatUsed || entry.narrativeTemplate
              ? `${t('fir.addCaseDiaryEntry.formatLabel')}: ${entry.formatUsed || entry.narrativeTemplate}`
              : t('fir.addCaseDiaryEntry.useFormat')}
          </Text>
          {(entry.formatUsed || entry.narrativeTemplate) && !lockedLabel ? (
            <Pressable
              onPress={() => updateEntry(entry.uid, { formatUsed: '', narrativeTemplate: '' })}
              className="p-0.5 active:opacity-60"
            >
              <X size={13} color="#9CA3AF" />
            </Pressable>
          ) : null}
        </Pressable>

        {showFormatList === entry.uid && (
          <FormatPickerList
            formats={formatPool}
            label={formatLabel}
            onSelect={(fmt) => { setShowFormatList(null); setActiveFillPanel({ uid: entry.uid, fmt, openedAt: Date.now() }); }}
            onClose={() => setShowFormatList(null)}
          />
        )}

        {activeFillPanel?.uid === entry.uid && (
          <FormatFillPanel
            key={`${activeFillPanel.fmt.id}::${entry.uid}::${activeFillPanel.openedAt}`}
            format={activeFillPanel.fmt}
            firId={firId}
            workspace={workspace}
            initialDraftValues={draftFormats[`${entry.uid}::${activeFillPanel.fmt.id}`]}
            onGenerated={(report, title, formatId, vals) => {
              // पंचनामा व पोस्टमार्टम: remember which parts this entry printed (ticked on save); another format → none
              const pm = { ckFormatId: formatId, ckValues: vals, ckDirty: true };
              updateEntry(entry.uid, entry.kind === 'karyvahi'
                ? { vivran: report, formatUsed: title, ...pm }
                : { narrativeText: report, narrativeTemplate: title }
              );
              setActiveFillPanel(null);
            }}
            onSaveDraft={(vals) => savePanelDraft(entry.uid, activeFillPanel.fmt.id, vals)}
            onClose={() => setActiveFillPanel(null)}
          />
        )}
      </View>

      {/* Content editor */}
      <View className="gap-1.5">
        <FormLabel label={entry.kind === 'karyvahi' ? t('fir.addCaseDiaryEntry.fieldVivran') : t('fir.addCaseDiaryEntry.fieldNarrative')} />
        <DocumentEditor
          value={entry.kind === 'karyvahi' ? entry.vivran : entry.narrativeText}
          onChangeText={(v) => updateEntry(
            entry.uid,
            entry.kind === 'karyvahi' ? { vivran: v } : { narrativeText: v }
          )}
          title={entry.kind === 'karyvahi' ? t('fir.addCaseDiaryEntry.vivranEditorTitle') : t('fir.addCaseDiaryEntry.narrativeEditorTitle')}
          placeholder={entry.kind === 'karyvahi'
            ? t('fir.addCaseDiaryEntry.vivranPlaceholder')
            : t('fir.addCaseDiaryEntry.narrativePlaceholder')
          }
          minHeight={96}
          accessibilityLabel={entry.kind === 'karyvahi' ? t('fir.addCaseDiaryEntry.vivranAccessibility') : t('fir.addCaseDiaryEntry.narrativeAccessibility')}
          noIndent
        />
        {/* FIR Basis Non-blocking Hints */}
        <FirBasisHintsView
          fir={fir}
          diaryDate={diaryDate}
          text={entry.kind === 'karyvahi' ? entry.vivran : entry.narrativeText}
          karyvahiKey={entry.kind === 'karyvahi' ? entry.karyvahiName : undefined}
          hasDiaries={true}
        />
        <FardCheckButton
          text={entry.kind === 'karyvahi' ? entry.vivran : entry.narrativeText}
          title={entry.kind === 'karyvahi' ? entry.karyvahiName : undefined}
          fir={fir}
          matchKeywords={true}
          className="mt-1"
        />
      </View>

      {/* Save / Minimize button */}
      <Pressable
        onPress={() => updateEntry(entry.uid, { isExpanded: false })}
        accessibilityRole="button"
        className="items-center justify-center"
        style={{ minHeight: 44 }}
      >
        <Text className="text-muted-foreground" style={{ fontSize: 13.5, fontWeight: '600' }}>▴ {t('fir.addCaseDiaryEntry.collapse')}</Text>
      </Pressable>
    </View>
  );
});

// ── Main screen ───────────────────────────────────────────────────────────────

export default function AddCaseDiaryKaryvahiScreen() {
  const { firId, diaryId, karyvahiId } = useLocalSearchParams<{ firId: string; diaryId: string; karyvahiId?: string }>();
  const { workspace } = useWorkspace();
  const EC = useEntryColors();
  const { t } = useTranslation();

  const [diary, setDiary]                 = useState<CaseDiary | null>(null);
  const [fir, setFir]                     = useState<FIR | null>(null);
  const [diaryNo, setDiaryNo]             = useState<number | null>(null);
  const [firKaryvahi, setFirKaryvahi]     = useState<FIRKaryvahi[]>([]);
  const [caseDiaryFormats, setCaseDiaryFormats] = useState<FormatWithMeta[]>([]);
  const [narrativeFormats, setNarrativeFormats] = useState<FormatWithMeta[]>([]);
  const [entries, setEntries]             = useState<DiaryEntry[]>([mkEntry('karyvahi')]);

  const [showKaryvahiDropdown, setShowKaryvahiDropdown] = useState<string | null>(null);
  const [showFormatList, setShowFormatList]             = useState<string | null>(null);
  const [activeFillPanel, setActiveFillPanel]           = useState<{ uid: string; fmt: FormatWithMeta; openedAt: number } | null>(null);

  // Draft values keyed by "entryUid::formatId" — survive panel open/close cycles
  const [draftFormats, setDraftFormats] = useState<Record<string, Record<string, string>>>({});

  const savePanelDraft = useCallback((entryUid: string, formatId: string, vals: Record<string, string>) => {
    setDraftFormats((prev) => ({ ...prev, [`${entryUid}::${formatId}`]: vals }));
  }, []);

  const [saving, setSaving] = useState(false);
  const [error, setError]   = useState('');

  // ── Unsaved-changes protection ───────────────────────────────────────────
  const isDirty = useRef(false);
  const [showDiscardDialog, setShowDiscardDialog] = useState(false);

  const handleBackPress = useCallback(() => {
    if (isDirty.current) { setShowDiscardDialog(true); } else { router.back(); }
  }, []);
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (isDirty.current) { setShowDiscardDialog(true); return true; }
        return false;
      });
      return () => sub.remove();
    }, [])
  );

  // Phase 4: isMounted guard prevents state updates on unmounted component
  useEffect(() => {
    if (!firId || !diaryId) return;
    let isMounted = true;
    (async () => {
      const [f, d, k, cdFmts, narFmts, existingEntries, allDiaries] = await Promise.all([
        getFIRById(firId),
        getCaseDiaryById(diaryId),
        getKaryvahiByFIR(firId),
        getPublishedFormatsByType('Case Diary'),
        getPublishedFormatsByType('Narrative'),
        getEntriesByDiary(diaryId),
        getCaseDiariesByFIR(firId),
      ]);
      if (isMounted) {
        setDiary(d);
        if (f) setFir(f);
        {
          const pos = [...allDiaries].sort((a, b) => a.created_at - b.created_at).findIndex((x) => x.id === diaryId);
          setDiaryNo(pos >= 0 ? pos + 1 : null);
        }
        setFirKaryvahi(k);
        setCaseDiaryFormats(cdFmts);
        setNarrativeFormats(narFmts);

        if (existingEntries.length === 0) {
          // A new diary starts with two narrative entries (owner): the FIR's मुकदमा सारांश box as typed (only when
          // filled) and the opening line for this पर्चा number. The पर्चा prints them from here (not twice).
          const ordered = [...allDiaries].sort((a, b) => a.created_at - b.created_at);
          const idx = ordered.findIndex((x) => x.id === diaryId);
          const no = idx >= 0 ? idx + 1 : 1;
          const prev = idx > 0 ? { no: idx, date: ordered[idx - 1].preparation_date } : null;
          const saranshText = (f?.mukadma_saransh ?? '').trim();
          const starters: DiaryEntry[] = [
            ...(saranshText ? [{ ...mkEntry('narrative'), narrativeTemplate: SARANSH_LABEL, narrativeText: saranshText, isExpanded: false }] : []),
            { ...mkEntry('narrative'), narrativeTemplate: OPENING_LABEL, narrativeText: openingLine(no, prev), isExpanded: false },
          ];

          // If a specific karyvahi was pre-selected (from Diary tab queue), inject it
          // as the focused entry instead of the generic blank karyvahi slot.
          if (karyvahiId) {
            const matched = k.find((x) => x.id === karyvahiId);
            const preFilledKaryvahi: DiaryEntry = matched
              ? { ...mkEntry('karyvahi'), firKaryvahiId: matched.id, karyvahiName: matched.name, isExpanded: true }
              : { ...mkEntry('karyvahi'), isExpanded: true };
            setEntries([...starters, preFilledKaryvahi]);
          } else {
            setEntries([...starters, { ...mkEntry('karyvahi'), isExpanded: true }]);
          }
        } else {
          // Load existing entries for editing — map DB rows into local DiaryEntry state
          const mappedEntries: DiaryEntry[] = existingEntries.map((e) => ({
            uid: e.id, // DB id used as uid so handleSave can distinguish UPDATE vs INSERT
            kind: (e.entry_type as EntryKind) || 'karyvahi',
            isExpanded: false, // start collapsed for a clean overview
            isDone: true,
            firKaryvahiId: e.fir_karyvahi_id || '',
            karyvahiName: e.karyvahi_name || '',
            // "हिस्सा चुनें": the part this saved entry wrote (its name) — kept if the format is generated again
            ckPart: (() => {
              const card = k.find((x) => x.id === e.fir_karyvahi_id);
              const d = card ? checklistOf(card) : null;
              return d ? partByEntryName(d, e.karyvahi_name)?.id ?? null : null;
            })(),
            vivran: e.vivran || '',
            formatUsed: e.format_used || '',
            narrativeText: e.narrative_text || '',
            narrativeTemplate: e.narrative_template || '',
          }));

          // If a specific karyvahi was pre-selected and isn't already in the diary,
          // append a pre-filled entry and focus it (collapse everything else).
          if (karyvahiId) {
            const alreadyPresent = mappedEntries.some((e) => e.firKaryvahiId === karyvahiId);
            if (alreadyPresent) {
              // Just expand the existing entry so the officer sees it
              setEntries(mappedEntries.map((e) =>
                e.firKaryvahiId === karyvahiId ? { ...e, isExpanded: true } : e
              ));
            } else {
              const matched = k.find((x) => x.id === karyvahiId);
              const preFilledKaryvahi: DiaryEntry = matched
                ? { ...mkEntry('karyvahi'), firKaryvahiId: matched.id, karyvahiName: matched.name, isExpanded: true }
                : { ...mkEntry('karyvahi'), isExpanded: true };
              setEntries([
                ...mappedEntries.map((e) => ({ ...e, isExpanded: false })),
                preFilledKaryvahi,
              ]);
            }
          } else {
            setEntries(mappedEntries);
          }
        }
      }
    })();
    return () => { isMounted = false; };
  }, [firId, diaryId]);

  const updateEntry = (uid: string, patch: Partial<DiaryEntry>) => {
    isDirty.current = true;
    setEntries((prev) => prev.map((e) => e.uid === uid ? { ...e, ...patch } : e));
  };

  const removeEntry = (uid: string) => {
    setEntries((prev) => prev.filter((e) => e.uid !== uid));
    if (showKaryvahiDropdown === uid) setShowKaryvahiDropdown(null);
    if (showFormatList === uid) setShowFormatList(null);
    if (activeFillPanel?.uid === uid) setActiveFillPanel(null);
  };
  // ✕ on an entry (owner): an empty entry goes at once, a filled one only after "हाँ, हटाएँ".
  const [confirmRemoveUid, setConfirmRemoveUid] = useState<string | null>(null);
  const askRemoveEntry = (uid: string) => {
    const e = entries.find((x) => x.uid === uid);
    const filled = !!e && (e.kind === 'karyvahi'
      ? !!(e.karyvahiName.trim() || stripHtmlTags(e.vivran).trim())
      : !!stripHtmlTags(e.narrativeText).trim());
    if (filled) setConfirmRemoveUid(uid); else removeEntry(uid);
  };
  const confirmIdx = confirmRemoveUid ? entries.findIndex((x) => x.uid === confirmRemoveUid) : -1;
  const confirmEntry = confirmIdx >= 0 ? entries[confirmIdx] : null;
  const confirmName = confirmEntry
    ? (confirmEntry.kind === 'karyvahi' ? (confirmEntry.karyvahiName.trim() || 'कार्यवाही') : (confirmEntry.narrativeTemplate.trim() || 'नैरेटिव'))
    : '';

  /** पंचनामा व पोस्टमार्टम checklist: the parts this entry's format printed get ticked with the पर्चा number (owner, चरण 3). */
  const tickPmParts = async (e: DiaryEntry, entryId: string) => {
    if (!e.ckDirty || !firId || !diaryId) return;
    try {
      const parcha = await getParchaNumber(firId, diaryId);
      await syncEntryChecklist(firId, e.firKaryvahiId || undefined, entryId, e.ckFormatId ?? null, e.ckValues, parcha, e.ckPart ?? null);
    } catch (err) {
      logger.warn('[AddCaseDiaryKaryvahi] PM checklist tick failed:', err);
    }
  };

  const handleSave = async () => {
    // Validate entries — never silently discard filled-but-incomplete ones
    const valid: DiaryEntry[] = [];
    for (const e of entries) {
      if (e.kind === 'karyvahi') {
        const hasName   = e.karyvahiName.trim().length > 0;
        const hasVivran = e.vivran.trim().length > 0;
        // Vivran filled but no karyvahi selected → block save with clear error
        if (hasVivran && !hasName) {
          setError(t('fir.addCaseDiaryEntry.errorSelectKaryvahi'));
          return;
        }
        if (hasName || hasVivran) valid.push(e);
      } else {
        if (e.narrativeText.trim().length > 0) valid.push(e);
      }
    }
    if (!valid.length) { setError(t('fir.addCaseDiaryEntry.errorNoEntries')); return; }
    setError('');
    setSaving(true);

    // Collect the DB-originating ids so we know which entries to UPDATE vs INSERT
    const existingDbIds = new Set(
      entries
        .filter((e) => e.uid.length === 36 && e.uid.includes('-')) // UUID format = came from DB
        .map((e) => e.uid)
    );

    try {
      const baseSeq = await getNextSequenceOrder(diaryId!);

      // DELETE entries that were in the original DB set but the user removed
      const validUids = new Set(valid.map((e) => e.uid));
      for (const dbId of existingDbIds) {
        if (!validUids.has(dbId)) {
          await deleteEntryInDB(dbId);
        }
      }

      let insertSeq = baseSeq;
      for (const e of valid) {
        const isExisting = existingDbIds.has(e.uid);

        if (isExisting) {
          // UPDATE path — just patch the text/format fields
          if (e.kind === 'karyvahi') {
            await updateEntryInDB(e.uid, {
              karyvahi_name: e.karyvahiName.trim(),
              vivran: e.vivran.trim() || undefined,
              format_used: e.formatUsed || undefined,
            });
            await tickPmParts(e, e.uid);
          } else {
            await updateEntryInDB(e.uid, {
              narrative_text: e.narrativeText.trim(),
              narrative_template: e.narrativeTemplate || undefined,
            });
          }
        } else {
          // INSERT path — new entry added during this edit session
          const seqOrder = insertSeq++;
          if (e.kind === 'karyvahi') {
            let executionId: string | undefined;
            if (e.firKaryvahiId) {
              const exec = await addExecution({
                fir_karyvahi_id: e.firKaryvahiId,
                case_diary_id: diaryId!,
                case_id: firId!,
                template_used: e.formatUsed || undefined,
                generated_text: e.vivran.trim() || undefined,
              });
              executionId = exec.id;
            }
            const saved = await addEntry({
              case_diary_id: diaryId!,
              entry_type: 'karyvahi',
              sequence_order: seqOrder,
              linked_execution_id: executionId,
              fir_karyvahi_id: e.firKaryvahiId || undefined,
              karyvahi_name: e.karyvahiName.trim(),
              vivran: e.vivran.trim() || undefined,
              format_used: e.formatUsed || undefined,
            });
            await tickPmParts(e, saved.id);
          } else {
            await addEntry({
              case_diary_id: diaryId!,
              entry_type: 'narrative',
              sequence_order: seqOrder,
              narrative_text: e.narrativeText.trim(),
              narrative_template: e.narrativeTemplate || undefined,
            });
          }
        }
      }
      router.back();
    } catch (err) {
      logger.error('[AddCaseDiaryKaryvahi] save error:', err);
      setError(t('fir.addCaseDiaryEntry.errorSaveFailed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={process.env.EXPO_OS === 'ios' ? 'padding' : process.env.EXPO_OS === 'web' ? undefined : 'height'}
      className="flex-1 bg-background"
    >
      {/* ── Discard-changes confirmation (3-option) ───────────────────── */}
      <AlertDialog open={showDiscardDialog} onOpenChange={setShowDiscardDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('fir.addCaseDiaryEntry.discardTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('fir.addCaseDiaryEntry.discardDesc')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-col gap-2">
            {/* Leave — discard all unsaved data */}
            <AlertDialogAction
              onPress={() => { setShowDiscardDialog(false); router.back(); }}
              className="bg-destructive"
            >
              <Text className="text-white font-semibold text-sm">छोड़ें (Discard)</Text>
            </AlertDialogAction>
            {/* Save as Draft — persist entries then go back */}
            <AlertDialogAction
              onPress={async () => {
                setShowDiscardDialog(false);
                await handleSave();
              }}
              className="bg-primary"
            >
              <Text className="text-primary-foreground font-semibold text-sm">ड्राफ्ट सेव करें</Text>
            </AlertDialogAction>
            {/* Stay — dismiss dialog, keep editing */}
            <AlertDialogCancel onPress={() => setShowDiscardDialog(false)}>
              <Text className="font-semibold text-sm">रुकें (Stay)</Text>
            </AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ── ✕ on a filled entry: confirm first (owner) ──────────────────── */}
      <AlertDialog open={confirmRemoveUid != null} onOpenChange={(o) => { if (!o) setConfirmRemoveUid(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>प्रविष्टि हटाएँ?</AlertDialogTitle>
            <AlertDialogDescription>
              {`प्रविष्टि #${confirmIdx + 1} — "${confirmName}" हटा दी जाएगी।\nसेव करने के बाद यह वापस नहीं आएगी।`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-row gap-2">
            <AlertDialogCancel className="flex-1" onPress={() => setConfirmRemoveUid(null)}>
              <Text className="font-semibold text-sm">रद्द करें</Text>
            </AlertDialogCancel>
            <AlertDialogAction
              className="flex-1 bg-destructive"
              onPress={() => { if (confirmRemoveUid) removeEntry(confirmRemoveUid); setConfirmRemoveUid(null); }}
            >
              <Text className="text-white font-semibold text-sm">हाँ, हटाएँ</Text>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AppHeader
        title={t('fir.addCaseDiaryEntry.title')}
        subtitle={[
          diaryNo ? t('fir.viewCaseDiary.titleNo', { no: String(diaryNo).padStart(2, '0') }) : t('fir.addCaseDiaryEntry.subtitle'),
          fir?.fir_number ? t('fir.viewCaseDiary.firSubtitle', { no: fir.fir_number }) : '',
        ].filter(Boolean).join(' · ')}
        onBack={handleBackPress}
      />

      <ScrollView
        contentContainerClassName="px-4 pt-3 pb-6 gap-3"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {error ? (
          <View className="bg-red-50 border border-red-200 rounded-xl px-4 py-3">
            <Text className="text-sm text-destructive">{error}</Text>
          </View>
        ) : null}

        {/* ── Diary date / time in one line + "बदलें ›" (owner, design A) ───── */}
        {diary ? (
          <View
            className="flex-row items-center bg-card"
            style={{ borderCurve: 'continuous', borderRadius: 12, borderWidth: 1, borderColor: EC.R.outlineVariant, paddingLeft: 12, minHeight: 48 }}
          >
            <CalendarDays size={15} color={EC.tc.mutedForeground} />
            <Text className="flex-1 text-foreground" numberOfLines={1} style={{ fontSize: 13.5, marginLeft: 8 }}>
              <Text style={{ fontWeight: '700' }}>{diary.preparation_date ? isoToDmy(diary.preparation_date) : 'N/A'}</Text>
              {diary.start_time ? ` · ${diary.start_time}${diary.end_time ? `–${diary.end_time}` : ''}` : ''}
            </Text>
            <Pressable
              onPress={() => router.push({
                pathname: '/(app)/mukadma/[firId]/add-case-diary' as never,
                params: { firId, diaryId },
              })}
              accessibilityRole="button"
              accessibilityLabel={t('fir.addCaseDiaryEntry.editMetadata')}
              className="items-center justify-center"
              style={{ minHeight: 48, paddingHorizontal: 12 }}
            >
              <Text textBreakStrategy="simple" numberOfLines={1} style={{ fontSize: 13.5, fontWeight: '700', color: EC.acc }}>
                {t('fir.addCaseDiaryEntry.changeShort')} ›
              </Text>
            </Pressable>
          </View>
        ) : null}

        {entries.map((entry, idx) => (
          <DiaryEntryCard
            key={entry.uid}
            entry={entry}
            idx={idx}
            totalEntries={entries.length}
            firKaryvahi={firKaryvahi}
            caseDiaryFormats={caseDiaryFormats}
            narrativeFormats={narrativeFormats}
            showKaryvahiDropdown={showKaryvahiDropdown}
            showFormatList={showFormatList}
            activeFillPanel={activeFillPanel}
            firId={firId}
            fir={fir}
            diaryDate={diary?.preparation_date}
            workspace={workspace}
            draftFormats={draftFormats}
            updateEntry={updateEntry}
            removeEntry={askRemoveEntry}
            setShowKaryvahiDropdown={setShowKaryvahiDropdown}
            setShowFormatList={setShowFormatList}
            setActiveFillPanel={setActiveFillPanel}
            savePanelDraft={savePanelDraft}
          />
        ))}

        <Pressable
          onPress={() => setEntries((prev) => [
            ...prev.map((e) => ({ ...e, isExpanded: false })),
            mkEntry('karyvahi'),
          ])}
          accessibilityRole="button"
          className="flex-row items-center justify-center gap-2 border-2 border-dashed border-border rounded-2xl"
          style={{ minHeight: 48 }}
        >
          <Plus size={16} color={EC.tc.mutedForeground} />
          <Text className="text-sm text-muted-foreground font-medium">{t('fir.addCaseDiaryEntry.addAnotherEntry')}</Text>
        </Pressable>
      </ScrollView>
      <FormSaveBar
        label={saving ? t('fir.addCaseDiaryEntry.saving') : `✓ ${t('fir.addCaseDiaryEntry.save')}`}
        onPress={handleSave}
        disabled={saving}
      />
    </KeyboardAvoidingView>
  );
}
