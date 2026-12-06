/**
 * add-case-diary.tsx — Case Diary header creation / edit screen.
 *
 * Flow:
 *   1. Fill basic info: Preparation Date, Start/End Time, Places Visited
 *   2. Tap "Save Case Diary"
 *        Create mode → creates diary, navigates to view-case-diary where
 *                       "Add Entry" (Karyvahi / Narrative) is immediately visible.
 *        Edit mode   → updates header, navigates back.
 *
 * Karyvahi / Narrative entries are added exclusively via the "Add Entry"
 * button in view-case-diary.tsx → add-case-diary-karyvahi.tsx, which
 * correctly calls addExecution() and updates execution_count.
 * The old inline "Add Karyvahi" draft flow is removed (v250).
 */
import { checkDiaryTime, newDiaryDefaultDate } from '@/lib/caseDiaryTime';
import { useState, useEffect, useRef, useCallback } from 'react';
import {
  BackHandler, View, Text, ScrollView, Pressable, KeyboardAvoidingView, ActivityIndicator,
} from 'react-native';
import { useLocalSearchParams, router, useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Plus, X, AlertCircle, MapPin } from 'lucide-react-native';
import { DateField as SharedDateField } from '@/components/common/DateField';
import {
  createCaseDiary, updateCaseDiary, getCaseDiaryById, getCaseDiariesByFIR,
  serializePlaces, deserializePlaces,
  type CaseDiary,
} from '@/lib/db/caseDiaryRepo';
import { Input } from '@/components/ui/input';
import { AppHeader } from '@/components/ui/ds/AppHeader';
import {
  AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle,
  AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction,
} from '@/components/ui/alert-dialog';
import { useFIRContext } from '@/context/FIRContext';
import { recordFieldValues, FIELD_KEYS } from '@/lib/db/fieldValueHistoryRepo';
import { getFIRById, type FIR } from '@/lib/db/firRepo';
import { FirBasisCard } from '@/components/caseDiary/FirBasisCard';
import { isoToDmy } from '@/lib/dateDisplay';
import { FormSection, FormLabel, FormSaveBar } from '@/components/common/FormParts';
import { MODULE_COLORS } from '@/lib/designTokens';
import { useColorScheme } from 'nativewind';
import { THEME } from '@/lib/theme';

// M3 चरण 5 क (owner, form "B"): two numbered cards — 1 तारीख व समय, 2 दौरे के स्थान (+ quick chips) — and the green save bar.
const ACCENT = MODULE_COLORS.fir.light;
/** Quick place chips always offered first (owner, form B); places of this मुकदमा's earlier diaries follow. */
const QUICK_PLACES = ['थाना कार्यालय', 'घटना स्थल'];
const MAX_QUICK = 6;

// ─── UI helpers ───────────────────────────────────────────────────────────────

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  const required = /\*\s*$/.test(label);
  return (
    <View>
      <FormLabel label={label.replace(/\s*\*+\s*$/, '')} required={required} />
      {children}
    </View>
  );
}

/** Date box (shared DateField — audit step 4); the label keeps this screen's own label style. */
function DateField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <Field label={label}>
      <SharedDateField value={value} onChange={onChange} pickerTitle={label.replace(/\s*\*+\s*$/, '')} />
    </Field>
  );
}

// ─── Places Visited ───────────────────────────────────────────────────────────

