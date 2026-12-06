/**
 * "टाइप करते समय वाक्य दिखे" (owner, sample C approved — all formats): while the officer types in a format box, the
 * sentence of the report that box goes into is shown right above it, the typed part highlighted; "⛶ पूरा देखें" shows the
 * whole report with this box yellow and the other filled boxes green. Display only — the printed report is never changed.
 *
 * Pure (tests: scripts/test_live_sentence.ts). The real report is built by the caller's `generate` (templateEngine
 * generateReport) on values whose typed boxes are wrapped in private-use marks, so we can find where each value landed.
 */

/** Marks around the box being typed in / around other filled boxes (Unicode private use — never typed by a person). */
export const CUR_OPEN = '';
export const CUR_CLOSE = '';
export const OTH_OPEN = '';
export const OTH_CLOSE = '';
/** Shown in place of an empty box. */
export const BLANK = '______';

export interface LiveKeyDef { key_name: string; field_type?: string | null }
export type SegKind = 'cur' | 'other' | 'plain';
export interface Seg { t: string; kind: SegKind }

const TYPED = new Set(['text', 'multiline', 'number', 'decimal']);
/** Boxes the officer types in (the only ones that show the sentence). */
export function isLiveKey(k: LiveKeyDef | null | undefined): boolean {
  return !!k && TYPED.has(String(k.field_type ?? 'text'));
}

const MARKS = /[-]/g;
const UNIVERSAL = /__FROM_APP_UNIVERSAL_KEYS__/g;

/** One typed cell of a row list (item_group): row index + column key. */
export interface LiveCell { row: number; col: string }

/** The item_group JSON with ONE cell wrapped in the current-box marks (empty → BLANK); bad JSON / no such row → as is. */
export function wrapCell(json: string, cell: LiveCell): string {
  try {
    const rows = JSON.parse(json || '[]');
    if (!Array.isArray(rows) || !rows[cell.row] || typeof rows[cell.row] !== 'object') return json;
    const v = String(rows[cell.row][cell.col] ?? '');
    const next = rows.map((r: Record<string, unknown>, i: number) => (i === cell.row ? { ...r, [cell.col]: CUR_OPEN + (v.trim() ? v : BLANK) + CUR_CLOSE } : r));
    return JSON.stringify(next);
  } catch { return json; }
}

/** Values for the preview run: the current box wrapped (empty → BLANK); other filled typed boxes wrapped too when `others`.
 *  `cell` = the current box is one cell of the row list `current` (owner: पंक्ति वाली field). */
export function wrapValues(
  values: Record<string, string>, keys: LiveKeyDef[], current: string, others: boolean, cell?: LiveCell,
): Record<string, string> {
  const out: Record<string, string> = { ...values };
  if (cell) out[current] = wrapCell(String(values[current] ?? ''), cell);
  for (const k of keys) {
    if (cell && k.key_name === current) continue;
    if (!isLiveKey(k)) continue;
    const v = String(values[k.key_name] ?? '');
    if (k.key_name === current) out[k.key_name] = CUR_OPEN + (v.trim() ? v : BLANK) + CUR_CLOSE;
    else if (others && v.trim()) out[k.key_name] = OTH_OPEN + v + OTH_CLOSE;
  }
  return out;
}

/** Text → segments by the marks (a mark that lost its partner is simply dropped). */
export function toSegments(text: string): Seg[] {
  const segs: Seg[] = [];
  let kind: SegKind = 'plain';
  let buf = '';
  const push = () => { if (buf) segs.push({ t: buf, kind }); buf = ''; };
  for (const ch of text) {
    if (ch === CUR_OPEN) { push(); kind = 'cur'; }
    else if (ch === OTH_OPEN) { push(); if (kind !== 'cur') kind = 'other'; }
    else if (ch === CUR_CLOSE) { push(); kind = 'plain'; }
    else if (ch === OTH_CLOSE) { push(); if (kind === 'other') kind = 'plain'; }
    else buf += ch;
  }
  push();
  return segs;
}

