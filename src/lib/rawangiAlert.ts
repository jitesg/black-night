/**
 * rawangiAlert.ts — "रवानगी जारी — वापसी नहीं हुई" (owner, sample approved). Pure — tests: scripts/test_rawangi_alert.ts
 *  • A GD of type "रवानगी" is OPEN until a "वापसी" GD is saved after it; one वापसी closes every रवानगी before it.
 *  • While one is open the next NEW GD may only be a वापसी (add-gd shows "रवानगी चल रही है — पहले वापसी करें").
 *  • Phone: a sticky alert while open + a reminder every 8 hours (क्षेत्र, जनपद न्यायालय too) or every 24 hours
 *    for a रवानगी बाहर (गैर प्रान्त / गैर जनपद / उच्च न्यायालय — gd_entries.rawangi_out, guessed from the text, officer can change).
 *  • Deleting the रवानगी GD or changing its type removes the alert (nothing is stuck).
 * Privacy: alert text = the GD's first line (its heading) only, never the body (names).
 */

export interface RawangiGdRow {
  id: string;
  gd_type: string;
  vivran_content: string;
  created_at: number; // seconds (old rows may hold ms)
  rawangi_out?: number | null;
  /** GD date 'YYYY-MM-DD' and रोजनामचा रपट नं0 (owner) — fill the वापसी formats' रवानगी रपट नं0 / दिनांक */
  preparation_date?: string | null;
  rapat_no?: string | null;
}

export interface OpenRawangi {
  id: string;
  at: Date;
  heading: string;
  out: boolean;
  /** 'YYYY-MM-DD' ('' when unknown) */
  date: string;
  rapatNo: string;
}

export const RAWANGI_EVERY_HOURS = 8;
export const RAWANGI_OUT_EVERY_HOURS = 24;

const toMs = (t: number) => (t < 10_000_000_000 ? t * 1000 : t);

/** रवानगी बाहर? — गैर प्रान्त / गैर प्रांत / गैर जनपद / गैर राज्य / उच्च न्यायालय in the text (जनपद न्यायालय = क्षेत्र, owner). */
export function isOutsideRawangi(text: string): boolean {
  return /गैर\s*(प्रान्त|प्रांत|जनपद|राज्य|प्रदेश)|उच्च\s*न्यायालय/.test(String(text ?? ''));
}

/** GD विवरण is editor HTML (owner's bug: "<div>इस समय …" in the GD strip / alert) → plain lines; plain text unchanged. */
function plainOf(text: string): string {
  const t = String(text ?? '');
  if (!/<[a-z/][^>]*>/i.test(t)) return t;
  return t
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(div|p|li|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
}

/** The GD's first non-empty line, short (no names in the heading of the रवानगी formats). */
export function rawangiHeading(text: string, max = 70): string {
  const line = plainOf(text).split('\n').map((l) => l.trim()).find(Boolean) ?? '';
  return line.length > max ? `${line.slice(0, max - 1).trimEnd()}…` : line;
}

/** Open रवानगी, newest first. A वापसी closes every रवानगी saved before it. */
export function openRawangis(rows: RawangiGdRow[]): OpenRawangi[] {
  const sorted = [...rows].sort((a, b) => toMs(a.created_at) - toMs(b.created_at));
  let open: RawangiGdRow[] = [];
  for (const r of sorted) {
    if (r.gd_type === 'रवानगी') open.push(r);
    else if (r.gd_type === 'वापसी') open = [];
  }
  return open.reverse().map((r) => ({
    id: r.id, at: new Date(toMs(r.created_at)), heading: rawangiHeading(r.vivran_content),
    out: r.rawangi_out == null ? isOutsideRawangi(r.vivran_content) : r.rawangi_out === 1,
    date: r.preparation_date ?? '', rapatNo: String(r.rapat_no ?? '').trim(),
  }));
}

/** For each रवानगी: the वापसी that closed it (first वापसी after it) — "✓ वापसी 14:45" in the GD list. */
export function closedBy(rows: RawangiGdRow[]): Map<string, Date> {
  const sorted = [...rows].sort((a, b) => toMs(a.created_at) - toMs(b.created_at));
  const out = new Map<string, Date>();
  let waiting: string[] = [];
  for (const r of sorted) {
    if (r.gd_type === 'रवानगी') waiting.push(r.id);
    else if (r.gd_type === 'वापसी') { for (const id of waiting) out.set(id, new Date(toMs(r.created_at))); waiting = []; }
  }
  return out;
}

export const everyHours = (o: Pick<OpenRawangi, 'out'>) => (o.out ? RAWANGI_OUT_EVERY_HOURS : RAWANGI_EVERY_HOURS);

/** "3 घंटे 10 मिनट" / "2 दिन 4 घंटे" / "अभी" */
export function sinceLabel(at: Date, now: Date): string {
  const min = Math.max(0, Math.floor((now.getTime() - at.getTime()) / 60000));
  if (min < 1) return 'अभी';
  const d = Math.floor(min / 1440); const h = Math.floor((min % 1440) / 60); const m = min % 60;
  if (d) return h ? `${d} दिन ${h} घंटे` : `${d} दिन`;
  if (h) return m ? `${h} घंटे ${m} मिनट` : `${h} घंटे`;
  return `${m} मिनट`;
}

export const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

/** Reminder times: at + k × (8 | 24) hours, only the future ones, at most `count`. */
export function reminderTimes(o: OpenRawangi, now: Date, count = 12): Date[] {
  const step = everyHours(o) * 3600_000;
  const out: Date[] = [];
  let k = Math.max(1, Math.floor((now.getTime() - o.at.getTime()) / step) + 1);
  while (out.length < count) { out.push(new Date(o.at.getTime() + k * step)); k += 1; }
  return out;
}

/** Text of the reminder fired at `when`. */
export function reminderText(o: OpenRawangi, when: Date): { title: string; body: string } {
  const hours = Math.round((when.getTime() - o.at.getTime()) / 3600_000);
  const span = hours % 24 === 0 && hours >= 24 ? `${hours / 24} दिन` : `${hours} घंटे`;
  return {
    title: `⏰ ${span} हो गए — वापसी GD नहीं लिखी`,
    body: `रवानगी ${hhmm(o.at)} बजे${o.heading ? ` · ${o.heading}` : ''}`,
  };
}

/** A new GD of this type may be saved now? (only वापसी while a रवानगी is open) */
export function mayCreateGd(type: string, open: OpenRawangi[]): boolean {
  return open.length === 0 || type === 'वापसी';
}
