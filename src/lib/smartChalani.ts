/**
 * स्मार्ट चालानी (owner) — rough text → the fields of the 126/135 BNSS चालानी formats.
 *
 * The officer types / speaks one rough text ("प्रथम पक्ष रामपाल पुत्र श्यामलाल उम्र 45 व मोहन पुत्र रामपाल उम्र 22, द्वितीय पक्ष सुरेश
 * पुत्र बाबूलाल उम्र 40, सभी निवासी ग्राम अघौरा, रास्ते से निकलने को लेकर झगड़ा, बीट सूचना GD नं0 23"). The AI (Supabase function
 * ai-chalani-extract) or — without internet / AI — `ruleExtract` here splits it into `ChalaniExtract`; `chalaniValues` turns that into
 * the values of the chosen sys-fmt-bnss126-* format; the screen builds the letters with the app's own template engine.
 * The AI never writes the legal चालानी text (it splits, corrects spelling, on "🔄 दोबारा लिखवाएँ" applies the officer's fix to the split)
 * — except ONE part: the विवाद का विवरण (`vivran` → Matter, "… के मध्य ____ ।"), written in the style of the officer's own saved चालानियाँ
 * (`pickVivranSamples`) and rewritten alone by "✏️ विवरण दोबारा लिखवाएँ". `chalaniChecks` = the free 🛡 जाँच card.
 * Pure, no imports — tests: scripts/test_smart_chalani.ts
 */

export type ChalaniSource = 'beat' | 'yaksh' | 'thanabhraman' | 'mukadma' | 'ncr' | 'prarthna';

export const CHALANI_SOURCES: readonly { id: ChalaniSource; label: string; formatId: string }[] = [
  { id: 'beat', label: 'बीट सूचना', formatId: 'sys-fmt-bnss126-beat' },
  { id: 'yaksh', label: 'यक्ष ऐप', formatId: 'sys-fmt-bnss126-yaksh' },
  { id: 'thanabhraman', label: 'क्षेत्र भ्रमण', formatId: 'sys-fmt-bnss126-thanabhraman' },
  { id: 'mukadma', label: 'मुकदमा', formatId: 'sys-fmt-bnss126-mukadma' },
  { id: 'ncr', label: 'NCR', formatId: 'sys-fmt-bnss126-ncr' },
  { id: 'prarthna', label: 'प्रार्थना पत्र', formatId: 'sys-fmt-bnss126-prarthna' },
];

export function formatIdOf(source: ChalaniSource): string {
  return (CHALANI_SOURCES.find((s) => s.id === source) ?? CHALANI_SOURCES[0]).formatId;
}

export interface ChalaniPerson {
  name: string;
  relation: string;   // पुत्र | पुत्री | पत्नी | ''
  father: string;
  age: string;
  village: string;
  address: string;    // the rest of the address (मोहल्ला …), '' when none
}

export interface ChalaniExtract {
  source: ChalaniSource | 'unknown';
  refNo: string;
  refDate: string;    // dd/mm/yyyy or ''
  sections: string;
  applicant: string;
  firstParty: ChalaniPerson[];
  secondParty: ChalaniPerson[];
  village: string;
  dispute: string;
  /** words the AI corrected (spelling), e.g. रामपल → रामपाल; absent / [] from the no-AI split */
  corrections?: Correction[];
  /** AI-written विवाद का विवरण (owner, sample 1A 2A 3A) — goes into "… के मध्य {{Matter}} ।"; absent → `matterFromDispute` */
  vivran?: string;
}

export interface Correction { from: string; to: string }

// ── AI answer check ─────────────────────────────────────────────────────────

const SOURCES = new Set(['beat', 'yaksh', 'thanabhraman', 'mukadma', 'ncr', 'prarthna', 'unknown']);
const RELS = new Set(['पुत्र', 'पुत्री', 'पत्नी', '']);
const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

function cleanPerson(raw: unknown): ChalaniPerson | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const name = stripWord(str(r.name, 60));
  if (!name) return null;
  const rel = str(r.relation, 10);
  const age = str(r.age, 3).replace(/\D/g, '');
  return {
    name,
    relation: RELS.has(rel) ? rel : '',
    father: stripWord(str(r.father, 60)),
    age: age && Number(age) > 0 && Number(age) < 120 ? age : '',
    village: villageWord(str(r.village, 60)),
    address: str(r.address, 120),
  };
}

function cleanCorrections(raw: unknown): Correction[] {
  if (!Array.isArray(raw)) return [];
  const out: Correction[] = [];
  for (const c of raw.slice(0, 30)) {
    if (!c || typeof c !== 'object') continue;
    const from = str((c as Record<string, unknown>).from, 40);
    const to = str((c as Record<string, unknown>).to, 40);
    if (from && to && from !== to) out.push({ from, to });
  }
  return out;
}

