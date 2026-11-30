import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dateParts, toIsoDate, dateFormatOf, formatDateValue } from '../src/lib/formatDerived.ts';

test('parses picker and typed dates', () => {
  assert.deepEqual(dateParts('2026-11-05'), ['2026', '11', '05']);
  assert.deepEqual(dateParts('5.7.2025'), ['2025', '07', '05']);
  assert.deepEqual(dateParts('05/07/2025'), ['2025', '07', '05']);
  assert.equal(dateParts('कल'), null);
  assert.equal(dateParts(''), null);
});
test('iso for the picker', () => {
  assert.equal(toIsoDate('01.07.2025'), '2025-07-01');
  assert.equal(toIsoDate('xyz'), '');
});
test('dd/mm/yyyy output', () => {
  assert.equal(formatDateValue('2026-11-05', 'dd/mm/yyyy'), '05/11/2026');
  assert.equal(formatDateValue('01.07.2025', 'dd/mm/yyyy'), '01/07/2025');
  assert.equal(formatDateValue('', 'dd/mm/yyyy'), '');
  assert.equal(formatDateValue('हाथ से', 'dd/mm/yyyy'), 'हाथ से');
});
test('option read', () => {
  assert.equal(dateFormatOf('{"dateFormat":"dd/mm/yyyy","hint":"x"}'), 'dd/mm/yyyy');
  assert.equal(dateFormatOf('{"hint":"x"}'), 'dd/mm/yyyy');
  assert.equal(dateFormatOf('a,b'), 'dd/mm/yyyy');
  assert.equal(dateFormatOf(null), 'dd/mm/yyyy');
  assert.equal(dateFormatOf('{"dateFormat":"dd.mm.yyyy"}'), 'dd.mm.yyyy');
});

// 51 typed date boxes → calendar (owner): field_type date + dd.mm.yyyy, the report prints the picker date with dots.
import { register } from 'node:module';
import { readFileSync } from 'node:fs';
register('data:text/javascript,' + encodeURIComponent(
  "export async function resolve(s, c, next) { if (s === 'expo-sqlite/localStorage/install') return { url: 'data:text/javascript,', shortCircuit: true }; try { return await next(s, c); } catch (e) { if (s.startsWith('.') && !/\\.[a-z]+$/.test(s)) return next(s + '.ts', c); throw e; } }",
));
(globalThis as Record<string, unknown>).__DEV__ = false;
const { generateReport } = await import('../src/lib/templateEngine.ts');
const seed = JSON.parse(readFileSync('assets/seed/formats_seed.json', 'utf8'));
type K = { key_name: string; field_type: string; dropdown_options: string | null };
const fmt = (id: string) => seed.formats.find((x: { id: string }) => x.id === id);

test('the 51 calendar date keys', () => {
  const want: Record<string, number> = {
    'sys-fmt-cd-medical-avlokan': 21, 'sys-fmt-bail-notice-aakhya': 11, 'sys-fmt-cd-vahan-prapatra-avlokan': 9,
    'sys-fmt-cd-panchayatnama-pm-avlokan': 3, 'sys-fmt-fard-60-1-daru': 1, 'sys-fmt-fard-peedita-baramadgi': 1,
    'sys-fmt-fard-maal-masruka-shastra': 1, 'sys-fmt-fard-ndps': 2, 'sys-fmt-bayan-183-patra': 1, 'sys-fmt-avkash-patra': 1,
  };
  let total = 0;
  for (const [id, n] of Object.entries(want)) {
    const dot = (fmt(id).keys as K[]).filter((k) => k.field_type === 'date' && dateFormatOf(k.dropdown_options) === 'dd.mm.yyyy');
    assert.equal(dot.length, n, id);
    for (const k of dot) assert.doesNotMatch(k.dropdown_options ?? '', /placeholder/, k.key_name);
    total += dot.length;
  }
  assert.equal(total, 51);
});

test('picked date prints with dots (फर्द मौजूदगी)', () => {
  const f = fmt('sys-fmt-fard-peedita-baramadgi');
  const r = generateReport(f.vivran, { RecoveryDate: '2025-05-04' }, f.keys) as string;
  assert.match(r, /04\.05\.2025/);
  assert.doesNotMatch(r, /2025-05-04/);
});
