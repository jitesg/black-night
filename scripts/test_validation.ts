/** Shared field checks (owner, audit step 3). Run: node --experimental-strip-types --test scripts/test_validation.ts */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanMobileInput, isBlank, isNotFutureDate, isValidAge, isValidEmail, isValidIsoDate, mobileProblem, normalizeMobile, toAsciiDigits,
} from '../src/lib/validation.ts';

// the rules exactly as they were written in the cards / office app before this step
const OLD_MOBILE_RE = /^[6-9]\d{9}$/;
const oldBox = (v: string) => v.replace(/\D/g, '').slice(0, 10);
const oldAgeOk = (age: string) => { if (!age.trim()) return true; const n = parseInt(age, 10); return !(isNaN(n) || n < 1 || n > 120); };
const oldEmailOk = (e: string) => !e.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim());
const oldClean = (input: string) => {
  let d = String(input ?? '').replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? d : '';
};

test('mobile box: pasted +91 / 0 prefix and Hindi digits give the right number', () => {
  assert.equal(cleanMobileInput('+91 98765 43210'), '9876543210'); // old box made the WRONG 9198765432
  assert.equal(oldBox('+91 98765 43210'), '9198765432');
  assert.equal(cleanMobileInput('098765 43210'), '9876543210');
  assert.equal(cleanMobileInput('९८७६५४३२१०'), '9876543210'); // old box: ''
  assert.equal(cleanMobileInput('+९१ ९८७६५ ४३२१०'), '9876543210');
  assert.equal(toAsciiDigits('मु0अ0सं0 १२३'), 'मु0अ0सं0 123');
});

test('mobile box: typing digit by digit behaves as before', () => {
  for (const typed of ['9', '98', '987654', '9876543210', '98765432109', '1234567890123', 'abc 98-76']) {
    assert.equal(cleanMobileInput(typed), oldBox(typed), typed);
  }
  assert.equal(cleanMobileInput(''), '');
  assert.equal(cleanMobileInput(undefined), '');
});

test('which numbers are OK did not change; the message now says what is wrong', () => {
  const samples = ['', '9876543210', '6000000000', '5876543210', '98765', '0987654321', '1234567890', '987654321'];
  for (const s of samples) assert.equal(mobileProblem(s) === null, !s || OLD_MOBILE_RE.test(s), s);
  assert.equal(mobileProblem('98765'), 'short');
  assert.equal(mobileProblem('5876543210'), 'start');
  assert.equal(mobileProblem('0987654321'), 'start');
  assert.equal(mobileProblem('   '), null); // empty optional box is not an error
});

test('office app cleanMobile = old result for every old input, plus Hindi digits', () => {
  for (const s of ['+91 98765 43210', '09876543210', '9876543210', '98765', '919876543210', '5876543210', '', 'abc']) {
    assert.equal(normalizeMobile(s), oldClean(s), s);
  }
  assert.equal(normalizeMobile('९८७६५४३२१०'), '9876543210');
});

test('age and e-mail rules are exactly the old ones', () => {
  for (const a of ['', ' ', '0', '1', '35', '120', '121', '-3', 'abc', '35 वर्ष', '12.5']) assert.equal(isValidAge(a), oldAgeOk(a), a);
  for (const e of ['', 'a@b.co', 'x@y', 'name @x.com', 'ram.singh@up.gov.in']) assert.equal(isValidEmail(e), oldEmailOk(e), e);
  assert.ok(isBlank('  ') && isBlank(null) && !isBlank('क'));
});

test('dates', () => {
  assert.ok(isValidIsoDate('2026-11-30'));
  assert.ok(!isValidIsoDate('2026-02-31'));
  assert.ok(!isValidIsoDate('30/11/2026'));
  const today = new Date(2026, 10, 30);
  assert.ok(isNotFutureDate('2026-11-30', today));
  assert.ok(!isNotFutureDate('2026-12-01', today));
});