/** The function's JSON, checked again on the phone (never trust a network answer). null = unusable. */
export function cleanAiExtract(raw: unknown): ChalaniExtract | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const list = (v: unknown) => (Array.isArray(v) ? v.slice(0, 12).map(cleanPerson).filter((p): p is ChalaniPerson => !!p) : []);
  const src = str(r.source, 20);
  const out: ChalaniExtract = {
    source: (SOURCES.has(src) ? src : 'unknown') as ChalaniExtract['source'],
    refNo: str(r.refNo, 30),
    refDate: dmyOrEmpty(str(r.refDate, 12)),
    sections: str(r.sections, 120),
    applicant: str(r.applicant, 120),
    firstParty: list(r.firstParty),
    secondParty: list(r.secondParty),
    village: villageWord(str(r.village, 60)),
    dispute: str(r.dispute, 400).replace(/^के\s+मध्य\s+/, '').replace(/[।.\s]+$/, ''),
    corrections: cleanCorrections(r.corrections),
  };
  const vivran = cleanVivran(r.vivran);
  if (vivran) out.vivran = vivran;
  return out.firstParty.length || out.secondParty.length ? out : null;
}

// ── No-AI splitter ──────────────────────────────────────────────────────────

const REL_WORDS: Record<string, string> = {
  पुत्र: 'पुत्र', पुत्री: 'पुत्री', पुत्रि: 'पुत्री', पत्नी: 'पत्नी', पत्नि: 'पत्नी', 'पु0': 'पुत्र', 'पुत्र0': 'पुत्र', 'प0': 'पत्नी',
};
/** Words that end a name / father name. */
const STOP = new Set([
  'प्रथम', 'द्वितीय', 'पक्ष', 'पक्ष:', 'पक्ष-', 'व', 'तथा', 'और', 'एवं', 'एवम', 'उम्र', 'उम्र:', 'आयु', 'करीब', 'लगभग', 'वर्ष', 'साल',
  'निवासी', 'निवासीगण', 'नि0', 'नि0गण', 'साकिन', 'ग्राम', 'गाँव', 'गांव', 'मौजा', 'मजरा', 'सभी', 'सब', 'थाना', 'जनपद', 'जिला',
  'के', 'की', 'का', 'को', 'से', 'में', 'ने', 'पर', 'है', 'हैं', 'बनाम', 'श्री', 'श्रीमती', 'नामक', 'मय', ',', '।', '-', ':',
]);

const tokens = (s: string) =>
  s.replace(/[,،;]/g, ' , ').replace(/।/g, ' । ').replace(/\s+-\s+/g, ' - ').split(/\s+/).filter(Boolean);

function stripWord(s: string): string {
  return s.replace(/^(श्री|श्रीमती|सुश्री|नामक)\s+/, '').replace(/[,।:;-]+$/, '').trim();
}

function villageWord(s: string): string {
  return s.replace(/^(ग्राम|गाँव|गांव|मौजा|मजरा|कस्बा)\s+/, '').replace(/[,।]+$/, '').trim();
}

/** "18/12/2026", "18.12.26" → "18/12/2026"; anything else → ''. */
export function dmyOrEmpty(s: string): string {
  const m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{2}|\d{4})$/.exec(s.trim());
  if (!m) return '';
  const d = Number(m[1]); const mo = Number(m[2]);
  if (d < 1 || d > 31 || mo < 1 || mo > 12) return '';
  const y = m[3].length === 2 ? `20${m[3]}` : m[3];
  return `${String(d).padStart(2, '0')}/${String(mo).padStart(2, '0')}/${y}`;
}

/** dd/mm/yyyy → YYYY-MM-DD (date boxes store ISO); '' stays ''. */
export function dmyToIso(dmy: string): string {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(dmy);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : '';
}

/** Hindi digits → 0–9. */
const asciiDigits = (s: string) => s.replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - 0x0966));

function readPeople(segment: string): ChalaniPerson[] {
  const t = tokens(segment);
  const out: ChalaniPerson[] = [];
  for (let i = 0; i < t.length; i++) {
    const rel = REL_WORDS[t[i]];
    if (!rel) continue;
    // name: up to 3 words back, stopping at a stop word
    const nameW: string[] = [];
    for (let j = i - 1; j >= 0 && nameW.length < 3; j--) {
      if (STOP.has(t[j]) || REL_WORDS[t[j]] || /^\d+$/.test(t[j])) break;
      nameW.unshift(t[j]);
    }
    // father: up to 3 words after
    const fatherW: string[] = [];
    let k = i + 1;
    for (; k < t.length && fatherW.length < 3; k++) {
      if (STOP.has(t[k]) || REL_WORDS[t[k]] || /^\d+$/.test(t[k])) break;
      fatherW.push(t[k]);
    }
    // age + own village: until the next person (next relation word's name start)
    let age = '';
    let village = '';
    const nextRel = t.findIndex((w, idx) => idx > i && !!REL_WORDS[w]);
    const end = nextRel === -1 ? t.length : nextRel;
    for (let q = k; q < end; q++) {
      if (!age && /^(उम्र|उम्र:|आयु)$/.test(t[q])) {
        for (let z = q + 1; z < Math.min(q + 4, end); z++) {
          const n = t[z].replace(/\D/g, '');
          if (n) { age = n; break; }
        }
      }
      // own village: "ग्राम X", or "निवासी X" without the word ग्राम
      const villAt = /^(ग्राम|गाँव|गांव|मौजा)$/.test(t[q]) ? q + 1
        : /^(निवासी|नि0|साकिन)$/.test(t[q]) && t[q + 1] && !/^(ग्राम|गाँव|गांव|मौजा|मजरा|मोहल्ला)$/.test(t[q + 1]) ? q + 1 : -1;
      if (!village && villAt > 0 && t[villAt] && !STOP.has(t[villAt])) {
        // only when this person's own "निवासी ग्राम X" (no "सभी" just before)
        const before = t.slice(Math.max(k, q - 3), q).join(' ');
        if (!/सभी|सब|निवासीगण|नि0गण/.test(before)) village = t[villAt];
      }
    }
    const name = nameW.join(' ');
    if (!name) continue;
    out.push({ name, relation: rel, father: fatherW.join(' '), age: age && Number(age) < 120 ? age : '', village, address: '' });
  }
  return out;
}

