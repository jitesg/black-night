/**
 * PP Fill Format Screen
 *
 * Adapted from nirodhatmak/fill.tsx. Supports two modes:
 *   - mode=action (default): generates text → ppActionDraftStore → back to take-action
 *   - mode=report: generates text → ppReportDraftStore → back to report screen
 */
import { htmlToPlainText } from '@/lib/stringUtils';
import { AutoValuePills, AUTO_PILL_LABELS_HI } from '@/components/formats/AutoValuePills';
import { ppCards, roleConfigOf } from '@/lib/ppPeople';
import { PPPeopleContext, type PPPeopleCtx } from '@/components/formats/PPPeopleButton';
import { getPPWithDetails } from '@/lib/db/prarthnaPatraRepo';
import { FirPeopleContext } from '@/components/formats/FirPeopleButton';
import { isKeyVisible } from '@/lib/formatShowIf';
import { literalDefault } from '@/lib/firFill';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  KeyboardAvoidingView, Pressable, ScrollView,
  Text, View,
} from 'react-native';
import { router, useLocalSearchParams, useFocusEffect } from 'expo-router';
import {
  AlertCircle, LayoutTemplate, Settings2,
} from 'lucide-react-native';
import {
  getFormatById, getFormatKeys,
  type PredefinedFormat, type FormatKey,
} from '@/lib/db/predefinedFormatRepo';
import { generateReport } from '@/lib/templateEngine';
import { resolveGlobalKeys, filterDynamicKeys, GLOBAL_KEY_LABELS, fillWorkspaceDefault, emptyWorkspaceKeys, isWorkspaceKey, withEmptyWorkspaceKeys } from '@/lib/globalKeyEngine';
import { validateRequiredFields, clearFieldError } from '@/lib/templateValidation';
import { FormatKeyInput, keyHint } from '@/components/ui/input';
import { LiveTemplateProvider } from '@/components/formats/LiveSentence';
import { saveReportRecord } from '@/lib/db/reportRecordRepo';
import { clearFillDraft, loadFillDraft, saveFillDraft } from '@/lib/fillDraft';
import { DraftResumeBanner } from '@/components/common/DraftResumeBanner';
import { applyPickedFir, resolveContextDefaults } from '@/lib/contextDefaultResolver';
import type { FIR } from '@/lib/db/firRepo';
import { AccusedGroupInput, initAccusedGroup } from '@/components/ui/AccusedGroupInput';
import { PersonGroupInput, initPersonGroup } from '@/components/ui/PersonGroupInput';
import { useWorkspace } from '@/context/WorkspaceContext';
import { ppActionDraftStore } from '@/lib/ppActionDraftStore';
import { ppReportDraftStore } from '@/lib/ppReportDraftStore';
import {
  AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle,
  AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction,
} from '@/components/ui/alert-dialog';
import { AppHeader } from '@/components/ui/ds/AppHeader';

const MODULE_COLOR = '#7C3AED';

