/**
 * formatMarkers.ts — layout marks (पहचान चिह्न) in predefined formats.
 *
 * A format line can start with a mark that says what the line is, so the print
 * layout does not have to guess:
 *
 *   [[पत्र]]            a new letter / new A4 sheet starts here (line of its own)
 *   [[शीर्षक]] …        heading (right, bold, underlined)
 *   [[सेवा में]] …      सेवा में + addressee lines
 *   [[विषय]] …          subject line(s)
 *   [[पक्ष]] …          वादी / प्रथम पक्ष … lines
 *   [[महोदय]] …         salutation
 *   [[विवरण]] …         body (paragraphs split on blank lines)
 *   [[समापन]] …         closing ("रिपोर्ट सादर सेवा मे प्रेषित है")
 *   [[गवाह]] …          witness line
 *   [[संलग्नक]] …       attachments; each following line = "item | signature part"
 *   [[हस्ताक्षर]] …     signature lines (right)
 *   [[बीच]] …           centred bold line(s) (court notice titles)
 *   [[बीच रेखा]] …      the same, underlined too (notice headings)
 *   [[दाएँ]] …          right-aligned line(s) (e.g. "उपजिला मजिस्ट्रेट …")
 *   [[तालिका]] a | b …  bordered table: one row per line, cells split by "|", first row = heading (bold);
 *                       a blank line ends the table (police form 33). "(12mm) a | b" on the first row = height
 *                       of the data rows (default 60mm); "# a | b" = another heading row; a row without "|"
 *                       spans the whole width (a note line). See parseTableBlock.
 *   [[चित्र]] <name>     a picture from src/lib/formatImages.ts, centred (e.g. फोटो-लाश)
 *   [[दोनों ओर]] …      "left | right" on one line (e.g. "शासन | बनाम …")
 *   **…** inside [[विवरण]] text = bold words (print, editor, Word)
 *   [[सूची]] …          lines kept one per line, left, no indent (names list: {{Key#list}})
 *
 * Unmarked lines belong to the section above them. Formats without marks keep
 * the old automatic detection. Marks never show to the user: generateReport
 * strips them (stripFormatMarkers) except in the formats/fill print pipeline,
 * and the editor keeps them as hidden data-fmt attributes (editorHtmlToMarkedText).
 *
 * Pure — tested with node: scripts/test_format_markers.ts
 */
import type { DocumentModel } from './formatParsingEngine';

export type MarkRole =
  | 'letter' | 'header' | 'sewa' | 'subject' | 'party' | 'salutation'
  | 'body' | 'bodyFlat' | 'closing' | 'witness' | 'attachments' | 'signature'
  | 'center' | 'centerU' | 'right' | 'split' | 'list' | 'listIn' | 'table' | 'image';

export const MARK_ROLES: Record<string, MarkRole> = {
  'पत्र': 'letter',
  'शीर्षक': 'header',
  'सेवा में': 'sewa',
  'सेवा मे': 'sewa',
  'विषय': 'subject',
  'पक्ष': 'party',
  'महोदय': 'salutation',
  'विवरण': 'body',
  'विवरण सीधा': 'bodyFlat',
  'समापन': 'closing',
  'गवाह': 'witness',
  'संलग्नक': 'attachments',
  'हस्ताक्षर': 'signature',
  'बीच': 'center',
  'बीच रेखा': 'centerU',
  'दाएँ': 'right',
  'दाये': 'right',
  'दायें': 'right',
  'दोनों ओर': 'split',
  'सूची': 'list',
  'सूची अंदर': 'listIn',
  'तालिका': 'table',
  'चित्र': 'image',
};