function PlacesField({ places, onChange, quick }: { places: string[]; onChange: (p: string[]) => void; quick: string[] }) {
  const { t } = useTranslation();
  const { colorScheme } = useColorScheme();
  const P = THEME[colorScheme === 'dark' ? 'dark' : 'light'];
  const acc = MODULE_COLORS.fir[colorScheme === 'dark' ? 'dark' : 'light'];
  const [input, setInput] = useState('');
  const add = (raw: string) => {
    const v = raw.trim();
    if (v && !places.includes(v)) onChange([...places, v]);
  };
  const addPlace = () => { add(input); setInput(''); };
  const chips = quick.filter((q) => !places.includes(q)).slice(0, MAX_QUICK);
  return (
    <View>
      <View className="flex-row gap-2">
        <Input
          placeholder={t('fir.addCaseDiary.addPlacePlaceholder')}
          value={input}
          onChangeText={setInput}
          onSubmitEditing={addPlace}
          returnKeyType="done"
          containerStyle={{ flex: 1 }}
        />
        <Pressable
          onPress={addPlace}
          accessibilityRole="button"
          accessibilityLabel={t('fir.addCaseDiary.addPlacePlaceholder')}
          style={{ width: 48, height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: ACCENT }}
        >
          <Plus size={20} color="#fff" />
        </Pressable>
      </View>
      {places.length > 0 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
          {places.map((p) => (
            <View
              key={p}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: P.secondary, borderRadius: 999, paddingLeft: 10, paddingRight: 4, paddingVertical: 2 }}
            >
              <MapPin size={12} color={P.mutedForeground} />
              <Text textBreakStrategy="simple" numberOfLines={1} style={{ fontSize: 13, color: P.foreground }}>{p}</Text>
              <Pressable
                onPress={() => onChange(places.filter((x) => x !== p))}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={`${p} हटाएँ`}
                style={{ width: 28, height: 28, alignItems: 'center', justifyContent: 'center' }}
              >
                <X size={13} color={P.mutedForeground} />
              </Pressable>
            </View>
          ))}
        </View>
      )}
      {chips.length > 0 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
          {chips.map((q) => (
            <Pressable
              key={q}
              onPress={() => add(q)}
              hitSlop={4}
              accessibilityRole="button"
              accessibilityLabel={`${q} जोड़ें`}
              style={{ borderWidth: 1, borderStyle: 'dashed', borderColor: acc, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 }}
            >
              <Text textBreakStrategy="simple" numberOfLines={1} style={{ fontSize: 13, fontWeight: '600', color: acc }}>+ {q}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

// ─── Main Screen ──────────────────────────────────────────────────────────────

export default function AddCaseDiaryScreen() {
  const { firId: paramFirId, diaryId: paramDiaryId } =
    useLocalSearchParams<{ firId: string; diaryId?: string }>();
  const { activeFirId } = useFIRContext();

  const firId  = paramFirId?.trim() || activeFirId?.trim() || '';
  const isEdit = !!paramDiaryId;
  const { t } = useTranslation();

  // New diary: today's date is filled in (can be changed).
  const [prepDate, setPrepDate]   = useState(() => {
    if (paramDiaryId) return '';
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime]     = useState('');
  const [places, setPlaces]       = useState<string[]>([]);
  const [diaryNumber, setDiaryNumber] = useState<number | null>(null);
  const [fir, setFir] = useState<FIR | null>(null);
  const [isFirstDiary, setIsFirstDiary] = useState(false);
  // places of this मुकदमा's other diaries, newest first (quick chips)
  const [pastPlaces, setPastPlaces] = useState<string[]>([]);

  const [diary, setDiary]   = useState<CaseDiary | null>(null);
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving]   = useState(false);
  const [error, setError]     = useState('');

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

  // Load existing diary header (edit mode) or compute next diary number (create mode)
  useEffect(() => {
    if (!firId) return;
    (async () => {
      try {
        const [firRecord, allDiaries] = await Promise.all([
          getFIRById(firId),
          getCaseDiariesByFIR(firId),
        ]);
        if (firRecord) setFir(firRecord);
        const seen: string[] = [];
        [...allDiaries]
          .filter((d) => d.id !== paramDiaryId)
          .sort((a, b) => b.created_at - a.created_at)
          .forEach((d) => deserializePlaces(d.places_visited).forEach((p) => { if (p && !seen.includes(p)) seen.push(p); }));
        setPastPlaces(seen);
        if (isEdit && paramDiaryId) {
          const sorted = [...allDiaries].sort((a, b) => a.created_at - b.created_at);
          const pos = sorted.findIndex((d) => d.id === paramDiaryId);
          setDiaryNumber(pos >= 0 ? pos + 1 : allDiaries.length);
          const d = await getCaseDiaryById(paramDiaryId);
          if (d) {
            setDiary(d);
            setPrepDate(d.preparation_date ?? '');
            setStartTime(d.start_time ?? '');
            setEndTime(d.end_time ?? '');
            setPlaces(deserializePlaces(d.places_visited));
          }
        } else {
          setDiaryNumber(allDiaries.length + 1);
          // पहली केस डायरी: तारीख = FIR दर्ज होने (सूचना) की तारीख (owner)
          if (allDiaries.length === 0 && !isDirty.current) {
            setPrepDate((cur) => newDiaryDefaultDate(0, firRecord, cur));
          }
          setIsFirstDiary(allDiaries.length === 0);
        }
      } catch { /* ignore */ }
      finally { setLoading(false); }
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firId]);

  // Save: create or update header, then navigate directly to view-case-diary
  // so "Add Entry" is immediately visible without any re-open.
  const handleSave = async () => {
    if (!prepDate) { setError(t('fir.addCaseDiary.errorPrepDate')); return; }

    // ── Chronology validation ────────────────────────────────────────────────
    setSaving(true);
    try {
      const [fir, allDiaries] = await Promise.all([
        getFIRById(firId),
        getCaseDiariesByFIR(firId),
      ]);
      const sorted = [...allDiaries].sort((a, b) => a.created_at - b.created_at);
      const newPrepDate = new Date(prepDate);

      // Check 1: CD date must be >= FIR date_of_information
      if (fir?.date_of_information) {
        if (newPrepDate < new Date(fir.date_of_information)) {
          setError(`केस डायरी की तारीख एफआईआर दर्ज तारीख (${isoToDmy(fir.date_of_information)}) से पहले नहीं हो सकती।`);
          setSaving(false);
          return;
        }
      }

      // Check 1b: on the FIR date, the diary time must not be before the FIR time (owner)
      const timeErr = checkDiaryTime(prepDate, startTime, endTime, fir);
      if (timeErr) {
        setError(timeErr);
        setSaving(false);
        return;
      }

      // Check 2: new CD must be >= last existing CD
      if (!isEdit && sorted.length > 0) {
        const lastDiary = sorted[sorted.length - 1];
        if (lastDiary.preparation_date && newPrepDate < new Date(lastDiary.preparation_date)) {
          setError(`तारीख पिछली केस डायरी (${isoToDmy(lastDiary.preparation_date)}) की तारीख से पहले नहीं हो सकती।`);
          setSaving(false);
          return;
        }
      } else if (isEdit && diary?.id) {
        // Edit: must not be earlier than previous CD in sorted sequence
        const currentIndex = sorted.findIndex((d) => d.id === diary.id);
        if (currentIndex > 0) {
          const prevDiary = sorted[currentIndex - 1];
          if (prevDiary.preparation_date && newPrepDate < new Date(prevDiary.preparation_date)) {
            setError(`तारीख CD-${currentIndex} (${isoToDmy(prevDiary.preparation_date)}) से पहले नहीं हो सकती।`);
            setSaving(false);
            return;
          }
        }
      }
    } catch {
      // Non-critical: if fetch fails, skip chronology check and allow save
    }
    // ── End chronology validation ────────────────────────────────────────────

    setError('');
    // setSaving(true) already called above; keep it set through the save
    try {
      let activeDiaryId: string;
      if (isEdit && diary?.id) {
        await updateCaseDiary(diary.id, {
          preparation_date: prepDate,
          start_time: startTime || undefined,
          end_time: endTime || undefined,
          places_visited: places.length ? serializePlaces(places) : undefined,
        });
        activeDiaryId = diary.id;
      } else {
        const newDiary = await createCaseDiary({
          fir_id: firId,
          preparation_date: prepDate,
          start_time: startTime || undefined,
          end_time: endTime || undefined,
          places_visited: places.length ? serializePlaces(places) : undefined,
        });
        activeDiaryId = newDiary.id;
      }
      if (isEdit) {
        // Edit mode: simply pop back to view-case-diary (already in stack below us).
        router.back();
      } else {
        // Create mode: replace so pressing Back from view-case-diary goes to
        // the case-diary list, not back to an empty creation form.
        router.replace({
          pathname: '/(app)/mukadma/[firId]/view-case-diary' as never,
          params: { firId, diaryId: activeDiaryId },
        });
      }

      // ── Record place names for autocomplete (fire-and-forget) ───────────
      if (places.length > 0) {
        (async () => {
          try {
            await recordFieldValues(FIELD_KEYS.address, places);
          } catch { /* non-critical */ }
        })();
      }
    } catch {
      setError(t('fir.addCaseDiary.errorSaveFailed'));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <View className="flex-1 bg-background items-center justify-center">
        <ActivityIndicator size="large" color={ACCENT} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      behavior={process.env.EXPO_OS === 'ios' ? 'padding' : process.env.EXPO_OS === 'web' ? undefined : 'height'}
      className="flex-1 bg-background"
    >
      {/* ── Discard-changes confirmation ──────────────────────────────────── */}
      <AlertDialog open={showDiscardDialog} onOpenChange={setShowDiscardDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('fir.addCaseDiary.discardTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('fir.addCaseDiary.discardDesc')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onPress={() => setShowDiscardDialog(false)}>
              {t('fir.addCaseDiary.discardCancel')}
            </AlertDialogCancel>
            <AlertDialogAction onPress={() => { setShowDiscardDialog(false); router.back(); }}>
              {t('fir.addCaseDiary.discardConfirm')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AppHeader
        title={isEdit ? t('fir.addCaseDiary.titleEdit') : t('fir.addCaseDiary.titleNew')}
        subtitle={diaryNumber !== null
          ? `${t('fir.addCaseDiary.subtitle')} · ${t('fir.caseDiary.diaryNo')} ${String(diaryNumber).padStart(2, '0')}`
          : t('fir.addCaseDiary.subtitle')}
        onBack={handleBackPress}
      />

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 24 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* ── FIR आधार Collapsible Card ────────────────────────────────────── */}
        <FirBasisCard fir={fir} />

        {error ? (
          <View className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 flex-row items-center gap-2 mt-3">
            <AlertCircle size={14} color="#DC2626" />
            <Text className="text-sm text-destructive flex-1">{error}</Text>
          </View>
        ) : null}

        <FormSection no={1} title={t('fir.addCaseDiary.sectionDateTime')} accent={ACCENT}>
          <View style={{ gap: 14 }}>
            <DateField label={t('fir.addCaseDiary.fieldPrepDate')} value={prepDate} onChange={(v) => { isDirty.current = true; setPrepDate(v); }} />
            {!isEdit && isFirstDiary && fir?.date_of_information ? (
              <Text className="text-xs text-muted-foreground" style={{ marginTop: -8 }}>
                पहली केस डायरी — तारीख मुकदमा दर्ज होने की तारीख से भरी गयी
                {fir.time_of_information ? ` (समय ${fir.time_of_information} से पहले का समय नहीं चलेगा)` : ''}
              </Text>
            ) : null}
            <View className="flex-row gap-3">
              <View className="flex-1">
                <Field label={t('fir.addCaseDiary.fieldStartTime')}>
                  <Input type="time" value={startTime} onChangeText={(v) => { isDirty.current = true; setStartTime(v); }} />
                </Field>
              </View>
              <View className="flex-1">
                <Field label={t('fir.addCaseDiary.fieldEndTime')}>
                  <Input type="time" value={endTime} onChangeText={(v) => { isDirty.current = true; setEndTime(v); }} />
                </Field>
              </View>
            </View>
          </View>
        </FormSection>

        <FormSection no={2} title={t('fir.addCaseDiary.fieldPlaces')} accent={ACCENT}>
          <PlacesField
            places={places}
            onChange={(p) => { isDirty.current = true; setPlaces(p); }}
            quick={[...QUICK_PLACES, ...pastPlaces.filter((p) => !QUICK_PLACES.includes(p))]}
          />
        </FormSection>

        {/* Guidance note: entries are added in view-case-diary */}
        <View className="bg-secondary rounded-2xl px-4 py-3 mt-3.5" style={{ borderCurve: 'continuous' }}>
          <Text className="text-xs text-muted-foreground leading-5">
            <Text className="font-semibold text-foreground">{t('fir.addCaseDiary.nextStepTitle')}</Text>
            {' — '}{t('fir.addCaseDiary.nextStepDesc')}{' '}
            <Text className="font-semibold text-foreground">{t('fir.addCaseDiary.nextStepHighlight')}</Text>
          </Text>
        </View>
      </ScrollView>

      <FormSaveBar
        label={saving ? t('fir.addCaseDiary.saving') : `✓ ${t('fir.addCaseDiary.save')}`}
        onPress={handleSave}
        disabled={saving}
      />
    </KeyboardAvoidingView>
  );
}
