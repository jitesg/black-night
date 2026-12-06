/**
 * "टाइप करते समय वाक्य दिखे" (owner, sample C + ⛶ पूरा देखें approved; all formats).
 *
 *  • A fill screen wraps its fields in <LiveTemplateProvider template={format.vivran} …> (formats/fill, प्रार्थना पत्र + न्यायालय
 *    fill-format, केस डायरी कार्यवाही panel).
 *  • FormatKeyField calls useLiveSentence(): while a typed box (text / multiline / number / decimal) has focus, a green strip
 *    right ABOVE the box shows the report sentence that box goes into, the typed part yellow (empty → "______").
 *  • "⛶ पूरा देखें" → full-screen sheet: the whole report, this box yellow, other filled boxes green, scrolled to this box;
 *    "✎ खाने पर वापस" / ✕ / back → the same box gets focus again.
 * Display only — the report itself is built exactly as before. Rules: src/lib/liveSentence.ts.
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Modal, Pressable, ScrollView, Text, View, type TextInput } from 'react-native';
import { useColorScheme } from 'nativewind';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FileText, Maximize2, PencilLine, X } from 'lucide-react-native';
import { THEME } from '@/lib/theme';
import { NAV_BAR_INSET } from '@/lib/navBarInset';
import { generateReport, type KeyDefForRender } from '@/lib/templateEngine';
import { htmlToPlainText } from '@/lib/stringUtils';
import {
  BLANK, buildLivePreview, fullSegments, isLiveKey, sentenceSegments, type LiveCell, type LiveKeyDef, type Seg,
} from '@/lib/liveSentence';

// ── context: the format being filled ─────────────────────────────────────────────────────────────

interface LiveTemplate {
  template: string;
  title?: string;
  /** values the report gets on top of the form (workspace pills: थाना / जनपद / नाम …) */
  extra?: Record<string, string>;
}
const LiveTemplateContext = createContext<LiveTemplate | null>(null);

export function LiveTemplateProvider({ template, title, extra, children }: LiveTemplate & { children: React.ReactNode }) {
  const v = useMemo(() => (template ? { template, title, extra } : null), [template, title, extra]);
  return <LiveTemplateContext.Provider value={v}>{children}</LiveTemplateContext.Provider>;
}

// ── colours (light / dark) ───────────────────────────────────────────────────────────────────────

const LIGHT = { stripBg: '#F1F7F3', stripBd: '#CFE3D6', green: '#15803D', hl: '#FEF08A', hlText: '#111827', blank: '#B45309', fill: '#DCFCE7' };
const DARK = { stripBg: '#16261D', stripBd: '#2F4A3A', green: '#4ADE80', hl: '#854D0E', hlText: '#FEF9C3', blank: '#FBBF24', fill: '#14532D' };
// the full view is a white "paper" in both themes (like the A4 preview)
const PAPER = { hl: '#FEF08A', blank: '#B45309', fill: '#DCFCE7', text: '#111111' };

/** Report text for the preview (user formats are editor HTML). */
function previewReport(
  lt: LiveTemplate, values: Record<string, string>, keys: KeyDefForRender[], current: string, cell?: LiveCell,
): string | null {
  const merged = { ...values, ...(lt.extra ?? {}) };
  return buildLivePreview((v) => {
    const r = generateReport(lt.template, v, keys);
    return /<[a-z][^>]*>/i.test(r) ? htmlToPlainText(r) : r;
  }, merged, keys as LiveKeyDef[], current, cell);
}

// ── hook used by FormatKeyField ──────────────────────────────────────────────────────────────────

export interface LiveSentenceBinding {
  /** compose into the box's own onFocus / onBlur */
  onFocus: () => void;
  onBlur: () => void;
  /** give to the <Input ref> so "खाने पर वापस" can focus it again */
  inputRef: React.RefObject<TextInput | null>;
  /** strip shown above the box (null when not typing) + the full-screen sheet */
  aboveBox: React.ReactNode;
  /** give to the box's onSelectionChange — a long box's strip shows the part around the cursor (owner) */
  onSelectionChange: (e: { nativeEvent: { selection: { start: number; end: number } } }) => void;
}

