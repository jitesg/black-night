/**
 * Nyayalay Fill Format Screen
 *
 * Fills dynamic keys for a selected Predefine Format template, generates
 * report content, stores it in nyayalayDraftStore, and navigates back to
 * the report editor.
 *
 * Params:
 *   formatId  – the selected PredefinedFormat id
 *   docId     – the nyayalay document id (passed through for context)
 */
import { htmlToPlainText } from '@/lib/stringUtils';
import { AutoValuePills, AUTO_PILL_LABELS_HI } from '@/components/formats/AutoValuePills';
import { roleConfigOf } from '@/lib/ppPeople';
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
  getFormatById,
  getFormatKeys,
  type PredefinedFormat,
  type FormatKey,
} from '@/lib/db/predefinedFormatRepo';
import { getNyayalayDocWithDetails } from '@/lib/db/nyayalayRepo';
import { generateReport } from '@/lib/templateEngine';
import { resolveGlobalKeys, filterDynamicKeys, fillWorkspaceDefault, GLOBAL_KEY_LABELS, resolveNyayalayKeys, NYAYALAY_KEY_LABELS, emptyWorkspaceKeys, isWorkspaceKey, withEmptyWorkspaceKeys } from '@/lib/globalKeyEngine';
import { validateRequiredFields, clearFieldError } from '@/lib/templateValidation';
import { FormatKeyInput, keyHint } from '@/components/ui/input';
import { LiveTemplateProvider } from '@/components/formats/LiveSentence';
import { AccusedGroupInput, initAccusedGroup } from '@/components/ui/AccusedGroupInput';
import { PersonGroupInput, initPersonGroup } from '@/components/ui/PersonGroupInput';
import { saveReportRecord } from '@/lib/db/reportRecordRepo';
import { clearFillDraft, loadFillDraft, saveFillDraft } from '@/lib/fillDraft';
import { DraftResumeBanner } from '@/components/common/DraftResumeBanner';
import { applyPickedFir, resolveContextDefaults } from '@/lib/contextDefaultResolver';
import type { FIR } from '@/lib/db/firRepo';
import { useWorkspace } from '@/context/WorkspaceContext';
import { nyayalayDraftStore } from '@/lib/nyayalayDraftStore';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { AppHeader } from '@/components/ui/ds/AppHeader';

const MODULE_COLOR = '#1D4ED8';