const DISPUTE_CUES = /(को\s+लेकर|के\s+कारण|की\s+वजह|विवाद|झगड़|झगड|रंजिश|मारपीट|कहासुनी|तनाव|कब्जे|कब्ज़े|बँटवारे|बंटवारे)/;

/** Best-effort split of the officer's rough text (used when the AI is not available). */
export function ruleExtract(text: string): ChalaniExtract {
  const raw = asciiDigits((text ?? '').replace(/\s+/g, ' ').trim());
  const low = raw.toLowerCase();

  // where from
  let source: ChalaniExtract['source'] = 'unknown';
  if (/यक्ष/.test(raw)) source = 'yaksh';
  else if (/\bncr\b|एनसीआर|एन0सी0आर0/.test(low)) source = 'ncr';
  else if (/मु0\s*अ0\s*सं0|मु\.?\s*अ\.?\s*सं|मुकदमा\s*(सं|संख्या|नं)|\bfir\b|एफआईआर|अपराध\s*सं/.test(low)) source = 'mukadma';
  else if (/प्रार्थना\s*-?\s*पत्र|प्रा0\s*पत्र|आवेदन\s*पत्र|शिकायती\s*पत्र/.test(raw)) source = 'prarthna';
  else if (/बीट|\bgd\b|जीडी|जी0डी0|रपट/.test(low)) source = 'beat';
  else if (/भ्रमण|गश्त|देखभाल\s*क्षेत्र/.test(raw)) source = 'thanabhraman';

  // number + date
  let refNo = '';
  const num = (re: RegExp) => { const m = re.exec(raw); return m ? m[1] : ''; };
  if (source === 'ncr') refNo = num(/(?:ncr|एनसीआर|एन0सी0आर0)\s*(?:नं0|नं|न0|सं0|संख्या|no\.?)?\s*[:-]?\s*(\d+(?:\/\d{2,4})?)/i);
  else if (source === 'mukadma') refNo = num(/(?:मु0\s*अ0\s*सं0|मुकदमा\s*(?:सं0|संख्या|नं0)?|fir\s*(?:no\.?)?|एफआईआर|अपराध\s*सं0?)\s*[:-]?\s*(\d+(?:\/\d{2,4})?)/i);
  else refNo = num(/(?:gd|जीडी|जी0डी0|रपट)\s*(?:नं0|नं|न0|नम्बर|नंबर|सं0|संख्या|no\.?)?\s*[:-]?\s*(\d+)/i);
  const dm = /(\d{1,2}[./-]\d{1,2}[./-](?:\d{4}|\d{2}))(?!\d)/.exec(raw);
  const refDate = dm ? dmyOrEmpty(dm[1]) : '';
  const secM = /धारा\s+([0-9][0-9()\s,/]*(?:\s*(?:बीएनएस|BNS|भा0\s*न्या0\s*सं0))?)/i.exec(raw);
  const sections = secM ? secM[1].replace(/[,\s]+$/, '').trim() : '';

  // parties
  let firstSeg = raw;
  let secondSeg = '';
  const split = /(द्वितीय\s*पक्ष|दूसरा\s*पक्ष|दूसरी\s*तरफ|विपक्षी(?:गण)?|बनाम)/.exec(raw);
  if (split) { firstSeg = raw.slice(0, split.index); secondSeg = raw.slice(split.index + split[0].length); }
  let firstParty = readPeople(firstSeg);
  let secondParty = secondSeg ? readPeople(secondSeg) : [];
  if (!split && firstParty.length > 1) { secondParty = firstParty.slice(1); firstParty = firstParty.slice(0, 1); }

  // village of the matter
  const vm = /(?:ग्राम|गाँव|गांव|मौजा)\s+([^\s,।]+)/.exec(raw) ?? /(?:निवासी(?:गण)?|साकिन)\s+([^\s,।]+)/.exec(raw);
  const village = vm && !STOP.has(vm[1]) ? villageWord(vm[1]) : (firstParty[0]?.village ?? '');
  for (const p of [...firstParty, ...secondParty]) if (!p.village) p.village = village;

  // dispute = the first clause with a dispute word that is not about a person
  let dispute = '';
  for (const clause of raw.split(/[,।]/)) {
    let c = clause.trim();
    if (!c || !DISPUTE_CUES.test(c)) continue;
    if (/पुत्र|पुत्री|पत्नी|निवासी/.test(c)) {
      // a clause that also names people: "… के बीच / के मध्य / में खेत की मेड़ को लेकर विवाद" → the part after it
      const tail = /(?:के\s+बीच|के\s+मध्य|के\s+दरम्यान|में)\s+([^]*?(?:को\s+लेकर|के\s+कारण|की\s+वजह)[^]*)$/.exec(c);
      if (!tail) continue;
      c = tail[1].trim();
    }
    dispute = c.replace(/^(?:और|तथा|व|एवं)\s+/, '').replace(/^(?:दोनों\s+पक्षों?\s+(?:में|के\s+बीच|के\s+मध्य)\s+)/, '').replace(/^के\s+मध्य\s+/, '');
    break;
  }

  const applicant = source === 'prarthna' ? (firstParty[0] ? personLine(firstParty[0]) : '') : '';
  return { source, refNo, refDate, sections, applicant, firstParty, secondParty, village, dispute };
}