export function useLiveSentence(
  keyDef: LiveKeyDef, value: string, allValues?: Record<string, string>, allKeys?: KeyDefForRender[],
  /** a typed cell of a row list (item_group): `value` = the whole list JSON, this cell is the one shown */
  cell?: LiveCell,
): LiveSentenceBinding | null {
  const lt = useContext(LiveTemplateContext);
  const enabled = !!lt && !!allValues && !!allKeys && (cell ? keyDef.field_type === 'item_group' : isLiveKey(keyDef));
  const cellRow = cell?.row ?? -1;
  const cellCol = cell?.col ?? '';
  const [focused, setFocused] = useState(false);
  const [full, setFull] = useState(false);
  const [report, setReport] = useState<string | null | undefined>(undefined);
  const inputRef = useRef<TextInput | null>(null);
  const blurTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (blurTimer.current) clearTimeout(blurTimer.current); }, []);

  // build the report a moment after typing stops (keeps typing smooth on long formats)
  const active = enabled && (focused || full);
  useEffect(() => {
    if (!active || !lt || !allKeys) return;
    const vals = { ...(allValues ?? {}), [keyDef.key_name]: value };
    const t = setTimeout(() => {
      const c = cellRow >= 0 ? { row: cellRow, col: cellCol } : undefined;
      try { setReport(previewReport(lt, vals, allKeys, keyDef.key_name, c)); } catch { setReport(null); }
    }, report === undefined ? 0 : 150);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `report` only picks the first delay
  }, [active, lt, allKeys, allValues, keyDef.key_name, value, cellRow, cellCol]);

  const onFocus = useCallback(() => {
    if (blurTimer.current) clearTimeout(blurTimer.current);
    setFocused(true);
  }, []);
  const fullRef = useRef(false);
  // cursor place in the box (0…1): a long box's strip shows the part around it (sentenceSegments window)
  const [cursor, setCursor] = useState<number | undefined>(undefined);
  const valueLen = cellRow >= 0 ? -1 : value.length;
  const onSelectionChange = useCallback((e: { nativeEvent: { selection: { start: number; end: number } } }) => {
    const end = e?.nativeEvent?.selection?.end;
    if (typeof end !== 'number') return;
    setCursor((prev) => {
      const len = valueLen > 0 ? valueLen : end;
      const next = len > 0 ? Math.round((end / len) * 50) / 50 : 1;
      return prev === next ? prev : next;
    });
  }, [valueLen]);
  const onBlur = useCallback(() => {
    if (blurTimer.current) clearTimeout(blurTimer.current);
    blurTimer.current = setTimeout(() => {
      setFocused(false);
      // next focus builds a fresh sentence (no old text flashing) — kept while the full view is open
      if (!fullRef.current) setReport(undefined);
    }, 150);
  }, []);
  const openFull = useCallback(() => { fullRef.current = true; Keyboard.dismiss(); setFull(true); }, []);
  const closeFull = useCallback(() => {
    fullRef.current = false;
    setFull(false);
    setTimeout(() => inputRef.current?.focus(), 250);
  }, []);

  if (!enabled) return null;
  const sentence = report ? sentenceSegments(report, cursor) : report === null ? null : undefined;
  return {
    onFocus,
    onBlur,
    inputRef,
    onSelectionChange,
    aboveBox: (
      <>
        {focused && sentence !== undefined ? <LiveStrip segs={sentence} onFull={report ? openFull : undefined} /> : null}
        {full && report ? <LiveFullSheet report={report} title={lt?.title} onClose={closeFull} /> : null}
      </>
    ),
  };
}

// ── strip above the box ──────────────────────────────────────────────────────────────────────────

