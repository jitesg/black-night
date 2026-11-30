/**
 * How the app SHOWS a date (owner, audit step 5, option B): always day / month / year with numbers — 30/11/2026, with a time
 * 30/11/2026, 16:15 (24-hour). Replaced 32 small helpers that lived in single screens (some printed "30 Nov 2026").
 * Pure — tests: scripts/test_date_display.ts. Printed format dates (formatDerived.formatDateValue) are a separate rule.
 */

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * A stored date ("2026-11-30", also "2026-11-30T…") → "30/11/2026" (sep "." → "30.11.2026").
 * Anything that is not such a date: returned as it is (`ifNotDate: 'same'`, default) or '' (`'empty'`).
 */
export function isoToDmy(v: string | null | undefined, sep = '/', ifNotDate: 'same' | 'empty' = 'same'): string {
  const s = String(v ?? '').trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return `${m[3]}${sep}${m[2]}${sep}${m[1]}`;
  return ifNotDate === 'empty' ? '' : s;
}

/** A Date → "30/11/2026" (phone's local day). */
export function dateToDmy(d: Date, sep = '/'): string {
  return `${pad(d.getDate())}${sep}${pad(d.getMonth() + 1)}${sep}${d.getFullYear()}`;
}

/** Seconds since 1970 (how the database keeps created_at / updated_at) → "30/11/2026"; 0 / empty → ''. */
export function tsToDmy(ts: number | null | undefined): string {
  return ts ? dateToDmy(new Date(ts * 1000)) : '';
}

/** Seconds since 1970 → "30/11/2026, 16:15" (24-hour); 0 / empty → ''. */
export function tsToDmyTime(ts: number | null | undefined): string {
  if (!ts) return '';
  const d = new Date(ts * 1000);
  return `${dateToDmy(d)}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
