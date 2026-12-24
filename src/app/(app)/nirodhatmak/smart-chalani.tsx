/**
 * ✨ स्मार्ट चालानी (owner) — निरोधात्मक, "AI चालानी सहायक" (sample 1A 2A 3B 4A).
 *
 * 1 चालानी type first (6 tiles) → only the boxes that type needs (GD नं0 + तारीख, मु0अ0सं0 + धारा …).
 * 2 a green strip "✓ अपने-आप भरा" — पद, नाम, थाना, जनपद (settings), तहसील (गाँव → हल्का, else last used), मजिस्ट्रेट, आज की तारीख;
 *   tap "बदलें" to edit them for this चालानी (settings never change).
 * 3 one rough text → "✨ AI से समझें" → the AI (Supabase function ai-chalani-extract, key only on the server) splits it and fixes the
 *   spelling — without internet / AI the app's own splitter does — → card "AI ने समझा — जाँच लें" (corrected words yellow) →
 *   "ठीक है, चालानी बनाएँ".
 * 4 the letters (the app's own 126/135 format + template engine) in the editor; "🔄 दोबारा लिखवाएँ" sends the officer's fix to the AI
 *   and builds again; "✓ सहेजें" adds the card to the निरोधात्मक list (चलानी लंबित). Rules: src/lib/smartChalani.ts.
 * AI विवरण (owner, sample 1A 2A 3A): the AI also writes the विवाद का विवरण (→ Matter, in the style of the officer's saved चालानियाँ,
 *   names masked), shown light blue inside the letters (1A); "✏️ विवरण में क्या बदलना है?" + quick chips rewrites only that part (2A);
 *   the free "🛡 जाँच" card on top of the letters (3A) — names in every letter, both पक्ष, boxes / blanks, धारा 126/135, nothing new in
 *   the विवरण.
 * 170/126/135 गिरफ्तारी चालानी (owner, sample 1A 2A 3A): switch "126/135 चालानी | 170 गिरफ्तारी चालानी" on top (1A); 4 tiles मुकदमा / PRV /
 *   प्रार्थना पत्र / क्षेत्र भ्रमण + एकपक्षीय / उभयपक्षीय (2A) → the sys-fmt-bnss170-* format; the AI fills only the "………" of its 1–6 boxes
 *   (3A, blue) — rules src/lib/smartChalani170.ts. Another tile / पक्ष after "AI से समझें" = a new format → understood again.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, KeyboardAvoidingView, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { useColorScheme } from 'nativewind';
import { AlertCircle, Check, ChevronDown, ChevronUp, PenLine, RefreshCw, ShieldCheck, Sparkles } from 'lucide-react-native';
import { AppHeader } from '@/components/ui/ds/AppHeader';
import { Input } from '@/components/ui/input';
import { DateField } from '@/components/common/DateField';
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
import { getVivranSamples, lastTehsil, rememberTehsil, tehsilOfVillage } from '@/lib/db/smartChalaniRepo';
import { getOpenRawangis } from '@/lib/db/gdRepo';
import { generateReport } from '@/lib/templateEngine';
import { resolveGlobalKeys, withEmptyWorkspaceKeys, filterDynamicKeys, fillWorkspaceDefault } from '@/lib/globalKeyEngine';
import { htmlToPlainText } from '@/lib/stringUtils';
import { markedToEditorHtml } from '@/lib/reportLayout';
import { cleanFormatTitle } from '@/lib/nirodhatmak/nkCardMeta';
import { isoToDmy } from '@/lib/dateDisplay';
import {
  BLANK, CHALANI_SOURCES, TYPE_FIELDS, VIVRAN_CHIPS, addChip, applyCardEdits, applyTyped, chalaniChecks, peopleText, placeText, chalaniValues, foundForBoxes, formatIdOf,
  matterOf, mergeExtract, missingTypeFields, pickVivranSamples, ruleExtract,
  type ChalaniExtract, type ChalaniSource, type Correction, type VivranSample,
} from '@/lib/smartChalani';
import { aiRewriteVivran, aiSplit170, aiSplitChalani } from '@/lib/smartChalaniAi';
import {
  BOX_KEYS, FIELDS_170, KINDS_170, checks170, formatId170, found170, merge170, missing170, prefillBox, ruleExtra170, sideOf, values170,
  type Extract170, type Field170, type Kind170, type Side170,
} from '@/lib/smartChalani170';

const NK = MODULE_COLORS.nk.light;
const EXAMPLE = 'जैसे: प्रथम पक्ष रामपाल पुत्र श्यामलाल उम्र 45 व मोहन पुत्र रामपाल उम्र 22, द्वितीय पक्ष सुरेश पुत्र बाबूलाल उम्र 40, सभी निवासी ग्राम अघौरा, रास्ते से निकलने को लेकर झगड़ा';
const FIX_EXAMPLE = 'जैसे: द्वितीय पक्ष में दिनेश पुत्र रामू उम्र 35 भी जोड़ो';
const VIVRAN_EXAMPLE = 'जैसे: विवाद 2 साल पुराना है, पंचायत भी हुई थी';
const EXAMPLE_170 = 'जैसे: रामपाल पुत्र श्यामलाल उम्र 45 व मोहन पुत्र रामपाल उम्र 22 बनाम सुरेश पुत्र बाबूलाल उम्र 40, सभी निवासी ग्राम अघौरा, नाली के पानी को लेकर मारपीट पर आमादा, ग्राम अघौरा में रास्ते पर 14:30 बजे गिरफ्तार, सूचना परिजनों को दी';
const FIX_EXAMPLE_170 = 'जैसे: मोहन की उम्र 25 है · जामा तलाशी में कोई चोट नहीं';
type Mode = '126' | '170';
/** "AI ने लिखा" blue (1A) — the editor uses the same shades */
const AI_BLUE = { light: { bg: '#DBEAFE', fg: '#1E3A8A', line: '#93C5FD' }, dark: { bg: '#1E3A8A', fg: '#DBEAFE', line: '#3B5BA9' } } as const;
const TILE_ICON: Record<ChalaniSource, string> = { beat: '🚓', yaksh: '🛡️', thanabhraman: '🗺️', mukadma: '⚖️', ncr: '📒', prarthna: '📨' };
const MAGISTRATE = 'उप जिला मजिस्ट्रेट';
const PAD = 'उपनिरीक्षक';

