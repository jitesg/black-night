/**
 * AI GD लेखक (owner, sample 1A 2A 3A 4A) — pure rules, no imports from the app (tests: scripts/test_gd_ai.ts).
 *
 * The officer picks the GD type (6 tiles) and writes / speaks the event roughly; the Supabase function ai-gd-writer writes the
 * finished रोजनामचा आम entry in the office's register (the owner's gd-entry-writer skill — docs/gd-ai/). Only the guide parts of the
 * chosen type are sent (assets/gd-ai/gd_guide.json, built by scripts/gd_ai/build_guide.py) → quicker and cheaper.
 * An open रवानगी (no वापसी yet) goes along: a वापसी repeats its work; any other type gets a वापसी first (4B — two GDs).
 */

export type GdKindType = 'रवानगी' | 'वापसी' | 'तस्करा' | 'अन्य';
export type GdAiKind = 'rawangi' | 'wapsi' | 'taskara' | 'majroob' | 'fir' | 'other';

export interface GdAiKindDef {
  id: GdAiKind;
  label: string;
  icon: string;
  /** gd_guide.json section keys sent to the AI, in this order */
  sections: readonly string[];
  /** the GD list type for this kind's own entry */
  gdType: GdKindType;
  example: string;
}

export const GD_AI_KINDS: readonly GdAiKindDef[] = [
  { id: 'rawangi', label: 'रवानगी', icon: '🚓', gdType: 'रवानगी', sections: ['common', '1', '9', '21', '22', '8', '14', 'combos'],
    example: 'जैसे: क्षेत्र में रवानगी कर दो का0 अजय यादव के साथ, लम्बित प्रार्थना पत्र भी देखने हैं' },
  { id: 'wapsi', label: 'वापसी', icon: '🏠', gdType: 'वापसी', sections: ['common', '2', '3', '4', '16', '18', '23', '24', '9', 'combos'],
    example: 'जैसे: वापस आया, रास्ते में लावारिस बाइक मिली UP33 AT 5253, थाने लाकर खड़ी की' },
  { id: 'taskara', label: 'तस्करा', icon: '📝', gdType: 'तस्करा', sections: ['common', '11', '6', '17', '25', '27', '29', '30', '12', '20'],
    example: 'जैसे: मु0अ0सं0 235/2025 में धारा 115(2) BNS की बढ़ोत्तरी 118(1) BNS, तस्करा लिख दो' },
  { id: 'majroob', label: 'आमद मजरूब', icon: '🤕', gdType: 'अन्य', sections: ['common', '7', '26', '13', '31', '14'],
    example: 'जैसे: रामू पुत्र श्याम निवासी अघौरा मारपीट में घायल आया, मेडिकल हेतु सीएचसी भेजा का0 अजय के साथ' },
  { id: 'fir', label: 'FIR / NCR', icon: '⚖️', gdType: 'अन्य', sections: ['common', '5', '6', '19', '3', 'combos'],
    example: 'जैसे: वादी सुरेश पुत्र बाबूलाल निवासी अघौरा आया, प्रार्थना पत्र दिया, मु0अ0सं0 240/2025 धारा 115(2), 352 BNS कायम' },
  { id: 'other', label: 'अन्य', icon: '⋯', gdType: 'अन्य', sections: ['common', '10', '12', '15', '20', '28', '13', '22', 'combos'],
    example: 'जैसे: कानूनगो साहब आये, हल्का के जमीनी विवाद की जानकारी ली' },
];

export const kindDef = (k: GdAiKind): GdAiKindDef => GD_AI_KINDS.find((d) => d.id === k) ?? GD_AI_KINDS[GD_AI_KINDS.length - 1];

/** One real GD from the app's ⓘ notes (or an owner-approved template) — assets/gd-ai/gd_samples.json, scripts/gd_ai/build_samples.py. */
export interface GdSample { id: string; title: string; text: string; kinds: readonly string[]; approved: boolean }

/** The function accepts this much sample text (keep in step with MAX_SAMPLES in ai-gd-writer). */
export const MAX_SAMPLES = 5000;