/** AI answer first; anything it left empty comes from the no-AI split of the same text. */
export function mergeExtract(ai: ChalaniExtract | null, rule: ChalaniExtract): ChalaniExtract {
  if (!ai) return rule;
  return {
    source: ai.source !== 'unknown' ? ai.source : rule.source,
    refNo: ai.refNo || rule.refNo,
    refDate: ai.refDate || rule.refDate,
    sections: ai.sections || rule.sections,
    applicant: ai.applicant || rule.applicant,
    firstParty: ai.firstParty.length ? ai.firstParty : rule.firstParty,
    secondParty: ai.secondParty.length ? ai.secondParty : rule.secondParty,
    village: ai.village || rule.village,
    dispute: ai.dispute || rule.dispute,
    corrections: ai.corrections ?? [],
    ...(ai.vivran ? { vivran: ai.vivran } : {}),
  };
}

// ── Chosen type: its own boxes (owner: type first, then only the boxes that type needs) ─────────────

export interface TypeField {
  key: 'refNo' | 'refDate' | 'sections' | 'Hamrah';
  label: string;
  kind: 'number' | 'text' | 'date' | 'multiline';
  required: boolean;
  placeholder?: string;
}

/** The boxes each चालानी type asks for under the type tiles (the rest comes from the rough text / settings). */
export const TYPE_FIELDS: Readonly<Record<ChalaniSource, readonly TypeField[]>> = {
  beat: [
    { key: 'refNo', label: 'GD नं0', kind: 'number', required: true, placeholder: 'जैसे: 23' },
    { key: 'refDate', label: 'GD की तारीख', kind: 'date', required: true },
  ],
  yaksh: [],
  thanabhraman: [
    { key: 'Hamrah', label: 'हमराह (साथ गए कर्मचारी)', kind: 'multiline', required: false, placeholder: 'न हो तो खाली छोड़ें' },
  ],
  mukadma: [
    { key: 'refNo', label: 'मु0अ0सं0', kind: 'text', required: true, placeholder: 'जैसे: 230/2026' },
    { key: 'sections', label: 'धारा', kind: 'multiline', required: true, placeholder: 'जैसे: 115(2), 352 बीएनएस' },
  ],
  ncr: [
    { key: 'refNo', label: 'NCR नं0', kind: 'text', required: true, placeholder: 'जैसे: 45/2026' },
    { key: 'refDate', label: 'NCR की तारीख', kind: 'date', required: true },
  ],
  prarthna: [
    { key: 'refDate', label: 'प्रार्थना पत्र की तारीख', kind: 'date', required: false },
  ],
};

/** Typed boxes win over the split; a box left empty takes what the split found. Dates: box = YYYY-MM-DD, split = dd/mm/yyyy. */
export function applyTyped(ex: ChalaniExtract, source: ChalaniSource, typed: Record<string, string>): ChalaniExtract {
  const out: ChalaniExtract = { ...ex, source };
  for (const f of TYPE_FIELDS[source]) {
    const v = (typed[f.key] ?? '').trim();
    if (!v) continue;
    if (f.key === 'refNo') out.refNo = v;
    else if (f.key === 'sections') out.sections = v;
    else if (f.key === 'refDate') out.refDate = isoToDmyOrEmpty(v) || dmyOrEmpty(v);
  }
  return out;
}

/** What the split found for the type's empty boxes (shown back in them after "AI से समझें"). */
export function foundForBoxes(ex: ChalaniExtract, source: ChalaniSource, typed: Record<string, string>): Record<string, string> {
  const add: Record<string, string> = {};
  for (const f of TYPE_FIELDS[source]) {
    if ((typed[f.key] ?? '').trim()) continue;
    if (f.key === 'refNo' && ex.refNo) add.refNo = ex.refNo;
    if (f.key === 'sections' && ex.sections) add.sections = ex.sections;
    if (f.key === 'refDate' && ex.refDate) add.refDate = dmyToIso(ex.refDate);
  }
  return add;
}

