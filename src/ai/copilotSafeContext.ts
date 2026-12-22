/**
 * What the 🤖 AI सहायक may send to Claude about the open मुकदमा (owner's rule):
 *   ✓ धारा, अपराध का प्रकार, कार्यवाहियों के नाम + उनकी स्थिति (and law / फर्द knowledge text, which is not case data)
 *   ✗ any name, address, mobile, the मु0अ0सं0, dates, कार्यवाही contents, केस डायरी text, tool results
 * Pure (structural types only) — tests scripts/test_copilot_safe_context.ts.
 */

export interface SafeFir { section?: string | null; crime_type?: string | null }
export interface SafeKaryvahi {
  name: string;
  status?: string | null;
  is_completed?: number | null;
  priority?: string | null;
}
export interface SafeKnowledgeHit { title: string; category: string; snippet: string }

export interface SafeContextInput {
  fir?: SafeFir | null;
  karyvahi?: readonly SafeKaryvahi[];
  /** knowledge-base search results (law / SOP text) */
  knowledge?: readonly SafeKnowledgeHit[];
  /** फर्द knowledge lines (law text) */
  fardLines?: readonly string[];
}

export const MAX_SAFE_CONTEXT = 6000;
const MAX_KARYVAHI = 40;
const MAX_NAME = 80;

const STATUS_HI: Record<string, string> = {
  COMPLETED: 'पूर्ण',
  IN_PROGRESS: 'प्रगति में',
  PENDING: 'लंबित',
  NOT_APPLICABLE: 'लागू नहीं',
  DEFERRED: 'बाद में',
};
const PRIORITY_HI: Record<string, string> = { MANDATORY: 'अनिवार्य', CONDITIONAL: 'सशर्त', RECOMMENDED: 'अनुशंसित' };

/** A 10-digit mobile or a long number never leaves the phone, even inside a कार्यवाही name typed by the officer. */
export function scrubNumbers(s: string): string {
  return s.replace(/(?:\+?91[\s-]?)?[6-9]\d{9}\b/g, '……').replace(/\d{7,}/g, '……');
}

export function karyvahiStatusWord(k: SafeKaryvahi): string {
  if (k.status && STATUS_HI[k.status]) return STATUS_HI[k.status];
  return k.is_completed === 1 ? 'पूर्ण' : 'लंबित';
}

export function buildSafeCopilotContext(input: SafeContextInput): string {
  const lines: string[] = [];
  const f = input.fir;
  if (f) {
    const sec = (f.section ?? '').trim();
    const crime = (f.crime_type ?? '').trim();
    lines.push('खुला मुकदमा:');
    if (sec) lines.push(`धारा: ${scrubNumbers(sec).slice(0, 200)}`);
    if (crime) lines.push(`अपराध का प्रकार: ${crime.slice(0, 100)}`);
    const list = (input.karyvahi ?? []).filter((k) => k.name?.trim()).slice(0, MAX_KARYVAHI);
    if (list.length) {
      const done = list.filter((k) => karyvahiStatusWord(k) === 'पूर्ण').length;
      lines.push(`कार्यवाहियाँ (${done}/${list.length} पूर्ण):`);
      for (const k of list) {
        const pr = k.priority && PRIORITY_HI[k.priority] ? ` (${PRIORITY_HI[k.priority]})` : '';
        lines.push(`- ${scrubNumbers(k.name.trim()).slice(0, MAX_NAME)}${pr} — ${karyvahiStatusWord(k)}`);
      }
    }
  } else {
    lines.push('कोई मुकदमा खुला नहीं है।');
  }
  const kb = (input.knowledge ?? []).slice(0, 5);
  if (kb.length) {
    lines.push('', 'ज्ञानकोष से:');
    for (const r of kb) lines.push(`- [${r.category}] ${r.title}: ${r.snippet}`);
  }
  if (input.fardLines?.length) lines.push('', ...input.fardLines);
  return lines.join('\n').slice(0, MAX_SAFE_CONTEXT);
}
