import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
// src files import siblings without ".ts" (bundler style) — let node find them
register('data:text/javascript,' + encodeURIComponent(
  "export async function resolve(s, c, next) { try { return await next(s, c); } catch (e) { if (s.startsWith('.') && !/\\.[a-z]+$/.test(s)) return next(s + '.ts', c); throw e; } }",
));
const { firFillValue, hiDate } = await import('../src/lib/firFill.ts');

const fir = { fir_number: '703/2024', complainant_name: 'आरती', complainant_father: 'राजबहादुर', complainant_relation: 'पुत्री',
  complainant_gender: 'महिला', complainant_age: '13', complainant_address: 'ग्राम मैहरोरा थाना बछरावां', complainant_mobile: '+919876543210',
  date_of_information: '2025-07-01' };
test('वादी values', () => {
  assert.equal(firFillValue('complainant_vadi', fir), 'वादिनी');
  assert.equal(firFillValue('complainant_peedit', fir), 'पीड़िता');
  assert.equal(firFillValue('complainant_majroob_vadi', fir), 'मजरूबा/वादिनी');
  assert.equal(firFillValue('complainant_full', fir), 'आरती पुत्री राजबहादुर निवासी ग्राम मैहरोरा थाना बछरावां उम्र 13 वर्ष');
  assert.equal(firFillValue('complainant_age_years', fir), '13 वर्ष');
  assert.equal(firFillValue('complainant_mobile', fir), '9876543210');
  assert.equal(firFillValue('fir_date', fir), '01.07.2025');
  assert.equal(firFillValue('nope', fir), null);
  assert.equal(firFillValue('complainant_vadi', { complainant_name: 'राम' }), 'वादी');
  assert.equal(firFillValue('complainant_vadi', null), '');
});
test('accused rows', () => {
  const rows = JSON.parse(firFillValue('accused_rows', fir, [
    { is_known: 1, name: 'बबलू', address: 'रिशालखेड़ा', age: '25' }, { is_known: 0, name: '' }, { is_known: 1, name: 'x', deleted_at: 5 }]) ?? '[]');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].name, 'बबलू');
  assert.equal(firFillValue('accused_rows', fir, []), '');
  assert.equal(hiDate('03.02.2026'), '03.02.2026');
});
test('first accused + fallback', async () => {
  const { literalDefault, isMarkerDefault } = await import('../src/lib/firFill.ts');
  assert.equal(firFillValue('accused1_name', fir, [{ is_known: 0, name: '' }, { is_known: 1, name: 'बबलू', mobile: '9198765432100' }]), 'बबलू');
  assert.equal(literalDefault('@FIR.complainant_relation|पुत्री'), 'पुत्री');
  assert.equal(literalDefault('@FIR.fir_number'), '');
  assert.equal(literalDefault('पुत्र'), 'पुत्र');
  assert.equal(isMarkerDefault('__FROM_RELATED_FIR__'), true);
});
test('accused like वादी', () => {
  const acc = [{ is_known: 1, name: 'सुनीता', relation: 'पत्नी', father: 'रमेश', address: 'ग्राम बन्नावां', age: '35' },
    { is_known: 1, name: 'बबलू', father: 'रामलाल', address: 'रिशालखेड़ा' }, { is_known: 1, name: 'नीरज' }];
  assert.equal(firFillValue('accused1_full', fir, acc), 'सुनीता पत्नी रमेश निवासी ग्राम बन्नावां उम्र करीब 35 वर्ष');
  assert.equal(firFillValue('accused1_abhiyukt', fir, acc), 'अभियुक्ता');
  assert.equal(firFillValue('accused_abhiyukt', fir, acc), 'अभियुक्तगण');
  assert.equal(firFillValue('accused_names', fir, acc), 'सुनीता, बबलू व नीरज');
  assert.equal(firFillValue('accused_co_count', fir, acc), '02');
  const rows = JSON.parse(firFillValue('accused_rows', fir, acc) ?? '[]');
  assert.deepEqual([rows[0].mahila, rows[1].rel, rows[1].father, rows[2].father], ['हाँ', 'पुत्र', 'रामलाल', '']);
  const cards = JSON.parse(firFillValue('accused_group', fir, acc) ?? '[]');
  assert.deepEqual([cards[0].gender, cards[0].relationType, cards[0].status, cards[1].gender], ['महिला', 'पत्नी', 'नामजद', 'पुरुष']);
  assert.equal(firFillValue('complainant_with_role', fir), 'वादिनी आरती पुत्री राजबहादुर');
  assert.equal(firFillValue('fir_datetime', { ...fir, time_of_information: '10:15' }), '01.07.2025 समय 10:15 बजे');
});
test('occurrence date + time', () => {
  assert.equal(firFillValue('occurrence_datetime', { date_of_occurrence: '2025-06-30', time_of_occurrence: '20:00' }), '30.06.2025 समय करीब 20:00 बजे');
});

test('roaam_no / roaam_time from the FIR (owner)', () => {
  assert.equal(firFillValue('roaam_no', { roaam_no: ' 22 ' } as never), '22');
  assert.equal(firFillValue('roaam_time', { roaam_time: '20:00' } as never), '20:00');
  assert.equal(firFillValue('roaam_no', null), '');
});

test('section: a leading "धारा" typed in the FIR box is dropped (formats already write "धारा", owner)', () => {
  assert.equal(firFillValue('section', { section: 'धारा 115(2), 352 बीएनएस' } as never), '115(2), 352 बीएनएस');
  assert.equal(firFillValue('section', { section: 'धाराएं: 103(1) BNS' } as never), '103(1) BNS');
  assert.equal(firFillValue('section', { section: 'u/s 303(2) BNS' } as never), '303(2) BNS');
  assert.equal(firFillValue('section', { section: '115(2), धारा 352 बीएनएस' } as never), '115(2), धारा 352 बीएनएस');
});