/** Required type boxes still empty (red under the tiles). */
export function missingTypeFields(source: ChalaniSource, typed: Record<string, string>): string[] {
  return TYPE_FIELDS[source].filter((f) => f.required && !(typed[f.key] ?? '').trim()).map((f) => f.label);
}

function isoToDmyOrEmpty(v: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

/** Words of a text split for showing, each marked when the AI corrected it into this spelling. */
export function markCorrected(text: string, corrections: readonly Correction[] | undefined): { t: string; fixed: boolean }[] {
  const fixedWords = new Set((corrections ?? []).flatMap((c) => c.to.split(/\s+/)).filter(Boolean));
  if (!fixedWords.size) return [{ t: text, fixed: false }];
  const out: { t: string; fixed: boolean }[] = [];
  for (const part of text.split(/(\s+|[,।])/)) {
    if (!part) continue;
    const fixed = fixedWords.has(part);
    const last = out[out.length - 1];
    if (last && last.fixed === fixed) last.t += part; else out.push({ t: part, fixed });
  }
  return out;
}

// ── Into the format ─────────────────────────────────────────────────────────

/** A blank the officer fills in the editor (the editor marks "………" yellow). */
export const BLANK = '………';

/** "रास्ते से निकलने को लेकर झगड़ा" → the formats' sentence "रास्ते से निकलने को लेकर हुए वाद विवाद के कारण कसीदगी व तनाव व्याप्त है". */
export function matterFromDispute(dispute: string): string {
  const d = dispute.replace(/\s+/g, ' ').trim().replace(/[।.\s]+$/, '');
  if (!d) return '';
  if (/तनाव|कसीदगी|व्याप्त|शान्ति\s*भंग/.test(d)) return d;
  const core = d.replace(/\s+(?:हुआ|हुई|हुए|है|था|थी)$/, '').replace(/\s+(?:का|की|को)?\s*(?:झगड़ा|झगडा|झगड़े|विवाद|वाद\s*विवाद|मारपीट|कहासुनी)$/, '').trim();
  if (/के\s+कारण$|की\s+वजह\s+से$/.test(core)) return `${core} उत्पन्न वाद विवाद से कसीदगी व तनाव व्याप्त है`;
  if (/को\s+लेकर$/.test(core)) return `${core} हुए वाद विवाद के कारण कसीदगी व तनाव व्याप्त है`;
  return `${core} को लेकर हुए वाद विवाद के कारण कसीदगी व तनाव व्याप्त है`;
}

/** "रामपाल पुत्र श्यामलाल निवासी ग्राम अघौरा" (the प्रार्थना पत्र format's आवेदक box). */
export function personLine(p: ChalaniPerson): string {
  const rel = p.relation || 'पुत्र';
  const village = p.village ? ` निवासी ग्राम ${p.village}` : '';
  return `${p.name}${p.father ? ` ${rel} ${p.father}` : ''}${village}`;
}

export interface CardCtx { thana: string; district: string; stamp: number }

/** One person → the PersonGroupInput card JSON entry (address in parts, like a hand-filled card). */
export function personCard(p: ChalaniPerson, i: number, ctx: CardCtx): Record<string, string> {
  const rel = p.relation || (p.father ? 'पुत्र' : '');
  const gender = rel === 'पुत्र' ? 'पुरुष' : rel === 'पुत्री' || rel === 'पत्नी' ? 'महिला' : '';
  const village = villageWord(p.village);
  const house = p.address.replace(/\s*(?:थाना|जनपद|जिला)\s+\S+/g, '').trim();
  const parts = [house, village ? `ग्राम ${village}` : '', ctx.thana ? `थाना ${ctx.thana}` : '', ctx.district ? `जनपद ${ctx.district}` : ''];
  return {
    _id: `per_${ctx.stamp}_${i}`,
    name: p.name, fatherOrHusbandName: p.father, relationType: rel, gender,
    age: p.age, mobile: '', caste: '', email: '',
    addrMode: 'parts', house, village, villageKind: 'ग्राम', thana: ctx.thana, district: ctx.district,
    fullAddress: parts.filter(Boolean).join(' '),
  };
}

export interface ValuesCtx extends CardCtx {
  /** today's date, YYYY-MM-DD */
  today: string;
  tehsil: string;
  /** क्षेत्र भ्रमण: हमराह box (typed under the type tiles) */
  hamrah?: string;
}

/** The values the screen merges OVER the format's own defaults (मजिस्ट्रेट, गवाहान, पद …) and workspace keys. */
export function chalaniValues(ex: ChalaniExtract, source: ChalaniSource, ctx: ValuesCtx): Record<string, string> {
  const group = (list: ChalaniPerson[], off: number) => JSON.stringify(list.map((p, i) => personCard(p, off + i, ctx)));
  const v: Record<string, string> = {
    Tehsil: ctx.tehsil || BLANK,
    village: villageWord(ex.village) || BLANK,
    DateOfAction: ctx.today,
    firstpartyDetails: group(ex.firstParty, 0),
    secondpartyDetail: group(ex.secondParty, ex.firstParty.length),
  };
  const matter = matterOf(ex);
  if (matter) v.Matter = matter;
  const date = dmyToIso(ex.refDate);
  if (source === 'beat') { v.GD = ex.refNo || BLANK; v.DateOfBeet = date || BLANK; }
  if (source === 'ncr') { v.NCR = ex.refNo || BLANK; v.DateOfNCR = date || BLANK; }
  if (source === 'mukadma') { v.FIRNO = ex.refNo || BLANK; v.SECTION = ex.sections || BLANK; }
  if (source === 'thanabhraman' && ctx.hamrah?.trim()) v.Hamrah = ctx.hamrah.trim();
  if (source === 'prarthna') {
    const first = ex.firstParty[0];
    v.Applicant = ex.applicant || (first ? personLine(first) : BLANK);
    v.Avedak = first && (first.relation === 'पुत्री' || first.relation === 'पत्नी') ? 'आवेदिका' : 'आवेदक';
    v.PPDate = date;
  }
  return v;
}

/** What the officer must still look at (shown above the editor; "………" are left in the letters). */
export function chalaniProblems(ex: ChalaniExtract, source: ChalaniSource, tehsil: string): string[] {
  const out: string[] = [];
  if (!ex.firstParty.length) out.push('प्रथम पक्ष का कोई नाम नहीं मिला');
  if (!ex.secondParty.length) out.push('द्वितीय पक्ष का कोई नाम नहीं मिला');
  if (!villageWord(ex.village)) out.push('गाँव का नाम नहीं मिला');
  if (!ex.dispute.trim()) out.push('विवाद का कारण नहीं मिला — प्रारूप वाला वाक्य लगा है');
  if (!tehsil.trim()) out.push('तहसील नहीं मिली');
  if ((source === 'beat' || source === 'ncr') && !ex.refNo) out.push(`${source === 'ncr' ? 'NCR' : 'GD'} नम्बर नहीं मिला`);
  if ((source === 'beat' || source === 'ncr') && !ex.refDate) out.push(`${source === 'ncr' ? 'NCR' : 'GD'} की तारीख नहीं मिली`);
  if (source === 'mukadma' && !ex.refNo) out.push('मु0अ0सं0 नहीं मिला');
  if (source === 'mukadma' && !ex.sections) out.push('धारा नहीं मिली');
  return out;
}

/** The source when the text says nothing: बीट सूचना (the most common). */
export function sourceOrDefault(s: ChalaniExtract['source']): ChalaniSource {
  return s === 'unknown' ? 'beat' : s;
}

// ── AI विवाद का विवरण (owner, sample 1A 2A 3A) ─────────────────────────────

/** The AI's विवरण, checked on the phone: one line, no leading "के मध्य", no closing "।" (the format adds " ।"). '' = unusable. */
export function cleanVivran(v: unknown): string {
  const t = str(v, 700).replace(/^के\s+मध्य\s+/, '').replace(/[।.\s]+$/, '').trim();
  return t.length >= 8 ? t : '';
}

/** What goes into {{Matter}}: the AI विवरण, else the formats' sentence made from the short dispute. */
export function matterOf(ex: ChalaniExtract): string {
  return ex.vivran?.trim() || matterFromDispute(ex.dispute);
}

/** Quick chips under "✏️ विवरण में क्या बदलना है?" — tap adds the words to the box (the officer's own facts). */
// ── "AI ने समझा" card, editable (owner: AI गलत समझे तो वहीं ठीक करें) ──────────────────────────────

/** One person as the card shows it: "दीपचंद पुत्र सरजू प्रसाद, 32 वर्ष". */
export function personText(p: ChalaniPerson): string {
  return `${p.name}${p.father ? ` ${p.relation || 'पुत्र'} ${p.father}` : ''}${p.age ? `, ${p.age} वर्ष` : ''}`;
}

/** A पक्ष box: one numbered line per person. */
export function peopleText(list: readonly ChalaniPerson[]): string {
  return list.map((p, i) => `${i + 1}. ${personText(p)}`).join('\n');
}

/** The गाँव · विवाद box: "ग्राम कनवा · <विवरण or dispute>". */
export function placeText(ex: ChalaniExtract): string {
  const v = villageWord(ex.village);
  const d = (ex.vivran || ex.dispute || '').trim();
  return `${v ? `ग्राम ${v}` : ''} · ${d}`.trim();
}

/** One typed line back into a person ("2. प्रदीप कुमार पुत्र सरजू प्रसाद, 26 वर्ष"); old = the person that stood there. */
export function parsePersonLine(line: string, old?: ChalaniPerson): ChalaniPerson | null {
  let t = line.replace(/\s+/g, ' ').trim().replace(/^[\d०-९]+\s*[.)।]\s*/, '').trim();
  if (!t) return null;
  let age = '';
  const am = t.match(/[,،]?\s*(?:उम्र\s*(?:करीब\s*)?)?(\d{1,3})\s*(?:वर्ष|साल)\s*$/) || t.match(/,\s*(?:उम्र\s*(?:करीब\s*)?)?(\d{1,3})\s*$/)
    || t.match(/\s+उम्र\s*(?:करीब\s*)?(\d{1,3})\s*$/);
  if (am && am.index !== undefined) { age = am[1]; t = t.slice(0, am.index).trim(); }
  t = t.replace(/[,،\s]+$/, '');
  let name = t, relation = '', father = '';
  const rm = t.match(/\s(पुत्र|पुत्री|पत्नी)\s+/);
  if (rm && rm.index !== undefined) {
    name = t.slice(0, rm.index).trim();
    relation = rm[1];
    father = t.slice(rm.index + rm[0].length).trim().replace(/[,،\s]+$/, '');
  }
  if (!name) return null;
  return { name, relation, father, age, village: old?.village ?? '', address: old?.address ?? '' };
}

