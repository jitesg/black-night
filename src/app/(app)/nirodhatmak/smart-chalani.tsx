/**
 * ✨ स्मार्ट चालानी (owner) — निरोधात्मक.
 *
 * One rough text (नाम-पता, विवाद, बीट / NCR / मुकदमा …) → "⚡ चालानी बनाएँ" → the AI (Supabase function, key only on the server)
 * splits it — without internet / AI the app's own splitter does — → the right 126/135 format is filled with the app's own
 * template engine → the letters appear in the editor right below (editable, "………" = still to fill) → "✓ सहेजें" adds the card
 * to the निरोधात्मक list (चलानी लंबित, like a karyvahi made from a format). Rules: src/lib/smartChalani.ts.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, KeyboardAvoidingView, Pressable, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { useColorScheme } from 'nativewind';
import { AlertCircle, Sparkles, Zap } from 'lucide-react-native';
import { AppHeader } from '@/components/ui/ds/AppHeader';
import { Input } from '@/components/ui/input';
import { DocumentEditor } from '@/components/common/DocumentEditor';
import { FormSaveBar, FormSection, FormLabel } from '@/components/common/FormParts';
import { THEME } from '@/lib/theme';
import { MODULE_COLORS, ROLES } from '@/lib/designTokens';
import { useWorkspace } from '@/context/WorkspaceContext';
import { appAlert } from '@/lib/appAlert';
import { logger } from '@/lib/logger';
import { getFormatById, getFormatKeys } from '@/lib/db/predefinedFormatRepo';
import { createNirodhatmakKaryvahi, type NirodhatmakType } from '@/lib/db/nirodhatmakRepo';
import { saveReportRecord } from '@/lib/db/reportRecordRepo';
import { lastTehsil, rememberTehsil, tehsilOfVillage } from '@/lib/db/smartChalaniRepo';
import { generateReport } from '@/lib/templateEngine';
import { resolveGlobalKeys, withEmptyWorkspaceKeys, filterDynamicKeys, fillWorkspaceDefault } from '@/lib/globalKeyEngine';
import { htmlToPlainText } from '@/lib/stringUtils';
import { markedToEditorHtml } from '@/lib/reportLayout';
import { cleanFormatTitle } from '@/lib/nirodhatmak/nkCardMeta';
import {
  BLANK, CHALANI_SOURCES, chalaniProblems, chalaniValues, formatIdOf, mergeExtract, ruleExtract, sourceOrDefault,
  type ChalaniExtract, type ChalaniSource,
} from '@/lib/smartChalani';
import { aiSplitChalani } from '@/lib/smartChalaniAi';

const NK = MODULE_COLORS.nk.light;
const EXAMPLE = 'जैसे: प्रथम पक्ष रामपाल पुत्र श्यामलाल उम्र 45 व मोहन पुत्र रामपाल उम्र 22, द्वितीय पक्ष सुरेश पुत्र बाबूलाल उम्र 40, सभी निवासी ग्राम अघौरा, रास्ते से निकलने को लेकर झगड़ा, बीट सूचना GD नं0 23';

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

interface Built {
  source: ChalaniSource;
  formatId: string;
  formatTitle: string;
  html: string;
  marked: string;
  values: Record<string, string>;
  village: string;
  tehsil: string;
  problems: string[];
  aiNote: string;
}

export default function SmartChalaniScreen() {
  const { colorScheme } = useColorScheme();
  const scheme = colorScheme === 'dark' ? 'dark' : 'light';
  const P = THEME[scheme];
  const R = ROLES[scheme];
  const { workspace } = useWorkspace();

  const [text, setText] = useState('');
  const [busy, setBusy] = useState<'' | 'ai' | 'build'>('');
  const [built, setBuilt] = useState<Built | null>(null);
  const [editorHtml, setEditorHtml] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const extractRef = useRef<ChalaniExtract | null>(null);
  const aiNoteRef = useRef('');
  const mountedRef = useRef(true);
  const scrollRef = useRef<ScrollView>(null);
  const editorYRef = useRef(0);
  useEffect(() => () => { mountedRef.current = false; }, []);

  const dirty = !!text.trim() || !!editorHtml;

  /** The split → letters in the editor, with the given source's format. */
  const build = useCallback(async (ex: ChalaniExtract, source: ChalaniSource) => {
    const formatId = formatIdOf(source);
    const [f, keys] = await Promise.all([getFormatById(formatId), getFormatKeys(formatId)]);
    if (!f) throw new Error('format missing');
    const dyn = filterDynamicKeys(keys);
    const { autoValues } = resolveGlobalKeys(f.vivran, workspace);
    const auto = withEmptyWorkspaceKeys(f.vivran, autoValues);
    for (const k of Object.keys(auto)) if (!auto[k]?.trim()) auto[k] = BLANK;
    const defaults: Record<string, string> = {};
    for (const k of dyn) {
      const dv = k.default_value;
      if (dv && !dv.startsWith('@') && !(dv.startsWith('__FROM_') && dv.endsWith('__'))) defaults[k.key_name] = fillWorkspaceDefault(dv, workspace);
    }
    const tehsil = (await tehsilOfVillage(ex.village)) || lastTehsil();
    const values = {
      ...defaults,
      ...chalaniValues(ex, source, { thana: workspace.police_station ?? '', district: workspace.district ?? '', stamp: Date.now(), today: todayIso(), tehsil }),
      ...auto,
    };
    const marked = htmlToPlainText(generateReport(f.vivran, values, dyn, { keepMarkers: true }));
    const html = markedToEditorHtml(marked);
    return {
      source, formatId, formatTitle: f.title, html, marked, values,
      village: ex.village, tehsil, problems: chalaniProblems(ex, source, tehsil), aiNote: aiNoteRef.current,
    } satisfies Built;
  }, [workspace]);

  const show = (b: Built) => {
    setBuilt(b);
    setEditorHtml(b.html);
    // bring the letters into view
    setTimeout(() => scrollRef.current?.scrollTo({ y: Math.max(0, editorYRef.current - 12), animated: true }), 250);
  };

  const handleMake = async () => {
    const t = text.trim();
    if (!t || busy) return;
    setError('');
    if (editorHtml && built) {
      // a चालानी is already below — the officer may have edited it
      const ok = await new Promise<boolean>((res) => appAlert('नई चालानी बनाएँ?', 'नीचे बनी चालानी (और उसमें किए बदलाव) हट जाएगी।', [
        { text: 'रद्द करें', style: 'cancel', onPress: () => res(false) },
        { text: 'हाँ, नई बनाएँ', onPress: () => res(true) },
      ]));
      if (!ok) return;
    }
    try {
      setBusy('ai');
      const rule = ruleExtract(t);
      const ai = await aiSplitChalani(t);
      if (!mountedRef.current) return;
      aiNoteRef.current = ai.data ? '✨ AI से अलग किया' : `बिना AI के अलग किया — ${ai.reason}`;
      const ex = mergeExtract(ai.data, rule);
      extractRef.current = ex;
      setBusy('build');
      const b = await build(ex, sourceOrDefault(ex.source));
      if (mountedRef.current) show(b);
    } catch (e) {
      logger.warn('[SmartChalani] make failed:', e);
      if (mountedRef.current) setError('चालानी नहीं बन सकी — दोबारा कोशिश करें।');
    } finally {
      if (mountedRef.current) setBusy('');
    }
  };

  /** Another source chip → same split, other format. */
  const handleSource = async (source: ChalaniSource) => {
    const ex = extractRef.current;
    if (!ex || busy || source === built?.source) return;
    try {
      setBusy('build');
      const b = await build(ex, source);
      if (mountedRef.current) show(b);
    } catch (e) {
      logger.warn('[SmartChalani] source switch failed:', e);
    } finally {
      if (mountedRef.current) setBusy('');
    }
  };

  const handleSave = async () => {
    if (!built || saving) return;
    if (!htmlToPlainText(editorHtml).trim()) { setError('चालानी खाली है।'); return; }
    setSaving(true);
    setError('');
    try {
      const edited = editorHtml !== built.html;
      await createNirodhatmakKaryvahi({
        proceeding_date: todayIso(),
        village_id: '',
        village_name: built.village,
        proceeding_type: (cleanFormatTitle(built.formatTitle) || built.formatTitle) as NirodhatmakType,
        editor_content: editorHtml.trim(),
        status: 'Active',
        format_id: built.formatId,
        format_title: built.formatTitle,
        values_json: JSON.stringify(built.values),
      });
      rememberTehsil(built.tehsil);
      // "मेरी रिपोर्टें" keeps every report made from a format (only the unedited text carries the layout marks)
      void saveReportRecord({ formatId: built.formatId, formatTitle: built.formatTitle, module: 'NK', markedText: edited ? editorHtml : built.marked, values: built.values }).catch(() => {});
      setText('');
      setEditorHtml('');
      setBuilt(null);
      router.back();
    } catch (e) {
      logger.warn('[SmartChalani] save failed:', e);
      setError('सहेज नहीं सके — दोबारा कोशिश करें।');
    } finally {
      if (mountedRef.current) setSaving(false);
    }
  };

  const leave = useCallback(() => {
    if (!dirty) { router.back(); return; }
    appAlert('चालानी सहेजी नहीं गई', 'बिना सहेजे बाहर जाने पर लिखा हुआ हट जाएगा।', [
      { text: 'यहीं रहें', style: 'cancel' },
      { text: 'बाहर जाएँ', style: 'destructive', onPress: () => router.back() },
    ]);
  }, [dirty]);

  useFocusEffect(useCallback(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { if (!dirty) return false; leave(); return true; });
    return () => sub.remove();
  }, [dirty, leave]));

  const makeLabel = busy === 'ai' ? 'AI से अलग हो रहा है…' : busy === 'build' ? 'चालानी बन रही है…' : built ? '⚡ फिर से बनाएँ' : '⚡ चालानी बनाएँ';

  return (
    <View style={{ flex: 1, backgroundColor: P.background }}>
      <AppHeader title="स्मार्ट चालानी" subtitle="धारा 126/135 BNSS · निरोधात्मक" onBack={leave} />
      <KeyboardAvoidingView behavior={process.env.EXPO_OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView ref={scrollRef} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
          <FormSection no={1} title="विवरण लिखें या बोलें" accent={NK}>
            <FormLabel label="नाम-पता, विवाद और मामला कहाँ से (बीट / NCR / मुकदमा …)" />
            <Input
              type="multiline"
              autoGrow
              value={text}
              onChangeText={(v) => { setText(v); setError(''); }}
              placeholder={EXAMPLE}
              clearCopy
              maxLength={2000}
              accessibilityLabel="चालानी का विवरण"
            />
            <Text style={{ fontSize: 13, color: P.mutedForeground, marginTop: 6 }}>
              🎤 keyboard के माइक से बोलकर भी लिख सकते हैं।
            </Text>
            <Pressable
              onPress={handleMake}
              disabled={!text.trim() || !!busy}
              accessibilityRole="button"
              accessibilityLabel="चालानी बनाएँ"
              style={{
                marginTop: 14, minHeight: 48, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
                backgroundColor: P.primary, opacity: !text.trim() || busy ? 0.5 : 1,
              }}
            >
              {busy ? <ActivityIndicator size="small" color={P.primaryForeground} /> : <Zap size={18} color={P.primaryForeground} />}
              <Text style={{ fontSize: 15, fontWeight: '700', color: P.primaryForeground }}>{makeLabel}</Text>
            </Pressable>
          </FormSection>

          {built ? (
            <View onLayout={(e) => { editorYRef.current = e.nativeEvent.layout.y; }}>
              <FormSection no={2} title="बनी हुई चालानी" accent={NK}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                  <Sparkles size={14} color={R.successText} />
                  <Text style={{ flex: 1, fontSize: 13, color: R.successText }}>{built.aiNote}</Text>
                </View>

                <FormLabel label="प्रारूप (मामला कहाँ से)" />
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                  {CHALANI_SOURCES.map((s) => {
                    const on = s.id === built.source;
                    return (
                      <Pressable
                        key={s.id}
                        onPress={() => handleSource(s.id)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: on }}
                        style={{
                          minHeight: 36, paddingHorizontal: 12, borderRadius: 8, justifyContent: 'center',
                          backgroundColor: on ? R.primaryContainer : 'transparent', borderWidth: 1, borderColor: on ? R.primaryContainer : R.outlineVariant,
                        }}
                      >
                        <Text style={{ fontSize: 13, fontWeight: on ? '700' : '500', color: on ? R.onPrimaryContainer : P.foreground }}>
                          {on ? '✓ ' : ''}{s.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                {built.problems.length ? (
                  <View style={{ backgroundColor: R.warningContainer, borderRadius: 12, padding: 12, marginBottom: 12, gap: 2 }}>
                    <Text style={{ fontSize: 13, fontWeight: '700', color: R.onWarningContainer }}>एक बार देख लें:</Text>
                    {built.problems.map((p) => (
                      <Text key={p} style={{ fontSize: 13, color: R.onWarningContainer }}>• {p}</Text>
                    ))}
                    <Text style={{ fontSize: 12, color: R.onWarningContainer, marginTop: 4 }}>पत्र में “{BLANK}” वाली जगह पर tap करके भरें।</Text>
                  </View>
                ) : null}

                <DocumentEditor
                  value={editorHtml}
                  onChangeText={setEditorHtml}
                  title={built.formatTitle}
                  placeholder="चालानी यहाँ दिखेगी"
                  accessibilityLabel="बनी हुई चालानी"
                  blankFill
                />
              </FormSection>
            </View>
          ) : null}

          {error ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: R.errorContainer, borderRadius: 12, padding: 12, marginTop: 12 }}>
              <AlertCircle size={14} color={R.onErrorContainer} />
              <Text style={{ flex: 1, fontSize: 13, color: R.onErrorContainer }}>{error}</Text>
            </View>
          ) : null}
        </ScrollView>
        {built ? (
          <FormSaveBar label={saving ? 'सहेज रहे हैं…' : '✓ सहेजें — निरोधात्मक में जोड़ें'} onPress={handleSave} disabled={saving || !!busy} />
        ) : null}
      </KeyboardAvoidingView>
    </View>
  );
}
