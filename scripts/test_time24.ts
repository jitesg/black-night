// node --experimental-strip-types --test scripts/test_time24.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseTime24, pickerTime, printTime, showTime, timeWordHi } from '../src/lib/time24.ts';

test('parse / print / show', () => {
  assert.deepEqual(parseTime24('13.30'), { h: 13, m: 30 });
  assert.deepEqual(parseTime24('9:05'), { h: 9, m: 5 });
  assert.equal(parseTime24('25.70'), null);
  assert.equal(parseTime24('1.3'), null);
  assert.equal(parseTime24('दोपहर'), null);
  assert.equal(printTime({ h: 0, m: 10 }), '00.10');
  assert.equal(showTime('21.30'), '21:30');
  assert.equal(showTime('शाम'), 'शाम');
  assert.equal(pickerTime('7.05'), '07:05');
  assert.equal(pickerTime(''), '');
  assert.equal(timeWordHi({ h: 13, m: 30 }), 'दोपहर 1:30');
  assert.equal(timeWordHi({ h: 23, m: 5 }), 'रात 11:05');
  assert.equal(timeWordHi({ h: 0, m: 0 }), 'रात 12:00');
});

test('every गिरफ्तारी का समय box is a 24-hour time box (owner: all formats + the अभियुक्त दाखिला card slot; 170 क्षेत्र भ्रमण + थाने पर मुकदमा / प्रार्थना पत्र lost their box — time goes in खाना 3)', () => {
  const d = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  const ids: string[] = [];
  for (const f of d.formats) for (const k of f.keys) if (k.key_name === 'ArrestTime') { assert.equal(k.field_type, 'time', f.id); ids.push(f.id); }
  assert.equal(ids.length, 5);
  const ad = d.formats.find((f: { id: string }) => f.id === 'sys-gd-fmt-abhiyukt-dakhila');
  const slot = JSON.parse(ad.keys.find((k: { key_name: string }) => k.key_name === 'ArrestDetail').dropdown_options).slots.time;
  assert.equal(slot.type, 'time');
});