/** The "✓ अपने-आप भरा" values the officer may change for this चालानी (format key → label). */
const AUTO_FIELDS: readonly { key: AutoKey; label: string }[] = [
  { key: 'pad', label: 'पद' },
  { key: 'OfficerName', label: 'अधिकारी का नाम' },
  { key: 'PoliceStation', label: 'थाना' },
  { key: 'District', label: 'जनपद' },
  { key: 'Tehsil', label: 'तहसील' },
  { key: 'Magistrate', label: 'मजिस्ट्रेट' },
];
type AutoKey = 'pad' | 'OfficerName' | 'PoliceStation' | 'District' | 'Tehsil' | 'Magistrate';

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Corrections of two answers together, one per corrected word. */
function joinCorrections(a: readonly Correction[] | undefined, b: readonly Correction[] | undefined): Correction[] {
  const seen = new Map<string, Correction>();
  for (const c of [...(a ?? []), ...(b ?? [])]) seen.set(c.to, c);
  return [...seen.values()];
}

type Scheme = 'light' | 'dark';
interface Colors { P: (typeof THEME)[Scheme]; R: (typeof ROLES)[Scheme]; MARK: { bg: string; fg: string } }

/**
 * One box of the "AI ने समझा" card — looks like the old read-only box, but the officer can tap and correct it (owner: AI गलत समझे
 * तो वहीं ठीक करें). Grows with its text; green border while typing (like every Input).
 */
function CardBox({ c, value, onChangeText, placeholder, label }: {
  c: Colors; value: string; onChangeText: (t: string) => void; placeholder: string; label: string;
}) {
  const [focus, setFocus] = useState(false);
  return (
    <TextInput
      value={value}
      onChangeText={onChangeText}
      multiline
      scrollEnabled={false}
      placeholder={placeholder}
      placeholderTextColor={c.P.destructive}
      onFocus={() => setFocus(true)}
      onBlur={() => setFocus(false)}
      accessibilityLabel={label}
      style={{
        borderWidth: focus ? 2 : 1, borderColor: focus ? c.P.primary : c.R.outlineVariant, borderRadius: 12,
        paddingHorizontal: focus ? 11 : 12, paddingVertical: focus ? 9 : 10, fontSize: 14, lineHeight: 22, color: c.P.foreground,
        backgroundColor: c.P.card, textAlignVertical: 'top', minHeight: 48,
      }}
    />
  );
}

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

interface Built {
  source: ChalaniSource;
  formatId: string;
  formatTitle: string;
  html: string;
  marked: string;
  values: Record<string, string>;
  village: string;
  tehsil: string;
  /** the letters as built (plain) — the 🛡 जाँच compares the editor text with it */
  plain: string;
  /** what went into {{Matter}} (AI विवरण or the formats' sentence) — painted blue in the editor when it is the AI's */
  matter: string;
  aiVivran: boolean;
  /** 170: the AI's fills of the 1–6 boxes (blue) */
  fills: string[];
}

