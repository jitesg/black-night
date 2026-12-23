/**
 * AI GD लेखक — which guide parts and which samples go to the AI (pure, NO imports, NO app code).
 *
 * This file is used in two places:
 *   1. the app + tests (through src/lib/gdAi.ts), and
 *   2. COPIED INTO the Supabase function docs/office-app/functions/ai-gd-writer/index.ts by `node scripts/gd_ai/build_function.mjs`
 *      (owner: "नियम बाहर रखो, app बस input / output करे" — the function now picks the guide + samples itself, so new samples /
 *      rules reach every phone with a deploy, no APK). Keep it import-free and plain TypeScript so Deno runs it as is.
 *
 * Cost (owner: Sonnet bill of 22/12 — 70 % was the guide): every kind sends only its CORE guide parts; an EXTRA part goes along
 * only when the officer's text speaks of it (best 2).
 */

export type GdAiKind = 'rawangi' | 'wapsi' | 'taskara' | 'majroob' | 'fir' | 'other';

/** gd_guide.json section keys per kind: `core` always, `extra` only when the text matches them (scripts/gd_ai/build_guide.py). */
export const KIND_GUIDE: Readonly<Record<GdAiKind, { core: readonly string[]; extra: readonly string[] }>> = {
  rawangi: { core: ['common', '1', '21', 'combos'], extra: ['9', '22', '8', '14'] },
  wapsi: { core: ['common', '2', '3', 'combos'], extra: ['4', '16', '18', '23', '24', '9'] },
  taskara: { core: ['common', '11'], extra: ['6', '17', '25', '27', '29', '30', '12', '20'] },
  majroob: { core: ['common', '7'], extra: ['26', '13', '31', '14'] },
  fir: { core: ['common', '5', '6', 'combos'], extra: ['19', '3'] },
  other: { core: ['common', 'combos'], extra: ['10', '12', '15', '20', '28', '13', '22'] },
};

/** The most guide / sample text one request carries (the function checks the same numbers). */
export const MAX_GUIDE = 20000;
export const MAX_SAMPLES = 5000;
/** extra guide parts at most, and the words an extra part must share with the text */
const MAX_EXTRA = 2;
const EXTRA_MIN_SCORE = 2;

/** One real GD from the app's ⓘ notes (or an owner-approved template) — assets/gd-ai/gd_samples.json, scripts/gd_ai/build_samples.py. */
export interface GdSample { id: string; title: string; text: string; kinds: readonly string[]; approved: boolean }

const sampleWords = (t: string): string[] =>
  t.replace(/[।,.;:()\[\]"'“”‘’!?\-–—/#*`<>]+/g, ' ').split(/\s+/).filter((w) => w.length >= 2 && !/^…+$/.test(w));

/**
 * A word without its matras / halant / bindu, so a quick typo still matches the sample (owner: "न्यायलय" never found
 * "न्यायालय" → the क्षेत्र भ्रमण template won and the court GD came out wrong). Pure; also lower-cases English.
 */
export const wordSkeleton = (w: string): string => w.toLowerCase().replace(/[\u0900-\u0903\u093A-\u094F\u0951-\u0957\u0962\u0963]/g, '');

/** Words in almost every GD request — they say nothing about WHICH GD, so they never pick a sample or a guide part. */
const COMMON_WORDS = new Set(['रवानगी', 'रवाना', 'वापसी', 'हेतु', 'के', 'की', 'का', 'को', 'से', 'में', 'मे', 'मै', 'मैं', 'मेरी', 'मेरा', 'मुझे',
  'हम', 'इस', 'समय', 'थाना', 'थाने', 'उ0नि0', 'उपनिरीक्षक', 'gd', 'जीडी', 'करो', 'कर', 'दो', 'बनाओ', 'बना', 'लिखो', 'लिख', 'kro', 'karo', 'banao',
  'और', 'व', 'पर', 'है', 'हूँ', 'हुआ', 'जा', 'रहा', 'कार्य', 'सरकार'].map(wordSkeleton));

/** The officer's words that can pick something (skeletons, common words left out). */
const keyWords = (text: string): string[] =>
  [...new Set(sampleWords(text).map(wordSkeleton))].filter((w) => w.length >= 2 && !COMMON_WORDS.has(w));

/**
 * Guide text for one kind: its core parts, then at most MAX_EXTRA extra parts that share EXTRA_MIN_SCORE+ words with the text
 * (best first), joined with blank lines, cut at MAX_GUIDE on a part boundary. Empty text → core parts only.
 */
export function guideFor(kind: GdAiKind, sections: Readonly<Record<string, string>>, text = ''): string {
  const def = KIND_GUIDE[kind] ?? KIND_GUIDE.other;
  const words = keyWords(text);
  const extras = words.length
    ? def.extra
      .map((key, i) => {
        const body = sampleWords(sections[key] ?? '').map(wordSkeleton).join(' ');
        return { key, i, score: words.filter((w) => body.includes(w)).length };
      })
      .filter((e) => e.score >= EXTRA_MIN_SCORE)
      .sort((a, b) => b.score - a.score || a.i - b.i)
      .slice(0, MAX_EXTRA)
      .map((e) => e.key)
    : [];
  let out = '';
  for (const key of [...def.core, ...extras]) {
    const s = sections[key]?.trim();
    if (!s) continue;
    const next = out ? `${out}\n\n${s}` : s;
    if (next.length > MAX_GUIDE) break;
    out = next;
  }
  return out;
}

/**
 * The samples closest to the officer's rough text, for the AI to copy the structure from (owner: "प्रारूप के आधार पर सही से लिख दे").
 * Only samples of the chosen tile ('other' = any); score = rough-text words (matras ignored, COMMON_WORDS left out) found in the
 * title (×3) and the text (×1); an owner-approved template +2, but only when its TITLE matched a word (a template for another
 * work must not win on its bonus alone); best `n` with a score above 0, joined as "### title\ntext" within MAX_SAMPLES; no word
 * matched at all → '' (the AI writes from the guide and asks, rather than copy an unrelated template).
 */
export function pickSamples(kind: GdAiKind, text: string, samples: readonly GdSample[], n = 3): string {
  const pool = kind === 'other' ? samples : samples.filter((s) => s.kinds.includes(kind));
  const words = keyWords(text);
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