/** The officer's typed card boxes over the AI answer — a box left as shown changes nothing. */
export function applyCardEdits(ex: ChalaniExtract, boxes: { first: string; second: string; place: string }): ChalaniExtract {
  const out: ChalaniExtract = { ...ex };
  if (boxes.place.trim() !== placeText(ex)) {
    const t = boxes.place.replace(/\s+/g, ' ').trim();
    const i = t.indexOf('·');
    const left = (i >= 0 ? t.slice(0, i) : '').trim();
    const right = (i >= 0 ? t.slice(i + 1) : t).trim().replace(/[।.\s]+$/, '');
    out.village = villageWord(left.replace(/^(?:ग्राम|गाँव|गांव|मौजा)\s+/, ''));
    if (ex.vivran) out.vivran = right; else out.dispute = right;
    if (!right) { out.vivran = undefined; out.dispute = ''; }
  }
  const side = (box: string, old: readonly ChalaniPerson[]): ChalaniPerson[] => {
    const list = box === peopleText(old) ? old.map((p) => ({ ...p })) : box.split('\n')
      .map((l, i) => parsePersonLine(l, old[i]))
      .filter((p): p is ChalaniPerson => !!p);
    // a person who lived in the old गाँव moves with the edited गाँव
    for (const p of list) if (!p.village || p.village === ex.village) p.village = out.village;
    return list;
  };
  out.firstParty = side(boxes.first.trim(), ex.firstParty);
  out.secondParty = side(boxes.second.trim(), ex.secondParty);
  return out;
}