export default function PPFillFormatScreen() {
  const { t } = useTranslation();
  const { formatId, mode, ppId } = useLocalSearchParams<{ formatId: string; mode?: string; ppId?: string }>();
  // आवेदक / विपक्षी of this प्रार्थना पत्र → the format's आवेदक / विपक्षी समूह (owner)
  const [ppPeople, setPPPeople] = useState<PPPeopleCtx | null>(null);
  const isReportMode = mode === 'report';
  const { workspace } = useWorkspace();

  const [format, setFormat] = useState<PredefinedFormat | null>(null);
  const [dynamicKeys, setDynamicKeys] = useState<FormatKey[]>([]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [initialValues, setInitialValues] = useState<Record<string, string>>({});
  const [pickedFir, setPickedFir] = useState<FIR | null>(null);
  const pickedValuesRef = useRef<Record<string, string>>({});
  const [autoValues, setAutoValues] = useState<Record<string, string>>({});
  const [missingWorkspaceFields, setMissingWorkspaceFields] = useState<string[]>([]);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [groupValid, setGroupValid] = useState<Record<string, boolean>>({});
  const [bannerError, setBannerError] = useState('');
  const [saving, setSaving] = useState(false);
  const [showDiscardDialog, setShowDiscardDialog] = useState(false);
  // Saved half-filled draft — offered by a button, never filled in by itself (owner).
  const [pendingDraft, setPendingDraft] = useState<Record<string, string> | null>(null);

  const scrollRef = useRef<ScrollView>(null);
  const fieldRefs = useRef<Record<string, View | null>>({});

  useFocusEffect(useCallback(() => {
    if (!formatId) return;
    (async () => {
      const f = await getFormatById(formatId);
      const k = await getFormatKeys(formatId);
      if (!f) return;
      setFormat(f);
      const { autoValues: resolved, missingWorkspaceFields: missing } =
        resolveGlobalKeys(f.vivran, workspace);
      // an empty setting still gets its (required) box at the bottom of the form
      setAutoValues(withEmptyWorkspaceKeys(f.vivran, resolved));
      setMissingWorkspaceFields(missing);
      const dynKeys = filterDynamicKeys(k);
      setDynamicKeys(dynKeys);
      const defaults: Record<string, string> = {};
      for (const key of dynKeys) {
        if (key.field_type === 'accused_group') {
          defaults[key.key_name] = initAccusedGroup();
        } else if (key.field_type === 'person_group') {
          defaults[key.key_name] = initPersonGroup();
        } else if (literalDefault(key.default_value)) {
          defaults[key.key_name] = fillWorkspaceDefault(literalDefault(key.default_value), workspace);
        }
      }
      // आवेदक / विपक्षी समूह (owner): filled from this प्रार्थना पत्र when the format opens
      let people: PPPeopleCtx | null = null;
      if (ppId) {
        try {
          const pp = await getPPWithDetails(ppId);
          if (pp) people = { applicants: ppCards(pp.complainants, false), opponents: ppCards(pp.accused, true) };
        } catch { /* no prarthna patra → groups stay empty */ }
      }
      setPPPeople(people);
      if (people) {
        for (const key of dynKeys) {
          if (key.field_type !== 'person_group') continue;
          const cfg = roleConfigOf(key.key_name, key.dropdown_options);
          const cards = cfg ? (cfg.role === 'avedak' ? people.applicants : people.opponents) : [];
          if (cards.length) defaults[key.key_name] = JSON.stringify(cards);
        }
      }
      const merged = { ...defaults, ...resolved };
      setValues(merged);
      setInitialValues(merged);
      setFieldErrors({});
      setGroupValid({});
      setBannerError('');
      setPendingDraft(await loadFillDraft('PP', formatId, mode ?? null));
    })();
  }, [formatId, workspace, mode, ppId]));

  const isDirty = dynamicKeys.some(
    (k) => (values[k.key_name] ?? '') !== (initialValues[k.key_name] ?? '')
  );

  const setValue = (keyName: string, val: string) => {
    setValues((prev) => ({ ...prev, [keyName]: val }));
    setFieldErrors((prev) => clearFieldError(prev, keyName));
    setBannerError('');
  };

  const handleGroupValidChange = (keyName: string, isValid: boolean) => {
    setGroupValid((prev) => ({ ...prev, [keyName]: isValid }));
  };

  const handleBackPress = () => {
    if (isDirty) setShowDiscardDialog(true);
    else router.back();
  };

  const handleGenerate = async () => {
    if (!format) return;
    // अधिकारी का नाम / थाना / जनपद are required (owner) — checked in the boxes at the bottom of the form (filled there or in the settings)
    const emptyWs = emptyWorkspaceKeys(autoValues);
    if (emptyWs.length > 0) {
      setBannerError(`नीचे ये खाने भरें: ${emptyWs.map((k) => AUTO_PILL_LABELS_HI[k] ?? k).join(', ')}`);
      return;
    }
    // Block save if any group card has validation errors
    // only cards the officer can see (a card hidden by its tick keeps an old state that must not block)
    const invalidGroups = Object.entries(groupValid).filter(([k, valid]) =>
      !valid && dynamicKeys.some((key) => key.key_name === k && isKeyVisible(key, values)));
    if (invalidGroups.length > 0) {
      setBannerError(t('format.fill.errorGroupInvalid'));
      return;
    }
    const { fieldErrors: errs, firstErrorKey, hasErrors } = validateRequiredFields(dynamicKeys, values);
    if (hasErrors) {
      setFieldErrors(errs);
      setBannerError(t('format.fill.errorRequiredFields'));
      if (firstErrorKey && fieldRefs.current[firstErrorKey]) {
        fieldRefs.current[firstErrorKey]?.measureLayout(
          scrollRef.current as never,
          (_x, y) => scrollRef.current?.scrollTo({ y: y - 24, animated: true }),
          () => {}
        );
      }
      return;
    }
    setSaving(true);
    try {
      const generatedText = generateReport(format.vivran, values, dynamicKeys);
      // same report WITH the layout marks → A4 / .doc keep the format's look (owner); the box still gets the plain text
      const markedRaw = generateReport(format.vivran, values, dynamicKeys, { keepMarkers: true });
      const markedText = htmlToPlainText(markedRaw);
      clearFillDraft('PP', format.id, mode ?? null);
      void saveReportRecord({ formatId: format.id, formatTitle: format.title, module: 'Prarthna Patra', markedText: markedRaw, values });
      if (isReportMode) {
        ppReportDraftStore.set({
          generatedText,
          formatTitle: format.title,
          formatId: format.id,
          markedText,
        });
      } else {
        ppActionDraftStore.set({
          generatedText,
          formatTitle: format.title,
          formatId: format.id,
          // layout marks too (owner: 126/135 lost its layout in the बीट / NCR कार्यवाही editor — only plain text was sent)
          markedText,
        });
      }
      // Dismiss both fill-format and select-format in one go, landing back
      // on the originating report or take-action screen.
      if (router.canDismiss()) {
        router.dismiss(2);
      } else {
        router.back();
      }
    } catch {
      setBannerError(t('prarthnaPatra.fillFormat.errorGenerateFailed'));
    } finally {
      setSaving(false);
    }
  };

  if (!format) {
    return (
      <View className="flex-1 bg-background items-center justify-center">
        <Text className="text-muted-foreground text-sm">{t('prarthnaPatra.fillFormat.loadingFormat')}</Text>
      </View>
    );
  }

  const autoFilledKeyNames = Object.keys(autoValues);

  // "📁 मुकदमे से भरें" (owner): the group fields' button reads the form's मुकदमा from here
  const pickFir = async (fir: FIR) => {
    // "मुकदमा चुनें": the FIR's मु0अ0सं0 / धारा / अभियुक्त … fill the untouched fields
    const ctx = await resolveContextDefaults(dynamicKeys, fir.id);
    // latest values (owner: a मु0अ0सं0 suggestion tap sets the two boxes just before this)
    setValues((prev) => {
      const r = applyPickedFir(prev, ctx, initialValues, pickedValuesRef.current);
      pickedValuesRef.current = r.picked;
      return r.next;
    });
    setPickedFir(fir);
  };

  return (
    <FirPeopleContext.Provider value={{ firId: pickedFir?.id ?? null, onPickFir: (fir) => { void pickFir(fir); } }}>
    <PPPeopleContext.Provider value={ppPeople}>
    <View className="flex-1 bg-background">
      <AppHeader
        title={format.title}
        subtitle={isReportMode ? t('prarthnaPatra.fillFormat.subtitleReport') : t('prarthnaPatra.fillFormat.subtitleFormat')}
        onBack={handleBackPress}
        rightActions={
          <View className="w-9 h-9 rounded-xl items-center justify-center" style={{ backgroundColor: `${MODULE_COLOR}12` }}>
            <LayoutTemplate size={17} color={MODULE_COLOR} />
          </View>
        }
      />
      <KeyboardAvoidingView
        behavior={process.env.EXPO_OS === 'ios' ? 'padding' : process.env.EXPO_OS === 'web' ? undefined : 'height'}
        className="flex-1"
      >
        {/* "मुकदमा चुनें" strip removed (owner: "पूरे app से सुझाव" does it now) */}
        {pendingDraft ? (
          <DraftResumeBanner
            onResume={() => { const d = pendingDraft; setPendingDraft(null); setValues((prev) => ({ ...prev, ...d })); }}
            onDiscard={() => { setPendingDraft(null); if (formatId) clearFillDraft('PP', formatId, mode ?? null); }}
          />
        ) : null}

        <ScrollView
          ref={scrollRef}
          contentContainerClassName="px-5 py-5 gap-5 pb-16"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Missing workspace banner */}
          {missingWorkspaceFields.length > 0 && (
            <View
              className="rounded-xl px-4 py-3 gap-2"
              style={{ backgroundColor: '#FEF3C7', borderWidth: 1, borderColor: '#FCD34D' }}
            >
              <View className="flex-row items-center gap-2">
                <Settings2 size={14} color="#92400E" />
                <Text className="text-xs font-semibold text-amber-900 flex-1">
                  {t('format.fill.workspaceIncomplete')}
                </Text>
              </View>
              <Text className="text-xs text-amber-800 leading-4">
                {t('format.fill.workspaceNeeds', { fields: missingWorkspaceFields.join(', ') })}
              </Text>
              <Pressable
                onPress={() => router.push('/(app)/workspace-setup' as never)}
                className="self-start mt-0.5 active:opacity-70"
              >
                <Text className="text-xs font-bold text-amber-900 underline">
                  {t('format.fill.workspaceSetup')}
                </Text>
              </Pressable>
            </View>
          )}

          {/* Dynamic user-input fields */}
          {dynamicKeys.length === 0 && autoFilledKeyNames.length === 0 ? (
            <View className="items-center py-10 gap-3">
              <AlertCircle size={28} color="#9CA3AF" />
              <Text className="text-sm text-muted-foreground text-center">
                {t('format.fill.noKeysNote')}
              </Text>
            </View>
          ) : dynamicKeys.length > 0 ? (
            // टाइप करते समय वाक्य (owner): fields show their report sentence while typed in
            <LiveTemplateProvider template={format?.vivran ?? ''} title={format?.title} extra={autoValues}>
              {/* (the "नीचे दिए क्षेत्र भरें" heading was removed — owner: it said nothing the boxes don't) */}
              {dynamicKeys.filter((key) => isKeyVisible(key, values)).map((key) =>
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
              )}
            </LiveTemplateProvider>
          ) : null}

          {/* Auto-filled global keys — editable (owner): the edit goes into the report, not into the settings */}
          <AutoValuePills
            title={t('format.fill.autoFilledLabel')}
            values={autoValues}
            fallbackLabels={GLOBAL_KEY_LABELS}
            isRequired={isWorkspaceKey}
            onChange={(k, v) => { setAutoValues((prev) => ({ ...prev, [k]: v })); setValue(k, v); }}
          />

          {/* Validation banner */}
          {bannerError ? (
            <View className="bg-destructive/10 rounded-xl px-4 py-3">
              <View className="flex-row items-center gap-2">
                <AlertCircle size={14} color="#DC2626" />
                <Text className="text-sm text-destructive flex-1">{bannerError}</Text>
              </View>
            </View>
          ) : null}

          {/* Insert button */}
          <Pressable
            onPress={handleGenerate}
            disabled={saving}
            className="rounded-xl py-4 items-center justify-center active:opacity-80 mt-2"
            style={{
              backgroundColor: MODULE_COLOR,
              borderCurve: 'continuous',
              opacity: saving ? 0.6 : 1,
            }}
          >
            <Text className="text-white font-bold text-base">
              {saving ? t('format.fill.generating') : isReportMode ? t('prarthnaPatra.fillFormat.btnGenerateReport') : t('prarthnaPatra.fillFormat.btnGenerateAction')}
            </Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>

      <AlertDialog open={showDiscardDialog} onOpenChange={(v) => { if (!v) setShowDiscardDialog(false); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('common.unsavedTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('common.unsavedDesc')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onPress={() => setShowDiscardDialog(false)}>
              <Text>{t('common.stay')}</Text>
            </AlertDialogCancel>
            <AlertDialogAction
              onPress={() => { setShowDiscardDialog(false); if (formatId) saveFillDraft('PP', formatId, mode ?? null, values); router.back(); }}
              className="bg-primary"
            >
              <Text className="text-primary-foreground font-semibold">ड्राफ़्ट रखें</Text>
            </AlertDialogAction>
            <AlertDialogAction
              onPress={() => { setShowDiscardDialog(false); if (formatId) clearFillDraft('PP', formatId, mode ?? null); router.back(); }}
              className="bg-destructive"
            >
              <Text className="text-destructive-foreground font-semibold">{t('common.discard')}</Text>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </View>
    </PPPeopleContext.Provider>
    </FirPeopleContext.Provider>
  );
}
