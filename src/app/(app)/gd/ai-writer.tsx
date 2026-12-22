/**
 * ✨ AI से GD लिखें (owner, sample 1A 2A 3A 4A) — the owner's gd-entry-writer skill inside the GD module.
 *
 * 1 GD type first (6 tiles) → only that type's guide parts go to the AI (quicker, cheaper).
 *   The officer's पद / नाम / थाना / जनपद come from the settings (green strip, "बदलें" = this GD only).
 *   An open रवानगी (no वापसी yet) is shown and sent: a वापसी repeats its work (4A); any other type gets its वापसी first (4B — two GDs).
 * 2 the event in a few words (typed or spoken) → "✨ GD लिखें" → the Supabase function ai-gd-writer (key only on the server).
 * 3 the entries (each editable), then "जोड़ी गयी बातें" · "पुष्टि नहीं हुई" · "सुधार संकेत" cards (3A), "🔄 क्या ठीक करना है?" →
 *   "दोबारा लिखवाएँ"; "✓ GD सहेजें" adds them to the GD list in order (the add screen's रवानगी → वापसी rule is kept).
 * Rules: src/lib/gdAi.ts (pure), call: src/lib/gdAiClient.ts.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, KeyboardAvoidingView, Pressable, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { useColorScheme } from 'nativewind';
import { AlertCircle, Check, ChevronDown, ChevronUp, PenLine, RefreshCw, Sparkles } from 'lucide-react-native';
import { AppHeader } from '@/components/ui/ds/AppHeader';
import { Input } from '@/components/ui/input';
import { FormSaveBar, FormSection, FormLabel } from '@/components/common/FormParts';
import { THEME } from '@/lib/theme';
import { MODULE_COLORS, ROLES } from '@/lib/designTokens';
import { useWorkspace } from '@/context/WorkspaceContext';
import { appAlert } from '@/lib/appAlert';
import { logger } from '@/lib/logger';
import { htmlToPlainText } from '@/lib/stringUtils';
import { countBlanks } from '@/lib/infoCopy';
import { hhmm, isOutsideRawangi, type OpenRawangi } from '@/lib/rawangiAlert';
import { createGdEntry, getGdById, getOpenRawangis } from '@/lib/db/gdRepo';
import {
  GD_AI_KINDS, entryText, kindDef, needsWapsiFirst, pairProblem, splitEntryText,
  type GdAiAnswer, type GdAiEntry, type GdAiKind, type GdKindType,
} from '@/lib/gdAi';
import { aiWriteGd, type GdAiOfficer } from '@/lib/gdAiClient';

const FIX_EXAMPLE = 'जैसे: हमराह में का0 राजेश को भी जोड़ो';
const RANK = 'उ0नि0';
type OfficerKey = keyof GdAiOfficer;
const OFFICER_FIELDS: readonly { key: OfficerKey; label: string }[] = [
  { key: 'rank', label: 'पद (छोटा रूप, जैसे उ0नि0)' },
  { key: 'name', label: 'अधिकारी का नाम' },
  { key: 'thana', label: 'थाना' },
  { key: 'district', label: 'जनपद' },
];

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** One entry on screen: its list type + the editable text (heading line, then body). */
interface DraftEntry { gdType: GdKindType; text: string }
const toDraft = (e: GdAiEntry): DraftEntry => ({ gdType: e.gdType, text: entryText(e) });
const fromDraft = (d: DraftEntry): GdAiEntry => ({ gdType: d.gdType, ...splitEntryText(d.text) });
const wait = (ms: number) => new Promise((res) => setTimeout(res, ms));

type Scheme = 'light' | 'dark';
interface Colors { P: (typeof THEME)[Scheme]; R: (typeof ROLES)[Scheme] }