export default function NyayalayFillFormatScreen() {
  const { t } = useTranslation();
  const { formatId, docId } = useLocalSearchParams<{ formatId: string; docId: string }>();
  const { workspace } = useWorkspace();

  const [format, setFormat] = useState<PredefinedFormat | null>(null);
  const [dynamicKeys, setDynamicKeys] = useState<FormatKey[]>([]);
  const [values, setValues] = useState<Record<string, string>>({});
  // person / accused cards report whether they are filled correctly (like the प्रार्थना पत्र fill screen)
  const [groupValid, setGroupValid] = useState<Record<string, boolean>>({});
  const [initialValues, setInitialValues] = useState<Record<string, string>>({});
  const [pickedFir, setPickedFir] = useState<FIR | null>(null);
  const pickedValuesRef = useRef<Record<string, string>>({});
  const [autoValues, setAutoValues] = useState<Record<string, string>>({});
  const [nyayalayAutoValues, setNyayalayAutoValues] = useState<Record<string, string>>({});
  const [missingWorkspaceFields, setMissingWorkspaceFields] = useState<string[]>([]);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [bannerError, setBannerError] = useState('');
  const [saving, setSaving] = useState(false);
  const [showDiscardDialog, setShowDiscardDialog] = useState(false);
  // Saved half-filled draft — offered by a button, never filled in by itself (owner).
  const [pendingDraft, setPendingDraft] = useState<Record<string, string> | null>(null);

  const scrollRef = useRef<ScrollView>(null);
  const fieldRefs = useRef<Record<string, View | null>>({});

  // Snapshot workspace scalars once so the object reference never changes
  // between renders — prevents useFocusEffect from re-firing on every keystroke.
  const wsStateRef = useRef(workspace.state);
  const wsDistrictRef = useRef(workspace.district);
  const wsPoliceStationRef = useRef(workspace.police_station);
  const wsOfficerNameRef = useRef(workspace.officer_name);
  // Keep refs in sync with the latest workspace values
  wsStateRef.current = workspace.state;
  wsDistrictRef.current = workspace.district;
  wsPoliceStationRef.current = workspace.police_station;
  wsOfficerNameRef.current = workspace.officer_name;

  useFocusEffect(useCallback(() => {
    if (!formatId) return;
    (async () => {
      const [f, k, d] = await Promise.all([
        getFormatById(formatId),
        getFormatKeys(formatId),
        docId ? getNyayalayDocWithDetails(docId) : Promise.resolve(null),
      ]);
      if (!f) return;
      setFormat(f);

      // Step 1a: Workspace global keys — read from refs to avoid stale closure
      const wsSnapshot = {
        state: wsStateRef.current,
        district: wsDistrictRef.current,
        police_station: wsPoliceStationRef.current,
        officer_name: wsOfficerNameRef.current,
      } as typeof workspace;
      const { autoValues: wsResolved, missingWorkspaceFields: missing } =
        resolveGlobalKeys(f.vivran, wsSnapshot);
      // an empty setting still gets its (required) box at the bottom of the form
      setAutoValues(withEmptyWorkspaceKeys(f.vivran, wsResolved));
      setMissingWorkspaceFields(missing);

      // Step 1b: Nyayalay document auto-fill keys
      const nylResolved = d ? resolveNyayalayKeys(f.vivran, d) : {};
      setNyayalayAutoValues(nylResolved);

      // Step 2: dynamic keys (excludes both global and nyayalay keys)
      const dynKeys = filterDynamicKeys(k) as FormatKey[];
      setDynamicKeys(dynKeys);

      const defaults: Record<string, string> = {};
      for (const key of dynKeys) {
        if (key.field_type === 'accused_group') defaults[key.key_name] = initAccusedGroup();
        else if (key.field_type === 'person_group') defaults[key.key_name] = initPersonGroup();
        else if (literalDefault(key.default_value)) defaults[key.key_name] = fillWorkspaceDefault(literalDefault(key.default_value), wsSnapshot);
      }
      // Merge order: defaults < workspace < nyayalay (most specific wins)
      const merged = { ...defaults, ...wsResolved, ...nylResolved };
      setValues(merged);
      setInitialValues(merged);
      setFieldErrors({});
      setGroupValid({});
      setBannerError('');
      setPendingDraft(await loadFillDraft('Nyayalay', formatId, docId));
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formatId, docId]));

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
    const invalidGroups = Object.entries(groupValid).filter(([k, valid]) =>
      !valid && dynamicKeys.some((key) => key.key_name === k && isKeyVisible(key, values)));
    if (invalidGroups.length > 0) {
      setBannerError(t('format.fill.errorGroupInvalid'));
      return;
    }
    const { fieldErrors: errs, firstErrorKey, hasErrors } = validateRequiredFields(dynamicKeys, values);
    if (hasErrors) {
      setFieldErrors(errs);
      setBannerError(t('nyayalay.format.fillMandatoryFieldsError'));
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
      // same report WITH the layout marks → A4 / .doc keep the format's look (owner)
      const markedRaw = generateReport(format.vivran, values, dynamicKeys, { keepMarkers: true });
      const markedText = htmlToPlainText(markedRaw);
      clearFillDraft('Nyayalay', format.id, docId);
      void saveReportRecord({ formatId: format.id, formatTitle: format.title, module: 'Nyayalay', markedText: markedRaw, values });
      nyayalayDraftStore.set({
        generatedText,
        formatTitle: format.title,
        formatId: format.id,
        markedText,
      });
      // Two backs: skip select-format.tsx and land directly on report.tsx,
      // which reads nyayalayDraftStore.consume() in its useFocusEffect.
      // (Same "skip-intermediate" pattern used in report.tsx handleFinalSave.)
      router.back();
      router.back();
    } catch {
      setBannerError(t('nyayalay.format.generateFailed'));
    } finally {
      setSaving(false);
    }
  };

  if (!format) {
    return (
      <View className="flex-1 bg-background items-center justify-center">
        <Text className="text-muted-foreground text-sm">{t('nyayalay.format.loadingTemplate')}</Text>
      </View>
    );
  }

  const allAutoFilled = { ...autoValues, ...nyayalayAutoValues };
  const allAutoFilledKeys = Object.keys(allAutoFilled);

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
    <View className="flex-1 bg-background">
      <AppHeader
        title={format.title}
        subtitle={t('nyayalay.format.fillSubtitle')}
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
            onDiscard={() => { setPendingDraft(null); if (formatId) clearFillDraft('Nyayalay', formatId, docId); }}
          />
        ) : null}
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 20, gap: 20, paddingBottom: 64 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Missing workspace banner */}
          {missingWorkspaceFields.length > 0 && (
            <View className="rounded-xl px-4 py-3 gap-2"
              style={{ backgroundColor: '#FEF3C7', borderWidth: 1, borderColor: '#FCD34D' }}>
              <View className="flex-row items-center gap-2">
                <Settings2 size={14} color="#92400E" />
                <Text className="text-xs font-semibold text-amber-900 flex-1">
                  {t('nyayalay.format.workspaceIncompleteTitle')}
                </Text>
              </View>
              <Text className="text-xs text-amber-800 leading-4">
                {t('nyayalay.format.autoFillNeeds')}{' '}
                <Text className="font-semibold">{missingWorkspaceFields.join(', ')}</Text>
              </Text>
              <Pressable
                onPress={() => router.push('/(app)/workspace-setup' as never)}
                className="self-start mt-0.5 active:opacity-70"
              >
                <Text className="text-xs font-bold text-amber-900 underline">
                  {t('nyayalay.format.goToWorkspaceSetup')}
                </Text>
              </Pressable>
            </View>
          )}

          {/* Dynamic fields */}
          {dynamicKeys.length === 0 && allAutoFilledKeys.length === 0 ? (
            <View className="items-center py-10 gap-3">
              <AlertCircle size={28} color="#9CA3AF" />
              <Text className="text-sm text-muted-foreground text-center">
                {t('nyayalay.format.noVariableFields')}
              </Text>
            </View>
          ) : dynamicKeys.length > 0 ? (
            // टाइप करते समय वाक्य (owner): fields show their report sentence while typed in
            <LiveTemplateProvider template={format?.vivran ?? ''} title={format?.title} extra={allAutoFilled}>
              <Text className="text-xs text-muted-foreground font-medium uppercase tracking-wider">
                {t('nyayalay.format.fillRequiredDetails')}
              </Text>
              {dynamicKeys.filter((key) => isKeyVisible(key, values)).map((key) =>
                key.field_type === 'accused_group' ? (
                  <View key={key.id} ref={(r) => { fieldRefs.current[key.key_name] = r; }}>
                    <AccusedGroupInput
                      hint={keyHint(key.dropdown_options)}
                      showStatus={format?.vivran.includes(`{{${key.key_name}#`) ?? false}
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

          {/* Auto-filled keys (workspace + nyayalay document combined) — editable (owner); edits go into the report only */}
          <AutoValuePills
            title={t('nyayalay.format.autoFilledFromDoc')}
            values={allAutoFilled}
            fallbackLabels={{ ...GLOBAL_KEY_LABELS, ...NYAYALAY_KEY_LABELS }}
            isRequired={isWorkspaceKey}
            onChange={(k, v) => {
              if (k in nyayalayAutoValues) setNyayalayAutoValues((prev) => ({ ...prev, [k]: v }));
              else setAutoValues((prev) => ({ ...prev, [k]: v }));
              setValue(k, v);
            }}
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

          {/* Generate button */}
          <Pressable
            onPress={handleGenerate}
            disabled={saving}
            className="rounded-xl py-4 items-center justify-center active:opacity-80 mt-2"
            style={{ backgroundColor: MODULE_COLOR, borderCurve: 'continuous', opacity: saving ? 0.6 : 1 }}
          >
            <Text className="text-white font-bold text-base">
              {saving ? t('nyayalay.format.generating') : t('nyayalay.format.generateReport')}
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
              <Text>{t('nyayalay.dialog.continueEditing')}</Text>
            </AlertDialogCancel>
            <AlertDialogAction
              onPress={() => { setShowDiscardDialog(false); if (formatId) saveFillDraft('Nyayalay', formatId, docId, values); router.back(); }}
              className="bg-primary"
            >
              <Text className="text-primary-foreground font-semibold">ड्राफ़्ट रखें</Text>
            </AlertDialogAction>
            <AlertDialogAction
              onPress={() => { setShowDiscardDialog(false); if (formatId) clearFillDraft('Nyayalay', formatId, docId); router.back(); }}
              className="bg-destructive"
            >
              <Text className="text-destructive-foreground font-semibold">{t('common.discard')}</Text>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </View>
    </FirPeopleContext.Provider>
  );
}
