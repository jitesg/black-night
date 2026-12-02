/**
 * 24-hour time boxes (owner: "गिरफ्तारी का समय" in the 170 चालानी, 3 फर्द and the अभियुक्त दाखिला card) — the value is kept the way the
 * letters print it, "13.30" (dot), so the templates and the फर्द पहर rule read it as before. Pure — tests scripts/test_time24.ts.
 */

export interface HM { h: number; m: number }

/** "13.30" / "13:30" / "9.05" → {h, m}; anything else (empty, 25.70, "दोपहर") → null. */
export function parseTime24(v: string | null | undefined): HM | null {
  const m = /^\s*(\d{1,2})\s*[.:]\s*(\d{1,2})\s*$/.exec(String(v ?? ''));
  if (!m) return null;
  const h = Number(m[1]); const mm = Number(m[2]);
  if (h > 23 || mm > 59 || m[2].length !== 2) return null;
  return { h, m: mm };
}

const p2 = (n: number) => String(n).padStart(2, '0');

/** value saved / printed: "13.30" */
export function printTime(t: HM): string { return `${p2(t.h)}.${p2(t.m)}`; }

/** what the box shows: "13:30" (an old typed value that is not a time is shown as typed) */
export function showTime(v: string | null | undefined): string {
  const t = parseTime24(v);
  return t ? `${p2(t.h)}:${p2(t.m)}` : String(v ?? '');
}

/** "HH:MM" for the picker ('' when the value is not a time) */
export function pickerTime(v: string | null | undefined): string {
  const t = parseTime24(v);
  return t ? `${p2(t.h)}:${p2(t.m)}` : '';
}

/** small line under the big time so 13 is not read as 1 — "दोपहर 1:30", "रात 11:05", "सुबह 6:00" */
export function timeWordHi(t: HM): string {
  const w = t.h < 4 ? 'रात' : t.h < 12 ? 'सुबह' : t.h < 16 ? 'दोपहर' : t.h < 19 ? 'शाम' : 'रात';
  return `${w} ${t.h % 12 || 12}:${p2(t.m)}`;
}
