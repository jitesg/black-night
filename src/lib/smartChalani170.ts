/**
 * स्मार्ट चालानी — 170/126/135 BNSS (गिरफ्तारी) चालानी (owner, sample 1A 2A 3A).
 *
 * The same "AI चालानी सहायक" screen with a switch "126/135 चालानी | 170 गिरफ्तारी चालानी" (1A). In 170 mode the officer picks WHERE the
 * arrest happened — 4 tiles मुकदमा / PRV / प्रार्थना पत्र / क्षेत्र भ्रमण + एकपक्षीय / उभयपक्षीय (2A; मुकदमा has only एकपक्षीय) → one of the 7
 * sys-fmt-bnss170-* formats. Rough text = नाम, पिता, उम्र, पता, गिरफ्तारी का स्थान, समय, सूचना किसे दी, विवाद (owner). The AI (Supabase function
 * ai-chalani-extract, mode '170') splits it AND fills only the "………" of the format's own 1–6 boxes (GdStart, Kr1–Kr6) — every other word
 * and every «mark» must stay exactly the format's (3A; `acceptFilled` throws a box back to the format's text otherwise). Its fills are
 * painted blue in the editor. Without AI the boxes keep the format's text with "………" (the time is put in by the app).
 * Pure — tests: scripts/test_smart_chalani.ts
 */
import { BLANK, matterOf, personCard, personLine, type ChalaniExtract, type ChalaniPerson, type ChalaniCheck, type CardCtx } from './smartChalani';
import { parseTime24, printTime } from './time24';

export type Kind170 = 'mukadma' | 'prv' | 'prarthna' | 'kshetra';
export type Side170 = 'ek' | 'ubhay';

export const KINDS_170: readonly { id: Kind170; label: string; sub: string; icon: string }[] = [
  { id: 'mukadma', label: 'मुकदमा', sub: 'थाने पर', icon: '⚖️' },
  { id: 'prv', label: 'PRV लायी', sub: 'थाने पर', icon: '🚓' },
  { id: 'prarthna', label: 'प्रार्थना पत्र', sub: 'थाने पर', icon: '📨' },
  { id: 'kshetra', label: 'क्षेत्र भ्रमण', sub: 'मौके पर', icon: '🗺️' },
];

/** मुकदमा has only the एकपक्षीय format. */
export function sideOf(kind: Kind170, side: Side170): Side170 {
  return kind === 'mukadma' ? 'ek' : side;
}

export function formatId170(kind: Kind170, side: Side170): string {
  const s = sideOf(kind, side);
  if (kind === 'mukadma') return 'sys-fmt-bnss170-mukadma';
  if (kind === 'prv') return s === 'ek' ? 'sys-fmt-bnss170-prv' : 'sys-fmt-bnss170-prv-ubhay';
  if (kind === 'prarthna') return s === 'ek' ? 'sys-fmt-bnss170-prarthna' : 'sys-fmt-bnss170-prarthna-ubhay';
  return s === 'ek' ? 'sys-fmt-bnss170-kshetra-ek' : 'sys-fmt-bnss170-kshetra';
}

export interface Field170 {
  key: 'refNo' | 'sections' | 'complainant' | 'arrestTime' | 'rawNo' | 'rawDate' | 'Hamrah';
  label: string;
  kind: 'number' | 'text' | 'date' | 'multiline' | 'time';
  required: boolean;
  placeholder?: string;
}

const TIME_FIELD: Field170 = { key: 'arrestTime', label: 'गिरफ्तारी का समय (24 घंटे)', kind: 'time', required: true, placeholder: 'जैसे: 14:30' };

/** The boxes each 170 type asks for under the tiles (filled from the rough text when it holds them). */
export const FIELDS_170: Readonly<Record<Kind170, readonly Field170[]>> = {
  mukadma: [
    { key: 'refNo', label: 'मु0अ0सं0', kind: 'text', required: true, placeholder: 'जैसे: 230/2026' },
    { key: 'sections', label: 'धारा', kind: 'multiline', required: true, placeholder: 'जैसे: 115(2), 352 बीएनएस' },
    { key: 'complainant', label: 'वादी / वादिनी', kind: 'text', required: true, placeholder: 'जैसे: वादिनी रेनू पत्नी धीरज' },
    TIME_FIELD,
  ],
  prv: [TIME_FIELD],
  prarthna: [TIME_FIELD],
  kshetra: [
    { key: 'rawNo', label: 'रवानगी रपट नं0', kind: 'number', required: false, placeholder: 'खाली = तारीखी इमरोजा' },
    { key: 'rawDate', label: 'रवानगी की तारीख', kind: 'date', required: false },
    { key: 'Hamrah', label: 'हमराह (साथ गए कर्मचारी)', kind: 'multiline', required: false, placeholder: 'न हो तो खाली छोड़ें' },
    TIME_FIELD,
  ],
};