const ROLE_NAME: Record<MarkRole, string> = {
  letter: 'पत्र', header: 'शीर्षक', sewa: 'सेवा में', subject: 'विषय', party: 'पक्ष',
  salutation: 'महोदय', body: 'विवरण', bodyFlat: 'विवरण सीधा', closing: 'समापन', witness: 'गवाह',
  attachments: 'संलग्नक', signature: 'हस्ताक्षर',
  center: 'बीच', centerU: 'बीच रेखा', right: 'दाएँ', split: 'दोनों ओर', list: 'सूची', listIn: 'सूची अंदर', table: 'तालिका', image: 'चित्र',
};

/** Hindi name of a role, as written in the mark. */
export const markName = (role: MarkRole): string => ROLE_NAME[role];

const MARK_RE = /^\s*\[\[\s*([^\]]+?)\s*\]\]\s?/;

/** Mark at the start of a line → { role, rest } (null when the line has no known mark). */
export function readMark(line: string): { role: MarkRole; rest: string } | null {
  const m = MARK_RE.exec(line);
  if (!m) return null;
  const role = MARK_ROLES[m[1].replace(/\s+/g, ' ')];
  if (!role) return null;
  return { role, rest: line.slice(m[0].length) };
}

export function hasFormatMarkers(text: string | null | undefined): boolean {
  if (!text) return false;
  return String(text).split('\n').some((l) => readMark(l) !== null);
}

export interface TableRowModel { cells: string[]; head: boolean; full: boolean }
export const TABLE_ROW_MM = 60;
/** "⏎" inside a table cell = line break in that cell (print / Word / editor). */
export const CELL_BREAK = '⏎';
export const tableCellLines = (cell: string): string[] => String(cell ?? '').split(/\s*⏎\s*/);

/**
 * [[तालिका]] block text → rows (heading / full-width flags) + data-row height + column count.
 * First row may start with "(12mm)" (data-row height) and/or "[8/27/65]" (column widths in %).
 */
export function parseTableBlock(text: string): { heightMm: number; cols: number; rows: TableRowModel[]; widths?: number[] } {
  let heightMm = TABLE_ROW_MM;
  let widths: number[] | undefined;
  const rows: TableRowModel[] = text.split('\n').map((raw, i) => {
    let line = raw.trim();
    if (i === 0) {
      for (let k = 0; k < 2; k++) {
        const m = /^\((\d{1,3})\s*mm\)\s*/.exec(line);
        if (m) { heightMm = Number(m[1]); line = line.slice(m[0].length); }
        const w = /^\[(\d{1,2}(?:\/\d{1,2})+)\]\s*/.exec(line);
        if (w) { widths = w[1].split('/').map(Number); line = line.slice(w[0].length); }
      }
    }
    let head = i === 0;
    if (line.startsWith('#')) { head = true; line = line.slice(1).trim(); }
    const full = !line.includes('|');
    return { cells: full ? [line] : line.split('|').map((c) => c.trim()), head, full };
  });
  const cols = Math.max(1, ...rows.map((r) => (r.full ? 1 : r.cells.length)));
  return { heightMm, cols, rows, widths: widths && widths.length === cols ? widths : undefined };
}

/** "रिपोर्ट चालानी 01 वर्क | (जीतेश सिंह)" → left / right. */
export function splitMarkedAttachment(line: string): { left: string; right: string } {
  const t = line.trim().replace(/^\d{1,2}\s*[.)]\s*/, '');
  const at = t.indexOf('|');
  if (at < 0) return { left: t, right: '' };
  return { left: t.slice(0, at).trim(), right: t.slice(at + 1).trim() };
}

/**
 * Plain text without marks (copy / share / save / old screens). Attachment lines
 * get their number back and the "|" becomes a tab, like the Word original.
 */
