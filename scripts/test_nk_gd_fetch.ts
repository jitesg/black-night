/** वापसी GD ← निरोधात्मक चालानी. Run: node --experimental-strip-types --test scripts/test_nk_gd_fetch.ts */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync } from 'node:fs';
register('data:text/javascript,' + encodeURIComponent(
  "export async function resolve(s, c, next) { if (s.startsWith('@/')) return next('' + new URL('../src/' + s.slice(2) + '.ts', " + JSON.stringify(import.meta.url) + ").href, c); if (s === 'expo-sqlite/localStorage/install') return { url: 'data:text/javascript,', shortCircuit: true }; try { return await next(s, c); } catch (e) { if (s.startsWith('.') && !/\\.[a-z]+$/.test(s)) return next(s + '.ts', c); throw e; } }",
));
(globalThis as Record<string, unknown>).__DEV__ = false;
const N = await import('../src/lib/nkGdFetch.ts');
const { generateReport } = await import('../src/lib/templateEngine.ts');
const { validateRequiredFields } = await import('../src/lib/templateValidation.ts');
const await_vis = await import('../src/lib/formatShowIf.ts');
const seed = JSON.parse(readFileSync('assets/seed/formats_seed.json', 'utf8')).formats;
const fmt = (id: string) => seed.find((x: { id: string }) => x.id === id);
const P = (name: string, father: string) => ({ name, fatherOrHusbandName: father, relationType: 'पुत्र', gender: 'पुरुष', fullAddress: 'ग्राम अघौरा' });

test('every 126/135 format: GD sentence found in the generated report, closing line cut off', () => {
  for (const id of ['beat', 'yaksh', 'thanabhraman', 'mukadma', 'ncr', 'prarthna']) {
    const f = fmt(`sys-fmt-bnss126-${id}`);
    const out = String(generateReport(f.vivran, { village: 'अघौरा', FirstParty: 'प्रथम पक्ष', secondparty: 'द्वितीय पक्ष', firstpartyDetails: JSON.stringify([P('राम', 'श्याम')]),
      secondpartyDetail: JSON.stringify([P('सोहन', 'गोपाल')]), Matter: 'मेड़ के विवाद को लेकर तनाव है', FIRNO: '12/26', SECTION: '115(2) BNS', NCR: '5/26', Applicant: 'क' }, f.keys));
    const b = N.gdBodyFromText(out);
    assert.match(b, /ग्राम अघौरा आया जहाँ पर जांच मे ज्ञात हुआ/, id);
    assert.match(b, /माननीय न्यायालय किया जाता है ।$/, id);
    assert.doesNotMatch(b, /दाखिल दफ्तर|\[\[|\{\{/, id);
  }
  assert.equal(N.gdBodyFromText('कोई और रिपोर्ट'), '');
});

test('one paragraph, तत्पश्चात joins; value JSON', () => {
  assert.equal(N.mergeNkBodies(['A ।', '', 'B ।']), 'A । तत्पश्चात B ।');
  assert.deepEqual(N.parseNkPick(JSON.stringify({ ids: ['1'], villages: ['अघौरा'], text: 'x' })), { ids: ['1'], villages: ['अघौरा'], text: 'x' });
  assert.equal(N.nkPickText(''), '');
  assert.equal(N.isEvenCount('2'), true);
  assert.equal(N.isEvenCount('3'), false);
  assert.equal(N.isEvenCount('0'), false);
  assert.equal(N.pad2('4'), '04');
  assert.equal(N.pad2('12'), '12');
});

test('वापसी GD: h1 with / without निरोधात्मक, even count, one विवरण box', () => {
  const f = fmt('sys-gd-fmt-wapsi');
  const base = { pad: 'उपनिरीक्षक', OfficerName: 'क', doWapsi: 'हाँ', h1: 'हाँ', h1Kita: '4' };
  const plain = String(generateReport(f.vivran, base, f.keys));
  assert.match(plain, /^वापसी उ0नि0 व दाखिला 04 किता चालानी/);
  assert.match(plain, /– शान्ति व्यवस्था बनाये रखने हेतु 04 किता चालानी रिपोर्ट अन्तर्गत धारा 126\/135 BNSS तैयार कर दाखिल दफ्तर की गयी।$/);
  const typed = String(generateReport(f.vivran, { ...base, h1Detail: 'ग्राम रामपुर में 02 किता चालानी दाखिल दफ्तर की गयी।' }, f.keys));
  assert.match(typed, /– ग्राम रामपुर में 02 किता चालानी दाखिल दफ्तर की गयी।$/);
  assert.doesNotMatch(typed, /शान्ति व्यवस्था बनाये रखने हेतु/);
  // picked from निरोधात्मक → the paragraph sits in the विवरण box and prints as is (owner)
  const para = N.nkParagraph(['जांच A ।', 'जांच B ।'], '4');
  // every " ।" is a no-break space + "।" (a line never starts with "।" on the phone)
  assert.equal(para, 'जांच A । तत्पश्चात जांच B । 04 किता चालानी रिपोर्ट दाखिल दफ्तर है । एचएम/सीएम को हिदायत किया गया कि चालानी रिपोर्ट समय से माननीय न्यायालय रवाना करे ।'.replace(/ ।/g, '\u00A0।'));
  assert.ok(!/ ।/.test(para));
  const nk = JSON.stringify({ ids: ['a', 'b'], villages: ['अघौरा', 'रामपुर'], text: para, before: '' });
  const fetched = String(generateReport(f.vivran, { ...base, h1Nk: nk, h1Detail: para }, f.keys));
  assert.ok(fetched.endsWith(`– ${para.replace(/\u00A0/g, ' ')}`)) // print tidies the no-break space back to a space;
  assert.doesNotMatch(fetched, /\{|"ids"/);
  // even only
  const keys = f.keys;
  assert.ok(validateRequiredFields(keys, { ...base, h1Kita: '3' }).fieldErrors.h1Kita);
  assert.equal(validateRequiredFields(keys, { ...base, h1Kita: '2' }).fieldErrors.h1Kita, undefined);
  // the विवरण box is always there (h1Extra gone)
  const { isKeyVisible } = await_vis;
  const k = (n: string) => keys.find((x: { key_name: string }) => x.key_name === n);
  assert.equal(isKeyVisible(k('h1Detail'), { ...base, h1Nk: nk }), true);
  assert.equal(k('h1Extra'), undefined);
  assert.deepEqual(N.nkPickOptions(k('h1Nk').dropdown_options), { target: 'h1Detail', countKey: 'h1Kita' });
});

test('दाखिला वाहन गिनती (owner): number box, 0 is rejected, 2 ok', () => {
  const f = fmt('sys-gd-fmt-wapsi');
  const base = { pad: 'उपनिरीक्षक', OfficerName: 'क', h3: 'हाँ', h3Why: 'मुकदमा' };
  assert.match(validateRequiredFields(f.keys, { ...base, h3Count: '0' }).fieldErrors.h3Count ?? '', /1 या उससे ज़्यादा/);
  assert.equal(validateRequiredFields(f.keys, { ...base, h3Count: '2' }).fieldErrors.h3Count, undefined);
});