export default function SmartChalaniScreen() {
  const { colorScheme } = useColorScheme();
  const scheme = colorScheme === 'dark' ? 'dark' : 'light';
  const P = THEME[scheme];
  const R = ROLES[scheme];
  const MARK = scheme === 'dark' ? { bg: '#854D0E', fg: '#FEF9C3' } : { bg: '#FEF08A', fg: '#111827' };
  const { workspace } = useWorkspace();

  const [mode, setMode] = useState<Mode>('126');
  const [source, setSource] = useState<ChalaniSource | null>(null);
  /** 170 mode: where the arrest happened + एक / उभय */
  const [kind, setKind] = useState<Kind170 | null>(null);
  const [side, setSide] = useState<Side170>('ubhay');
  /** 170: the 1–6 boxes (GdStart, Kr1–Kr6) as filled + the AI's fills */
  const [boxes170, setBoxes170] = useState<{ formatId: string; boxes: Record<string, string>; fills: string[] } | null>(null);
  const [cardInform, setCardInform] = useState('');
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [autoOpen, setAutoOpen] = useState(false);
  /** officer's own values for the auto strip ('' = use the automatic one) */
  const [autoEdit, setAutoEdit] = useState<Partial<Record<AutoKey, string>>>({});
  const [text, setText] = useState('');
  const [understood, setUnderstood] = useState<ChalaniExtract | null>(null);
  /** the "AI ने समझा" boxes as the officer may have corrected them (start = what the AI understood) */
  const [cardFirst, setCardFirst] = useState('');
  const [cardSecond, setCardSecond] = useState('');
  const [cardPlace, setCardPlace] = useState('');
  useEffect(() => {
    if (!understood) return;
    setCardFirst(peopleText(understood.firstParty));
    setCardSecond(peopleText(understood.secondParty));
    setCardPlace(placeText(understood));
    setCardInform((understood as Partial<Extract170>).inform ?? '');
  }, [understood]);
  /** the split with the officer's card corrections — what the चालानी is built from */
  const cardEx = useMemo(() => {
    if (!understood) return null;
    const ex = applyCardEdits(understood, { first: cardFirst, second: cardSecond, place: cardPlace });
    return mode === '170' ? ({ ...ex, inform: cardInform.trim() } as ChalaniExtract) : ex;
  }, [understood, cardFirst, cardSecond, cardPlace, cardInform, mode]);
  /** विवरण the officer typed in the card himself — not "AI ने लिखा" (no blue, no "आपने नहीं बताया" check) */
  const ownVivranRef = useRef('');
  const cardEdited = !!understood && (cardFirst.trim() !== peopleText(understood.firstParty)
    || cardSecond.trim() !== peopleText(understood.secondParty) || cardPlace.trim() !== placeText(understood)
    || (mode === '170' && cardInform.trim() !== ((understood as Partial<Extract170>).inform ?? '')));
  const [aiNote, setAiNote] = useState('');
  const [autoTehsil, setAutoTehsil] = useState('');
  const [fixText, setFixText] = useState('');
  const [vivranFix, setVivranFix] = useState('');
  const [busy, setBusy] = useState<'' | 'ai' | 'build' | 'fix' | 'vivran'>('');
  const [built, setBuilt] = useState<Built | null>(null);
  const [editorHtml, setEditorHtml] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const mountedRef = useRef(true);
  const scrollRef = useRef<ScrollView>(null);
  const sectionYRef = useRef<{ card: number; editor: number }>({ card: 0, editor: 0 });
  useEffect(() => () => { mountedRef.current = false; }, []);
  /** the विवाद-विवरण of the officer's saved चालानियाँ (names masked) — style samples for the AI */
  const savedSamplesRef = useRef<VivranSample[]>([]);
  useEffect(() => { void getVivranSamples().then((x) => { savedSamplesRef.current = x; }); }, []);
  const samplesFor = (t: string, src: ChalaniSource) => pickVivranSamples(t, src, savedSamplesRef.current);

  const dirty = !!text.trim() || !!editorHtml;
  const autoValue = (k: AutoKey): string => {
    const own = autoEdit[k];
    if (own !== undefined && own.trim()) return own.trim();
    if (k === 'pad') return PAD;
    if (k === 'Magistrate') return MAGISTRATE;
    if (k === 'OfficerName') return workspace.officer_name?.trim() ?? '';
    if (k === 'PoliceStation') return workspace.police_station?.trim() ?? '';
    if (k === 'District') return workspace.district?.trim() ?? '';
    return autoTehsil;
  };

  const scrollTo = (where: 'card' | 'editor') => {
    setTimeout(() => scrollRef.current?.scrollTo({ y: Math.max(0, sectionYRef.current[where] - 12), animated: true }), 250);
  };

  /** Ask before an edited चालानी below is replaced. */
  const okToReplace = (): Promise<boolean> => {
    if (!built || editorHtml === built.html) return Promise.resolve(true);
    return new Promise<boolean>((res) => appAlert('नई चालानी बनाएँ?', 'नीचे बनी चालानी में किए बदलाव हट जाएँगे।', [
      { text: 'रद्द करें', style: 'cancel', onPress: () => res(false) },
      { text: 'हाँ, नई बनाएँ', onPress: () => res(true) },
    ]));
  };

  /** The split + typed boxes + auto strip → letters in the editor. */
  const build = useCallback(async (ex0: ChalaniExtract, src: ChalaniSource, boxes: Record<string, string>, tehsilAuto: string) => {
    const ex = applyTyped(ex0, src, boxes);
    const formatId = formatIdOf(src);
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
    const own: Record<string, string> = {};
    for (const a of AUTO_FIELDS) { const v = autoEdit[a.key]?.trim(); if (v) own[a.key] = v; }
    const tehsil = own.Tehsil || tehsilAuto;
    const values = {
      ...defaults,
      ...chalaniValues(ex, src, {
        thana: own.PoliceStation || workspace.police_station || '', district: own.District || workspace.district || '',
        stamp: Date.now(), today: todayIso(), tehsil, hamrah: boxes.Hamrah,
      }),
      ...auto,
      ...own,
    };
    const marked = htmlToPlainText(generateReport(f.vivran, values, dyn, { keepMarkers: true }));
    const html = markedToEditorHtml(marked);
    return {
      source: src, formatId, formatTitle: f.title, html, marked, values,
      village: ex.village, tehsil, plain: htmlToPlainText(html), matter: matterOf(ex),
      aiVivran: !!ex.vivran && ex.vivran !== ownVivranRef.current, fills: [],
    } satisfies Built;
  }, [workspace, autoEdit]);

  /** 170: the format's own boxes → its defaults + the officer's / AI's values (same layers as the 126/135 build). */
  const formatBase = useCallback(async (formatId: string) => {
    const [f, keys] = await Promise.all([getFormatById(formatId), getFormatKeys(formatId)]);
    if (!f) throw new Error('format missing');
    const dyn = filterDynamicKeys(keys);
    const defaults: Record<string, string> = {};
    for (const k of dyn) {
      const dv = k.default_value;
      if (dv && !dv.startsWith('@') && !(dv.startsWith('__FROM_') && dv.endsWith('__'))) defaults[k.key_name] = fillWorkspaceDefault(dv, workspace);
    }
    return { f, dyn, defaults };
  }, [workspace]);

  const build170 = useCallback(async (
    ex: Extract170, k: Kind170, sd: Side170, boxes: Record<string, string>, fills: string[], boxesTyped: Record<string, string>, tehsilAuto: string,
  ) => {
    const formatId = formatId170(k, sd);
    const { f, dyn, defaults } = await formatBase(formatId);
    const { autoValues } = resolveGlobalKeys(f.vivran, workspace);
    const auto = withEmptyWorkspaceKeys(f.vivran, autoValues);
    for (const key of Object.keys(auto)) if (!auto[key]?.trim()) auto[key] = BLANK;
    const own: Record<string, string> = {};
    for (const a of AUTO_FIELDS) { const v = autoEdit[a.key]?.trim(); if (v) own[a.key] = v; }
    const tehsil = own.Tehsil || tehsilAuto;
    // a time typed after the split goes into "समय करीब ……… बजे" too
    const time = boxesTyped.arrestTime ? { ...ex, arrestTime: boxesTyped.arrestTime.replace(':', '.') } : ex;
    const filled: Record<string, string> = {};
    for (const key of Object.keys(boxes)) filled[key] = prefillBox(boxes[key], time);
    const values = {
      ...defaults,
      ...values170(ex, k, sd, {
        thana: own.PoliceStation || workspace.police_station || '', district: own.District || workspace.district || '',
        stamp: Date.now(), today: todayIso(), tehsil, typed: boxesTyped, boxes: filled,
      }),
      ...auto,
      ...own,
    };
    const marked = htmlToPlainText(generateReport(f.vivran, values, dyn, { keepMarkers: true }));
    const html = markedToEditorHtml(marked);
    return {
      source: 'beat' as ChalaniSource, formatId, formatTitle: f.title, html, marked, values,
      village: ex.village, tehsil, plain: htmlToPlainText(html), matter: matterOf(ex),
      aiVivran: false, fills,
    } satisfies Built;
  }, [workspace, autoEdit, formatBase]);

  const show = (b: Built) => {
    setBuilt(b);
    setEditorHtml(b.html);
    scrollTo('editor');
  };

  // ── 3 ✨ AI से समझें ──────────────────────────────────────────────────────
  const handleUnderstand = async () => {
    if (mode === '170') { await understand170(); return; }
    const t = text.trim();
    if (!t || !source || busy) return;
    setError('');
    try {
      setBusy('ai');
      const ai = await aiSplitChalani(t, { source, samples: samplesFor(t, source) });
      if (!mountedRef.current) return;
      const ex = { ...mergeExtract(ai.data, ruleExtract(t)), source };
      setAiNote(ai.data ? '✨ AI से समझा' : `बिना AI के अलग किया — ${ai.reason}`);
      const add = foundForBoxes(ex, source, typed);
      if (Object.keys(add).length) setTyped((prev) => ({ ...prev, ...add }));
      setAutoTehsil((await tehsilOfVillage(ex.village)) || lastTehsil());
      ownVivranRef.current = '';
      setUnderstood(ex);
      scrollTo('card');
    } catch (e) {
      logger.warn('[SmartChalani] understand failed:', e);
      if (mountedRef.current) setError('जानकारी अलग नहीं हो सकी — दोबारा कोशिश करें।');
    } finally {
      if (mountedRef.current) setBusy('');
    }
  };

  /** 170: the format's 1–6 boxes (time put in by the app) → the AI fills their "………" and splits the text. */
  const understand170 = async (fix?: string) => {
    const t = text.trim();
    if (!t || !kind || busy) return;
    setError('');
    try {
      setBusy(fix ? 'fix' : 'ai');
      const sd = sideOf(kind, side);
      const formatId = formatId170(kind, sd);
      const { dyn } = await formatBase(formatId);
      const rule = ruleExtra170(t);
      const typedTime = (typed.arrestTime ?? '').replace(':', '.');
      const defs: Record<string, string> = {};
      for (const key of BOX_KEYS) {
        const k = dyn.find((x) => x.key_name === key);
        if (k?.default_value) defs[key] = prefillBox(fillWorkspaceDefault(k.default_value, workspace), { arrestTime: typedTime || rule.arrestTime });
      }
      const previous = fix && cardEx && boxes170 ? { data: { ...(cardEx as Extract170) }, boxes: boxes170.boxes } : undefined;
      const ai = await aiSplit170(t, { kind, side: sd, boxes: fix && boxes170 ? boxes170.boxes : defs, fix, previous, samples: samplesFor(t, 'beat') });
      if (!mountedRef.current) return;
      if (fix && !ai.data) { setError(`दोबारा नहीं लिख सका — ${ai.reason}। चालानी नीचे editor में ख़ुद बदल सकते हैं।`); return; }
      const ex = merge170({ ...mergeExtract(ai.data, fix ? (cardEx ?? ruleExtract(t)) : ruleExtract(t)) }, ai.data, rule, sd);
      const boxes = { ...(fix && boxes170 ? boxes170.boxes : defs), ...ai.boxes };
      for (const key of Object.keys(boxes)) boxes[key] = prefillBox(boxes[key], { arrestTime: typedTime || ex.arrestTime });
      setAiNote(ai.data ? (fix ? '✨ AI ने सुधार करके दोबारा लिखा' : '✨ AI से समझा') : `बिना AI के अलग किया — ${ai.reason}`);
      const add = found170(ex, kind, typed);
      const nextTyped = Object.keys(add).length ? { ...typed, ...add } : typed;
      if (nextTyped !== typed) setTyped(nextTyped);
      const tehsilAuto = (await tehsilOfVillage(ex.village)) || autoTehsil || lastTehsil();
      setAutoTehsil(tehsilAuto);
      ownVivranRef.current = '';
      const fills = fix && boxes170 ? [...new Set([...boxes170.fills, ...ai.fills])] : ai.fills;
      setBoxes170({ formatId, boxes, fills });
      setUnderstood(ex);
      if (fix) {
        setBusy('build');
        const b = await build170(ex, kind, sd, boxes, fills, nextTyped, tehsilAuto);
        if (mountedRef.current) { show(b); setFixText(''); }
      } else scrollTo('card');
    } catch (e) {
      logger.warn('[SmartChalani] 170 understand failed:', e);
      if (mountedRef.current) setError('जानकारी अलग नहीं हो सकी — दोबारा कोशिश करें।');
    } finally {
      if (mountedRef.current) setBusy('');
    }
  };

  /** 126/135 ⇄ 170 (1A): another set of formats — start the chosen type again (the rough text stays). */
  const handleMode = async (m: Mode) => {
    if (busy || m === mode) return;
    if (built && !(await okToReplace())) return;
    setMode(m);
    setSource(null);
    setKind(null);
    setTyped({});
    setUnderstood(null);
    setBoxes170(null);
    setBuilt(null);
    setEditorHtml('');
    setError('');
  };

  /** 170 tile / पक्ष: another format — its boxes differ, so the text is understood again. */
  const handleKind = async (k: Kind170, sd: Side170) => {
    if (busy || (k === kind && sd === side)) return;
    if (built && !(await okToReplace())) return;
    const sameFormat = kind && formatId170(kind, side) === formatId170(k, sd);
    setKind(k);
    setSide(sd);
    if (k !== kind) {
      const keep: Record<string, string> = typed.arrestTime ? { arrestTime: typed.arrestTime } : {};
      if (k === 'kshetra') {
        try {
          const open = (await getOpenRawangis())[0];
          if (open?.rapatNo) { keep.rawNo = open.rapatNo; keep.rawDate = open.date; }
        } catch { /* no GD */ }
      }
      setTyped(keep);
    }
    if (sameFormat) return;
    setUnderstood(null);
    setBoxes170(null);
    setBuilt(null);
    setEditorHtml('');
    setError('');
  };

  // ── ठीक है, चालानी बनाएँ ──────────────────────────────────────────────────
  const handleBuild = async () => {
    if (mode === '170') { await handleBuild170(); return; }
    if (!understood || !cardEx || !source || busy) return;
    if (!(await okToReplace())) return;
    setError('');
    try {
      setBusy('build');
      // गाँव बदला → its तहसील (हल्का) again, else keep
      const tehsilAuto = cardEx.village !== understood.village ? ((await tehsilOfVillage(cardEx.village)) || autoTehsil) : autoTehsil;
      if (tehsilAuto !== autoTehsil) setAutoTehsil(tehsilAuto);
      if (cardPlace.trim() !== placeText(understood)) ownVivranRef.current = cardEx.vivran ?? '';
      if (cardEdited) setUnderstood(cardEx);
      const b = await build(cardEx, source, typed, tehsilAuto);
      if (mountedRef.current) show(b);
    } catch (e) {
      logger.warn('[SmartChalani] build failed:', e);
      if (mountedRef.current) setError('चालानी नहीं बन सकी — दोबारा कोशिश करें।');
    } finally {
      if (mountedRef.current) setBusy('');
    }
  };

  const handleBuild170 = async () => {
    if (!understood || !cardEx || !kind || !boxes170 || busy) return;
    if (!(await okToReplace())) return;
    setError('');
    try {
      setBusy('build');
      const tehsilAuto = cardEx.village !== understood.village ? ((await tehsilOfVillage(cardEx.village)) || autoTehsil) : autoTehsil;
      if (tehsilAuto !== autoTehsil) setAutoTehsil(tehsilAuto);
      if (cardEdited) setUnderstood(cardEx);
      const b = await build170(cardEx as Extract170, kind, side, boxes170.boxes, boxes170.fills, typed, tehsilAuto);
      if (mountedRef.current) show(b);
    } catch (e) {
      logger.warn('[SmartChalani] 170 build failed:', e);
      if (mountedRef.current) setError('चालानी नहीं बन सकी — दोबारा कोशिश करें।');
    } finally {
      if (mountedRef.current) setBusy('');
    }
  };

  /** Another tile after the split → the same people with that type's format (built again only when a चालानी is shown). */
  const handleSource = async (s: ChalaniSource) => {
    if (busy || s === source) return;
    if (built && !(await okToReplace())) return;
    // another type has other boxes (GD नं0 ≠ NCR नं0): start them again, from the split when there is one
    const boxes = cardEx ? foundForBoxes(cardEx, s, {}) : {};
    if (typed.Hamrah && s === 'thanabhraman') boxes.Hamrah = typed.Hamrah;
    setSource(s);
    setTyped(boxes);
    setError('');
    if (!built || !cardEx) return;
    try {
      setBusy('build');
      if (cardEdited) setUnderstood(cardEx);
      const b = await build({ ...cardEx, source: s }, s, boxes, autoTehsil);
      if (mountedRef.current) show(b);
    } catch (e) {
      logger.warn('[SmartChalani] source switch failed:', e);
    } finally {
      if (mountedRef.current) setBusy('');
    }
  };

  // ── 4 🔄 दोबारा लिखवाएँ ──────────────────────────────────────────────────
  const handleFix = async () => {
    if (mode === '170') { const f = fixText.trim(); if (f && understood && built && (await okToReplace())) await understand170(f); return; }
    const fix = fixText.trim();
    if (!fix || !understood || !cardEx || !source || busy) return;
    if (!(await okToReplace())) return;
    setError('');
    try {
      setBusy('fix');
      const previous = applyTyped(cardEx, source, typed);
      const ai = await aiSplitChalani(text.trim(), { source, fix, previous, samples: samplesFor(text.trim(), source) });
      if (!mountedRef.current) return;
      if (!ai.data) { setError(`दोबारा नहीं लिख सका — ${ai.reason}। चालानी नीचे editor में ख़ुद बदल सकते हैं।`); return; }
      // the fixed answer replaces the old one (a removed person must stay removed); boxes follow what the fix changed
      const ex: ChalaniExtract = { ...ai.data, source, corrections: joinCorrections(understood.corrections, ai.data.corrections) };
      const nextTyped = { ...typed };
      for (const f of TYPE_FIELDS[source]) {
        if (f.key === 'refNo' && ex.refNo) nextTyped.refNo = ex.refNo;
        if (f.key === 'sections' && ex.sections) nextTyped.sections = ex.sections;
        if (f.key === 'refDate' && ex.refDate) nextTyped.refDate = ex.refDate.split('/').reverse().join('-');
      }
      const tehsilAuto = ex.village !== understood.village ? ((await tehsilOfVillage(ex.village)) || autoTehsil) : autoTehsil;
      setTyped(nextTyped);
      setAutoTehsil(tehsilAuto);
      ownVivranRef.current = '';
      setUnderstood(ex);
      setAiNote('✨ AI ने सुधार करके दोबारा लिखा');
      setBusy('build');
      const b = await build(ex, source, nextTyped, tehsilAuto);
      if (mountedRef.current) { show(b); setFixText(''); }
    } catch (e) {
      logger.warn('[SmartChalani] fix failed:', e);
      if (mountedRef.current) setError('दोबारा नहीं लिख सका — दोबारा कोशिश करें।');
    } finally {
      if (mountedRef.current) setBusy('');
    }
  };

  // ── ✏️ विवरण दोबारा लिखवाएँ (2A): only the विवाद का विवरण, the rest of the चालानी stays ────────────
  const handleVivran = async () => {
    const fix = vivranFix.trim();
    if (!fix || !cardEx || !source || !built || busy) return;
    if (!(await okToReplace())) return;
    setError('');
    try {
      setBusy('vivran');
      const t = text.trim();
      const ai = await aiRewriteVivran({ text: t, source, vivran: built.matter, fix, samples: samplesFor(t, source) });
      if (!mountedRef.current) return;
      if (!ai.vivran) { setError(`विवरण दोबारा नहीं लिख सका — ${ai.reason}। नीला हिस्सा editor में ख़ुद बदल सकते हैं।`); return; }
      const ex: ChalaniExtract = { ...cardEx, vivran: ai.vivran };
      ownVivranRef.current = '';
      setUnderstood(ex);
      setBusy('build');
      const b = await build(ex, source, typed, autoTehsil);
      if (mountedRef.current) { show(b); setVivranFix(''); }
    } catch (e) {
      logger.warn('[SmartChalani] vivran rewrite failed:', e);
      if (mountedRef.current) setError('विवरण दोबारा नहीं लिख सका — दोबारा कोशिश करें।');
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

  const C: Colors = { P, R, MARK };
  const corr = understood?.corrections;
  const blue = AI_BLUE[scheme];
  // 🛡 जाँच (3A) — live from the editor text
  const checks = useMemo(() => {
    if (!built || !understood) return [];
    if (mode === '170' && kind) {
      return checks170({
        ex: understood as Extract170, kind, side, typed, tehsil: built.tehsil, roughText: `${text}\n${cardInform}`, fills: built.fills,
        builtPlain: built.plain, nowPlain: htmlToPlainText(editorHtml),
      });
    }
    return chalaniChecks({
      ex: applyTyped(understood, built.source, typed), source: built.source, tehsil: built.tehsil, roughText: `${text}\n${ownVivranRef.current}`,
      builtPlain: built.plain, nowPlain: htmlToPlainText(editorHtml),
    });
  }, [built, understood, typed, text, editorHtml, mode, kind, side, cardInform]);
  /** what the editor paints blue: the AI विवरण and / or the 170 fills */
  const aiMark = useMemo(() => {
    if (!built) return undefined;
    const list = [...(built.aiVivran ? [built.matter] : []), ...built.fills.filter((x) => x.length >= 3)];
    return list.length ? list : undefined;
  }, [built]);
  const checksOk = checks.filter((x) => x.ok).length;

  const typeMissing = mode === '170' ? (kind ? missing170(kind, typed, understood as Extract170 | null) : []) : source ? missingTypeFields(source, typed) : [];
  const chosen = mode === '170' ? !!kind : !!source;
  const ek170 = mode === '170' && !!kind && sideOf(kind, side) === 'ek';
  const fields: readonly (Field170 | (typeof TYPE_FIELDS)[ChalaniSource][number])[] = mode === '170' ? (kind ? FIELDS_170[kind] : []) : source ? TYPE_FIELDS[source] : [];
  const shownTehsil = autoValue('Tehsil');
  const autoPills = [
    `${autoValue('pad')} ${autoValue('OfficerName') || '………'}`,
    `थाना ${autoValue('PoliceStation') || '………'}`,
    `जनपद ${autoValue('District') || '………'}`,
    shownTehsil ? `तहसील ${shownTehsil}` : 'तहसील: गाँव से',
    autoValue('Magistrate'),
    `आज ${isoToDmy(todayIso())}`,
  ];

  return (
    <View style={{ flex: 1, backgroundColor: P.background }}>
      <AppHeader title="स्मार्ट चालानी" subtitle={mode === '170' ? 'AI चालानी सहायक · धारा 170/126/135 BNSS' : 'AI चालानी सहायक · धारा 126/135 BNSS'} onBack={leave} />
      <KeyboardAvoidingView behavior={process.env.EXPO_OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView ref={scrollRef} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
          {/* 1 — type first */}
          {/* 1A — 126/135 ⇄ 170 गिरफ्तारी */}
          <View
            style={{ flexDirection: 'row', marginTop: 12, borderRadius: 12, borderWidth: 1, borderColor: R.outlineVariant, backgroundColor: P.secondary, padding: 3 }}
            accessibilityRole="tablist"
          >
            {([['126', '126/135 चालानी'], ['170', '170 गिरफ्तारी चालानी']] as const).map(([m, label]) => {
              const on = mode === m;
              return (
                <Pressable
                  key={m}
                  onPress={() => handleMode(m)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={label}
                  style={{ flex: 1, minHeight: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? P.card : 'transparent', elevation: on ? 1 : 0 }}
                >
                  <Text numberOfLines={1} textBreakStrategy="simple" style={{ fontSize: 14, fontWeight: on ? '700' : '600', color: on ? MODULE_COLORS.nk[scheme] : P.mutedForeground }}>
                    {on ? '✓ ' : ''}{label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* 1 — type first */}
          <FormSection no={1} title={mode === '170' ? 'गिरफ्तारी कहाँ हुई?' : 'चालानी किस मामले से?'} accent={NK}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {mode === '126' ? CHALANI_SOURCES.map((s) => {
                const on = s.id === source;
                return (
                  <Pressable
                    key={s.id}
                    onPress={() => handleSource(s.id)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={s.label}
                    style={{
                      width: '31.5%', minHeight: 64, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4,
                      borderWidth: on ? 2 : 1, borderColor: on ? NK : R.outlineVariant,
                      backgroundColor: on ? MODULE_COLORS.nk[scheme] + '14' : 'transparent',
                    }}
                  >
                    <Text style={{ fontSize: 20 }}>{TILE_ICON[s.id]}</Text>
                    <Text numberOfLines={1} textBreakStrategy="simple" style={{ fontSize: 13, fontWeight: on ? '700' : '600', color: on ? MODULE_COLORS.nk[scheme] : P.foreground }}>
                      {on ? '✓ ' : ''}{s.label}
                    </Text>
                  </Pressable>
                );
              }) : KINDS_170.map((k) => {
                const on = k.id === kind;
                return (
                  <Pressable
                    key={k.id}
                    onPress={() => handleKind(k.id, side)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={`${k.label} — ${k.sub}`}
                    style={{
                      width: '48.5%', minHeight: 64, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4,
                      borderWidth: on ? 2 : 1, borderColor: on ? NK : R.outlineVariant,
                      backgroundColor: on ? MODULE_COLORS.nk[scheme] + '14' : 'transparent',
                    }}
                  >
                    <Text style={{ fontSize: 20 }}>{k.icon}</Text>
                    <Text numberOfLines={1} textBreakStrategy="simple" style={{ fontSize: 13, fontWeight: on ? '700' : '600', color: on ? MODULE_COLORS.nk[scheme] : P.foreground }}>
                      {on ? '✓ ' : ''}{k.label}
                    </Text>
                    <Text numberOfLines={1} textBreakStrategy="simple" style={{ fontSize: 12, color: P.mutedForeground }}>{k.sub}</Text>
                  </Pressable>
                );
              })}
            </View>

            {/* 2A — एकपक्षीय / उभयपक्षीय (मुकदमा: एकपक्षीय only) */}
            {mode === '170' && kind && kind !== 'mukadma' ? (
              <View style={{ flexDirection: 'row', marginTop: 10, borderRadius: 10, borderWidth: 1, borderColor: R.outlineVariant, backgroundColor: P.secondary, padding: 3 }}>
                {([['ek', 'एकपक्षीय'], ['ubhay', 'उभयपक्षीय (दोनों पक्ष)']] as const).map(([sd, label]) => {
                  const on = side === sd;
                  return (
                    <Pressable
                      key={sd}
                      onPress={() => handleKind(kind, sd)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                      accessibilityLabel={label}
                      style={{ flex: 1, minHeight: 36, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? P.card : 'transparent', elevation: on ? 1 : 0 }}
                    >
                      <Text numberOfLines={1} textBreakStrategy="simple" style={{ fontSize: 13.5, fontWeight: on ? '700' : '600', color: on ? MODULE_COLORS.nk[scheme] : P.mutedForeground }}>
                        {on ? '✓ ' : ''}{label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            {chosen ? (
              fields.length ? (
                <View style={{ marginTop: 12, gap: 10 }}>
                  {fields.map((f) => (
                    <View key={f.key}>
                      <FormLabel label={f.label} required={f.required} />
                      {f.kind === 'date' ? (
                        <DateField
                          value={typed[f.key] ?? ''}
                          onChange={(v) => setTyped((p) => ({ ...p, [f.key]: v }))}
                          clearable={!f.required}
                          pickerTitle={f.label}
                          accentColor={NK}
                        />
                      ) : (
                        <Input
                          type={f.kind === 'multiline' ? 'multiline' : f.kind === 'number' ? 'number' : 'text'}
                          autoGrow={f.kind === 'multiline'}
                          autoGrowMinLines={1}
                          value={typed[f.key] ?? ''}
                          onChangeText={(v) => setTyped((p) => ({ ...p, [f.key]: f.kind === 'time' ? v.replace(/[^\d:.]/g, '').slice(0, 5) : v }))}
                          placeholder={f.placeholder}
                          accessibilityLabel={f.label}
                        />
                      )}
                    </View>
                  ))}
                  <Text style={{ fontSize: 12, color: P.mutedForeground }}>
                    {mode === '170' && kind === 'kshetra' ? 'खुली रवानगी GD हो तो रपट नं0 अपने-आप भरा। ' : ''}रफ़ जानकारी में लिखा हो तो AI ख़ुद भर देगा।
                  </Text>
                </View>
              ) : (
                <Text style={{ fontSize: 13, color: P.mutedForeground, marginTop: 10 }}>इस type में अलग से कुछ नहीं भरना।</Text>
              )
            ) : (
              <Text style={{ fontSize: 13, color: P.mutedForeground, marginTop: 10 }}>{mode === '170' ? 'पहले चुनें कि गिरफ्तारी कहाँ हुई।' : 'पहले चालानी type चुनें।'}</Text>
            )}
          </FormSection>

          {chosen ? (
            <>
              {/* 2 — filled by itself */}
              <View style={{ marginTop: 14, backgroundColor: R.primaryContainer, borderRadius: 16, padding: 12 }}>
                <Pressable
                  onPress={() => setAutoOpen((o) => !o)}
                  accessibilityRole="button"
                  accessibilityLabel="अपने-आप भरी जानकारी बदलें"
                  hitSlop={8}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 32 }}
                >
                  <Check size={16} color={R.onPrimaryContainer} />
                  <Text style={{ flex: 1, fontSize: 14, fontWeight: '700', color: R.onPrimaryContainer }}>अपने-आप भरा · {autoPills.length} जानकारी</Text>
                  <Text style={{ fontSize: 13, fontWeight: '600', color: R.onPrimaryContainer }}>{autoOpen ? 'बंद करें' : 'बदलें'}</Text>
                  {autoOpen ? <ChevronUp size={16} color={R.onPrimaryContainer} /> : <ChevronDown size={16} color={R.onPrimaryContainer} />}
                </Pressable>
                {autoOpen ? (
                  <View style={{ marginTop: 8, gap: 8, backgroundColor: P.card, borderRadius: 12, padding: 12 }}>
                    {AUTO_FIELDS.map((a) => (
                      <View key={a.key}>
                        <FormLabel label={a.label} />
                        <Input
                          value={autoEdit[a.key] ?? autoValue(a.key)}
                          onChangeText={(v) => setAutoEdit((p) => ({ ...p, [a.key]: v }))}
                          placeholder={a.key === 'Tehsil' ? 'खाली = गाँव से अपने-आप' : undefined}
                          accessibilityLabel={a.label}
                        />
                      </View>
                    ))}
                    <Text style={{ fontSize: 12, color: P.mutedForeground }}>सिर्फ़ इस चालानी के लिए — सेटिंग नहीं बदलेगी।</Text>
                  </View>
                ) : (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                    {autoPills.map((t) => (
                      <View key={t} style={{ backgroundColor: P.card, borderRadius: 8, paddingHorizontal: 9, paddingVertical: 4 }}>
                        <Text style={{ fontSize: 12.5, color: R.successText }}>{t}</Text>
                      </View>
                    ))}
                  </View>
                )}
              </View>

              {/* 3 — rough text */}
              <FormSection no={2} title="रफ़ जानकारी लिखें" accent={NK}>
                <FormLabel label={mode === '170' ? 'नाम, पिता, उम्र, पता, गिरफ्तारी का स्थान, समय, सूचना किसे दी, विवाद — जैसे-तैसे' : 'दोनों पक्षों के नाम, पिता, उम्र, गाँव और विवाद — जैसे-तैसे'} />
                <Input
                  type="multiline"
                  autoGrow
                  value={text}
                  onChangeText={(v) => { setText(v); setError(''); }}
                  placeholder={mode === '170' ? EXAMPLE_170 : EXAMPLE}
                  clearCopy
                  maxLength={2000}
                  accessibilityLabel="रफ़ जानकारी"
                />
                <Text style={{ fontSize: 13, color: P.mutedForeground, marginTop: 6 }}>🎤 keyboard के माइक से बोलकर भी लिख सकते हैं।</Text>
                <BigButton
                  c={C}
                  label={busy === 'ai' ? 'AI समझ रहा है…' : understood ? 'फिर से समझें' : 'AI से समझें'}
                  onPress={handleUnderstand}
                  disabled={!text.trim() || !!busy}
                  loading={busy === 'ai'}
                  icon={<Sparkles size={18} color={P.primaryForeground} />}
                />
              </FormSection>

              {/* 3B — what the AI understood */}
              {understood ? (
                <View onLayout={(e) => { sectionYRef.current.card = e.nativeEvent.layout.y; }}>
                  <FormSection no={3} title="AI ने समझा — जाँच लें" accent={NK}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                      <Sparkles size={14} color={R.successText} />
                      <Text style={{ flex: 1, fontSize: 13, color: R.successText }}>{aiNote}</Text>
                    </View>
                    <FormLabel label={`${ek170 ? 'गिरफ्तार व्यक्ति' : 'प्रथम पक्ष'} (${cardEx?.firstParty.length ?? 0})`} />
                    <CardBox c={C} value={cardFirst} onChangeText={setCardFirst} placeholder="कोई नाम नहीं मिला — यहाँ लिखें" label={ek170 ? 'गिरफ्तार व्यक्ति' : 'प्रथम पक्ष'} />
                    <View style={{ height: 10 }} />
                    {ek170 ? null : (
                      <>
                        <FormLabel label={`द्वितीय पक्ष (${cardEx?.secondParty.length ?? 0})`} />
                        <CardBox c={C} value={cardSecond} onChangeText={setCardSecond} placeholder="कोई नाम नहीं मिला — यहाँ लिखें" label="द्वितीय पक्ष" />
                        <View style={{ height: 10 }} />
                      </>
                    )}
                    <FormLabel label={understood.vivran ? 'गाँव · विवाद का विवरण (AI)' : 'गाँव · विवाद'} />
                    <CardBox c={C} value={cardPlace} onChangeText={setCardPlace} placeholder="ग्राम … · विवाद" label="गाँव व विवाद का विवरण" />
                    {mode === '170' ? (
                      <>
                        <View style={{ height: 10 }} />
                        <FormLabel label="गिरफ्तारी की सूचना किसे दी" />
                        <CardBox c={C} value={cardInform} onChangeText={setCardInform} placeholder="जैसे: पिता रामलाल · खाली = परिजनों" label="गिरफ्तारी की सूचना किसे दी" />
                        {boxes170?.fills.length ? (
                          <Text style={{ fontSize: 12, color: blue.fg, marginTop: 6 }}>✨ AI ने प्रारूप के 1–6 खानों में {boxes170.fills.length} जगह ……… भरी — चालानी में नीली दिखेगी।</Text>
                        ) : null}
                      </>
                    ) : null}
                    {corr?.length ? (
                      <Text style={{ fontSize: 12, color: P.mutedForeground, marginTop: 6 }}>
                        🟨 AI ने वर्तनी सुधारी ({corr.length}):{' '}
                        {corr.map((x, i) => (
                          <Text key={x.to}>{i ? ', ' : ''}{x.from} → <Text style={{ backgroundColor: MARK.bg, color: MARK.fg }}>{x.to}</Text></Text>
                        ))}
                      </Text>
                    ) : null}
                    {cardEdited ? (
                      <Text style={{ fontSize: 12, color: R.successText, marginTop: 6 }}>✎ आपने बदला — चालानी में यही छपेगा</Text>
                    ) : null}
                    {typeMissing.length ? (
                      <Text style={{ fontSize: 13, color: P.destructive, marginTop: 8 }}>ऊपर भरें: {typeMissing.join(', ')}</Text>
                    ) : null}
                    <Text style={{ fontSize: 12, color: P.mutedForeground, marginTop: 6 }}>गलत हो तो खाने पर tap करके वहीं ठीक करें, फिर “{built ? 'चालानी फिर से बनाएँ' : 'ठीक है, चालानी बनाएँ'}”। एक लाइन = एक व्यक्ति।</Text>
                    <BigButton
                      c={C}
                      label={busy === 'build' ? 'चालानी बन रही है…' : built ? 'चालानी फिर से बनाएँ' : 'ठीक है, चालानी बनाएँ'}
                      onPress={handleBuild}
                      disabled={!!busy}
                      loading={busy === 'build'}
                      icon={<Check size={18} color={P.primaryForeground} />}
                    />
                  </FormSection>
                </View>
              ) : null}

              {/* 4 — the letters + rewrite */}
              {built ? (
                <View onLayout={(e) => { sectionYRef.current.editor = e.nativeEvent.layout.y; }}>
                  <FormSection no={4} title="बनी हुई चालानी" accent={NK}>
                    {/* 3A — 🛡 जाँच (free, no AI) */}
                    <View
                      style={{
                        borderWidth: 1, borderRadius: 16, padding: 12, marginBottom: 12, gap: 4,
                        borderColor: checksOk === checks.length ? R.outlineVariant : R.warningText,
                        backgroundColor: checksOk === checks.length ? 'transparent' : R.warningContainer,
                      }}
                      accessibilityLabel={`जाँच ${checks.length} में से ${checksOk} ठीक`}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 }}>
                        <ShieldCheck size={16} color={checksOk === checks.length ? R.successText : R.onWarningContainer} />
                        <Text style={{ fontSize: 14, fontWeight: '700', color: checksOk === checks.length ? P.foreground : R.onWarningContainer }}>
                          जाँच · {checks.length} में से {checksOk} ठीक
                        </Text>
                      </View>
                      {checks.map((x) => (
                        <View key={x.text} style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
                          <Text style={{ fontSize: 13, fontWeight: '700', color: x.ok ? R.successText : R.warningText, width: 16 }}>{x.ok ? '✓' : '⚠'}</Text>
                          <Text style={{ flex: 1, fontSize: 13, lineHeight: 19, color: checksOk === checks.length ? P.foreground : R.onWarningContainer }}>{x.text}</Text>
                        </View>
                      ))}
                      {checks.some((x) => !x.ok && x.text.includes(BLANK)) ? (
                        <Text style={{ fontSize: 12, color: R.onWarningContainer, marginTop: 2 }}>पत्र में “{BLANK}” वाली जगह पर tap करके भरें।</Text>
                      ) : null}
                    </View>

                    <DocumentEditor
                      value={editorHtml}
                      onChangeText={setEditorHtml}
                      title={built.formatTitle}
                      placeholder="चालानी यहाँ दिखेगी"
                      accessibilityLabel="बनी हुई चालानी"
                      blankFill
                      aiMark={aiMark}
                    />
                    {aiMark ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 }}>
                        <View style={{ width: 14, height: 14, borderRadius: 4, backgroundColor: blue.bg, borderWidth: 1, borderColor: blue.line }} />
                        <Text style={{ flex: 1, fontSize: 12, color: P.mutedForeground }}>{mode === '170' ? 'नीला = AI ने भरा हिस्सा · बाकी app का तय प्रारूप' : 'नीला = AI ने लिखा विवाद का विवरण · बाकी app का तय प्रारूप'}</Text>
                      </View>
                    ) : null}
                    <Text style={{ fontSize: 12, color: R.successText, marginTop: 8 }}>
                      ✓ {understood?.corrections?.length ? `AI ने ${understood.corrections.length} शब्द सुधारे · ` : ''}{mode === '170' ? built.formatTitle : `${CHALANI_SOURCES.find((s) => s.id === built.source)?.label} प्रारूप`}
                    </Text>

                    {/* 2A — rewrite only the विवरण (126/135 only) */}
                    {mode === '126' ? (
                    <View style={{ marginTop: 14, borderWidth: 1, borderColor: blue.line, borderRadius: 16, padding: 12 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                        <PenLine size={15} color={blue.fg} />
                        <Text style={{ flex: 1, fontSize: 14, fontWeight: '700', color: P.foreground }}>विवरण में क्या बदलना है?</Text>
                      </View>
                      <Input
                        type="multiline"
                        autoGrow
                        autoGrowMinLines={1}
                        value={vivranFix}
                        onChangeText={(v) => { setVivranFix(v); setError(''); }}
                        placeholder={VIVRAN_EXAMPLE}
                        maxLength={300}
                        accessibilityLabel="विवरण में क्या बदलना है"
                      />
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                        {VIVRAN_CHIPS.map((ch) => (
                          <Pressable
                            key={ch.label}
                            onPress={() => setVivranFix((b) => addChip(b, ch.add))}
                            accessibilityRole="button"
                            accessibilityLabel={ch.label}
                            hitSlop={4}
                            style={{ minHeight: 36, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, borderColor: R.outlineVariant, backgroundColor: P.secondary }}
                          >
                            <Text style={{ fontSize: 13, color: P.foreground }}>{ch.label}</Text>
                          </Pressable>
                        ))}
                      </View>
                      <BigButton
                        c={C}
                        label={busy === 'vivran' ? 'AI विवरण लिख रहा है…' : 'विवरण दोबारा लिखवाएँ'}
                        onPress={handleVivran}
                        disabled={!vivranFix.trim() || !!busy}
                        loading={busy === 'vivran'}
                        tonal
                        icon={<RefreshCw size={18} color={R.onPrimaryContainer} />}
                      />
                      <Text style={{ fontSize: 12, color: P.mutedForeground, marginTop: 6 }}>सिर्फ़ विवाद वाला (नीला) हिस्सा बदलेगा — नाम, धारा, नोटिस वैसे ही रहेंगे।</Text>
                    </View>
                    ) : null}

                    <View style={{ marginTop: 14, borderWidth: 1, borderColor: R.outlineVariant, borderRadius: 16, padding: 12 }}>
                      <FormLabel label={mode === '170' ? '🔄 क्या ठीक करना है? (नाम, समय, भरे हिस्से…)' : '🔄 नाम / पक्ष / गाँव में कुछ ठीक करना है?'} />
                      <Input
                        type="multiline"
                        autoGrow
                        autoGrowMinLines={1}
                        value={fixText}
                        onChangeText={(v) => { setFixText(v); setError(''); }}
                        placeholder={mode === '170' ? FIX_EXAMPLE_170 : FIX_EXAMPLE}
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
                      <Text style={{ fontSize: 12, color: P.mutedForeground, marginTop: 6 }}>या ऊपर editor में ख़ुद बदलें।</Text>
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
        {built ? (
          <FormSaveBar label={saving ? 'सहेज रहे हैं…' : '✓ सहेजें — निरोधात्मक में जोड़ें'} onPress={handleSave} disabled={saving || !!busy} />
        ) : null}
      </KeyboardAvoidingView>
    </View>
  );
}