/** The 170 extras on top of the 126/135 split. */
export interface Extract170 extends ChalaniExtract {
  arrestTime: string;   // "14.30" or ''
  arrestPlace: string;  // "ग्राम अघौरा में रास्ते पर" …
  inform: string;       // "पिता रामलाल" / "परिजनों"
  complainant: string;  // मुकदमा: "वादिनी रेनू पत्नी धीरज"
}

/** The format boxes the AI fills (only their "………"). */
export const BOX_KEYS = ['GdStart', 'Kr1', 'Kr2', 'Kr3', 'Kr4', 'Kr5', 'Kr6'] as const;

const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** Any "14:30" / "14.30" / "2 बजे" → "14.30"; '' when it is not a time. */
export function normTime(v: string): string {
  const s = String(v ?? '').trim().replace(/\s*बजे$/, '');
  const t = parseTime24(s);
  if (t) return printTime(t);
  const h = /^(\d{1,2})$/.exec(s);
  return h && Number(h[1]) <= 23 ? printTime({ h: Number(h[1]), m: 0 }) : '';
}

/** The 170 extras of the function's answer, checked on the phone. */
export function clean170(raw: unknown): Pick<Extract170, 'arrestTime' | 'arrestPlace' | 'inform' | 'complainant'> {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    arrestTime: normTime(str(r.arrestTime, 12)),
    arrestPlace: str(r.arrestPlace, 160),
    inform: str(r.inform, 80).replace(/^(?:गिरफ्तारी\s+की\s+)?सूचना\s+/, '').replace(/\s+को\s+(?:दी\s+गयी|दी\s+गई|दी)\s*[।.]?$/, ''),
    complainant: str(r.complainant, 120),
  };
}

/** Time / सूचना from the rough text without AI. */
export function ruleExtra170(text: string): Pick<Extract170, 'arrestTime' | 'arrestPlace' | 'inform' | 'complainant'> {
  const raw = String(text ?? '').replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - 0x0966)).replace(/\s+/g, ' ');
  let arrestTime = '';
  const hm = /(\d{1,2})\s*[:.]\s*(\d{2})(?![./-]?\d)/.exec(raw);
  if (hm) arrestTime = normTime(`${hm[1]}.${hm[2]}`);
  if (!arrestTime) { const hb = /(\d{1,2})\s*बजे/.exec(raw); if (hb) arrestTime = normTime(hb[1]); }
  const im = /सूचना\s+(.{2,50}?)\s+को\s+(?:दी|दे)/.exec(raw);
  const inform = im ? im[1].replace(/^(?:की|का)\s+/, '').trim() : '';
  const vm = /(वादी(?:नी)?\s+\S+(?:\s+(?:पुत्र|पुत्री|पत्नी)\s+\S+(?:\s+\S+)?)?)/.exec(raw);
  return { arrestTime, arrestPlace: '', inform, complainant: vm ? vm[1].replace(/[,।]+$/, '') : '' };
}

/** AI first, the no-AI split for what it left empty; एकपक्षीय = everyone in one list (`firstParty`). */
export function merge170(base: ChalaniExtract, ai: ReturnType<typeof clean170> | null, rule: ReturnType<typeof ruleExtra170>, side: Side170): Extract170 {
  const ex: Extract170 = {
    ...base,
    arrestTime: ai?.arrestTime || rule.arrestTime,
    arrestPlace: ai?.arrestPlace || rule.arrestPlace,
    inform: ai?.inform || rule.inform,
    complainant: ai?.complainant || rule.complainant,
  };
  if (side === 'ek' && ex.secondParty.length) return { ...ex, firstParty: [...ex.firstParty, ...ex.secondParty], secondParty: [] };
  return ex;
}

/** The app puts the arrest time into "समय करीब ……… बजे" itself (before the AI, and when there is none). */
export function prefillBox(def: string, ex: Pick<Extract170, 'arrestTime'>): string {
  return ex.arrestTime ? def.replace(/समय\s+करीब\s+………\s+बजे/g, `समय करीब ${ex.arrestTime} बजे`) : def;
}

const MARK_RE = /«[^»]+»/g;
const squash = (s: string) => s.replace(/\s+/g, ' ').trim();