export const VIVRAN_CHIPS: readonly { label: string; add: string }[] = [
  { label: '+ पुराना विवाद', add: 'विवाद पुराना है' },
  { label: '+ पंचायत हुई', add: 'पहले गाँव में पंचायत भी हुई थी' },
  { label: '+ कहासुनी हुई', add: 'दोनों पक्षों में कहासुनी हुई' },
  { label: '+ धमकी दी', add: 'एक-दूसरे को धमकी दी' },
  { label: 'छोटा करो', add: 'विवरण छोटा करो' },
];

/** Adds a chip's words to the fix box ("a, b"). */
export function addChip(box: string, add: string): string {
  const b = box.trim().replace(/[,।]+$/, '');
  if (!b) return add;
  return b.includes(add) ? b : `${b}, ${add}`;
}

export interface VivranSample { text: string; source?: ChalaniSource }

/** Built-in samples (the formats' own sentences, dates masked) for a phone with no saved चालानी yet. */
export const BUILTIN_VIVRAN: readonly VivranSample[] = [
  { text: 'रास्ते से निकलने को लेकर हुए वाद विवाद के कारण कसीदगी व तनाव व्याप्त है' },
  { text: 'खेत की मेड़ को लेकर विवाद प्रचलित है । जिसके चलते दोनो पक्षों के मध्य कसीदगी व तनाव व्याप्त है' },
  { text: 'दिनांक ……… को हुए विवाद के चलते आपसी रंजिश रखे हुए हैं जिसके कारण दोनो पक्षों के मध्य कसीदगी व तनाव व्याप्त है', source: 'ncr' },
  { text: 'दिनांक ……… को मारपीट हुई थी जिसके संबंध मे मुकदमा उपरोक्त पंजीकृत हुआ था। उक्त घटना के बाद दोनो पक्षों में कसीदगी व तनाव व्याप्त है', source: 'mukadma' },
];

/** A saved चालानी's Matter as a sample: names / गाँव of that चालानी and mobiles masked, so no person goes to the AI. '' = skip. */
export function maskVivran(matter: string, names: readonly string[]): string {
  let t = String(matter ?? '').replace(/\s+/g, ' ').trim().replace(/[।.\s]+$/, '');
  if (t.length < 8) return '';
  for (const n of [...names].filter((x) => x && x.trim().length >= 2).sort((a, b) => b.length - a.length)) {
    t = t.split(n.trim()).join('………');
  }
  return t.replace(/\b[6-9]\d{9}\b/g, '………');
}

const MAX_VIVRAN_SAMPLES = 1500;