function BigButton({ c, label, onPress, disabled, loading, tonal, icon }: {
  c: Colors; label: string; onPress: () => void; disabled?: boolean; loading?: boolean; tonal?: boolean; icon?: React.ReactNode;
}) {
  const fg = tonal ? c.R.onPrimaryContainer : c.P.primaryForeground;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{
        marginTop: 12, minHeight: 48, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
        backgroundColor: tonal ? c.R.primaryContainer : c.P.primary, opacity: disabled ? 0.5 : 1,
      }}
    >
      {loading ? <ActivityIndicator size="small" color={fg} /> : icon}
      <Text style={{ fontSize: 15, fontWeight: '700', color: fg }}>{label}</Text>
    </Pressable>
  );
}

/** "➕ जोड़ी गयी बातें" / "⚠ पुष्टि नहीं हुई" / "💡 सुधार संकेत" — a small card of lines. */
function NoteCard({ c, title, color, bg, lines }: { c: Colors; title: string; color: string; bg?: string; lines: readonly string[] }) {
  if (!lines.length) return null;
  return (
    <View style={{ marginTop: 10, borderWidth: 1, borderColor: c.R.outlineVariant, borderRadius: 12, padding: 12, gap: 4, backgroundColor: bg ?? c.P.card }}>
      <Text style={{ fontSize: 13, fontWeight: '700', color }}>{title}</Text>
      {lines.map((l, i) => (
        <Text key={i} style={{ fontSize: 13, lineHeight: 20, color: c.P.foreground }}>• {l}</Text>
      ))}
    </View>
  );
}