/**
 * 3A guard: the AI's box is taken only when every fixed word of the format's box is still there in order (whitespace aside) and every
 * «mark» is kept; then the text between the fixed parts = its fills (blue in the editor). Else null → the format's box stays.
 */
export function acceptFilled(def: string, filled: string): { text: string; fills: string[] } | null {
  const d = squash(def);
  const f = squash(filled);
  if (!f || f.length > d.length * 3 + 600) return null;
  const marks = (s: string) => (s.match(MARK_RE) ?? []).sort().join('|');
  if (marks(d) !== marks(f)) return null;
  const parts = d.split(BLANK).map((p) => p.trim());
  if (parts.length === 1) return f === d ? { text: f, fills: [] } : null;
  const fills: string[] = [];
  let at = 0;
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (!p) { if (i === parts.length - 1) { const gap = f.slice(at).trim(); if (gap && gap !== BLANK) fills.push(gap); at = f.length; } continue; }
    const j = f.indexOf(p, at);
    if (j < 0) return null;
    if (i === 0 && f.slice(0, j).trim()) return null;
    if (i > 0) { const gap = f.slice(at, j).trim(); if (gap.length > 500) return null; if (gap && gap !== BLANK) fills.push(gap); }
    at = j + p.length;
  }
  if (parts[parts.length - 1] && f.slice(at).trim()) return null;
  return { text: f, fills };
}

export interface Values170Ctx extends CardCtx {
  today: string;
  tehsil: string;
  /** the type boxes (FIELDS_170 keys) */
  typed: Record<string, string>;
  /** GdStart / Kr1–Kr6 as filled (AI or the format's own text) */
  boxes: Record<string, string>;
}

/** Values merged OVER the format's own defaults and the workspace keys. */
export function values170(ex: Extract170, kind: Kind170, side0: Side170, ctx: Values170Ctx): Record<string, string> {
  const side = sideOf(kind, side0);
  const group = (list: ChalaniPerson[], off: number) => JSON.stringify(list.map((p, i) => personCard(p, off + i, ctx)));
  const t = ctx.typed;
  const time = normTime(t.arrestTime ?? '') || ex.arrestTime;
  const v: Record<string, string> = { Tehsil: ctx.tehsil || BLANK, ...ctx.boxes };
  if (ex.village) v.village = ex.village; else v.village = BLANK;
  if (side === 'ek') v.Accused = group([...ex.firstParty, ...ex.secondParty], 0);
  else { v.firstpartyDetails = group(ex.firstParty, 0); v.secondpartyDetail = group(ex.secondParty, ex.firstParty.length); }
  const matter = matterOf(ex);
  if (matter) v.Matter = matter;
  if (kind === 'prv') {
    v.ArrestTime = time || BLANK;
    const who = ex.inform.trim() || 'परिजनों';
    if (side === 'ek') v.InformedTo = who;
    else {
      v.InformLine = `गिरफ्तारी की सूचना अभियुक्तगण के ${who} को दी गयी।`;
      v.InformLine2 = v.InformLine;
    }
  }
  if (kind === 'mukadma') {
    v.FIRNO = (t.refNo ?? '').trim() || ex.refNo || BLANK;
    v.SECTION = (t.sections ?? '').trim() || ex.sections || BLANK;
    v.Complainant = (t.complainant ?? '').trim() || ex.complainant || BLANK;
  }
  if (kind === 'prarthna') {
    const first = side === 'ek' ? null : ex.firstParty[0];
    v.Applicant = ex.applicant || (first ? personLine(first) : BLANK);
    v.Avedak = /पुत्री|पत्नी|श्रीमती|कुमारी/.test(ex.applicant) || (first && (first.relation === 'पुत्री' || first.relation === 'पत्नी')) ? 'आवेदिका' : 'आवेदक';
  }
  if (kind === 'kshetra') {
    const no = (t.rawNo ?? '').trim();
    v.RawangiMode = no ? 'रपट संख्या व दिनांक' : 'तारीखी इमरोजा';
    if (no) { v.RawangiNo = no; v.RawangiDate = (t.rawDate ?? '').trim() || ctx.today; }
    if (t.Hamrah?.trim()) v.Hamrah = t.Hamrah.trim();
  }
  return v;
}

/** Required type boxes still empty — a box filled by the split counts. */
export function missing170(kind: Kind170, typed: Record<string, string>, ex?: Extract170 | null): string[] {
  const has = (k: Field170['key']) => {
    if ((typed[k] ?? '').trim()) return true;
    if (!ex) return false;
    if (k === 'arrestTime') return !!ex.arrestTime;
    if (k === 'refNo') return !!ex.refNo;
    if (k === 'sections') return !!ex.sections;
    if (k === 'complainant') return !!ex.complainant;
    return false;
  };
  return FIELDS_170[kind].filter((f) => f.required && !has(f.key)).map((f) => f.label);
}

