import { applyPickedFir, mergeContextDefaults, resolveContextDefaults } from '@/lib/contextDefaultResolver';
import { AutoValuePills, AUTO_PILL_LABELS_HI } from '@/components/formats/AutoValuePills';
import { roleConfigOf } from '@/lib/ppPeople';
import { FirPeopleContext } from '@/components/formats/FirPeopleButton';
import { isKeyVisible } from '@/lib/formatShowIf';
import { formatPreviewBridge } from '@/lib/formatPreviewBridge';
import { deleteReportRecord, getReportRecord, saveDraftRecord, saveReportRecord } from '@/lib/db/reportRecordRepo';
import { tickChecklistPart } from '@/lib/db/firKaryvahiRepo';
import { clearFillDraft, loadFillDraft, saveFillDraft } from '@/lib/fillDraft';
import { DraftResumeBanner } from '@/components/common/DraftResumeBanner';
import type { FIR } from '@/lib/db/firRepo';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  BackHandler, Keyboard, KeyboardAvoidingView, Pressable, ScrollView, Text, View,
} from 'react-native';
import { router, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { Zap, AlertCircle, Settings2, Printer } from 'lucide-react-native';
import {
  AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle,
  AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction,
} from '@/components/ui/alert-dialog';
import {
  getFormatById, getFormatKeys, logUsage,
  type PredefinedFormat, type FormatKey,
  DEFAULT_LAYOUT_PROFILE,
} from '@/lib/db/predefinedFormatRepo';
import { generateReport } from '@/lib/templateEngine';
import { htmlToPlainText } from '@/lib/stringUtils';
import { splitIntoSubLetters, parseIntoDocumentModel, renderModelsForEditor } from '@/lib/formatParsingEngine';
import { buildPrintHtml } from '@/components/common/DocumentEditor';
import { fixFormat } from '@/lib/formatFixingEngine';
import { renderTextForPrint } from '@/lib/printLayout';
import { stripFormatMarkers } from '@/lib/formatMarkers';
import {
  resolveGlobalKeys, filterDynamicKeys, fillWorkspaceDefault,
  GLOBAL_KEY_LABELS,
  emptyWorkspaceKeys, isWorkspaceKey, withEmptyWorkspaceKeys,
} from '@/lib/globalKeyEngine';
import { validateRequiredFields, clearFieldError } from '@/lib/templateValidation';
import { FormatKeyInput, keyHint } from '@/components/ui/input';
import { LiveTemplateProvider } from '@/components/formats/LiveSentence';
import { TickCards, TickGroupBox } from '@/components/formats/TickGroupBox';
import { countFromOf, followCount } from '@/lib/formatDerived';
import { cardMemberOf, chosenMembers, isTickGroup, orderAfterMove, orderAfterTick, orderKeyOf, rowIdOf, tickGroupConfig, tickMemberMap } from '@/lib/tickGroup';
import { ROLES } from '@/lib/designTokens';
import { StrongLabelContext } from '@/components/ui/input';
import { getOpenRawangis } from '@/lib/db/gdRepo';
import { isoToDmy } from '@/lib/dateDisplay';

/** key option {"fromRawangi": "no" | "date"} → filled from the open रवानगी GD */
function rawangiFromOf(raw: string | null | undefined): '' | 'no' | 'date' {
  try { const v = JSON.parse(String(raw ?? '')) as { fromRawangi?: unknown }; return v.fromRawangi === 'no' || v.fromRawangi === 'date' ? v.fromRawangi : ''; } catch { return ''; }
}
const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
import { AccusedGroupInput, initAccusedGroup, parseAccusedGroup } from '@/components/ui/AccusedGroupInput';
import { PersonGroupInput, initPersonGroup, parsePersonGroup } from '@/components/ui/PersonGroupInput';
// Button kept for other potential uses; generate CTA uses Pressable directly
import { useWorkspace } from '@/context/WorkspaceContext';
import { AppHeader } from '@/components/ui/ds/AppHeader';
import { useColorScheme } from 'nativewind';
import { THEME } from '@/lib/theme';
import { recordFieldValue, FIELD_KEYS } from '@/lib/db/fieldValueHistoryRepo';

const FORMAT_TYPE_COLORS: Record<string, string> = {
  'GD':              '#6366F1',
  'Case Diary':      '#7C3AED',
  'Nyayalay':        '#D97706',
  'Prarthna Patra':  '#059669',
  'BNSS Karyavahi':  '#DC2626',
  'Fard':            '#92400E',
  'Any':             '#6B7280',
};

function getFormatTypeLabel(type: string, t: (k: string) => string): string {
  switch (type) {
    case 'GD': return t('format.type.gd');
    case 'Case Diary': return t('format.type.caseDiary');
    case 'Narrative': return t('format.type.narrative');
    case 'Nyayalay': return t('format.type.nyayalay');
    case 'Prarthna Patra': return t('format.type.prarthnaPatra');
    case 'BNSS Karyavahi': return t('format.type.bnssKaryavahi');
    case 'Fard': return t('format.type.fard');
    case 'Any': return t('format.type.any');
    default: return type;
  }
}


export default function FillScreen() {
  const { formatId, callingModule, firId, draftId, ckK, ckP } = useLocalSearchParams<{
    formatId: string; callingModule?: string; firId?: string; draftId?: string;
    /** opened from "📄 प्रारूप" on a मुकदमा कार्यवाही checklist row: card id + part — generating ticks that part */
    ckK?: string; ckP?: string;
  }>();
  // Owner's rules: opened from a module (GD / निरोधात्मक / कार्यवाही) → empty form, a saved draft is offered by
  // a button (src/lib/fillDraft.ts). Opened from the Formats list (no callingModule) → drafts and reports go to
  // "हाल के कार्य" (draftId = such a draft being continued).
  const isDirectPath = !callingModule;
  const draftScope = callingModule || 'formats';
  const [pendingDraft, setPendingDraft] = useState<Record<string, string> | null>(null);
  // "मुकदमा चुनें" (opened outside a मुकदमा): the picked FIR fills the "@FIR.*" fields that are still untouched
  const [pickedFir, setPickedFir] = useState<FIR | null>(null);
  const initialValuesRef = useRef<Record<string, string>>({});
  const pickedValuesRef = useRef<Record<string, string>>({});
  const draftRecordIdRef = useRef<string | null>(draftId || null);
  const { workspace } = useWorkspace();
  const { t } = useTranslation();
  const { colorScheme } = useColorScheme();
  const C = colorScheme === 'dark' ? THEME.dark : THEME.light;
  const R = ROLES[colorScheme === 'dark' ? 'dark' : 'light'];
  // the bottom "रिपोर्ट बनाएँ" bar steps aside while the keyboard is up (more room to type) — owner's M3 sample
  const [kbUp, setKbUp] = useState(false);
  useEffect(() => {
    const a = Keyboard.addListener('keyboardDidShow', () => setKbUp(true));
    const b = Keyboard.addListener('keyboardDidHide', () => setKbUp(false));
    return () => { a.remove(); b.remove(); };
  }, []);

  const [format, setFormat] = useState<PredefinedFormat | null>(null);
  const [dynamicKeys, setDynamicKeys] = useState<FormatKey[]>([]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [autoValues, setAutoValues] = useState<Record<string, string>>({});
  const [missingWorkspaceFields, setMissingWorkspaceFields] = useState<string[]>([]);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [groupValid, setGroupValid] = useState<Record<string, boolean>>({});
  const [openBox, setOpenBox] = useState(''); // डिब्बे: only one open at a time
  const [rawangiNote, setRawangiNote] = useState(''); // "✓ खुली रवानगी GD से भरा …" above the रवानगी रपट नं0 / दिनांक row
  const [bannerError, setBannerError] = useState('');
  const [generating, setGenerating] = useState(false);

  const scrollRef = useRef<ScrollView>(null);
  const fieldRefs = useRef<Record<string, View | null>>({});

  // Track whether we've already loaded for this formatId — prevents
  // useFocusEffect from wiping officer-entered data on Back navigation.
  const loadedFormatIdRef = useRef<string | null>(null);

  // Debounce timer for draft autosave
  const draftTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── Unsaved-changes protection ───────────────────────────────────────────
  // Note: fill.tsx has autosave drafts, so dialog text explains draft is kept.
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

  /** Module path: keep the half-filled form as a draft while typing (debounced 500 ms). */
  const saveDraft = useCallback((nextValues: Record<string, string>, fmtId: string) => {
    if (isDirectPath) return; // direct path: saved to "हाल के कार्य" only when leaving with "ड्राफ़्ट रखें"
    if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
    draftTimerRef.current = setTimeout(() => saveFillDraft(draftScope, fmtId, firId, nextValues), 500);
  }, [firId, isDirectPath, draftScope]);

  useFocusEffect(
    useCallback(() => {
      if (!formatId) return;
      // Already loaded for this exact formatId+firId combination — officer returned via Back, don't reset.
      const loadKey = `${formatId}::${firId ?? ''}`;
      if (loadedFormatIdRef.current === loadKey) return;
      let active = true;
      (async () => {
        try {
          const f = await getFormatById(formatId);
          const k = await getFormatKeys(formatId);
          if (!active) return;
          if (f) {
            setFormat(f);
            const { autoValues: resolved, missingWorkspaceFields: missing } =
              resolveGlobalKeys(f.vivran, workspace);
            // an empty setting still gets its (required) box at the bottom of the form
            setAutoValues(withEmptyWorkspaceKeys(f.vivran, resolved));
            setMissingWorkspaceFields(missing);
            const dynKeys = filterDynamicKeys(k);
            setDynamicKeys(dynKeys);

            // Build format defaults — static strings first, then context markers
            const defaults: Record<string, string> = {};
            for (const key of dynKeys) {
              if (key.field_type === 'accused_group') {
                defaults[key.key_name] = initAccusedGroup();
              } else if (key.field_type === 'person_group') {
                defaults[key.key_name] = initPersonGroup();
              } else if (
                key.default_value &&
                !key.default_value.startsWith('@') &&
                !(key.default_value.startsWith('__FROM_') && key.default_value.endsWith('__'))
              ) {
                // Static default — use literally
                defaults[key.key_name] = fillWorkspaceDefault(key.default_value, workspace);
              }
              // "@..." and "__FROM_*__" markers are resolved below via resolveContextDefaults
            }

            // Resolve context-aware "@MARKER.field" defaults (DB queries, scoped to firId)
            const contextDefaults = await resolveContextDefaults(dynKeys, firId);

            // Always open empty (owner). Continuing a "हाल के कार्य" draft (direct path) loads its values;
            // a module-path draft is only offered by the banner button.
            let draft: Record<string, string> = {};
            if (draftId) {
              const rec = await getReportRecord(draftId);
              try { if (rec?.values_json) draft = JSON.parse(rec.values_json) as Record<string, string>; } catch { /* start fresh */ }
            } else if (!isDirectPath) {
              setPendingDraft(await loadFillDraft(draftScope, formatId, firId));
            }

            // वापसी GD (owner): {"fromRawangi": "no" | "date"} keys ← the open रवानगी GD (its रपट नं0 / date); no रवानगी → date = today
            const rawangiFill: Record<string, string> = {};
            const rawKeys = dynKeys.map((k) => ({ k, from: rawangiFromOf(k.dropdown_options) })).filter((x) => x.from);
            if (rawKeys.length) {
              const open = (await getOpenRawangis().catch(() => []))[0];
              for (const { k, from } of rawKeys) {
                const v = from === 'no' ? (open?.rapatNo ?? '') : (open?.date || todayIso());
                if (v) rawangiFill[k.key_name] = v;
              }
              setRawangiNote(open ? `✓ खुली रवानगी GD से भरा${open.rapatNo ? ` — रपट नं0 ${open.rapatNo}` : ''}${open.date ? `, ${isoToDmy(open.date)}` : ''}` : '');
            } else setRawangiNote('');

            // Merge order: static defaults < context defaults < रवानगी GD < workspace auto < draft
            const startValues = { ...mergeContextDefaults(defaults, contextDefaults), ...rawangiFill, ...resolved, ...draft };
            initialValuesRef.current = startValues;
            pickedValuesRef.current = {};
            setPickedFir(null);
            setValues(startValues);
            // A draft keeps the पुलिस स्टेशन / जनपद / नाम the officer had typed in the pills.
            const pillDraft = Object.fromEntries(Object.keys(resolved).filter((key) => draft[key]).map((key) => [key, draft[key]]));
            if (Object.keys(pillDraft).length) setAutoValues({ ...resolved, ...pillDraft });
            setFieldErrors({});
            setGroupValid({});
            setBannerError('');
            loadedFormatIdRef.current = loadKey;
          } else {
            setBannerError(t('format.fill.errorLoadFailed'));
          }
        } catch {
          if (active) setBannerError(t('format.fill.errorLoadFailed'));
        }
      })();
      return () => { active = false; };
    }, [formatId, firId, draftId, isDirectPath, draftScope, workspace, t])
  );

  const setValue = (keyName: string, val: string) => {
    isDirty.current = true;
    setValues((prev) => {
      const next = { ...prev, [keyName]: val };
      // {"countFrom": group} boxes (owner, वापसी गिरफ्तारी मेमो) follow the card count until the officer types another number
      for (const k of dynamicKeys) {
        if (countFromOf(k.dropdown_options) !== keyName) continue;
        const n = followCount(prev[keyName], val, prev[k.key_name]);
        if (n !== null) next[k.key_name] = n;
      }
      if (formatId) saveDraft(next, formatId);
      return next;
    });
    setFieldErrors((prev) => clearFieldError(prev, keyName));
    setBannerError('');
  };

  /** several values at once from the latest state (डिब्बे: a work tick + the work order — owner, वापसी GD) */
  const setValuesFrom = (fn: (prev: Record<string, string>) => Record<string, string>) => {
    isDirty.current = true;
    setValues((prev) => {
      const next = { ...prev, ...fn(prev) };
      if (formatId) saveDraft(next, formatId);
      return next;
    });
    setBannerError('');
  };

  const handleGroupValidChange = (keyName: string, isValid: boolean) => {
    setGroupValid((prev) => ({ ...prev, [keyName]: isValid }));
  };

  const handleGenerate = async () => {
    if (!format || generating) return;
    setGenerating(true);
    setBannerError('');
    try {
      // अधिकारी का नाम / थाना / जनपद are required (owner) — checked in the boxes at the bottom of the form (filled there or in the settings)
      const emptyWs = emptyWorkspaceKeys(autoValues);
      if (emptyWs.length > 0) {
        setBannerError(`नीचे ये खाने भरें: ${emptyWs.map((k) => AUTO_PILL_LABELS_HI[k] ?? k).join(', ')}`);
        return;
      }
      // Block save if any group card has validation errors
      // only cards the officer can see (a card hidden by its tick — showIf — keeps an old state that must not block)
      const invalidGroups = Object.entries(groupValid).filter(([k, valid]) =>
        !valid && dynamicKeys.some((key) => key.key_name === k && isKeyVisible(key, values)));
      if (invalidGroups.length > 0) {
        setBannerError(t('format.fill.errorGroupInvalid'));
        return;
      }
      const { fieldErrors: errs, firstErrorKey, hasErrors } = validateRequiredFields(dynamicKeys, values);
      if (__DEV__) {
        if (hasErrors) console.log('[Fill] validation failed — missing fields:', Object.keys(errs));
        else console.log('[Fill] validation passed — proceeding to generate');
      }
      if (hasErrors) {
        setFieldErrors(errs);
        setBannerError(t('format.fill.errorRequiredFields'));
        // Scroll to first missing field
        if (firstErrorKey && fieldRefs.current[firstErrorKey]) {
          try {
            fieldRefs.current[firstErrorKey]
              ?.measureLayout(
                scrollRef.current as never,
                (_x, y) =>
                  scrollRef.current?.scrollTo({ y: y - 24, animated: true }),
                () => {}
              );
          } catch {}
        }
        return;
      }
      // The editable पुलिस स्टेशन / जनपद / नाम pills win — what the officer sees goes into the report.
      const mergedValues = {
        ...values,
        ...autoValues,
      };
      // User formats are saved as editor HTML — convert to plain text first.
      // Layout marks ([[शीर्षक]] …) stay in for the print / editor layout; the
      // report text itself (copy, share, save) is clean.
      const markedText = htmlToPlainText(generateReport(format.vivran, mergedValues, dynamicKeys, { keepMarkers: true }));
      const resolvedText = stripFormatMarkers(markedText);
      if (__DEV__) console.log('[Fill] resolvedText — chars:', resolvedText.length);

      // ── Parsing + rendering pipeline (Steps 2–4 from master-ai-builder-prompt) ──
      const profile = format.layout_profile ?? DEFAULT_LAYOUT_PROFILE;
      const subLetters = splitIntoSubLetters(markedText);
      const models = subLetters.map(parseIntoDocumentModel);
      // Fixed print layout: one A4 sheet per letter (फर्द / GD text: one sheet).
      const combinedHtml = renderTextForPrint(markedText);
      const fullHtml = buildPrintHtml(combinedHtml, format.title);
      const { html: fixedHtml } = fixFormat(fullHtml, profile, format.title);

      // v257: Editor HTML — inline-styled, pell-compatible, no external stylesheet needed
      const editorHtml = renderModelsForEditor(models);

      await logUsage(format.id, callingModule, resolvedText);
      // Draft done: module path → forget it; direct path → the "हाल के कार्य" draft becomes this report.
      if (isDirectPath) {
        if (draftRecordIdRef.current) { await deleteReportRecord(draftRecordIdRef.current); draftRecordIdRef.current = null; }
      } else {
        if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
        clearFillDraft(draftScope, format.id, firId);
      }
      isDirty.current = false;
      // "हाल के कार्य" — keep every generated report (with its layout marks)
      const recordId = await saveReportRecord({ formatId: format.id, formatTitle: format.title, module: callingModule || format.format_type, markedText, values: mergedValues });
      // "📄 प्रारूप" from a कार्यवाही checklist row (वाहन card) → that part ✓ (never blocks the report)
      if (firId && ckK && ckP) {
        try { await tickChecklistPart(firId, ckK, ckP); } catch (e) { console.warn('[Fill] checklist tick failed:', e); }
      }

      // ── Record field values for autocomplete history ────────────────────
      // Fire-and-forget — never block or throw on the generate CTA.
      (async () => {
        try {
          // Simple text fields: scan all dynamic keys for known canonical mappings
          const FORMAT_FIELD_TO_KEY: Record<string, string> = {
            Section: FIELD_KEYS.section,        section: FIELD_KEYS.section,
            Dhara: FIELD_KEYS.section,
            FIRNumber: FIELD_KEYS.fir_number,   FirNumber: FIELD_KEYS.fir_number,
            PoliceStation: FIELD_KEYS.police_station,
          };
          for (const key of dynamicKeys) {
            const canonical = FORMAT_FIELD_TO_KEY[key.key_name];
            if (canonical) {
              const v = mergedValues[key.key_name];
              if (v) await recordFieldValue(canonical as never, v);
            }
          }

          // Group fields: accused_group and person_group
          for (const key of dynamicKeys) {
            if (key.field_type === 'accused_group') {
              const entries = parseAccusedGroup(mergedValues[key.key_name] ?? '');
              for (const e of entries) {
                await recordFieldValue(FIELD_KEYS.person_name,         e.name);
                await recordFieldValue(FIELD_KEYS.father_husband_name, e.fatherOrHusbandName);
                await recordFieldValue(FIELD_KEYS.address,             e.fullAddress || e.address || '');
                await recordFieldValue(FIELD_KEYS.caste,               e.caste);
              }
            } else if (key.field_type === 'person_group') {
              const entries = parsePersonGroup(mergedValues[key.key_name] ?? '');
              for (const e of entries) {
                await recordFieldValue(FIELD_KEYS.person_name,         e.name);
                await recordFieldValue(FIELD_KEYS.father_husband_name, e.fatherOrHusbandName);
                await recordFieldValue(FIELD_KEYS.address,             e.fullAddress);
                await recordFieldValue(FIELD_KEYS.caste,               e.caste);
              }
            }
          }
        } catch { /* non-critical — never surface autocomplete errors to the user */ }
      })();

      // ── Phase 1: Use memory bridge instead of URL params for large strings ──
      formatPreviewBridge.set({ reportText: resolvedText, formatHtml: fixedHtml, formatEditorHtml: editorHtml, values: mergedValues, recordId: recordId ?? undefined });
      const callingParam = callingModule ? `&callingModule=${encodeURIComponent(callingModule)}` : '';
      router.push(
        `/(app)/formats/preview?formatId=${encodeURIComponent(format.id)}&formatTitle=${encodeURIComponent(format.title)}${callingParam}` as never
      );
    } catch (err: unknown) {
      // Surface any pipeline error visibly — never fail silently on the generate button
      const msg = err instanceof Error ? err.message : String(err);
      console.error('[Fill] generate pipeline error:', err);
      setBannerError(t('format.fill.errorReportGeneration', { msg }));
    } finally {
      setGenerating(false);
    }
  };

  const handlePrintBlank = async () => {
    if (!format) return;
    // Build a version of the template where workspace-known fields
    // (Police Station, District, Officer Name — already in autoValues)
    // stay filled in as usual, but every OTHER dynamic field the
    // officer would normally type becomes a blank line instead of its
    // {{key}} marker, so the printed page has ready-to-hand-write blanks.
    const blankValues: Record<string, string> = { ...autoValues };
    for (const key of dynamicKeys) {
      if (!(key.key_name in blankValues)) {
        blankValues[key.key_name] = '…………………………………';
      }
    }
    const markedBlank = htmlToPlainText(generateReport(format.vivran, blankValues, dynamicKeys, { keepMarkers: true }));
    const blankedText = stripFormatMarkers(markedBlank);
    const profile = format.layout_profile ?? DEFAULT_LAYOUT_PROFILE;
    const subLetters = splitIntoSubLetters(markedBlank);
    const models = subLetters.map(parseIntoDocumentModel);
    const combinedHtml = renderTextForPrint(markedBlank);
    const fullHtml = buildPrintHtml(combinedHtml, format.title);
    const { html: fixedHtml } = fixFormat(fullHtml, profile, format.title);
    const editorHtml = renderModelsForEditor(models);
    formatPreviewBridge.set({ reportText: blankedText, formatHtml: fixedHtml, formatEditorHtml: editorHtml });
    const callingParam = callingModule ? `&callingModule=${encodeURIComponent(callingModule)}` : '';
    router.push(
      `/(app)/formats/preview?formatId=${encodeURIComponent(format.id)}&formatTitle=${encodeURIComponent(format.title)}&isBlankPrint=true${callingParam}` as never
    );
  };

  if (!format) {
    return (
      <View className="flex-1 bg-background items-center justify-center">
        <Text className="text-muted-foreground">{t('format.fill.loading')}</Text>
      </View>
    );
  }

  const typeColor = FORMAT_TYPE_COLORS[format.format_type] ?? '#6B7280';
  // Auto-filled global keys present in this template
  const autoFilledKeyNames = Object.keys(autoValues);

  // "📁 मुकदमे से भरें" (owner): the group fields' button reads the form's मुकदमा from here
  const pickFir = async (fir: FIR) => {
    const ctx = await resolveContextDefaults(dynamicKeys, fir.id);
    // latest values (owner: a मु0अ0सं0 suggestion tap sets the two boxes just before this)
    setValues((prev) => {
      const r = applyPickedFir(prev, ctx, initialValuesRef.current, pickedValuesRef.current);
      pickedValuesRef.current = r.picked;
      return r.next;
    });
    isDirty.current = true;
    setPickedFir(fir);
  };

  // one form field (also used inside the डिब्बे cards)
  const renderKey = (key: FormatKey) => (
    key.field_type === 'accused_group' ? (
      <View key={key.id} ref={(r) => { fieldRefs.current[key.key_name] = r; }}>
        <AccusedGroupInput
          hint={keyHint(key.dropdown_options)}
          showStatus={format.vivran.includes(`{{${key.key_name}#`)}
          keyName={key.key_name}
          label={key.label || key.key_name}
          value={values[key.key_name] ?? initAccusedGroup()}
          onChange={setValue}
          onValidChange={handleGroupValidChange}
          error={fieldErrors[key.key_name]}
        />
      </View>
    ) : key.field_type === 'person_group' ? (
      <View key={key.id} ref={(r) => { fieldRefs.current[key.key_name] = r; }}>
        <PersonGroupInput
          hint={keyHint(key.dropdown_options)}
          role={roleConfigOf(key.key_name, key.dropdown_options)?.role}
          formatOptions={key.dropdown_options}
          keyName={key.key_name}
          single={/"single"\s*:\s*true/.test(key.dropdown_options ?? '')}
          addressOptional={/"addressOptional"\s*:\s*true/.test(key.dropdown_options ?? '')}
          label={key.label || key.key_name}
          value={values[key.key_name] ?? initPersonGroup()}
          onChange={setValue}
          onValidChange={handleGroupValidChange}
          error={fieldErrors[key.key_name]}
        />
      </View>
    ) : (
      <FormatKeyInput autoGrow
        key={key.id}
        ref={(r) => { fieldRefs.current[key.key_name] = r; }}
        keyDef={key}
        value={values[key.key_name] ?? ''}
        onChange={setValue}
        error={fieldErrors[key.key_name]}
        allValues={values}
        allKeys={dynamicKeys}
      />
    )
  );

  return (
    <FirPeopleContext.Provider value={{ firId: firId ?? pickedFir?.id ?? null, onPickFir: firId ? undefined : (fir) => { void pickFir(fir); } }}>
    <View className="flex-1 bg-background">
      {/* ── Discard-changes confirmation (3-option) ───────────────────── */}
      <AlertDialog open={showDiscardDialog} onOpenChange={setShowDiscardDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('format.fill.discardTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('format.fill.discardDesc')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-col gap-2">
            {/* Leave — discard draft and exit */}
            <AlertDialogAction
              onPress={() => {
                setShowDiscardDialog(false);
                // रद्द: everything typed now is dropped (module draft deleted; a हाल के कार्य draft stays as it was)
                if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
                if (formatId && !isDirectPath) clearFillDraft(draftScope, formatId, firId);
                router.back();
              }}
              className="bg-destructive"
            >
              <Text className="text-white font-semibold text-sm">{t('format.fill.discardConfirm')}</Text>
            </AlertDialogAction>
            {/* Save as Draft — module path: draft store; Formats list: हाल के कार्य */}
            <AlertDialogAction
              onPress={() => {
                setShowDiscardDialog(false);
                if (formatId && format) {
                  if (isDirectPath) {
                    void saveDraftRecord({ id: draftRecordIdRef.current, formatId, formatTitle: format.title, values: { ...values, ...autoValues } });
                  } else {
                    if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
                    saveFillDraft(draftScope, formatId, firId, values);
                  }
                }
                router.back();
              }}
              className="bg-primary"
            >
              <Text className="text-primary-foreground font-semibold text-sm">{t('format.fill.discardDraft')}</Text>
            </AlertDialogAction>
            {/* Stay — dismiss dialog, keep editing */}
            <AlertDialogCancel onPress={() => setShowDiscardDialog(false)}>
              <Text className="font-semibold text-sm">{t('format.fill.discardCancel')}</Text>
            </AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AppHeader
        title={format.title}
        subtitle={getFormatTypeLabel(format.format_type, t)}
        onBack={handleBackPress}
        rightActions={
          <Pressable
            onPress={handlePrintBlank}
            accessibilityRole="button"
            accessibilityLabel={t('format.fill.printBlank')}
            hitSlop={6}
            className="w-10 h-10 rounded-xl items-center justify-center active:opacity-70"
            style={{ backgroundColor: `${typeColor}15` }}
          >
            <Printer size={18} color={typeColor} />
          </Pressable>
        }
      />
      <KeyboardAvoidingView
        behavior={process.env.EXPO_OS === 'ios' ? 'padding' : process.env.EXPO_OS === 'web' ? undefined : 'height'}
        keyboardVerticalOffset={process.env.EXPO_OS === 'ios' ? 56 : 0}
        className="flex-1"
      >

        <ScrollView
          ref={scrollRef}
          contentContainerClassName="px-4 py-4 gap-4 pb-8"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* ── Missing Workspace Banner ─────────────────────────── */}
          {missingWorkspaceFields.length > 0 && (
            <View
              className="rounded-xl px-4 py-3 gap-2"
              style={{ backgroundColor: `${C.primary}15`, borderWidth: 0.5, borderColor: `${C.primary}35` }}
            >
              <View className="flex-row items-center gap-2">
                <Settings2 size={14} color={C.primary} />
                <Text style={{ fontSize: 12, fontWeight: '600', color: C.primary, flex: 1 }}>
                  {t('format.fill.workspaceIncomplete')}
                </Text>
              </View>
              <Text style={{ fontSize: 12, color: C.mutedForeground, lineHeight: 17 }}>
                {t('format.fill.workspaceNeeds', { fields: missingWorkspaceFields.join(', ') })}
              </Text>
              <Pressable
                onPress={() => router.push('/(app)/workspace-setup' as never)}
                className="self-start mt-0.5 active:opacity-70"
              >
                <Text style={{ fontSize: 12, fontWeight: '700', color: C.primary, textDecorationLine: 'underline' }}>
                  {t('format.fill.workspaceSetup')}
                </Text>
              </Pressable>
            </View>
          )}

          {/* "मुकदमा चुनें" strip removed (owner: "पूरे app से सुझाव" in the मु0अ0सं0 / धारा / नाम boxes does it now) */}

          {/* ── Saved half-filled draft (module path) — offered, never auto-filled ── */}
          {pendingDraft ? (
            <DraftResumeBanner
              onResume={() => {
                const d = pendingDraft;
                setPendingDraft(null);
                isDirty.current = true;
                setValues((prev) => ({ ...prev, ...d }));
                setAutoValues((prev) => ({ ...prev, ...Object.fromEntries(Object.keys(prev).filter((key) => d[key]).map((key) => [key, d[key]])) }));
              }}
              onDiscard={() => {
                setPendingDraft(null);
                if (formatId) clearFillDraft(draftScope, formatId, firId);
              }}
            />
          ) : null}

          {/* ── Dynamic Key Engine — user-input fields ────────────── */}
          {/* M3 (owner, sample approved; every format): the fields sit in numbered section cards — "खाने भरें" runs of boxes,
              "क्या-क्या किया" the डिब्बे (tick groups), "थाना / अधिकारी (सेटिंग से)" the workspace boxes; labels 13px semi-bold
              (StrongLabelContext); "रिपोर्ट बनाएँ" = app green, always visible under the list. Fields / print unchanged. */}
          {dynamicKeys.length === 0 && autoFilledKeyNames.length === 0 ? (
            <View className="items-center py-10 gap-3">
              <AlertCircle size={28} color={C.mutedForeground} />
              <Text style={{ fontSize: 14, color: C.mutedForeground, textAlign: 'center' }}>
                {t('format.fill.noKeysNote')}
              </Text>
            </View>
          ) : (
            // टाइप करते समय वाक्य (owner): fields show their report sentence while typed in
            <StrongLabelContext.Provider value>
            <LiveTemplateProvider template={format?.vivran ?? ''} title={format?.title} extra={autoValues}>
              {(() => {
                // डिब्बे (owner, वापसी GD): tick_group keys draw their member ticks; each chosen work's fields go in its card
                const visible = dynamicKeys.filter((key) => isKeyVisible(key, values));
                const members = tickMemberMap(dynamicKeys);
                const groups = visible.filter(isTickGroup);
                const lastGroup = groups[groups.length - 1];
                // कामों का क्रम (owner, design A): tick order = print order, ▲ ▼ on the cards
                const groupOpts = groups.map((g) => g.dropdown_options);
                const orderKey = groupOpts.map(orderKeyOf).find(Boolean) ?? '';
                const onTick = (k: string, on: boolean) => setValuesFrom((prev) => ({
                  [k]: on ? 'हाँ' : '',
                  ...(orderKey ? { [orderKey]: orderAfterTick(groupOpts, prev, k, on) } : {}),
                }));
                const onMove = (k: string, dir: -1 | 1) => setValuesFrom((prev) => (orderKey ? { [orderKey]: orderAfterMove(groupOpts, prev, k, dir) } : {}));
                const fieldsOf = (m: string) => visible.filter((k) => cardMemberOf(k, members) === m);
                const top = visible.filter((k) => !members.has(k.key_name) && !cardMemberOf(k, members));
                // runs of plain boxes / of डिब्बे → one section card each
                const chunks: { kind: 'f' | 'g'; nodes: React.ReactNode[] }[] = [];
                const push = (kind: 'f' | 'g', node: React.ReactNode) => {
                  const last = chunks[chunks.length - 1];
                  if (last && last.kind === kind) last.nodes.push(node); else chunks.push({ kind, nodes: [node] });
                };
                // {"row": "<id>"} (owner): neighbouring keys with the same row id side by side (रवानगी रपट नं0 | रवानगी का दिनांक)
                const done = new Set<string>();
                top.forEach((key, i) => {
                  if (done.has(key.key_name)) return;
                  const row = rowIdOf(key.dropdown_options);
                  if (row && !isTickGroup(key)) {
                    const mates = [key];
                    for (let j = i + 1; j < top.length && rowIdOf(top[j].dropdown_options) === row; j++) mates.push(top[j]);
                    mates.forEach((m) => done.add(m.key_name));
                    const note = rawangiNote && mates.some((m) => rawangiFromOf(m.dropdown_options)) ? rawangiNote : '';
                    push('f', (
                      <View key={`row-${key.id}`} style={{ gap: 6 }}>
                        {note ? (
                          <View style={{ borderWidth: 1, borderColor: C.primary, backgroundColor: colorScheme === 'dark' ? '#4ADE8014' : '#16A34A12', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 }}>
                            <Text style={{ fontSize: 13, fontWeight: '600', color: C.primary }}>{note}</Text>
                          </View>
                        ) : null}
                        {/* boxes line up at the bottom even when one label wraps to 2 lines (owner) */}
                        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-end' }}>
                          {mates.map((m) => <View key={m.key_name} style={{ flex: 1, minWidth: 0 }}>{renderKey(m)}</View>)}
                        </View>
                      </View>
                    ));
                    return;
                  }
                  if (!isTickGroup(key)) { push('f', renderKey(key)); return; }
                  push('g', (
                    <View key={key.id} style={{ gap: 12 }}>
                      <TickGroupBox keyDef={key} values={values} onChange={setValue} onTick={onTick} open={openBox === key.key_name}
                        onToggle={(k) => setOpenBox((o) => (o === k ? '' : k))} />
                      {key === lastGroup ? (
                        <TickCards groups={groups} values={values} onChange={setValue} onTick={onTick} onMove={onMove} fieldsOf={fieldsOf} renderField={renderKey} />
                      ) : null}
                    </View>
                  ));
                });
                const chosen = groups.reduce((n, g) => n + chosenMembers(tickGroupConfig(g.dropdown_options), values).length, 0);
                const autoNo = chunks.length + 1;
                return (
                  <>
                    {chunks.map((ch, n) => (
                      <FillSection key={`sec-${n}`} no={n + 1} accent={typeColor} dark={colorScheme === 'dark'}
                        title={t(ch.kind === 'g' ? 'format.fill.secWork' : 'format.fill.secFields')}
                        right={ch.kind === 'g' && chosen ? t('format.fill.secChosen', { n: chosen }) : undefined}>
                        {ch.nodes}
                      </FillSection>
                    ))}
                    {/* ── Workspace boxes (shared, editable — owner) ── */}
                    {autoFilledKeyNames.length ? (
                      <FillSection no={autoNo} accent={typeColor} dark={colorScheme === 'dark'} title={t('format.fill.secAuto')}>
                        <AutoValuePills
                          bare
                          title={t('format.fill.autoFilledLabel')}
                          values={autoValues}
                          fallbackLabels={GLOBAL_KEY_LABELS}
                          isRequired={isWorkspaceKey}
                          onChange={(k, v) => { setAutoValues((prev) => ({ ...prev, [k]: v })); setValue(k, v); }}
                        />
                      </FillSection>
                    ) : null}
                  </>
                );
              })()}
            </LiveTemplateProvider>
            </StrongLabelContext.Provider>
          )}

        </ScrollView>

        {/* ── "रिपोर्ट बनाएँ" — always visible under the list (M3, app green); hidden while the keyboard is up ── */}
        {kbUp ? null : (
        <View style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: 10, borderTopWidth: 1, borderTopColor: R.outlineVariant, backgroundColor: C.background, gap: 10 }}>
          {/* ── Validation banner (M3 errorContainer) — in the bottom bar so it is seen next to the button ── */}
          {bannerError ? (
            <View style={{ backgroundColor: R.errorContainer, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12, gap: 6 }}>
              <View className="flex-row items-center gap-2">
                <AlertCircle size={16} color={R.onErrorContainer} />
                <Text style={{ fontSize: 14, fontWeight: '600', color: R.onErrorContainer, flex: 1 }}>{bannerError}</Text>
              </View>
              {missingWorkspaceFields.length > 0 && (
                <Pressable
                  onPress={() => router.push('/(app)/workspace-setup' as never)}
                  className="self-start active:opacity-70"
                >
                  <Text style={{ fontSize: 13, fontWeight: '700', color: R.onErrorContainer, textDecorationLine: 'underline' }}>
                    {t('format.fill.errorOpenWorkspace')}
                  </Text>
                </Pressable>
              )}
            </View>
          ) : null}
          <Pressable
            onPress={handleGenerate}
            disabled={generating}
            accessibilityRole="button"
            accessibilityLabel={t('format.fill.generate')}
            style={{
              minHeight: 52, borderRadius: 14, opacity: generating ? 0.6 : 1,
              backgroundColor: C.primary,
              flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
            }}
          >
            <Zap size={18} color={C.primaryForeground} />
            <Text style={{ fontSize: 16, fontWeight: '700', color: C.primaryForeground }}>
              {generating ? t('format.fill.generating') : t('format.fill.generate')}
            </Text>
          </Pressable>
        </View>
        )}
      </KeyboardAvoidingView>
    </View>
    </FirPeopleContext.Provider>
  );
}

/** M3 section card of the fill screen (owner, sample approved): number in the format-type colour + title, fields inside. */
function FillSection({ no, title, right, accent, dark, children }: {
  no: number; title: string; right?: string; accent: string; dark: boolean; children: React.ReactNode;
}) {
  const C = dark ? THEME.dark : THEME.light;
  const R = ROLES[dark ? 'dark' : 'light'];
  return (
    <View style={{ backgroundColor: C.card, borderRadius: 16, borderWidth: 1, borderColor: R.outlineVariant, padding: 16, gap: 16 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: accent, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontSize: 13, fontWeight: '700', color: '#FFFFFF' }}>{no}</Text>
        </View>
        <Text numberOfLines={1} textBreakStrategy="simple" accessibilityRole="header" style={{ flex: 1, fontSize: 16, fontWeight: '700', color: C.foreground }}>{title}</Text>
        {right ? (
          <View style={{ borderRadius: 999, paddingHorizontal: 10, paddingVertical: 2, backgroundColor: R.primaryContainer }}>
            <Text numberOfLines={1} textBreakStrategy="simple" style={{ fontSize: 12, fontWeight: '700', color: R.onPrimaryContainer }}>{right}</Text>
          </View>
        ) : null}
      </View>
      {children}
    </View>
  );
}
