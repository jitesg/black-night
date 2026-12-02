/**
 * nkGdFetch.ts — वापसी GD "दाखिला चालानी 126/135": the day's निरोधात्मक कार्यवाही → GD paragraph (owner, sample approved).
 * Pure — tests: scripts/test_nk_gd_fetch.ts
 *  • Each 126/135 format's last sheet "चालानी का GD प्रारूप" holds the GD sentence. We take it from the saved report
 *    (the officer's edits win), cut before the closing "चालानी रिपोर्ट दाखिल दफ्तर है …" (the GD format adds that once, with
 *    the officer's own count).
 *  • Several picked → ONE paragraph: the first as is, the next ones joined with "तत्पश्चात …".
 *  • The picked paragraph goes INTO the format's "विवरण" box (owner: shown there, editable, and that is what prints) — key option
 *    {"target": "h1Detail", "countKey": "h1Kita"}; the nk_chalani value only remembers ids / villages / the box's old text (हटाएँ).
 */

export const GD_SHEET_HEAD = 'चालानी का GD प्रारूप';
const CLOSING = /चालानी\s+रिपोर्ट\s+दाखिल\s+दफ्तर\s+है/;

export interface NkPickValue { ids: string[]; villages: string[]; text: string; before?: string }

/** The GD sentence of a 126/135 report text ('' when the report has no "चालानी का GD प्रारूप" sheet). */
export function gdBodyFromText(text: string | null | undefined): string {
  const t = String(text ?? '');
  const i = t.indexOf(GD_SHEET_HEAD);
  if (i < 0) return '';
  let body = t.slice(i + GD_SHEET_HEAD.length)
    .replace(/\[\[[^\]]*\]\]/g, ' ')          // layout marks
    .replace(/\*\*/g, '')                      // bold marks
    .replace(/[​\s]+/g, ' ')
    .trim();
  const c = CLOSING.exec(body);
  if (c) body = body.slice(0, c.index).trim();
  return body;
}

/** Several GD sentences → ONE paragraph (owner): "A … तत्पश्चात B …". */
export function mergeNkBodies(bodies: string[]): string {
  return bodies.map((b) => b.trim()).filter(Boolean).map((b, i) => (i ? `तत्पश्चात ${b}` : b)).join(' ');
}

export function parseNkPick(raw: string | null | undefined): NkPickValue {
  try {
    const v = JSON.parse(String(raw ?? '')) as Partial<NkPickValue>;
    if (v && typeof v === 'object' && typeof v.text === 'string') {
      return { ids: Array.isArray(v.ids) ? v.ids.map(String) : [], villages: Array.isArray(v.villages) ? v.villages.map(String) : [], text: v.text,
        ...(typeof v.before === 'string' ? { before: v.before } : {}) };
    }
  } catch { /* plain / empty */ }
  return { ids: [], villages: [], text: '' };
}

export const nkPickText = (raw: string | null | undefined) => parseNkPick(raw).text;

/** "कितनी किता चालानी" (owner): only an even count (both parties), printed with two digits. */
export function isEvenCount(v: string | null | undefined): boolean {
  const n = Number(String(v ?? '').trim());
  return Number.isInteger(n) && n > 0 && n % 2 === 0;
}

export function pad2(v: string | null | undefined): string {
  const s = String(v ?? '').trim();
  return /^\d$/.test(s) ? `0${s}` : s;
}

/** The whole paragraph put into the "विवरण" box: the sentences + ONE closing line with the officer's count (owner). */
export function nkParagraph(bodies: string[], count: string | null | undefined): string {
  const m = mergeNkBodies(bodies);
  if (!m) return '';
  const n = pad2(count) || '02';
  // " ।" → no-break space + "।" (owner): Android broke the line at that space, so a line began with "।"
  return `${m} ${n} किता चालानी रिपोर्ट दाखिल दफ्तर है । एचएम/सीएम को हिदायत किया गया कि चालानी रिपोर्ट समय से माननीय न्यायालय रवाना करे ।`
    .replace(/ +।/g, '\u00A0।');
}

export interface NkPickOptions { target: string; countKey: string }
export function nkPickOptions(raw: string | null | undefined): NkPickOptions {
  try {
    const v = JSON.parse(String(raw ?? '')) as { target?: unknown; countKey?: unknown };
    return { target: typeof v.target === 'string' ? v.target : '', countKey: typeof v.countKey === 'string' ? v.countKey : '' };
  } catch { return { target: '', countKey: '' }; }
}
