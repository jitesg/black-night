/** How dates are shown (owner, audit step 5, option B). Run: node --experimental-strip-types --test scripts/test_date_display.ts */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dateToDmy, isoToDmy, tsToDmy, tsToDmyTime } from '../src/lib/dateDisplay.ts';

// the 7 old "→ dd/mm/yyyy" helpers, copied as they were, must give the same answers
const oldCardMenuDmy = (v: string | null | undefined) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v ?? ''); return m ? `${m[3]}/${m[2]}/${m[1]}` : (v ?? ''); };
const oldTaskShowDate = (iso: string | null | undefined) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? ''); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };
const oldHiDate = (v: string) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v); return m ? `${m[3]}.${m[2]}.${m[1]}` : v; };
const oldCdGap = (d: Date) => `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;

test('stored date → 30/11/2026, same as the old helpers', () => {
  for (const v of ['2026-11-30', '2026-01-05T10:00:00', '', 'कल', '30/11/2026', null, undefined]) {
    assert.equal(isoToDmy(v), oldCardMenuDmy(v), String(v));
    assert.equal(isoToDmy(v, '/', 'empty'), oldTaskShowDate(v), String(v));
  }
  for (const v of ['2026-11-30', '', 'दिनांक नहीं']) assert.equal(isoToDmy(v, '.'), oldHiDate(v), v);
  const d = new Date(2026, 0, 5);
  assert.equal(dateToDmy(d, '.'), oldCdGap(d));
  assert.equal(dateToDmy(d), '05/01/2026');
});

test('database seconds → 30/11/2026 and 30/11/2026, 16:05 (24-hour)', () => {
  const ts = new Date(2026, 10, 30, 16, 5).getTime() / 1000;
  assert.equal(tsToDmy(ts), '30/11/2026');
  assert.equal(tsToDmyTime(ts), '30/11/2026, 16:05');
  assert.equal(tsToDmy(0), '');
  assert.equal(tsToDmyTime(undefined), '');
  // never an English month any more
  assert.doesNotMatch(tsToDmyTime(ts), /[A-Za-z]/);
});