/** The report's paragraphs (non-empty lines) as segments; `curPara` = index of the one with the current box, -1 if none. */
export function fullSegments(report: string): { paras: Seg[][]; curPara: number } {
  const lines = clean(report).split('\n').filter((l) => l.replace(MARKS, '').trim());
  // a mark opened on one line and closed on a later one (a multi-line box): re-open it on every line
  let open = '';
  const fixed = lines.map((l) => {
    const line = open + l;
    for (const ch of l) {
      if (ch === CUR_OPEN || ch === OTH_OPEN) open = ch;
      else if (ch === CUR_CLOSE || ch === OTH_CLOSE) open = '';
    }
    return line;
  });
  const curPara = fixed.findIndex((l) => l.includes(CUR_OPEN));
  return { paras: fixed.map(toSegments), curPara };
}

const MAX_SIDE = 140;

/** The sentence holding the current box (from the previous "।" / line start to the next "।" / line end); null when the box
 *  does not reach the report (another choice hides it). Very long sentences are cut around the box with "…". */
/** A typed part longer than this shows only a window around the cursor (≈ 3 lines in the strip — owner: the strip of a long box
 *  ran off the screen above the typing line). */
export const MAX_CUR_SHOW = 150;
const CUR_BEFORE = 110;

/**
 * `cursor` (0…1) = where the cursor is in the box (selection end ÷ text length; 1 = at the end). When the box's own text is longer
 * than MAX_CUR_SHOW, only ~MAX_CUR_SHOW letters around the cursor are shown ("…" at the cut ends, whole words) and the rest of the
 * sentence is left out, so the strip stays a few lines tall right above the typing line.
 */
export function sentenceSegments(report: string, cursor?: number): Seg[] | null {
  const r = clean(report);
  const i = r.indexOf(CUR_OPEN);
  if (i < 0) return null;
  const j = r.indexOf(CUR_CLOSE, i);
  const end0 = j < 0 ? r.length : j;
  const a = Math.max(r.lastIndexOf('।', i - 1), r.lastIndexOf('\n', i - 1)) + 1;
  let b = r.length;
  for (const stop of ['।', '\n']) {
    const p = r.indexOf(stop, end0);
    if (p >= 0 && p < b) b = stop === '।' ? p + 1 : p;
  }
  let pre = r.slice(a, i);
  let post = r.slice(end0, b);
  let cur = r.slice(i + CUR_OPEN.length, end0);
  if (cur.length > MAX_CUR_SHOW) {
    const ratio = cursor == null || !Number.isFinite(cursor) ? 1 : Math.min(1, Math.max(0, cursor));
    const at = Math.round(ratio * cur.length);
    let from = Math.max(0, at - CUR_BEFORE);
    let to = Math.min(cur.length, from + MAX_CUR_SHOW);
    from = Math.max(0, to - MAX_CUR_SHOW);
    let piece = cur.slice(from, to);
    if (from > 0) { piece = piece.replace(/^\S*\s/, ''); pre = ''; piece = '…' + piece; }
    if (to < cur.length) { piece = piece.replace(/\s\S*$/, '') + ' …'; post = ''; }
    cur = piece;
    return toSegments(pre.replace(/^\s+/, '') + CUR_OPEN + cur + (j < 0 ? '' : CUR_CLOSE) + post.trimEnd());
  }
  pre = pre.replace(/^\s+/, '');
  if (pre.length > MAX_SIDE) pre = '…' + pre.slice(pre.length - MAX_SIDE).replace(/^\S*\s/, '');
  if (post.length > MAX_SIDE) post = post.slice(0, MAX_SIDE).replace(/\s\S*$/, '') + ' …';
  return toSegments(pre + r.slice(i, end0) + (j < 0 ? '' : CUR_CLOSE) + post.trimEnd());
}

/** Tidy for showing: leftover workspace placeholders → "……", private marks kept. */
function clean(report: string): string {
  return String(report ?? '').replace(UNIVERSAL, '……').replace(/\r/g, '');
}

/**
 * Build the preview. `generate` = (values) → plain report text. Tries with the other filled boxes marked too (green in the
 * full view); if that run loses the current box or throws, tries again with only the current box marked.
 */
export function buildLivePreview(
  generate: (vals: Record<string, string>) => string,
  values: Record<string, string>, keys: LiveKeyDef[], current: string, cell?: LiveCell,
): string | null {
  for (const others of [true, false]) {
    try {
      const r = generate(wrapValues(values, keys, current, others, cell));
      if (r.includes(CUR_OPEN)) return r;
    } catch { /* try the plainer run */ }
  }
  return null;
}
