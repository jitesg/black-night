/**
 * Shared field checks (owner, audit step 3) — one place for the rules every form uses. Pure: returns a problem CODE,
 * the screen turns it into its own i18n message (hi.json / en.json). Tests: scripts/test_validation.ts.
 *
 * Used now by: person card (PersonGroupInput), accused card (AccusedGroupInput), office app (officeCore.cleanMobile).
 * Other forms move here one by one when their screen is worked on — same result as before unless the owner asks.
 */

const DEV_DIGITS = '०१२३४५६७८९';

/** Hindi-keyboard digits (०–९) → 0–9; everything else unchanged. */
export function toAsciiDigits(s: string): string {
  return s.replace(/[०-९]/g, (d) => String(DEV_DIGITS.indexOf(d)));
}

// ── mobile ────────────────────────────────────────────────────────────────────────────────────

/** A valid Indian mobile: 10 digits, starting 6–9. */
export const MOBILE_RE = /^[6-9]\d{9}$/;

/**
 * What a mobile box keeps while the officer types or pastes: digits only (Hindi digits turned into 0–9); a pasted
 * "+91 98765 43210" (12 digits starting 91) or "098765 43210" (11 digits starting 0) loses the prefix; at most 10 digits.
 * (Before: only `replace(/\D/g, '').slice(0, 10)` — a pasted +91 number became the WRONG number 9198765432.)
 */
export function cleanMobileInput(raw: string | null | undefined): string {
  let d = toAsciiDigits(String(raw ?? '')).replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  else if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return d.slice(0, 10);
}

/** 10-digit mobile from any typed form, '' when it is not a valid one (office app's old cleanMobile). */
export function normalizeMobile(raw: string | null | undefined): string {
  let d = toAsciiDigits(String(raw ?? '')).replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return MOBILE_RE.test(d) ? d : '';
}

export type MobileProblem = 'short' | 'start' | null;

/** null = fine (or empty — an empty optional box is not an error); 'short' = fewer than 10 digits; 'start' = not 6–9 first. */
export function mobileProblem(v: string | null | undefined): MobileProblem {
  const s = String(v ?? '').trim();
  if (!s || MOBILE_RE.test(s)) return null;
  const d = s.replace(/\D/g, '');
  if (d.length < 10) return 'short';
  return 'start';
}

// ── other common rules ────────────────────────────────────────────────────────────────────────

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Empty / spaces only. */
export function isBlank(v: string | null | undefined): boolean {
  return !String(v ?? '').trim();
}

/** Age 1–120 (whole number); an empty box is fine. Same rule the person / accused cards always had. */
export function isValidAge(v: string | null | undefined): boolean {
  const s = String(v ?? '').trim();
  if (!s) return true;
  const n = parseInt(s, 10);
  return !isNaN(n) && n >= 1 && n <= 120;
}

/** E-mail shape check; an empty box is fine. */
export function isValidEmail(v: string | null | undefined): boolean {
  const s = String(v ?? '').trim();
  return !s || EMAIL_RE.test(s);
}

/** "YYYY-MM-DD" that is a real calendar day (no 31 Feb). */
export function isValidIsoDate(v: string | null | undefined): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v ?? '').trim());
  if (!m) return false;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.getFullYear() === Number(m[1]) && d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[3]);
}

/** A valid "YYYY-MM-DD" not after `today` (default: this phone's today). */
export function isNotFutureDate(v: string | null | undefined, today: Date = new Date()): boolean {
  if (!isValidIsoDate(v)) return false;
  const p = (n: number) => String(n).padStart(2, '0');
  const t = `${today.getFullYear()}-${p(today.getMonth() + 1)}-${p(today.getDate())}`;
  return String(v).trim() <= t;
}