export default function GdAiWriterScreen() {
  const { colorScheme } = useColorScheme();
  const scheme: Scheme = colorScheme === 'dark' ? 'dark' : 'light';
  const P = THEME[scheme];
  const R = ROLES[scheme];
  const GD = MODULE_COLORS.gd[scheme];
  const { workspace } = useWorkspace();

  const [kind, setKind] = useState<GdAiKind | null>(null);
  const [text, setText] = useState('');
  const [officerOpen, setOfficerOpen] = useState(false);
  /** officer's own values for this GD ('' = the setting) */
  const [officerEdit, setOfficerEdit] = useState<Partial<GdAiOfficer>>({});
  const [open, setOpen] = useState<OpenRawangi | null>(null);
  const [openText, setOpenText] = useState('');
  const [answer, setAnswer] = useState<GdAiAnswer | null>(null);
  const [drafts, setDrafts] = useState<DraftEntry[]>([]);
  const [shown, setShown] = useState<DraftEntry[]>([]);
  const [fixText, setFixText] = useState('');
  const [busy, setBusy] = useState<'' | 'write' | 'fix'>('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const mountedRef = useRef(true);
  const scrollRef = useRef<ScrollView>(null);
  const resultYRef = useRef(0);
  useEffect(() => () => { mountedRef.current = false; }, []);

  // the open रवानगी (4A / 4B) — its whole text goes to the AI
  useFocusEffect(useCallback(() => {
    let live = true;
    (async () => {
      try {
        const list = await getOpenRawangis();
        const o = list[0] ?? null;
        const row = o ? await getGdById(o.id) : null;
        if (!live) return;
        setOpen(o);
        setOpenText(row ? htmlToPlainText(row.vivran_content).trim() : '');
      } catch (e) {
        logger.warn('[GdAiWriter] open rawangi read failed:', e);
      }
    })();
    return () => { live = false; };
  }, []));

  const officer = (): GdAiOfficer => {
    const v = (k: OfficerKey, auto: string) => officerEdit[k]?.trim() || auto;
    return {
      rank: v('rank', RANK),
      name: v('name', workspace.officer_name?.trim() ?? ''),
      thana: v('thana', workspace.police_station?.trim() ?? ''),
      district: v('district', workspace.district?.trim() ?? ''),
    };
  };

  const edited = drafts.length > 0 && JSON.stringify(drafts) !== JSON.stringify(shown);
  const dirty = !!text.trim() || drafts.length > 0;

  const okToReplace = (): Promise<boolean> => {
    if (!edited) return Promise.resolve(true);
    return new Promise<boolean>((res) => appAlert('GD फिर से लिखवाएँ?', 'नीचे GD में किए बदलाव हट जाएँगे।', [
      { text: 'रद्द करें', style: 'cancel', onPress: () => res(false) },
      { text: 'हाँ, फिर लिखवाएँ', onPress: () => res(true) },
    ]));
  };

  const show = (a: GdAiAnswer) => {
    const d = a.entries.map(toDraft);
    setAnswer(a);
    setDrafts(d);
    setShown(d);
    setTimeout(() => scrollRef.current?.scrollTo({ y: Math.max(0, resultYRef.current - 12), animated: true }), 250);
  };

  const pickKind = (k: GdAiKind) => {
    if (busy || k === kind) return;
    setKind(k);
    setError('');
  };

  // ── ✨ GD लिखें ──────────────────────────────────────────────────────────
  const handleWrite = async () => {
    const t = text.trim();
    if (!t || !kind || busy) return;
    if (!(await okToReplace())) return;
    setError('');
    try {
      setBusy('write');
      const r = await aiWriteGd({ kind, text: t, officer: officer(), openRawangi: open ? openText : '' });
      if (!mountedRef.current) return;
      if (!r.data) { setError(`GD नहीं लिख सका — ${r.reason}। हाथ से भी लिख सकते हैं।`); return; }
      show(r.data);
    } catch (e) {
      logger.warn('[GdAiWriter] write failed:', e);
      if (mountedRef.current) setError('GD नहीं लिख सका — दोबारा कोशिश करें।');
    } finally {
      if (mountedRef.current) setBusy('');
    }
  };

  // ── 🔄 दोबारा लिखवाएँ ────────────────────────────────────────────────────
  const handleFix = async () => {
    const fix = fixText.trim();
    if (!fix || !kind || !drafts.length || busy) return;
    setError('');
    try {
      setBusy('fix');
      const r = await aiWriteGd({
        kind, text: text.trim() || '(ऊपर की GD)', officer: officer(), openRawangi: open ? openText : '', fix, previous: drafts.map(fromDraft),
      });
      if (!mountedRef.current) return;
      if (!r.data) { setError(`दोबारा नहीं लिख सका — ${r.reason}। GD ऊपर ख़ुद बदल सकते हैं।`); return; }
      show(r.data);
      setFixText('');
    } catch (e) {
      logger.warn('[GdAiWriter] fix failed:', e);
      if (mountedRef.current) setError('दोबारा नहीं लिख सका — दोबारा कोशिश करें।');
    } finally {
      if (mountedRef.current) setBusy('');
    }
  };

  // ── ✓ GD सहेजें ──────────────────────────────────────────────────────────
  const saveAll = async () => {
    setSaving(true);
    setError('');
    try {
      const date = todayIso();
      for (let i = 0; i < drafts.length; i++) {
        // created_at is in whole seconds and the रवानगी → वापसी order is read from it: keep each GD in its own second
        if (i > 0) await wait(1100);
        const e = fromDraft(drafts[i]);
        const body = entryText(e);
        await createGdEntry({
          preparation_date: date,
          ta_da_flag: 0,
          gd_type: e.gdType,
          vivran_content: body,
          format_id: undefined,
          rawangi_out: e.gdType === 'रवानगी' ? (isOutsideRawangi(body) ? 1 : 0) : null,
          rapat_no: null,
        });
      }
      setText('');
      setDrafts([]);
      setShown([]);
      router.back();
    } catch (e) {
      logger.warn('[GdAiWriter] save failed:', e);
      if (mountedRef.current) setError('सहेज नहीं सके — दोबारा कोशिश करें।');
    } finally {
      if (mountedRef.current) setSaving(false);
    }
  };

  const handleSave = () => {
    if (saving || busy || !drafts.length) return;
    if (drafts.some((d) => !d.text.trim())) { setError('कोई GD खाली है।'); return; }
    const problem = pairProblem(drafts, !!open);
    if (problem) { setError(problem); return; }
    const blanks = drafts.reduce((n, d) => n + countBlanks(d.text), 0);
    if (blanks > 0) {
      appAlert('⚠️ ".........." अभी भरा नहीं', `GD में ${blanks} जगह खाली बिन्दु बचे हैं — यही छप जाएँगे।`, [
        { text: 'वापस भरें', style: 'cancel' },
        { text: 'फिर भी सहेजें', onPress: () => { void saveAll(); } },
      ]);
      return;
    }
    void saveAll();
  };

  const leave = useCallback(() => {
    if (!dirty) { router.back(); return; }
    appAlert('GD सहेजी नहीं गई', 'बिना सहेजे बाहर जाने पर लिखा हुआ हट जाएगा।', [
      { text: 'यहीं रहें', style: 'cancel' },
      { text: 'बाहर जाएँ', style: 'destructive', onPress: () => router.back() },
    ]);
  }, [dirty]);

  useFocusEffect(useCallback(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { if (!dirty) return false; leave(); return true; });
    return () => sub.remove();
  }, [dirty, leave]));

  const C: Colors = { P, R };
  const o = officer();
  const def = kind ? kindDef(kind) : null;
  const wapsiFirst = kind ? needsWapsiFirst(kind, !!open) : false;
  const officerPills = [`${o.rank} ${o.name || '………'}`, `थाना ${o.thana || '………'}`, `जनपद ${o.district || '………'}`];

  return (
    <View style={{ flex: 1, backgroundColor: P.background }}>
      <AppHeader title="AI से GD लिखें" subtitle={`रोजनामचा आम${o.thana ? ` · थाना ${o.thana}` : ''}`} onBack={leave} />
      <KeyboardAvoidingView behavior={process.env.EXPO_OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView ref={scrollRef} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
          {/* 1 — GD type first */}
          <FormSection no={1} title="GD का प्रकार" accent={MODULE_COLORS.gd.light}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {GD_AI_KINDS.map((k) => {
                const on = k.id === kind;
                return (
                  <Pressable
                    key={k.id}
                    onPress={() => pickKind(k.id)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={k.label}
                    style={{
                      width: '31.5%', minHeight: 64, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4,
                      borderWidth: on ? 2 : 1, borderColor: on ? GD : R.outlineVariant, backgroundColor: on ? GD + '14' : 'transparent',
                    }}
                  >
                    <Text style={{ fontSize: 20 }}>{k.icon}</Text>
                    <Text numberOfLines={1} textBreakStrategy="simple" style={{ fontSize: 13, fontWeight: on ? '700' : '600', color: on ? GD : P.foreground }}>
                      {on ? '✓ ' : ''}{k.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            {!kind ? <Text style={{ fontSize: 13, color: P.mutedForeground, marginTop: 10 }}>पहले GD का प्रकार चुनें।</Text> : null}
          </FormSection>

          {/* open रवानगी (4A / 4B) */}
          {open ? (
            <View style={{ marginTop: 14, backgroundColor: R.warningContainer, borderRadius: 12, padding: 12, gap: 2 }}>
              <Text style={{ fontSize: 13, fontWeight: '700', color: R.onWarningContainer }}>
                🚓 खुली रवानगी{open.rapatNo ? ` · रपट ${open.rapatNo}` : ''} · {hhmm(open.at)} बजे
              </Text>
              {open.heading ? <Text numberOfLines={2} style={{ fontSize: 13, color: R.onWarningContainer }}>{open.heading}</Text> : null}
              {kind ? (
                <Text style={{ fontSize: 12.5, color: R.onWarningContainer, marginTop: 4 }}>
                  {wapsiFirst ? `AI पहले इसकी वापसी लिखेगा, फिर ${def?.label} — 2 GD बनेंगी।` : 'AI वापसी में यही काम दोहराएगा।'}
                </Text>
              ) : null}
            </View>
          ) : null}

          {kind ? (
            <>
              {/* officer from the settings */}
              <View style={{ marginTop: 14, backgroundColor: R.primaryContainer, borderRadius: 16, padding: 12 }}>
                <Pressable
                  onPress={() => setOfficerOpen((v) => !v)}
                  accessibilityRole="button"
                  accessibilityLabel="अधिकारी की जानकारी बदलें"
                  hitSlop={8}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 32 }}
                >
                  <Check size={16} color={R.onPrimaryContainer} />
                  <Text style={{ flex: 1, fontSize: 14, fontWeight: '700', color: R.onPrimaryContainer }}>अपने-आप भरा · सेटिंग से</Text>
                  <Text style={{ fontSize: 13, fontWeight: '600', color: R.onPrimaryContainer }}>{officerOpen ? 'बंद करें' : 'बदलें'}</Text>
                  {officerOpen ? <ChevronUp size={16} color={R.onPrimaryContainer} /> : <ChevronDown size={16} color={R.onPrimaryContainer} />}
                </Pressable>
                {officerOpen ? (
                  <View style={{ marginTop: 8, gap: 8, backgroundColor: P.card, borderRadius: 12, padding: 12 }}>
                    {OFFICER_FIELDS.map((f) => (
                      <View key={f.key}>
                        <FormLabel label={f.label} />
                        <Input
                          value={officerEdit[f.key] ?? o[f.key]}
                          onChangeText={(v) => setOfficerEdit((p) => ({ ...p, [f.key]: v }))}
                          accessibilityLabel={f.label}
                        />
                      </View>
                    ))}
                    <Text style={{ fontSize: 12, color: P.mutedForeground }}>सिर्फ़ इस GD के लिए — सेटिंग नहीं बदलेगी।</Text>
                  </View>
                ) : (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                    {officerPills.map((t) => (
                      <View key={t} style={{ backgroundColor: P.card, borderRadius: 8, paddingHorizontal: 9, paddingVertical: 4 }}>
                        <Text style={{ fontSize: 12.5, color: R.successText }}>{t}</Text>
                      </View>
                    ))}
                  </View>
                )}
              </View>

              {/* 2 — what happened */}
              <FormSection no={2} title="क्या हुआ — रफ़ लिखें / बोलें" accent={MODULE_COLORS.gd.light}>
                <FormLabel label="कौन, कहाँ, क्या — नाम, नंबर, धारा जो पता हो" />
                <Input
                  type="multiline"
                  autoGrow
                  value={text}
                  onChangeText={(v) => { setText(v); setError(''); }}
                  placeholder={def?.example}
                  clearCopy
                  maxLength={2000}
                  accessibilityLabel="क्या हुआ"
                />
                <Text style={{ fontSize: 13, color: P.mutedForeground, marginTop: 6 }}>🎤 keyboard के माइक से बोलकर भी लिख सकते हैं। समय नहीं लिखना।</Text>
                <BigButton
                  c={C}
                  label={busy === 'write' ? 'AI GD लिख रहा है…' : drafts.length ? 'फिर से लिखें' : 'GD लिखें'}
                  onPress={handleWrite}
                  disabled={!text.trim() || !!busy}
                  loading={busy === 'write'}
                  icon={<Sparkles size={18} color={P.primaryForeground} />}
                />
              </FormSection>

              {/* 3 — the entries + notes + rewrite */}
              {answer && drafts.length ? (
                <View onLayout={(e) => { resultYRef.current = e.nativeEvent.layout.y; }}>
                  <FormSection no={3} title={drafts.length > 1 ? `बनी हुई GD · ${drafts.length}` : 'बनी हुई GD'} accent={MODULE_COLORS.gd.light}>
                    {answer.correctedInput ? (
                      <Text style={{ fontSize: 13, color: P.mutedForeground, marginBottom: 8 }}>आपकी बात (सुधरी): {answer.correctedInput}</Text>
                    ) : null}
                    {answer.ask ? (
                      <View style={{ backgroundColor: R.warningContainer, borderRadius: 12, padding: 12, marginBottom: 10 }}>
                        <Text style={{ fontSize: 13, fontWeight: '700', color: R.onWarningContainer }}>❓ AI पूछ रहा है</Text>
                        <Text style={{ fontSize: 13, color: R.onWarningContainer, marginTop: 2 }}>{answer.ask}</Text>
                        <Text style={{ fontSize: 12, color: R.onWarningContainer, marginTop: 4 }}>{'नीचे "क्या ठीक करना है?" में लिखकर दोबारा लिखवाएँ, या GD में ".........." की जगह ख़ुद भरें।'}</Text>
                      </View>
                    ) : null}

                    {drafts.map((d, i) => (
                      <View key={i} style={{ marginBottom: 10 }}>
                        <Text style={{ fontSize: 12.5, fontWeight: '700', color: GD, marginBottom: 4 }}>
                          {drafts.length > 1 ? `${i + 1} · ` : ''}{d.gdType}
                        </Text>
                        <Input
                          type="multiline"
                          autoGrow
                          value={d.text}
                          onChangeText={(v) => setDrafts((prev) => prev.map((x, j) => (j === i ? { ...x, text: v } : x)))}
                          accessibilityLabel={`GD ${i + 1}`}
                        />
                      </View>
                    ))}
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <PenLine size={13} color={P.mutedForeground} />
                      <Text style={{ flex: 1, fontSize: 12, color: P.mutedForeground }}>पहली लाइन = शीर्षक। ऊपर ख़ुद भी बदल सकते हैं।</Text>
                    </View>

                    {answer.corrections.length ? (
                      <NoteCard c={C} title={`🟨 सुधरे शब्द · ${answer.corrections.length}`} color={R.onWarningContainer} lines={answer.corrections.map((x) => `${x.from} → ${x.to}`)} />
                    ) : null}
                    <NoteCard c={C} title="➕ जोड़ी गयी बातें" color={R.successText} lines={answer.added} />
                    <NoteCard c={C} title="⚠ पुष्टि नहीं हुई" color={P.destructive} bg={R.errorContainer} lines={answer.unverified} />
                    <NoteCard c={C} title="💡 सुधार संकेत" color={P.foreground} lines={answer.tips.map((t) => `ऐसे नहीं: "${t.bad}" → ऐसे: "${t.good}"${t.why ? ` — ${t.why}` : ''}`)} />

                    <View style={{ marginTop: 14, borderWidth: 1, borderColor: R.outlineVariant, borderRadius: 16, padding: 12 }}>
                      <FormLabel label="🔄 क्या ठीक करना है?" />
                      <Input
                        type="multiline"
                        autoGrow
                        autoGrowMinLines={1}
                        value={fixText}
                        onChangeText={(v) => { setFixText(v); setError(''); }}
                        placeholder={FIX_EXAMPLE}
                        maxLength={300}
                        accessibilityLabel="क्या ठीक करना है"
                      />
                      <BigButton
                        c={C}
                        label={busy === 'fix' ? 'AI दोबारा लिख रहा है…' : 'दोबारा लिखवाएँ'}
                        onPress={handleFix}
                        disabled={!fixText.trim() || !!busy}
                        loading={busy === 'fix'}
                        tonal
                        icon={<RefreshCw size={18} color={R.onPrimaryContainer} />}
                      />
                    </View>
                  </FormSection>
                </View>
              ) : null}
            </>
          ) : null}

          {error ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: R.errorContainer, borderRadius: 12, padding: 12, marginTop: 12 }}>
              <AlertCircle size={14} color={R.onErrorContainer} />
              <Text style={{ flex: 1, fontSize: 13, color: R.onErrorContainer }}>{error}</Text>
            </View>
          ) : null}
        </ScrollView>
        {drafts.length ? (
          <FormSaveBar
            label={saving ? 'सहेज रहे हैं…' : drafts.length > 1 ? `✓ ${drafts.length} GD सहेजें` : '✓ GD सहेजें'}
            onPress={handleSave}
            disabled={saving || !!busy}
          />
        ) : null}
      </KeyboardAvoidingView>
    </View>
  );
}