/** The closest 4 samples to the rough text (same type first, word overlap; saved ones before built-in) — free, on the phone. */
export function pickVivranSamples(text: string, source: ChalaniSource, saved: readonly VivranSample[], n = 4): string {
  const words = new Set(text.replace(/[,।.:;()\-]/g, ' ').split(/\s+/).filter((w) => w.length >= 3));
  const seen = new Set<string>();
  const pool = [...saved.map((x) => ({ ...x, own: true })), ...BUILTIN_VIVRAN.map((x) => ({ ...x, own: false }))]
    .filter((x) => { const k = x.text.trim(); if (!k || seen.has(k)) return false; seen.add(k); return true; });
  const scored = pool.map((x, i) => {
    let score = x.own ? 1 : 0;
    if (x.source === source) score += 2;
    for (const w of x.text.split(/\s+/)) if (words.has(w)) score += 1;
    return { x, i, score };
  });
  scored.sort((a, b) => b.score - a.score || a.i - b.i);
  const out: string[] = [];
  let len = 0;
  for (const { x } of scored) {
    if (out.length >= n || len + x.text.length > MAX_VIVRAN_SAMPLES) break;
    out.push(`- ${x.text}`);
    len += x.text.length;
  }
  return out.join('\n');
}

// ── 🛡 जाँच (free, no AI) ───────────────────────────────────────────────────

export interface ChalaniCheck { ok: boolean; text: string }

const countOf = (hay: string, needle: string) => (needle ? hay.split(needle).length - 1 : 0);
const nums = (s: string) => s.match(/\d+(?:[./-]\d+)*/g) ?? [];

/**
 * The 🛡 जाँच card (3A): names still in every letter, both पक्ष, the type's boxes / blanks, धारा 126/135, and the AI विवरण holds no
 * date / number / धारा / name the officer did not give. `builtPlain` = the letters as built, `nowPlain` = the editor text now.
 */
export function chalaniChecks(a: {
  ex: ChalaniExtract; source: ChalaniSource; tehsil: string; roughText: string; builtPlain: string; nowPlain: string;
}): ChalaniCheck[] {
  const { ex, source, roughText, builtPlain, nowPlain } = a;
  const out: ChalaniCheck[] = [];
  const people = [...ex.firstParty, ...ex.secondParty];
  // 1 names: each person as often as in the letters the app built
  const lost = people.filter((p) => countOf(nowPlain, p.name) < Math.max(1, countOf(builtPlain, p.name)));
  if (people.length && !lost.length) out.push({ ok: true, text: 'दोनों पक्ष — सब पत्रों में नाम एक जैसे' });
  for (const p of lost) out.push({ ok: false, text: `“${p.name}” का नाम किसी पत्र से हट गया` });
  // 2 both sides
  if (ex.firstParty.length && ex.secondParty.length) {
    out.push({ ok: true, text: `प्रथम पक्ष ${ex.firstParty.length} · द्वितीय पक्ष ${ex.secondParty.length}` });
  }
  // 3 the type's boxes, गाँव, तहसील (+ what is still "………" in the letters)
  const problems = chalaniProblems(ex, source, a.tehsil).filter((p) => !p.startsWith('विवाद का कारण'));
  for (const p of problems) out.push({ ok: false, text: p });
  const blanks = (nowPlain.match(/[\u2026]{2,}|\.{4,}/g) ?? []).length;
  if (blanks) out.push({ ok: false, text: `पत्र में ${blanks} जगह ……… भरनी बाकी` });
  if (!problems.length && !blanks) {
    const what = source === 'beat' ? 'तहसील, मजिस्ट्रेट, GD नं0 व तारीख' : source === 'ncr' ? 'तहसील, मजिस्ट्रेट, NCR नं0 व तारीख'
      : source === 'mukadma' ? 'तहसील, मजिस्ट्रेट, मु0अ0सं0 व धारा' : 'तहसील, मजिस्ट्रेट, गाँव';
    out.push({ ok: true, text: `${what} भरे` });
  }
  // 4 the legal part
  out.push(countOf(nowPlain, '126/135') >= Math.max(1, countOf(builtPlain, '126/135'))
    ? { ok: true, text: 'धारा 126/135 BNSS तय शब्दों में' }
    : { ok: false, text: 'धारा 126/135 वाली लाइन किसी पत्र से हट गई' });
  // 5 the AI विवरण: nothing the officer did not give
  const v = ex.vivran?.trim();
  if (v) {
    const given = roughText.replace(/\s+/g, ' ');
    const known = new Set(people.flatMap((p) => [p.name, p.father, ...p.name.split(/\s+/), ...p.father.split(/\s+/)]).filter(Boolean));
    const warn: string[] = [];
    for (const nmb of nums(v)) if (!given.includes(nmb)) warn.push(`“${nmb}”`);
    if (/धारा\s*\d/.test(v) && !/धारा\s*\d/.test(given)) warn.push('धारा');
    const nameRe = /(\S+)\s+(?:पुत्र|पुत्री|पत्नी|उर्फ)\s|(?:श्री|श्रीमती)\s+(\S+)/g;
    let m: RegExpExecArray | null;
    while ((m = nameRe.exec(v))) {
      const w = (m[1] || m[2] || '').replace(/[,।]/g, '');
      if (w && !known.has(w) && !given.includes(w)) warn.push(`“${w}”`);
    }
    if (warn.length) out.push({ ok: false, text: `विवरण में ${[...new Set(warn)].join(', ')} आया — यह आपने नहीं बताया` });
    else out.push({ ok: true, text: 'AI के विवरण में कोई नई तारीख / नाम / धारा नहीं' });
  }
  return out;
}