const sampleWords = (t: string): string[] =>
  t.replace(/[।,.;:()\[\]"'“”‘’!?\-–—/]+/g, ' ').split(/\s+/).filter((w) => w.length >= 2 && !/^…+$/.test(w));

/**
 * A word without its matras / halant / bindu, so a quick typo still matches the sample (owner: "न्यायलय" never found
 * "न्यायालय" → the क्षेत्र भ्रमण template won and the court GD came out wrong). Pure; also lower-cases English.
 */
export const wordSkeleton = (w: string): string => w.toLowerCase().replace(/[\u0900-\u0903\u093A-\u094F\u0951-\u0957\u0962\u0963]/g, '');

/** Words in almost every GD request — they say nothing about WHICH GD, so they never pick a sample. */
const COMMON_WORDS = new Set(['रवानगी', 'रवाना', 'वापसी', 'हेतु', 'के', 'की', 'का', 'को', 'से', 'में', 'मे', 'मै', 'मैं', 'मेरी', 'मेरा', 'मुझे',
  'हम', 'इस', 'समय', 'थाना', 'थाने', 'उ0नि0', 'उपनिरीक्षक', 'gd', 'जीडी', 'करो', 'कर', 'दो', 'बनाओ', 'बना', 'लिखो', 'लिख', 'kro', 'karo', 'banao',
  'और', 'व', 'पर', 'है', 'हूँ', 'हुआ', 'जा', 'रहा', 'कार्य', 'सरकार'].map(wordSkeleton));

/**
 * The samples closest to the officer's rough text, for the AI to copy the structure from (owner: "प्रारूप के आधार पर सही से लिख दे").
 * Only samples of the chosen tile ('other' = any); score = rough-text words (matras ignored, COMMON_WORDS left out) found in the
 * title (×3) and the text (×1); an owner-approved template +2, but only when its TITLE matched a word (a template for another
 * work must not win on its bonus alone); best `n` with a score above 0, joined as "### title\ntext" within MAX_SAMPLES; no word
 * matched at all → '' (the AI writes from the guide and asks, rather than copy an unrelated template).
 */
export function pickSamples(kind: GdAiKind, text: string, samples: readonly GdSample[], n = 3): string {
  const pool = kind === 'other' ? samples : samples.filter((s) => s.kinds.includes(kind));
  const words = [...new Set(sampleWords(text).map(wordSkeleton))].filter((w) => w.length >= 2 && !COMMON_WORDS.has(w));
  const scored = pool.map((s, i) => {
    const title = sampleWords(s.title).map(wordSkeleton).join(' ');
    const body = sampleWords(s.text).map(wordSkeleton).join(' ');
    let score = 0;
    let titleHit = false;
    for (const w of words) {
      if (title.includes(w)) { score += 3; titleHit = true; }
      else if (body.includes(w)) score += 1;
    }
    const lead = s.approved && titleHit; // only then the AI is told "this template wins"
    return { s, i, lead, score: score + (lead ? 2 : 0) };
  });
  scored.sort((a, b) => b.score - a.score || a.i - b.i);
  let out = '';
  for (const { s, score, lead } of scored.slice(0, n)) {
    if (score <= 0) break;
    const part = `### ${lead ? '(अधिकारी का मंज़ूर ढाँचा) ' : ''}${s.title}\n${s.text}`;
    const next = out ? `${out}\n\n${part}` : part;
    if (next.length > MAX_SAMPLES) break;
    out = next;
  }
  return out;
}

/** The function accepts this much guide text (keep in step with MAX_GUIDE in ai-gd-writer). */
export const MAX_GUIDE = 20000;

/** Guide text for one kind: its sections joined (missing ones left out), cut at MAX_GUIDE on a section boundary. */
export function guideFor(kind: GdAiKind, sections: Readonly<Record<string, string>>): string {
  let out = '';
  for (const key of kindDef(kind).sections) {
    const s = sections[key]?.trim();
    if (!s) continue;
    const next = out ? `${out}\n\n${s}` : s;
    if (next.length > MAX_GUIDE) break;
    out = next;
  }
  return out;
}

export interface GdAiEntry { gdType: GdKindType; heading: string; body: string }
export interface GdTip { bad: string; good: string; why: string }
export interface GdCorrection { from: string; to: string }
export interface GdAiAnswer {
  entries: GdAiEntry[];
  /** the officer's line corrected — only when the change was large */
  correctedInput: string;
  /** "जोड़ी गयी बातें" — routine details the AI added */
  added: string[];
  /** "पुष्टि नहीं हुई" — facts that did not match / could not be checked */
  unverified: string[];
  /** "सुधार संकेत" — at most 3 */
  tips: GdTip[];
  /** one short question for facts the entry needs and the officer did not give ('' = none) */
  ask: string;
  corrections: GdCorrection[];
}

const GD_TYPES: readonly GdKindType[] = ['रवानगी', 'वापसी', 'तस्करा', 'अन्य'];
const str = (v: unknown, max = 4000): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const strList = (v: unknown, max: number): string[] =>
  Array.isArray(v) ? v.map((x) => str(x, 300)).filter(Boolean).slice(0, max) : [];

/** The function's answer checked again on the phone — any odd shape → null (the screen shows the reason). */
export function cleanGdAnswer(raw: unknown): GdAiAnswer | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const entries: GdAiEntry[] = [];
  if (Array.isArray(r.entries)) {
    for (const e of r.entries.slice(0, 3)) {
      if (!e || typeof e !== 'object') continue;
      const o = e as Record<string, unknown>;
      const heading = str(o.heading, 300);
      const body = str(o.body, 6000);
      if (!heading && !body) continue;
      const t = str(o.gdType, 20) as GdKindType;
      entries.push({ gdType: GD_TYPES.includes(t) ? t : 'अन्य', heading, body });
    }
  }
  if (!entries.length) return null;
  const tips: GdTip[] = Array.isArray(r.tips)
    ? r.tips.flatMap((t) => {
        if (!t || typeof t !== 'object') return [];
        const o = t as Record<string, unknown>;
        const tip = { bad: str(o.bad, 200), good: str(o.good, 200), why: str(o.why, 100) };
        return tip.bad && tip.good ? [tip] : [];
      }).slice(0, 3)
    : [];
  const corrections: GdCorrection[] = Array.isArray(r.corrections)
    ? r.corrections.flatMap((c) => {
        if (!c || typeof c !== 'object') return [];
        const o = c as Record<string, unknown>;
        const from = str(o.from, 100); const to = str(o.to, 100);
        return from && to && from !== to ? [{ from, to }] : [];
      }).slice(0, 30)
    : [];
  return {
    entries,
    correctedInput: str(r.correctedInput, 2000),
    added: strList(r.added, 10),
    unverified: strList(r.unverified, 10),
    tips,
    ask: str(r.ask, 400),
    corrections,
  };
}

/** GD विवरण as saved: the heading line, then the body paragraphs (plain text, like a format's report). */
export function entryText(e: Pick<GdAiEntry, 'heading' | 'body'>): string {
  const body = e.body.replace(/\n{3,}/g, '\n\n').trim();
  return [e.heading.trim(), body].filter(Boolean).join('\n');
}

/** Back from the edited box: first line = heading, the rest = body. */
export function splitEntryText(text: string): { heading: string; body: string } {
  const t = text.replace(/\r/g, '').trim();
  const i = t.indexOf('\n');
  return i < 0 ? { heading: t, body: '' } : { heading: t.slice(0, i).trim(), body: t.slice(i + 1).trim() };
}

/** 4B: an open रवानगी and a type other than वापसी → the AI writes that वापसी first. */
export const needsWapsiFirst = (kind: GdAiKind, hasOpenRawangi: boolean): boolean => hasOpenRawangi && kind !== 'wapsi';

/**
 * Same rule as the GD add screen: while a रवानगी is open the next new GD must be a वापसी.
 * '' = fine to save, else the Hindi reason.
 */
export function pairProblem(entries: readonly Pick<GdAiEntry, 'gdType'>[], hasOpenRawangi: boolean): string {
  if (!entries.length) return 'कोई GD नहीं बनी।';
  if (hasOpenRawangi && entries[0].gdType !== 'वापसी') return 'रवानगी चल रही है — पहली GD वापसी होनी चाहिए।';
  for (let i = 1; i < entries.length; i++) {
    if (entries[i - 1].gdType === 'रवानगी' && entries[i].gdType !== 'वापसी') return 'रवानगी के बाद अगली GD वापसी होनी चाहिए।';
  }
  return '';
}