/** What the split found for the empty type boxes (shown back in them). */
export function found170(ex: Extract170, kind: Kind170, typed: Record<string, string>): Record<string, string> {
  const add: Record<string, string> = {};
  for (const f of FIELDS_170[kind]) {
    if ((typed[f.key] ?? '').trim()) continue;
    if (f.key === 'arrestTime' && ex.arrestTime) add.arrestTime = ex.arrestTime.replace('.', ':');
    if (f.key === 'refNo' && ex.refNo) add.refNo = ex.refNo;
    if (f.key === 'sections' && ex.sections) add.sections = ex.sections;
    if (f.key === 'complainant' && ex.complainant) add.complainant = ex.complainant;
  }
  return add;
}

const countOf = (hay: string, needle: string) => (needle ? hay.split(needle).length - 1 : 0);

/** 🛡 जाँच for a 170 चालानी (free, no AI). */
export function checks170(a: {
  ex: Extract170; kind: Kind170; side: Side170; typed: Record<string, string>; tehsil: string;
  roughText: string; fills: readonly string[]; builtPlain: string; nowPlain: string;
}): ChalaniCheck[] {
  const { ex, roughText, builtPlain, nowPlain } = a;
  const side = sideOf(a.kind, a.side);
  const out: ChalaniCheck[] = [];
  const people = [...ex.firstParty, ...ex.secondParty];
  const lost = people.filter((p) => countOf(nowPlain, p.name) < Math.max(1, countOf(builtPlain, p.name)));
  if (!people.length) out.push({ ok: false, text: 'गिरफ्तार व्यक्ति का कोई नाम नहीं मिला' });
  else if (!lost.length) out.push({ ok: true, text: `${people.length} गिरफ्तार व्यक्ति — सब पत्रों में नाम एक जैसे` });
  for (const p of lost) out.push({ ok: false, text: `“${p.name}” का नाम किसी पत्र से हट गया` });
  if (side === 'ubhay') {
    out.push(ex.firstParty.length && ex.secondParty.length
      ? { ok: true, text: `प्रथम पक्ष ${ex.firstParty.length} · द्वितीय पक्ष ${ex.secondParty.length}` }
      : { ok: false, text: 'उभयपक्षीय में दोनों पक्षों के नाम चाहिए' });
  }
  for (const m of missing170(a.kind, a.typed, ex)) out.push({ ok: false, text: `${m} नहीं मिला` });
  if (!a.tehsil.trim()) out.push({ ok: false, text: 'तहसील नहीं मिली' });
  if (!ex.village.trim()) out.push({ ok: false, text: 'गाँव का नाम नहीं मिला' });
  const blanks = (nowPlain.match(/[\u2026]{2,}|\.{4,}/g) ?? []).length;
  if (blanks) out.push({ ok: false, text: `पत्र में ${blanks} जगह ……… भरनी बाकी` });
  out.push(countOf(nowPlain, '170') >= Math.max(1, countOf(builtPlain, '170'))
    ? { ok: true, text: 'धारा 170/126/135 BNSS तय शब्दों में' }
    : { ok: false, text: 'धारा 170 वाली लाइन किसी पत्र से हट गई' });
  // the AI's fills: no number / name the officer did not give
  if (a.fills.length) {
    const given = roughText.replace(/\s+/g, ' ');
    const known = new Set(people.flatMap((p) => [p.name, p.father, ...p.name.split(/\s+/), ...p.father.split(/\s+/)]).filter(Boolean));
    const warn: string[] = [];
    for (const fill of a.fills) {
      for (const n of fill.match(/\d+(?:[./:-]\d+)*/g) ?? []) if (!given.includes(n) && n !== ex.arrestTime) warn.push(`“${n}”`);
      const re = /(\S+)\s+(?:पुत्र|पुत्री|पत्नी)\s/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(fill))) { const w = m[1].replace(/[,।]/g, ''); if (w && !known.has(w) && !given.includes(w)) warn.push(`“${w}”`); }
    }
    out.push(warn.length
      ? { ok: false, text: `AI के भरे हिस्सों में ${[...new Set(warn)].join(', ')} आया — यह आपने नहीं बताया` }
      : { ok: true, text: 'AI के भरे हिस्सों में कोई नई तारीख / नाम नहीं' });
  }
  return out;
}