/** Inline bold in marked body text: **…** (e.g. the रिमांड request line). */
const BOLD_RE = /\*\*([^*\n]+?)\*\*/g;
/** Already-escaped HTML: **…** → <b>…</b>. */
export const inlineBoldHtml = (escaped: string): string => escaped.replace(BOLD_RE, '<b>$1</b>');
/** Text parts with their bold flag (Word export). */
export function splitInlineBold(text: string): { text: string; bold: boolean }[] {
  const out: { text: string; bold: boolean }[] = [];
  let last = 0;
  for (const m of text.matchAll(BOLD_RE)) {
    if (m.index! > last) out.push({ text: text.slice(last, m.index), bold: false });
    out.push({ text: m[1], bold: true });
    last = m.index! + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), bold: false });
  return out.length ? out : [{ text, bold: false }];
}

export function stripFormatMarkers(text: string): string {
  if (!hasFormatMarkers(text)) return text;
  text = text.replace(BOLD_RE, '$1');
  const out: string[] = [];
  let inAtt = false;
  let inTable = false;
  let n = 0;
  // Table rows in plain text: no "(12mm)" / "#" helpers, cells joined by " | ".
  const tableRow = (l: string) => l.trim().replace(/^\(\d{1,3}\s*mm\)\s*/, '').replace(/^\[\d{1,2}(?:\/\d{1,2})+\]\s*/, '')
    .replace(/^\(\d{1,3}\s*mm\)\s*/, '').replace(/^#\s*/, '').replace(/\s*⏎\s*/g, ' ');
  for (const line of text.split('\n')) {
    const mk = readMark(line);
    if (mk) {
      inAtt = mk.role === 'attachments';
      inTable = mk.role === 'table';
      n = 0;
      if (inTable) { out.push(tableRow(mk.rest)); continue; }
      if (mk.role === 'letter') { if (mk.rest.trim()) out.push(mk.rest); continue; }
      if (mk.role === 'image') continue;
      out.push(mk.rest);
      continue;
    }
    if (inTable) {
      if (!line.trim()) inTable = false;
      out.push(inTable ? tableRow(line) : line);
      continue;
    }
    if (inAtt && line.trim()) {
      const { left, right } = splitMarkedAttachment(line);
      n += 1;
      out.push(`${n}.\t${left}${right ? `\t\t\t${right}` : ''}`);
      continue;
    }
    out.push(line);
  }
  return out.join('\n');
}

/** Split marked text into letters at [[पत्र]] (marks kept). */
export function splitMarkedLetters(text: string): string[] {
  const letters: string[] = [];
  let buf: string[] = [];
  const flush = () => { const c = buf.join('\n').trim(); if (c) letters.push(c); buf = []; };
  for (const line of text.split('\n')) {
    const mk = readMark(line);
    if (mk?.role === 'letter') { flush(); if (mk.rest.trim()) buf.push(mk.rest); continue; }
    buf.push(line);
  }
  flush();
  return letters.length ? letters : [text];
}

/** One marked letter → DocumentModel (sections come only from the marks). */
export function parseMarkedLetter(text: string): DocumentModel {
  const model: DocumentModel = {
    header: '', sewaMein: [], salutation: '', body: [], closing: '',
    witnessLine: undefined, attachments: [], signature: null,
    marked: true, subject: [], parties: [], signatureLines: [], bodyBlocks: [],
  };
  let role: MarkRole = 'header';
  let para: string[] = [];
  const clean = (s: string) => s.replace(/\s{2,}/g, ' ').trim();
  // [[विवरण सीधा]] = a body paragraph WITHOUT the first-line indent (owner: the GD text under a letter).
  const isBody = (r: MarkRole) => r === 'body' || r === 'bodyFlat';
  const flushPara = () => {
    const p = clean(para.join(' '));
    if (p) { model.body.push(p); model.bodyBlocks!.push(role === 'bodyFlat' ? { kind: 'para', text: p, flat: true } : { kind: 'para', text: p }); }
    para = [];
  };
  const join = (a: string, b: string) => (a ? `${a} ${b}` : b);
  let rows: string[] = [];
  const flushTable = () => {
    if (rows.length) model.bodyBlocks!.push({ kind: 'table', text: rows.join('\n') });
    rows = [];
  };

  for (const raw of text.split('\n')) {
    const mk = readMark(raw);
    let line = raw;
    if (mk) {
      if (isBody(role)) flushPara();
      flushTable();
      role = mk.role === 'letter' ? role : mk.role;
      line = mk.rest;
    }
    const t = line.trim();
    if (!t) { if (isBody(role)) flushPara(); flushTable(); continue; }
    switch (role) {
      case 'header': model.header = join(model.header, clean(t)); break;
      case 'sewa': model.sewaMein.push(t); break;
      case 'subject': model.subject!.push(t); break;
      case 'party': model.parties!.push(t); break;
      case 'salutation':
        if (!model.salutation) model.salutation = t;
        else { role = 'body'; para.push(t); }
        break;
      case 'body': case 'bodyFlat': para.push(t); break;
      case 'closing': model.closing = join(model.closing, clean(t)); break;
      case 'witness': model.witnessLine = join(model.witnessLine ?? '', clean(t)); break;
      case 'attachments':
        // "संलग्नक -" itself is the title, not an item.
        if (mk && /^संलग्नक\s*[-:–]?\s*$/.test(t)) break;
        model.attachments.push(t.replace(/^संलग्नक\s*[-:–]\s*/, ''));
        break;
      case 'signature': model.signatureLines!.push(t); break;
      case 'center': case 'right': case 'split':
        model.bodyBlocks!.push({ kind: role, text: clean(t) });
        break;
      // [[बीच रेखा]]: centred, bold and underlined (owner: notice सूचना heading).
      case 'centerU':
        model.bodyBlocks!.push({ kind: 'center', text: clean(t), underline: true });
        break;
      // [[सूची]]: every line stays its own line (left, no indent) — names one per line.
      case 'list':
        model.bodyBlocks!.push({ kind: 'line', text: clean(t) });
        break;
      // [[सूची अंदर]]: the same, every line moved in by the paragraph indent (owner: names in the धारा 130 notice).
      case 'listIn':
        model.bodyBlocks!.push({ kind: 'line', text: clean(t), indent: true });
        break;
      case 'table':
        rows.push(t.split('|').map((c) => clean(c)).join(' | '));
        break;
      case 'image':
        model.bodyBlocks!.push({ kind: 'image', text: clean(t) });
        role = 'body';
        break;
      default: break;
    }
  }
  flushPara();
  flushTable();
  return model;
}

// ─── Editor HTML (hidden data-fmt attributes) → marked text ─────────────────

const ENTITIES: Record<string, string> = { '&nbsp;': ' ', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&amp;': '&' };
const decode = (s: string) => s
  .replace(/&#(\d+);/g, (_m, d) => String.fromCharCode(Number(d)))
  .replace(/&(nbsp|lt|gt|quot|#39|amp);/g, (m) => ENTITIES[m] ?? m);

export function hasEditorMarks(html: string | null | undefined): boolean {
  return !!html && /data-fmt="/.test(html);
}

/**
 * Editor HTML made by renderModelsForEditor for a marked format (blocks carry
 * data-fmt="<mark name>", letters are separated by <hr>, attachments are a
 * table) → marked plain text, so the print keeps the format's layout even
 * after the text was edited. Lines the user added inherit the block above.
 */
export function editorHtmlToMarkedText(html: string): string {
  const out: string[] = [];
  const stack: (string | null)[] = [];
  let lastRole: string | null = null;
  let buf = '';
  let cells: string[] | null = null;
  let cell: string | null = null;
  let tableH: string | null = null;
  let tableW: string | null = null;
  let tableRow = 0;
  let rowHead = false;

  const current = (): string | null => {
    for (let i = stack.length - 1; i >= 0; i--) if (stack[i]) return stack[i];
    return null;
  };
  const emit = (text: string, role: string | null) => {
    let t = text.replace(/\s+/g, ' ').trim();
    // A whole-bold party line ("प्रथम पक्ष") is bold by its own role.
    if (role === markName('party') && /^\*\*[^*]+\*\*$/.test(t)) t = t.slice(2, -2).trim();
    if (!t) { out.push(''); return; }
    if (role && role !== lastRole) { out.push(`[[${role}]] ${t}`); lastRole = role; return; }
    // Body paragraphs stay separate paragraphs.
    if (role === markName('body') || role === markName('bodyFlat')) out.push('');
    out.push(t);
  };
  const flush = () => { if (buf.trim()) emit(buf, current()); buf = ''; };

  for (const tok of html.split(/(<[^>]+>)/)) {
    if (!tok) continue;
    if (tok[0] !== '<') {
      const text = decode(tok);
      if (cell !== null) cell += text; else buf += text;
      continue;
    }
    const tag = /^<\s*(\/?)\s*([a-zA-Z0-9]+)/.exec(tok);
    if (!tag) continue;
    const closing = tag[1] === '/';
    const name = tag[2].toLowerCase();
    const fmt = /data-fmt="([^"]*)"/.exec(tok)?.[1] ?? null;
    if (name === 'hr') { flush(); out.push(`[[${markName('letter')}]]`); lastRole = null; continue; }
    if (name === 'img') {
      const alt = /alt="([^"]*)"/.exec(tok)?.[1];
      if (alt && /data-fmt="/.test(tok)) { flush(); out.push(`[[${markName('image')}]] ${decode(alt)}`); lastRole = markName('image'); }
      continue;
    }
    if (name === 'br') { if (cell !== null) cell += ` ${CELL_BREAK} `; else if (buf.trim()) flush(); continue; }
    // Bold inside a body paragraph → **…** (centre / party lines are bold by their own role).
    if ((name === 'b' || name === 'strong') && cell === null && (current() === markName('body') || current() === markName('bodyFlat') || current() === markName('list') || current() === markName('listIn') || current() === markName('party') || current() === markName('subject') || current() === markName('sewa'))) { buf += '**'; continue; }
    if (name === 'td' || name === 'th') {
      if (!closing) cell = '';
      else if (cell !== null) { cells?.push(cell.replace(/\s+/g, ' ').trim()); cell = null; }
      continue;
    }
    if (name === 'table' && !closing) {
      tableH = /data-h="(\d+)"/.exec(tok)?.[1] ?? null;
      tableW = /data-w="([\d/]+)"/.exec(tok)?.[1] ?? null;
      tableRow = 0;
    }
    if (name === 'tr') {
      if (!closing) { flush(); cells = []; rowHead = /data-head="1"/.test(tok); continue; }
      if (cells && current() === markName('table')) {
        const prefix = (tableRow === 0 && tableH && Number(tableH) !== TABLE_ROW_MM ? `(${tableH}mm) ` : '')
          + (tableRow === 0 && tableW ? `[${tableW}] ` : '')
          + (tableRow > 0 && rowHead ? '# ' : '');
        const body = cells.length === 1 ? cells[0] : cells.join(' | ');
        emit(`${prefix}${body}` || '|', current());
        tableRow += 1;
      } else if (cells && cells.length === 3 && current() === markName('split')) {
        emit(cells.join(' | '), current()); // left · centre · right line keeps its 3 parts
      } else if (cells) {
        const [first = '', ...rest] = cells;
        const left = first.replace(/^\d{1,2}\s*[.)]\s*/, '');
        const right = rest.filter(Boolean).join(' ');
        if (left || right) emit(right ? `${left} | ${right}` : left, current());
      }
      cells = null;
      continue;
    }
    if (['div', 'p', 'table', 'h1', 'h2', 'h3', 'li', 'blockquote'].includes(name)) {
      if (!closing) { flush(); stack.push(fmt); }
      else { flush(); stack.pop(); }
    }
  }
  flush();
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