function LiveStrip({ segs, onFull }: { segs: Seg[] | null; onFull?: () => void }) {
  const { colorScheme } = useColorScheme();
  const dark = colorScheme === 'dark';
  const c = dark ? DARK : LIGHT;
  const fg = THEME[dark ? 'dark' : 'light'].foreground;
  const muted = THEME[dark ? 'dark' : 'light'].mutedForeground;
  return (
    <View
      style={{
        backgroundColor: c.stripBg, borderWidth: 1, borderColor: c.stripBd, borderLeftWidth: 3, borderLeftColor: c.green,
        borderRadius: 10, borderBottomLeftRadius: 2, paddingHorizontal: 10, paddingTop: 6, paddingBottom: 8, gap: 2,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <FileText size={13} color={c.green} />
        <Text style={{ flex: 1, fontSize: 11.5, fontWeight: '700', color: c.green }}>प्रारूप में ऐसे छपेगा</Text>
        {onFull ? (
          <Pressable
            onPress={onFull}
            hitSlop={8}
            accessibilityLabel="पूरा प्रारूप देखें"
            style={{
              flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderColor: c.green, borderRadius: 999,
              paddingHorizontal: 9, paddingVertical: 2, backgroundColor: THEME[dark ? 'dark' : 'light'].card,
            }}
          >
            <Maximize2 size={11} color={c.green} />
            <Text style={{ fontSize: 11.5, fontWeight: '700', color: c.green }}>पूरा देखें</Text>
          </Pressable>
        ) : null}
      </View>
      {segs ? (
        <Text style={{ fontSize: 13.5, lineHeight: 22, color: fg, textAlign: 'justify' }}>
          {segs.map((s, i) => <SegText key={i} s={s} hl={c.hl} hlText={c.hlText} blank={c.blank} fill={null} />)}
        </Text>
      ) : (
        <Text style={{ fontSize: 12.5, lineHeight: 20, color: muted }}>
          यह खाना अभी प्रारूप में नहीं आ रहा — ऊपर का चुनाव / सूची भरने पर इसका वाक्य दिखेगा।
        </Text>
      )}
    </View>
  );
}

function SegText({ s, hl, hlText, blank, fill }: { s: Seg; hl: string; hlText: string; blank: string; fill: string | null }) {
  if (s.kind === 'cur') {
    return s.t === BLANK
      ? <Text style={{ color: blank, fontWeight: '700' }}>{s.t}</Text>
      : <Text style={{ backgroundColor: hl, color: hlText, fontWeight: '700' }}>{s.t}</Text>;
  }
  if (s.kind === 'other' && fill) return <Text style={{ backgroundColor: fill }}>{s.t}</Text>;
  return <Text>{s.t}</Text>;
}

// ── full-screen sheet ────────────────────────────────────────────────────────────────────────────

function LiveFullSheet({ report, title, onClose }: { report: string; title?: string; onClose: () => void }) {
  const { colorScheme } = useColorScheme();
  const dark = colorScheme === 'dark';
  const t = THEME[dark ? 'dark' : 'light'];
  const c = dark ? DARK : LIGHT;
  const insets = useSafeAreaInsets();
  const { paras, curPara } = useMemo(() => fullSegments(report), [report]);
  const scrollRef = useRef<ScrollView>(null);
  const paperY = useRef(0);
  const scrolled = useRef(false);

  return (
    <Modal visible animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: t.secondary, paddingTop: insets.top, paddingBottom: NAV_BAR_INSET }}>
        <View
          style={{
            flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 10,
            backgroundColor: t.card, borderBottomWidth: 1, borderBottomColor: t.border,
          }}
        >
          <FileText size={18} color={c.green} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 15, fontWeight: '700', color: t.foreground }}>पूरा प्रारूप</Text>
            {title ? <Text numberOfLines={1} style={{ fontSize: 12, color: t.mutedForeground }}>{title}</Text> : null}
          </View>
          <Pressable
            onPress={onClose}
            hitSlop={8}
            accessibilityLabel="बंद करें"
            style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: t.secondary }}
          >
            <X size={18} color={t.foreground} />
          </Pressable>
        </View>

        <ScrollView ref={scrollRef} contentContainerStyle={{ padding: 12, gap: 10 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 12, rowGap: 4 }}>
            <Legend bg={PAPER.hl} label="अभी वाला खाना" color={t.mutedForeground} />
            <Legend bg={PAPER.fill} label="भरा हुआ" color={t.mutedForeground} />
            <Text style={{ fontSize: 12, color: t.mutedForeground }}>
              <Text style={{ color: c.blank, fontWeight: '700' }}>{BLANK}</Text> खाली
            </Text>
          </View>
          <View
            onLayout={(e) => { paperY.current = e.nativeEvent.layout.y; }}
            style={{ backgroundColor: '#FFFFFF', borderRadius: 6, paddingHorizontal: 16, paddingVertical: 18, gap: 8, borderWidth: 1, borderColor: t.border }}
          >
            {paras.map((segs, i) => (
              <Text
                key={i}
                onLayout={i === curPara ? (e) => {
                  if (scrolled.current) return;
                  scrolled.current = true;
                  const y = paperY.current + e.nativeEvent.layout.y - 80;
                  setTimeout(() => scrollRef.current?.scrollTo({ y: Math.max(0, y), animated: true }), 60);
                } : undefined}
                style={{ fontSize: 14.5, lineHeight: 25, color: PAPER.text, textAlign: 'justify' }}
              >
                {segs.map((s, j) => <SegText key={j} s={s} hl={PAPER.hl} hlText={PAPER.text} blank={PAPER.blank} fill={PAPER.fill} />)}
              </Text>
            ))}
          </View>
        </ScrollView>

        <View style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: 12, backgroundColor: t.card, borderTopWidth: 1, borderTopColor: t.border }}>
          <Pressable
            onPress={onClose}
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 12, paddingVertical: 12, backgroundColor: '#15803D' }}
          >
            <PencilLine size={16} color="#FFFFFF" />
            <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '700' }}>खाने पर वापस</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

function Legend({ bg, label, color }: { bg: string; label: string; color: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <View style={{ width: 14, height: 10, borderRadius: 3, backgroundColor: bg }} />
      <Text style={{ fontSize: 12, color }}>{label}</Text>
    </View>
  );
}
