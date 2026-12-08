/**
 * One person in a group → no "आदि" after the name, and "निवासी" (not "नि0" / "नि0गण").
 * Two or more people → unchanged ("आदि", numbering 1. 2., "नि0गण").
 * Run: node --experimental-strip-types --test scripts/test_template_adi.ts
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync } from 'node:fs';

register('data:text/javascript,' + encodeURIComponent(
  "export async function resolve(s, c, next) { if (s === 'expo-sqlite/localStorage/install') return { url: 'data:text/javascript,', shortCircuit: true }; try { return await next(s, c); } catch (e) { if (s.startsWith('.') && !/\\.[a-z]+$/.test(s)) return next(s + '.ts', c); throw e; } }",
));
(globalThis as Record<string, unknown>).__DEV__ = false;
const { generateReport } = await import('../src/lib/templateEngine.ts');

const P = (name: string, father: string, age: string) =>
  ({ name, relationType: 'पुत्र', fatherOrHusbandName: father, age, fullAddress: 'ग्राम बबुरिहा खेड़ा थाना बछरावां', gender: 'पुरुष' });
const keys = [
  { key_name: 'first', label: 'प्रथम पक्ष', field_type: 'person_group' },
  { key_name: 'second', label: 'द्वितीय पक्ष', field_type: 'person_group' },
] as never;
const T = 'बनाम {{first.1.name}} आदि | {{second.1.name}} आदि | {{first}} | {{second}} | आदि शब्द';

test('one person: "आदि" dropped after the name; "निवासी"', () => {
  const out = generateReport(T, { first: JSON.stringify([P('कैलाश', 'लल्लू', '35')]), second: JSON.stringify([P('संगीता', 'रामदेव', '45'), P('रामू', 'रामदेव', '25')]) }, keys);
  assert.match(out, /^बनाम कैलाश \| संगीता आदि \|/);
  assert.match(out, /कैलाश पुत्र लल्लू उम्र करीब 35 वर्ष निवासी ग्राम बबुरिहा खेड़ा/);
  assert.doesNotMatch(out.split('|')[2], /नि0/);
  // several people: numbering and नि0गण unchanged
  assert.match(out, /1\.संगीता पुत्र रामदेव उम्र करीब 45 वर्ष 2\.रामू पुत्र रामदेव उम्र करीब 25 वर्ष नि0गण ग्राम/);
  assert.match(out, /\| आदि शब्द$/);   // other "आदि" untouched
});

test('two people on both sides: everything as before', () => {
  const two = JSON.stringify([P('अ', 'ब', '30'), P('स', 'द', '40')]);
  const out = generateReport(T, { first: two, second: two }, keys);
  assert.match(out, /^बनाम अ आदि \| अ आदि \|/);
});

test('126/135 formats: one person per side → no "नाम आदि", no "नि0गण", rest unchanged', () => {
  const d = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  for (const f of d.formats.filter((x: { id: string }) => x.id.startsWith('sys-fmt-bnss126'))) {
    const groupKeys = f.keys.filter((k: { field_type: string }) => k.field_type === 'person_group').map((k: { key_name: string }) => k.key_name);
    const one: Record<string, string> = {}; const two: Record<string, string> = {};
    groupKeys.forEach((k: string, i: number) => {
      one[k] = JSON.stringify([P(i ? 'कैलाश' : 'संगीता', 'लल्लू', '35')]);
      two[k] = JSON.stringify([P(i ? 'कैलाश' : 'संगीता', 'लल्लू', '35'), P('रामू', 'रामदेव', '25')]);
    });
    const a = generateReport(f.vivran, one, f.keys);
    const b = generateReport(f.vivran, two, f.keys);
    assert.doesNotMatch(a, /(संगीता|कैलाश) आदि/, f.id);
    assert.doesNotMatch(a, /नि0गण/, f.id);
    assert.match(b, /(संगीता|कैलाश) आदि/, f.id);
    // apart from the group text, the "आदि" count differs only by the removed ones
    const removed = (f.vivran.match(/\.1\.name\}\}\s*आदि/g) ?? []).length;
    assert.equal((b.match(/आदि/g) ?? []).length - (a.match(/आदि/g) ?? []).length, removed, f.id);
  }
});

test('{{Key#list}}: one person per line; shared address → नि0गण after the last; else निवासी each; one → "1." too', () => {
  const two = JSON.stringify([P('संगीता', 'रामदेव', '45'), P('रामू', 'रामदेव', '25')]);
  assert.equal(generateReport('{{first#list}}', { first: two }, keys),
    '1.संगीता पुत्र रामदेव उम्र करीब 45 वर्ष\n2.रामू पुत्र रामदेव उम्र करीब 25 वर्ष नि0गण ग्राम बबुरिहा खेड़ा थाना बछरावां');
  const diff = JSON.stringify([P('संगीता', 'रामदेव', '45'), { ...P('रामू', 'रामदेव', '25'), fullAddress: 'ग्राम पूरे बाबू' }]);
  assert.equal(generateReport('{{first#list}}', { first: diff }, keys),
    '1.संगीता पुत्र रामदेव उम्र करीब 45 वर्ष निवासी ग्राम बबुरिहा खेड़ा थाना बछरावां\n2.रामू पुत्र रामदेव उम्र करीब 25 वर्ष निवासी ग्राम पूरे बाबू');
  assert.equal(generateReport('{{first#list}}', { first: JSON.stringify([P('कैलाश', 'लल्लू', '35')]) }, keys),
    '1.कैलाश पुत्र लल्लू उम्र करीब 35 वर्ष निवासी ग्राम बबुरिहा खेड़ा थाना बछरावां');
  // #num: usual prose, one person numbered too
  assert.equal(generateReport('{{first#num}}', { first: JSON.stringify([P('कैलाश', 'लल्लू', '35')]) }, keys),
    '1.कैलाश पुत्र लल्लू उम्र करीब 35 वर्ष निवासी ग्राम बबुरिहा खेड़ा थाना बछरावां');
  assert.equal(generateReport('{{first#num}}', { first: two }, keys), generateReport('{{first}}', { first: two }, keys));
});

test('{{Key#block}} / #inline / #short / #count / #n', () => {
  const three = JSON.stringify([P('सन्तोष', 'गुरूदीन', '23'), P('शुभम', 'रामलखन', '19'), P('सर्वेश', 'रामनरेश', '24')]);
  const one = JSON.stringify([P('कैलाश', 'लल्लू', '35')]);
  const T2 = '{{first#block}}|{{first#inline}}|{{first#short}}|{{first#n|एक व्यक्ति|{{first#count}} लोगो}}|{{first#n|सकता था|सकते थे}}';
  const [b, i, s, c, v] = generateReport(T2, { first: three }, keys).split('|');
  assert.equal(b, '1.सन्तोष पुत्र गुरूदीन उम्र करीब 23 वर्ष\n2.शुभम पुत्र रामलखन उम्र करीब 19 वर्ष\n3.सर्वेश पुत्र रामनरेश उम्र करीब 24 वर्ष\nनिवासीगण ग्राम बबुरिहा खेड़ा थाना बछरावां');
  assert.equal(i, b.replace(/\n/g, ' '));
  assert.equal(s, '1.सन्तोष पुत्र गुरूदीन 2.शुभम पुत्र रामलखन 3.सर्वेश पुत्र रामनरेश');
  assert.equal(c, 'तीन लोगो');
  assert.equal(v, 'सकते थे');
  const [b1, , s1, c1, v1] = generateReport(T2, { first: one }, keys).split('|');
  assert.equal(b1, '1.कैलाश पुत्र लल्लू उम्र करीब 35 वर्ष निवासी ग्राम बबुरिहा खेड़ा थाना बछरावां');
  assert.equal(s1, '1.कैलाश पुत्र लल्लू');
  assert.equal(c1, 'एक व्यक्ति');
  assert.equal(v1, 'सकता था');
});

test('{{if:Key|…}} / {{ifnot:Key|…}} (checkbox), inner tokens still work', () => {
  const T3 = '{{ifnot:Remand|अतः {{first#short}} को पाबन्द करें।}}{{if:Remand|**अतः {{first#short}} का 14 दिवस का रिमांड …**}}';
  const one = JSON.stringify([P('कैलाश', 'लल्लू', '35')]);
  assert.equal(generateReport(T3, { first: one, Remand: 'हाँ' }, keys), '**अतः 1.कैलाश पुत्र लल्लू का 14 दिवस का रिमांड …**');
  assert.equal(generateReport(T3, { first: one, Remand: '' }, keys), 'अतः 1.कैलाश पुत्र लल्लू को पाबन्द करें।');
  assert.equal(generateReport(T3, { first: one }, keys), 'अतः 1.कैलाश पुत्र लल्लू को पाबन्द करें।');
});

test('170 चालानी formats (7): fill + render, no token left; ubhay = 4 letters; रिमांड tick → bold line', async () => {
  const P2 = (await import('../src/lib/printLayout.ts'));
  const d = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  const fmts = d.formats.filter((f: { id: string }) => f.id.startsWith('sys-fmt-bnss170'));
  assert.equal(fmts.length, 7);
  const two = JSON.stringify([P('संगीता', 'रामदेव', '45'), P('रामू', 'रामदेव', '25')]);
  for (const f of fmts) {
    const v: Record<string, string> = {};
    // Remand = box (owner): pre-filled text; old saved "हाँ" (the tick) still prints the old sentence; empty = no remand
    for (const k of f.keys) v[k.key_name] = k.field_type === 'person_group' ? two : (k.field_type === 'checkbox' ? 'हाँ' : k.key_name === 'Remand' ? k.default_value : 'क');
    const marked = generateReport(f.vivran, v, f.keys, { keepMarkers: true });
    assert.doesNotMatch(marked, /\{\{|\}\}/, f.id);
    const html = P2.renderTextForPrint(marked);
    assert.equal((html.match(/class="doc-letter"/g) ?? []).length, (/ubhay|kshetra$/.test(f.id) ? 4 : 2) + (/kshetra|mukadma|prarthna/.test(f.id) ? 1 : 0), f.id); // क्षेत्र भ्रमण: + "वापसी का GD प्रारूप", थाने पर (मुकदमा / प्रा0 पत्र): + "तस्करा का GD प्रारूप" sheet
    assert.match(html, /<b>अतः श्रीमान से निवेदन है कि [^<]*14 दिवस का रिमांड/, f.id);
    assert.match(html, /party-head">\( बनाम- /, f.id);
    const own = generateReport(f.vivran, { ...v, Remand: 'का 07 दिवस का रिमांड स्वीकृत करने की कृपा करें।' }, f.keys, { keepMarkers: true });
    assert.match(own, /\*\*अतः श्रीमान से निवेदन है कि .* उपरोक्त का 07 दिवस का रिमांड स्वीकृत करने की कृपा करें।\*\*/, f.id);
    assert.match(generateReport(f.vivran, { ...v, Remand: 'हाँ' }, f.keys), /उपरोक्त का 14 दिवस का रिमांड स्वीकृत करने तथा भारी से भारी/, f.id);
    v.Remand = '';
    const none = generateReport(f.vivran, v, f.keys);
    assert.doesNotMatch(none, /रिमांड|\*\*/, f.id);
    assert.match(none, /अतः माननीय न्यायालय से निवेदन है कि .* उपरोक्त को अधिक से अधिक जमानत राशि/, f.id);
  }
});

test('सामान्य पत्र: empty संलग्नक / दिनांक leave nothing behind; filled ones print', async () => {
  const P2 = (await import('../src/lib/printLayout.ts'));
  const d = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  const f = d.formats.find((x: { id: string }) => x.id === 'sys-fmt-samanya-patra');
  const base = { Addressee: 'श्रीमान पुलिस अधीक्षक महोदय,\nजनपद रायबरेली।', Subject: 'क', Body: 'पैरा 1\n\nपैरा 2', Closing: 'सादर।', pad: 'उपनिरीक्षक', OfficerName: 'जीतेश सिंह', PoliceStation: 'बछरावां', District: 'रायबरेली' };
  const empty = P2.renderTextForPrint(generateReport(f.vivran, { ...base, Attachments: '', Date: '' }, f.keys, { keepMarkers: true }));
  assert.doesNotMatch(empty, /संलग्नक|दिनांक|\{\{/);
  assert.equal((empty.match(/<p>पैरा/g) ?? []).length, 2);
  const full = P2.renderTextForPrint(generateReport(f.vivran, { ...base, Attachments: 'प्रति - 02 वर्क\nविवरण - 01 वर्क', Date: '29.10.2026' }, f.keys, { keepMarkers: true }));
  assert.match(full, /class="att">1\. प्रति - 02 वर्क/);
  assert.match(full, /दिनांक: 29\/10\/2026/);
});

test('चोरी वाहन फ्लैग पत्र: all fields filled, numbers repeat, आर0सी0 attachment', async () => {
  const P2 = (await import('../src/lib/printLayout.ts'));
  const d = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  const f = d.formats.find((x: { id: string }) => x.id === 'sys-fmt-vahan-flag');
  const v: Record<string, string> = {};
  for (const k of f.keys) v[k.key_name] = k.key_name === 'VehicleNo' ? 'UP33 AB 1234' : 'क';
  const html = P2.renderTextForPrint(generateReport(f.vivran, v, f.keys, { keepMarkers: true }));
  assert.doesNotMatch(html, /\{\{|डी0एल0/);
  assert.equal((html.match(/UP33 AB 1234/g) ?? []).length, 3);
  assert.match(html, /class="att">1\. आर0सी0 की छायाप्रति - क वर्क/);
});

test('प्रार्थना पत्र जांच — मुकदमा पंजीकृत करने की संस्तुति: fills, 2 paras, attachments numbered', async () => {
  const P2 = (await import('../src/lib/printLayout.ts'));
  const d = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  const f = d.formats.find((x: { id: string }) => x.id === 'sys-fmt-pp-fir-sanstuti');
  const v: Record<string, string> = {};
  for (const k of f.keys) v[k.key_name] = k.default_value && !/^(__|@)/.test(k.default_value) ? k.default_value : 'क';
  const html = P2.renderTextForPrint(generateReport(f.vivran, v, f.keys, { keepMarkers: true }));
  assert.doesNotMatch(html, /\{\{/);
  assert.match(html, /class="att">3\. जांच में एकत्रित साक्ष्य/);
  assert.match(html, /<p>अतः मामले की गंभीरता/);
});

test('item lists: {{each:}} / {{count:}} / {{any:}} with a tick filter, {#}, {text~col}, nested tokens', () => {
  const rows = JSON.stringify([
    { role: 'दुर्घटनाकारक', vno: 'UP33CH3835', driver: 'अमित', father: 'प्रेम', dl: 'DL1', needDL: 'हाँ', needRC: 'हाँ' },
    { role: 'दुर्घटनाग्रस्त', vno: 'UP33AB1234', driver: 'रामू', father: '', dl: 'DL2', needDL: '', needRC: 'हाँ' },
    { role: '', vno: '', driver: '', needDL: 'हाँ' },
  ]);
  const T4 = '{{count:V?needDL|चालक {{each:V?needDL|{driver}{ पुत्र ~father} ({dl})}}|चालकों}}|{{count:V?needRC|एक|{{each:V?needRC|{#}.{role} {vno}{ पुत्र ~father}|\\n}}}}|{{any:V?needDL|DL पत्र}}{{any:V?none|X}}';
  assert.equal(generateReport(T4, { V: rows }, []), 'चालक अमित पुत्र प्रेम (DL1)|1.दुर्घटनाकारक UP33CH3835 पुत्र प्रेम\n2.दुर्घटनाग्रस्त UP33AB1234|DL पत्र');
  assert.equal(generateReport('{{any:V|क}}{{count:V|1|2}}', { V: '' }, []), '');
});

test('DL / RC पत्र (RTO): 1 vehicle → owner wording; 2 → lists; unticked → that letter skipped', async () => {
  const P2 = (await import('../src/lib/printLayout.ts'));
  const d = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  const f = d.formats.find((x: { id: string }) => x.id === 'sys-fmt-rto-dl-rc');
  const A = { role: 'दुर्घटनाकारक', vtype: 'ट्रैक्टर', vno: 'UP33CH3835', driver: 'अमित', father: 'प्रेम', address: 'लोदीपुर', dl: 'UP33DL1', needDL: 'हाँ', needRC: 'हाँ' };
  const B = { ...A, role: 'दुर्घटनाग्रस्त', vtype: 'मोटरसाइकिल', vno: 'UP33AB1234', driver: 'रामू', dl: 'UP33DL2' };
  const base = { Addressee: 'प्रभारी', FIRNO: '331/25', SECTION: '281 BNS', Copies: '02', pad: 'उपनिरीक्षक', OfficerName: 'क', PoliceStation: 'ख', District: 'ग' };
  const render = (rows: object[]) => P2.renderTextForPrint(generateReport(f.vivran, { ...base, Vehicles: JSON.stringify(rows) }, f.keys, { keepMarkers: true }));
  const one = render([A]);
  assert.equal((one.match(/class="doc-letter"/g) ?? []).length, 2);
  assert.match(one, /वाहन चालक अमित पुत्र प्रेम निवासी लोदीपुर के ड्राइविंग लाइसेंस UP33DL1 की 02 प्रमाणित छायाप्रति उपलब्ध कराने विषयक/);
  assert.doesNotMatch(one, /\{|\}/);
  const two = render([A, B]);
  assert.match(two, /doc-line">2\.दुर्घटनाग्रस्त वाहन मोटरसाइकिल नं0 UP33AB1234 का चालक रामू/);
  assert.match(two, /02-02 प्रमाणित छायाप्रति/);
  const rcOnly = render([{ ...A, needDL: '' }]);
  assert.equal((rcOnly.match(/class="doc-letter"/g) ?? []).length, 1);
  assert.match(rcOnly, /रजिस्ट्रेशन सर्टिफिकेट/);
});

test('{{seq|…}} order words follow the paragraphs left in; nested {{if:}} works', () => {
  const T5 = '{{if:a|[{{seq|पहले|फिर|बाद में}} A]}}{{if:b|[{{seq|पहले|फिर|बाद में}} B]}}{{if:c|[{{seq|पहले|फिर|बाद में}} C{{if:x| X}}]}}';
  assert.equal(generateReport(T5, { a: '', b: 'हाँ', c: 'हाँ', x: 'हाँ' }, []), '[पहले B][फिर C X]');
  assert.equal(generateReport(T5, { a: 'हाँ', b: 'हाँ', c: 'हाँ' }, []), '[पहले A][फिर B][बाद में C]');
});

test('GD वापसी (owner): opening always, "कार्य विवरण इस प्रकार है –" when a work is chosen; 2nd work on "तत्पश्चात बालाबाला …", धारा works "व …"', () => {
  const d = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  const f = d.formats.find((x: { id: string }) => x.id === 'sys-gd-fmt-wapsi');
  const v: Record<string, string> = {};
  for (const k of f.keys) v[k.key_name] = k.default_value && !/^(__|@)/.test(k.default_value) ? k.default_value : '';
  v.OfficerName = 'जीतेश सिंह';
  const me = 'इस समय मैं उ0नि0 जीतेश सिंह रवानाशुदा रो0आम तारीखी इमरोजा से बाद देखभाल क्षेत्र, चेकिंग संदिग्ध व्यक्ति व वाहन, रोकथाम जुर्म जरायम, जाँच पेण्डिंग विवेचना, तलाश वांछित वारण्टी व अन्य दीगर कार्य सरकार के वापस थाना आया।';
  const none = generateReport(f.vivran, v, f.keys);
  assert.equal(none, `वापसी उ0नि0\n\n${me}`);
  // one work → on the same line after "–", no order word
  const one = generateReport(f.vivran, { ...v, doVivechana: 'हाँ', FIRNo: '12/26', Hamrah: 'का0 अजय यादव' }, f.keys);
  assert.match(one, /मय हमराह का0 अजय यादव के रवानाशुदा .* के वापस थाना आया। कार्य विवरण इस प्रकार है – थाना स्थानीय पर पंजीकृत मु0अ0सं0 12\/26 की विवेचना/);
  assert.doesNotMatch(one, /सर्वप्रथम|बालाबाला|\n\nथाना/);
  // several → own paragraphs; order fixed (मुकदमा box, then वापसी box); धारा works "व …" and do not move the words on
  const many = generateReport(f.vivran, { ...v, doBeat: 'हाँ', doVivechana: 'हाँ', FIRNo: '12/26', h1: 'हाँ', h4: 'हाँ', h4FIR: '12/26', h4PlusSec: '118(1) BNS', doCourt: 'हाँ' }, f.keys);
  assert.match(many, /के वापस थाना आया। कार्य विवरण इस प्रकार है –\n\nशान्ति व्यवस्था बनाये रखने हेतु 02 किता/);
  assert.match(many, /\n\nव मु0अ0सं0 12\/26 में विवेचना के दौरान की गयी तमामी विवेचनात्मक कार्यवाही, वादी मुकदमा एवं स्वतंत्र गवाहों के बयान तथा संकलित अन्य साक्ष्यों के अवलोकन से अभियोग में धारा 118\(1\) BNS के अंतर्गत अपराध का घटित होना पाया गया। अतः विवेचना से धारा 118\(1\) BNS की बढ़ोत्तरी की जाती है। तस्करा अंकित किया गया।/);
  assert.match(many, /\n\nतत्पश्चात बालाबाला रवाना होकर थाना स्थानीय पर पंजीकृत मु0अ0सं0 12\/26 की विवेचना/);
  assert.match(many, /\n\nवहाँ से बालाबाला रवाना होकर अपने बीट क्षेत्र/);
  assert.match(many, /\n\nतदोपरान्त बालाबाला रवाना होकर माननीय न्यायालय/);
  assert.doesNotMatch(many, /\{\{|\}\}|\n{3,}|सर्वप्रथम/);
  // a धारा work first → no word in front of it
  const pf = generateReport(f.vivran, { ...v, h4: 'हाँ', h4FIR: '1/26', h4Dhara: '352 BNS', doBeat: 'हाँ' }, f.keys);
  assert.match(pf, /–\n\nमु0अ0सं0 1\/26 में विवेचना के दौरान की गयी तमामी/);
  assert.match(pf, /\n\nतत्पश्चात बालाबाला रवाना होकर अपने बीट/);
  // owner: this format is वापसी only — the वापसी on / off switch is gone (तस्करा = its own formats)
  assert.ok(!f.keys.some((k: { key_name: string }) => k.key_name === 'doWapsi'));
  assert.doesNotMatch(f.vivran, /doWapsi|तस्करा अंकित किया जाता है कि/);
});

test('GD वापसी 170 चालानी (owner): तस्करा / वापसी heading, "मय … गिरफ्तारी मेमो" before "के वापस थाना आया"', () => {
  const d = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  const f = d.formats.find((x: { id: string }) => x.id === 'sys-gd-fmt-wapsi');
  const v: Record<string, string> = {};
  for (const k of f.keys) v[k.key_name] = k.default_value && !/^(__|@)/.test(k.default_value) ? k.default_value : '';
  v.OfficerName = 'जीतेश सिंह';
  for (let i = 1; i <= 6; i += 1) v[`h2R${i}`] = ''; // v35: the 6 boxes empty → the old वापसी line (checked here)
  const P = (n: string) => ({ name: n, relationType: 'पुत्र', fatherName: 'श्याम', address: 'ग्राम अ', gender: 'पुरुष' });
  const one = JSON.stringify([P('रामू')]);
  const w = generateReport(f.vivran, { ...v, h2: 'हाँ', h2Names: one }, f.keys);
  assert.match(w, /^वापसी उ0नि0 व दाखिला 01 नफर अभियुक्त अन्तर्गत धारा 170 बीएनएसएस\n/);
  assert.match(w, /दीगर कार्य सरकार मय गिरफ्तारशुदा 01 नफर अभियुक्त 1\.रामू निवासी ग्राम अ के जेर निगरानी खुद व हिरासत स्वयं के मय 01 किता चालानी रिपोर्ट अन्तर्गत धारा 170\/126\/135 भा0ना0सु0सं0 मय 01 अदद गिरफ्तारी प्रपत्र के वापस थाना आया। शान्ति व्यवस्था भंग होने की प्रबल आशंका पर 01 नफर अभियुक्त रामू/);
  const two = generateReport(f.vivran, { ...v, h2: 'हाँ', h2Kita: '02', h2Names: JSON.stringify([P('रामू'), P('मोहन')]), h3: 'हाँ', h3Count: '1', h3FIR: '1/26' }, f.keys);
  assert.match(two, /^वापसी उ0नि0 व दाखिला 02 नफर अभियुक्तगण अन्तर्गत धारा 170 बीएनएसएस व दाखिला 01 अदद वाहन/);
  assert.match(two, /के जेर निगरानी खुद व हिरासत स्वयं के मय 02 किता चालानी रिपोर्ट अन्तर्गत धारा 170\/126\/135 भा0ना0सु0सं0 मय 02 अदद गिरफ्तारी प्रपत्र व 01 अदद वाहन के वापस थाना आया।/);
  // गिरफ्तारी मेमो box (owner, option B): typed number wins, pad2
  const memo = generateReport(f.vivran, { ...v, h2: 'हाँ', h2Names: one, h2Memo: '2' }, f.keys);
  assert.match(memo, /मय 02 अदद गिरफ्तारी प्रपत्र के वापस थाना आया।/);
  // vehicle alone unchanged
  assert.match(generateReport(f.vivran, { ...v, h3: 'हाँ', h3Count: '1', h3FIR: '1/26' }, f.keys), /सरकार मय 01 अदद वाहन के वापस थाना आया।/);
});

test('{{order:Key}} … {{part:x}} … {{/order}} (owner): parts in the listed order, unlisted after them, no list = unchanged', () => {
  const T = 'H{{order:O}}<{{part:a}}{{if:a|[{{seq|1|2|3}}A]}}{{part:b}}{{if:b|[{{seq|1|2|3}}B]}}{{part:c}}{{if:c|[{{seq|1|2|3}}C]}}{{/order}}>';
  const on = { a: 'हाँ', b: 'हाँ', c: 'हाँ' };
  assert.equal(generateReport(T, on, []), 'H<[1A][2B][3C]>');
  assert.equal(generateReport(T, { ...on, O: 'c,a' }, []), 'H<[1C][2A][3B]>');
  assert.equal(generateReport(T, { ...on, O: 'b, c ,a' }, []), 'H<[1B][2C][3A]>');
});

test('GD वापसी work order (owner, design A): heading + paragraphs follow WorkOrder; words तत्पश्चात … follow the new order', () => {
  const d = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  const f = d.formats.find((x: { id: string }) => x.id === 'sys-gd-fmt-wapsi');
  const v: Record<string, string> = {};
  for (const k of f.keys) v[k.key_name] = k.default_value && !/^(__|@)/.test(k.default_value) ? k.default_value : '';
  v.OfficerName = 'जीतेश सिंह';
  for (const k of ['h6Vivran', 'h6Mal']) v[k] = ''; // their defaults hold {{OfficerName}} / {{PoliceStation}} (filled on open in the app)
  const w = { ...v, doBeat: 'हाँ', doVivechana: 'हाँ', FIRNo: '12/26', h1: 'हाँ', h6: 'हाँ', h6FIR: '5/26' };
  const fixed = generateReport(f.vivran, w, f.keys);
  const ordered = generateReport(f.vivran, { ...w, WorkOrder: 'doBeat,h6,doVivechana,h1' }, f.keys);
  // same text, only the order changes
  assert.equal(ordered.length, fixed.length);
  assert.match(ordered, /^वापसी उ0नि0 व दाखिला 00 नफर अभियुक्त सम्बन्धित मु0अ0सं0 5\/26 व दाखिला 02 किता चालानी अंतर्गत धारा 126\/135 BNSS\n/);
  assert.match(ordered, /कार्य विवरण इस प्रकार है –\n\nअपने बीट क्षेत्र/);
  assert.match(ordered, /\n\nतत्पश्चात बालाबाला रवाना होकर अभियुक्त की बाद लिवाने जामा तलाशी/);
  assert.match(ordered, /\n\nवहाँ से बालाबाला रवाना होकर थाना स्थानीय पर पंजीकृत मु0अ0सं0 12\/26/);
  assert.match(ordered, /\n\nतदोपरान्त बालाबाला रवाना होकर शान्ति व्यवस्था बनाये रखने हेतु 02 किता/);
  assert.doesNotMatch(ordered, /\{\{|\}\}|\n{3,}/);
  // a धारा work moved to the front keeps "no word" there; later ones still "व …"
  const pf = generateReport(f.vivran, { ...v, h4: 'हाँ', h4FIR: '1/26', h4Dhara: '352 BNS', doBeat: 'हाँ', WorkOrder: 'doBeat,h4' }, f.keys);
  assert.match(pf, /–\n\nअपने बीट/);
  assert.match(pf, /\n\nव मु0अ0सं0 1\/26/);
});

test('{{seq:name!|…}} keeps the word list; {{ticks:…}} counts ticks', () => {
  const T = '{{if:a|[{{seq:w|1|त|व2|त3}}A]}}{{if:b|[{{seq:w!|1|व}}B]}}{{if:c|[{{seq:w|1|त|व2|त3}}C]}}';
  assert.equal(generateReport(T, { a: 'हाँ', b: 'हाँ', c: 'हाँ' }, []), '[1A][वB][तC]');
  assert.equal(generateReport(T, { b: 'हाँ', c: 'हाँ' }, []), '[1B][तC]');
  assert.equal(generateReport('{{ticks:a,b|0|1|2}}', { a: 'हाँ' }, []), '1');
  assert.equal(generateReport('{{ticks:a,b|0|1|2}}', { a: 'हाँ', b: 'हाँ' }, []), '2');
  assert.equal(generateReport('{{ticks:a,b|0|1|2}}', {}, []), '0');
});

test('{{if:Key=A/B|…}} and showIf (fields that appear only when needed)', async () => {
  assert.equal(generateReport('{{if:R=मुकदमा|M}}{{if:R=प्रार्थना पत्र/अन्य|P}}{{ifnot:R=मुकदमा|N}}', { R: 'अन्य' }, []), 'PN');
  const { isKeyVisible } = await import('../src/lib/formatShowIf.ts');
  const k = (showIf: string) => ({ dropdown_options: JSON.stringify({ showIf }) });
  assert.equal(isKeyVisible(k('R=मुकदमा'), { R: 'मुकदमा' }), true);
  assert.equal(isKeyVisible(k('R=मुकदमा'), { R: 'अन्य' }), false);
  assert.equal(isKeyVisible(k('doPP'), { doPP: 'हाँ' }), true);
  assert.equal(isKeyVisible(k('!doPP'), { doPP: 'हाँ' }), false);
  assert.equal(isKeyVisible(k('S=x & R=a/b'), { S: 'x', R: 'b' }), true);
  assert.equal(isKeyVisible({ dropdown_options: '["a","b"]' }, {}), true);
});

test('तस्करा (one format): every stage × reason fills with no token left; old 5 removed', () => {
  const d = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  assert.equal(d.formats.filter((x: { id: string }) => /^sys-gd-fmt-taskara-/.test(x.id)).length, 0);
  const f = d.formats.find((x: { id: string }) => x.id === 'sys-gd-fmt-taskara');
  const ppl = JSON.stringify([P('रवि', 'रामपाल', '24'), P('मोहन', 'रामपाल', '21')]);
  for (const Stage of ['पूछताछ हेतु बैठाया', 'पूछताछ के बाद सुपुर्दगी']) {
    for (const Reason of ['मुकदमा', 'प्रार्थना पत्र', 'PRV द्वारा लाये गये', 'अन्य']) {
      for (const GiveMode of ['सबको एक ही व्यक्ति को', 'हर व्यक्ति को अलग-अलग']) {
        const t = generateReport(f.vivran, { Stage, Reason, GiveMode, FIRNo: '1/26', Applicant: 'क', OtherReason: 'ख', EventNo: '9', PersonName: ppl,
          ReceiverRelation: 'दोस्त', ReceiverName: 'ग', Givers: JSON.stringify([{ who: 'रवि', rel: 'पिता', name: 'रामपाल', addr: '' }]) }, f.keys);
        assert.doesNotMatch(t, /\{\{|\}\}|\{[a-z#]/, `${Stage} ${Reason}`);
        assert.match(t, /तस्करा अंकित किया गया।$/, `${Stage} ${Reason}`);
      }
    }
  }
});

test('{{Key#cnt}} two digits; {text~col~after} in item rows', () => {
  const two = JSON.stringify([P('संगीता', 'रामदेव', '45'), P('रामू', 'रामदेव', '25')]);
  assert.equal(generateReport('{{first#cnt}} नफर', { first: two }, keys), '02 नफर');
  assert.equal(generateReport('{{each:H|{who}{ उम्र करीब ~age~ वर्ष}|, }}', { H: JSON.stringify([{ who: 'क', age: '20' }, { who: 'ख', age: '' }]) }, []), 'क उम्र करीब 20 वर्ष, ख');
});

test('अभियुक्त दाखिला: every mode × case type fills with no token left', () => {
  const d = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  const f = d.formats.find((x: { id: string }) => x.id === 'sys-gd-fmt-abhiyukt-dakhila');
  const def: Record<string, string> = {};
  for (const k of f.keys) def[k.key_name] = k.default_value && !/^(__|@)/.test(k.default_value) ? k.default_value : 'क';
  const opts = (raw: string) => { const v = JSON.parse(raw); return Array.isArray(v) ? v : v.options; }; // hints moved lists under "options"
  const modes = opts(f.keys.find((k: { key_name: string }) => k.key_name === 'Mode').dropdown_options);
  const types = opts(f.keys.find((k: { key_name: string }) => k.key_name === 'CaseType').dropdown_options);
  for (const Mode of modes) for (const CaseType of types) {
    const t = generateReport(f.vivran, { ...def, Mode, CaseType, doHulia: 'हाँ', Accused: JSON.stringify([P('रवि', 'रामपाल', '24')]),
      Hulia: JSON.stringify([{ who: 'रवि', kad: 'औसत', rang: 'गेंहुआ', jism: 'इकहरा', age: '24' }]) }, f.keys);
    assert.doesNotMatch(t, /\{\{|\}\}|\{[a-z#]/, `${Mode} ${CaseType}`);
    assert.match(t, /दाखिला 01 नफर अभियुक्त (सम्बन्धित|मय)/, `${Mode} ${CaseType}`);
    assert.match(t, /मा0 न्यायालय रवाना करना सुनिश्चित करें।/);
  }
});

test('GD: विवेचना में परिवर्तन / वाहन दाखिला / आरोपी अवमुक्त — fill with no token left', () => {
  const d = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  const get = (id: string) => d.formats.find((x: { id: string }) => x.id === id);
  const def = (f: { keys: { key_name: string; default_value?: string }[] }) => {
    const v: Record<string, string> = {};
    for (const k of f.keys) v[k.key_name] = k.default_value && !/^(__|@)/.test(k.default_value) ? k.default_value : 'क';
    return v;
  };
  const ppl = JSON.stringify([P('रवि', 'रामपाल', '24'), P('मोहन', 'रामपाल', '21')]);
  const p = get('sys-gd-fmt-vivechana-parivartan');
  const all = generateReport(p.vivran, { ...def(p), doWapsi: 'हाँ', doShastra: 'हाँ', doBadh: 'हाँ', doGhat: 'हाँ', doNaamAdd: 'हाँ', doNaamHata: 'हाँ', NaamAdd: ppl, NaamHata: ppl }, p.keys);
  assert.doesNotMatch(all, /\{\{|\}\}/);
  assert.match(all, /तस्करा बावत धारा घटोत्तरी व बढ़ोत्तरी व अभियुक्त का नाम प्रकाश में लाये जाने व नामजदगी गलत पाये जाने सम्बन्धित/);
  const v = get('sys-gd-fmt-vahan-dakhila');
  const two = generateReport(v.vivran, { ...def(v), h3Count: '02' }, v.keys);
  assert.doesNotMatch(two, /\{\{|\}\}|\{[a-z#]/);
  assert.match(two, /दाखिला 02 अदद वाहन/);
  assert.match(two, /उक्त वाहनों को .* खड़ा कराकर/);
  const a = get('sys-gd-fmt-aaropi-avmukt');
  const one = generateReport(a.vivran, { ...def(a), Accused: JSON.stringify([P('रवि', 'रामपाल', '24')]), ArrestDate: '' }, a.keys);
  assert.doesNotMatch(one, /\{\{|\}\}/);
  assert.match(one, /अवमुक्त किये जाने आरोपी सम्बन्धित/);
  assert.match(one, /उपस्थित होगा,/);
});

test('मेडिकल पत्र: every type (and एक्स-रे ticks) × 1 / 2 persons fills with no token left', async () => {
  const P2 = (await import('../src/lib/printLayout.ts'));
  const d = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  const f = d.formats.find((x: { id: string }) => x.id === 'sys-fmt-medical-patra');
  const tv = JSON.parse(f.keys.find((k: { key_name: string }) => k.key_name === 'Type').dropdown_options);
  const types = Array.isArray(tv) ? tv : tv.options; // hints moved lists under "options"
  const one = JSON.stringify([{ name: 'मनीष पुत्र हरीशंकर', addr: 'लखनऊ', mlc: '1' }]);
  const two = JSON.stringify([{ name: 'रोहित', addr: 'क' }, { name: 'रामकुमार', addr: 'ख' }]);
  for (const Type of types) for (const Persons of [one, two]) for (const doDelay of ['', 'हाँ']) {
    const v = { Type, Persons, doDelay, doCT: 'हाँ', Hospital: 'श्रीमान', HospitalShort: 'SGPGI लखनऊ', FIRNo: '1/25', Sections: '115(2) BNS', Role: 'मजरूब', TestDate: '01.05.2025',
      pad: 'उपनिरीक्षक', OfficerName: 'क', PoliceStation: 'ख', District: 'ग', Mobile: '' };
    const marked = generateReport(f.vivran, v, f.keys, { keepMarkers: true });
    assert.doesNotMatch(marked, /\{\{|\}\}|\{[a-z#]/, `${Type}`);
    const html = P2.renderTextForPrint(marked);
    assert.equal((html.match(/class="doc-letter"/g) ?? []).length, 1);
    assert.match(html, Persons === two ? /मजरूबगण/ : /मजरूब मनीष पुत्र हरीशंकर/);
  }
});

test('अभियुक्त दाखिला: विवरण गिरफ्तारी = card + blanks (sentence field)', async () => {
  const SF = await import('../src/lib/sentenceField.ts');
  const d = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  const f = d.formats.find((x: { id: string }) => x.id === 'sys-gd-fmt-abhiyukt-dakhila');
  const key = f.keys.find((k: { key_name: string }) => k.key_name === 'ArrestDetail');
  assert.equal(key.field_type, 'sentence');
  const cfg = SF.parseSentenceConfig(key.dropdown_options);
  assert.equal(cfg.cards.length, 8);
  const one = JSON.stringify([{ name: 'रामू', fatherName: 'श्यामलाल', address: 'रामपुर' }]);
  const base = { Mode: 'मैं वापस आकर दाखिल कर रहा (वापसी)', Hamrah: 'का0 सुरेश', Purpose: 'गश्त', pad: 'उपनिरीक्षक', OfficerName: 'राजेश कुमार',
    CaseType: 'मुकदमा', FIRNo: '245/2025', Accused: one, Injury: 'कोई जाहिरा चोट नहीं', Hawalat: 'मर्दाना' };
  const val = (card: string, s: Record<string, string>, extra = '') => SF.serializeSentenceValue({ card, s, extra });
  const out = (v: Record<string, string>) => {
    const t = generateReport(f.vivran, v, f.keys);
    assert.doesNotMatch(t, /\{\{|\}\}|<<|>>/);
    return /विवरण गिरफ्तारी इस प्रकार है – (.*?) दौराने/s.exec(t)?.[1] ?? '';
  };
  let s = out({ ...base, ArrestDetail: val('mukhbir', { date: '30.10.2025', time: '10.30', place: 'ग्राम रामपुर तिराहा' }) });
  assert.equal(s, 'दिनांक 30.10.2025 को समय करीब 10.30 बजे मुझ उपनिरीक्षक राजेश कुमार द्वारा मय हमराह मुखबिर खास की सूचना पर ग्राम रामपुर तिराहा से अभियुक्त उपरोक्त को नामजद होने के आधार पर गिरफ्तार किया गया।');
  // no time → phrase dropped; extra appended; other officer
  s = out({ ...base, Mode: 'दूसरे अधिकारी ने लाकर दाखिल किया', BringerRank: 'उ0नि0', BringerName: 'अमित सिंह',
    ArrestDetail: val('dabish', { date: '01.10.2025', place: 'अभियुक्त के घर', basis: 'अपराध करते समय रंगे हाथ' }, 'घेराबन्दी कर पकड़ा गया।') });
  assert.equal(s, 'दिनांक 01.10.2025 को उ0नि0 अमित सिंह द्वारा अभियुक्त के घर पर दबिश देकर अभियुक्त उपरोक्त को अपराध करते समय रंगे हाथ गिरफ्तार किया गया। घेराबन्दी कर पकड़ा गया।');
  // 170 चालानी → basis replaced by the 170 wording, no place blank on "स्वयं थाने आया"
  s = out({ ...base, CaseType: '170 BNSS चालानी (शांति भंग)', ArrestDetail: val('swayam', { date: '30.10.2025' }) });
  assert.match(s, /थाना परिसर से अभियुक्त उपरोक्त को शांति व्यवस्था भंग होने की प्रबल आशंका के दृष्टिगत धारा 170 भा0ना0सु0सं0 के अन्तर्गत गिरफ्तार/);
  // every card renders with its blanks filled
  for (const c of cfg.cards) out({ ...base, ArrestDetail: val(c.id, { date: '30.10.2025', place: 'क', prv: '12', court: 'ख', own: 'ग' }) });
  // validation: no card / blank left / complete / old plain text
  const done = (v: string) => SF.isSentenceComplete(cfg, v, base);
  assert.equal(done(''), false);
  assert.deepEqual(SF.pendingSlots(cfg, SF.parseSentenceValue(val('mukhbir', {})), base), ['place']); // date = today, time optional
  assert.equal(done(val('mukhbir', { place: 'क' })), true);
  assert.equal(done('पुराना लिखा विवरण'), true);
  assert.match(out({ ...base, ArrestDetail: 'पुराना लिखा विवरण' }), /^पुराना लिखा विवरण$/);
});

test('पोस्टमार्टम कागज़: 6 sheets, मृतक → पुरुष चित्र / मृतका → महिला चित्र, both tables, no token left', async () => {
  const P2 = await import('../src/lib/printLayout.ts');
  const d = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  const f = d.formats.find((x: { id: string }) => x.id === 'sys-fmt-postmortem-33');
  const base = { pad: 'उपनिरीक्षक', OfficerName: 'क', PoliceStation: 'ख', District: 'ग', DCard: JSON.stringify([{ name: 'राम', relationType: 'पुत्र', fatherOrHusbandName: 'श्याम', age: '40', fullAddress: 'ग्राम घ' }]), DeathCause: 'सड़क दुर्घटना में', Wrap: 'कपड़े', CarrierRank: 'आरक्षी', CarrierName: 'च', SendDT: '1', InfoDT: '2', DeathDT: '3',
    Direction: 'पूर्व 5 किमी0', SendMode: 'एम्बुलेंस द्वारा' };
  for (const [Gender, pic] of [['मृतक', 'फोटो-लाश-पुरुष'], ['मृतका', 'फोटो-लाश-महिला']]) {
    const marked = generateReport(f.vivran, { ...base, Gender }, f.keys, { keepMarkers: true });
    assert.doesNotMatch(marked, /\{\{|\}\}/);
    assert.match(marked, new RegExp(`\\[\\[चित्र\\]\\] ${pic}\\n`));
    const html = P2.renderTextForPrint(marked);
    assert.equal((html.match(/class="doc-letter"/g) ?? []).length, 6);
    assert.equal((html.match(/class="doc-table"/g) ?? []).length, 2);
    assert.equal((html.match(/<img /g) ?? []).length, 1);
    assert.match(html, new RegExp(`${Gender} राम`));
  }
});

test('अवकाश प्रार्थना पत्र: one sheet, संस्तुति table, blanks become dots, कुल दिवस only when filled', async () => {
  const P2 = await import('../src/lib/printLayout.ts');
  const d = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  const f = d.formats.find((x: { id: string }) => x.id === 'sys-fmt-avkash-patra');
  const v = { Post: 'आरक्षी', EmpName: 'राम', PoliceStation: 'क', District: 'ख', FromDate: '01.11.2026', ToDate: '03.11.2026', Reason: 'घरेलू कार्य हेतु' };
  const marked = generateReport(f.vivran, v, f.keys, { keepMarkers: true });
  assert.doesNotMatch(marked, /\{\{|\}\}/);
  assert.match(marked, /संख्या – \.{10,}/);
  // कुल दिवस is worked out from the two dates (owner) — a typed value never wins; कारण prints bold
  assert.match(generateReport(f.vivran, v, f.keys), /तक \(कुल 03 दिवस\)/);
  assert.match(generateReport(f.vivran, { ...v, Days: '09', FromDate: '2026-11-20', ToDate: '2026-11-22' }, f.keys), /तक \(कुल 03 दिवस\)/);
  assert.doesNotMatch(generateReport(f.vivran, { ...v, ToDate: '' }, f.keys), /कुल/);
  assert.doesNotMatch(generateReport(f.vivran, { ...v, ToDate: '31.10.2026' }, f.keys), /कुल/);
  assert.match(marked, /कारण – \*\*घरेलू कार्य हेतु\*\*/);
  const html = P2.renderTextForPrint(marked);
  assert.equal((html.match(/class="doc-letter"/g) ?? []).length, 1);
  assert.equal((html.match(/<th>/g) ?? []).length, 8);
  assert.doesNotMatch(html, /प्रार्थी/);
});

test('वाहन तकनीकी निरीक्षण: 1 vehicle inline, 2 vehicles = "02 वाहनों" + list with roles', async () => {
  const d = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  const f = d.formats.find((x: { id: string }) => x.id === 'sys-fmt-vehicle-technical-inspection');
  assert.equal(f.format_type, 'Prarthna Patra');
  const base = { FIRNumber: '1/26', Sections: '281 BNS', VehiclePlace: 'थाना परिसर में', pad: 'उपनिरीक्षक', OfficerName: 'क', PoliceStation: 'ख', District: 'ग' };
  const one = generateReport(f.vivran, { ...base, Vehicles: JSON.stringify([{ role: 'दुर्घटनाकारक', vtype: 'कार', vno: 'UP1' }]) }, f.keys);
  assert.doesNotMatch(one, /\{\{|\}\}|\{[a-z#]/);
  assert.match(one, /सम्बन्धित दुर्घटनाकारक वाहन कार नं0 UP1 का तकनीकी निरीक्षण कर रिपोर्ट/);
  assert.match(one, /वाहन उपरोक्त थाना परिसर में खड़ा है।/);
  const two = generateReport(f.vivran, { ...base, Vehicles: JSON.stringify([{ role: 'दुर्घटनाकारक', vtype: 'ट्रैक्टर', vno: 'UP1' }, { role: 'दुर्घटनाग्रस्त', vtype: 'बाइक', vno: 'UP2' }]) }, f.keys);
  assert.doesNotMatch(two, /\{\{|\}\}|\{[a-z#]/);
  assert.match(two, /सम्बन्धित 02 वाहनों का/);
  assert.match(two, /1\. दुर्घटनाकारक वाहन – ट्रैक्टर नं0 UP1\n2\. दुर्घटनाग्रस्त वाहन – बाइक नं0 UP2/);
  assert.match(two, /उपरोक्त वाहन थाना परिसर में खड़े हैं।/);
});

test('वाहन अवमुक्त आख्या: 1 / 2 vehicles, tech + objection sentences, no प्रार्थी line', async () => {
  const d = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  const f = d.formats.find((x: { id: string }) => x.id === 'sys-fmt-vehicle-release');
  const base = { CourtName: 'न्यायालय श्रीमान मुख्य न्यायिक मजिस्ट्रेट', FIRNumber: '1/26', Sections: '281 BNS', KeptAt: 'थाना परिसर में', pad: 'उपनिरीक्षक', OfficerName: 'क', PoliceStation: 'ख', District: 'ग' };
  const one = generateReport(f.vivran, { ...base, Tech: 'हो चुका है', Objection: 'कोई आपत्ति नहीं', Vehicles: JSON.stringify([{ role: 'सीजशुदा', vtype: 'कार', vno: 'UP1' }]) }, f.keys);
  assert.doesNotMatch(one, /\{\{|\}\}|\{[a-z#]|प्रार्थी/);
  assert.match(one, /सम्बन्धित सीजशुदा वाहन कार नं0 UP1 थाना परिसर में खड़ा है। वाहन उपरोक्त का तकनीकी निरीक्षण कराया जा चुका है। विवेचना की दृष्टि से वाहन उपरोक्त को नियमानुसार अवमुक्त/);
  const two = generateReport(f.vivran, { ...base, Tech: 'आवश्यकता नहीं', Objection: 'आपत्ति है', ObjReason: 'जाँच शेष है।', Vehicles: JSON.stringify([{ role: 'बरामदशुदा', vtype: 'बाइक', vno: 'UP1' }, { role: 'दुर्घटनाग्रस्त', vtype: 'कार', vno: 'UP2' }]) }, f.keys);
  assert.doesNotMatch(two, /\{\{|\}\}|\{[a-z#]/);
  assert.match(two, /सम्बन्धित 02 वाहनों को अवमुक्त/);
  assert.match(two, /1\. बरामदशुदा वाहन बाइक नं0 UP1\n2\. दुर्घटनाग्रस्त वाहन कार नं0 UP2/);
  assert.match(two, /उपरोक्त वाहनों के तकनीकी निरीक्षण की आवश्यकता नहीं है। जाँच शेष है। अतः विवेचना की दृष्टि से अभी उपरोक्त वाहनों को अवमुक्त किया जाना उचित नहीं है।/);
});

test('आयु प्रमाण-पत्र पत्र: role × gender words, optional सत्र / कक्षा shorten the sentence', async () => {
  const d = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  const f = d.formats.find((x: { id: string }) => x.id === 'sys-fmt-victim-age-certificate');
  assert.equal(f.format_type, 'Prarthna Patra');
  const base = { FIRNumber: '1/26', Sections: '65 BNS', pad: 'उपनिरीक्षक', OfficerName: 'क', PoliceStation: 'ख', District: 'ग', Head: 'प्रधानाध्यापक', SchoolName: 'विद्यालय क', PName: 'राम', PAddress: 'ग्राम घ' };
  const g = generateReport(f.vivran, { ...base, Role: 'पीड़ित', Gender: 'लड़की', Session: '2023-24', Class: '8' }, f.keys);
  assert.doesNotMatch(g, /\{\{|\}\}/);
  assert.match(g, /सम्बन्धित पीड़िता राम निवासी ग्राम घ आपके विद्यालय में शैक्षिक सत्र 2023-24 में कक्षा 8 की छात्रा रही है।/);
  const b = generateReport(f.vivran, { ...base, Role: 'अभियुक्त', Gender: 'लड़का' }, f.keys);
  assert.match(b, /सम्बन्धित अभियुक्त राम निवासी ग्राम घ आपके विद्यालय का छात्र रहा है।/);
  assert.match(generateReport(f.vivran, { ...base, Role: 'वादी', Gender: 'लड़की' }, f.keys), /वादिनी राम/);
});

test('{{seq:name|…}} keeps its own counter (heading joined with "व" next to सर्वप्रथम / तत्पश्चात paragraphs)', () => {
  const t = 'H{{seq:h||व }}A {{seq:h||व }}B | {{seq|सर्वप्रथम|तत्पश्चात}} x {{seq|सर्वप्रथम|तत्पश्चात}} y';
  assert.equal(generateReport(t, {}), 'HA व B | सर्वप्रथम x तत्पश्चात y');
});

test('GD वापसी / तस्करा: heading joined with व, थाने पर ही → तस्करा बावत, paragraphs per tick, no token left', async () => {
  const d = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  const f = d.formats.find((x: { id: string }) => x.id === 'sys-gd-fmt-wapsi');
  const base = { pad: 'उपनिरीक्षक', OfficerName: 'क' };
  const a = generateReport(f.vivran, { ...base, doWapsi: 'हाँ', h1: 'हाँ', h1Kita: '02', h3: 'हाँ', h3Why: 'मुकदमा', h3Count: '01', h3FIR: '104/26', h3Detail: 'बाइक', h3How: 'घटनास्थल से उचित व्यवस्था कर थाना हाजा लाया', h3Place: 'उक्त वाहन को थाना परिसर में खड़ा कराया गया।', doBeat: 'हाँ', BeatSuchna: 'बीट।' }, f.keys);
  assert.doesNotMatch(a, /\{\{|\}\}/);
  assert.match(a, /^वापसी उ0नि0 व दाखिला 02 किता चालानी अंतर्गत धारा 126\/135 BNSS व दाखिला 01 अदद वाहन सम्बन्धित मु0अ0सं0 104\/26\n/);
  assert.match(a, /\n\nवहाँ से बालाबाला रवाना होकर बीट।/);
  // दाखिला वाहन = one work paragraph like the others (owner, "कार्य विवरण इस प्रकार है –" always)
  assert.match(a, /\n\nतत्पश्चात बालाबाला रवाना होकर मु0अ0सं0 104\/26 से सम्बन्धित बाइक को घटनास्थल से उचित व्यवस्था कर थाना हाजा लाया। उक्त वाहन को थाना परिसर में खड़ा कराया गया। वाहन के दाखिला के सम्बन्ध में हे0मो0 को अवगत कराया गया। विस्तृत विवरण जरिये सीडी प्रेषित किया जाएगा।/);
  const none = generateReport(f.vivran, { ...base, doWapsi: 'हाँ' }, f.keys);
  assert.match(none, /^वापसी उ0नि0\n/);
});

test('GD वापसी / तस्करा: धारा घटोत्तरी / बढ़ोत्तरी "आधार लिखें" box (default = owner wording; empty → old phrase)', async () => {
  const d = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  const f = d.formats.find((x: { id: string }) => x.id === 'sys-gd-fmt-wapsi');
  assert.equal(f.keys.filter((k: { key_name: string }) => /^h\dExtra$/.test(k.key_name)).length, 6); // h1, h3 none; h5 merged into h4 (owner)
  const aadhar = f.keys.find((k: { key_name: string }) => k.key_name === 'h4Extra');
  assert.equal(aadhar.label, 'आधार लिखें');
  const v = { pad: 'उपनिरीक्षक', OfficerName: 'क', h4: 'हाँ', h4FIR: '1/26', h4PlusSec: '118(1) BNS', h4Extra: aadhar.default_value };
  assert.match(generateReport(f.vivran, v, f.keys), /मु0अ0सं0 1\/26 में विवेचना के दौरान की गयी तमामी विवेचनात्मक कार्यवाही, वादी मुकदमा एवं स्वतंत्र गवाहों के बयान तथा संकलित अन्य साक्ष्यों के अवलोकन से अभियोग में/);
  assert.match(generateReport(f.vivran, { ...v, h4Extra: '' }, f.keys), /मु0अ0सं0 1\/26 की विवेचना में संकलित साक्ष्यों के आधार पर अभियोग में/);
});

test('GD प्रकाश में / नामजदगी गलत (owner): "आधार लिखें" in the sentence, अग्रिम विवेचना बनाम line, नाम पृथक line', () => {
  const d = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  const f = d.formats.find((x: { id: string }) => x.id === 'sys-gd-fmt-wapsi');
  const k = (n: string) => f.keys.find((x: { key_name: string }) => x.key_name === n);
  const AAD = 'में विवेचना के दौरान की गयी तमामी विवेचनात्मक कार्यवाही, वादी मुकदमा एवं स्वतंत्र गवाहों के बयान तथा संकलित अन्य साक्ष्यों के अवलोकन से';
  for (const n of ['h4Extra', 'h8Extra', 'h9Extra']) { assert.equal(k(n).default_value, AAD, n); }
  assert.equal(k('h8Extra').label, 'आधार लिखें');
  const raj = { name: 'राज', relationType: 'पुत्र', fatherOrHusbandName: 'राम सेवक', fullAddress: 'कुटी मोहल्ला वार्ड 4 बछरावां', mobile: '7380849580' };
  const sun = { name: 'सुनीता', relationType: 'पत्नी', fatherOrHusbandName: 'मोहन', fullAddress: 'ग्राम अघौरा' };
  const base = { pad: 'उपनिरीक्षक', OfficerName: 'क', h8Extra: AAD, h9Extra: AAD };
  const a = generateReport(f.vivran, { ...base, h8: 'हाँ', h8FIR: '106/2026', h8Sec: '281/106(1) BNS', h8Names: JSON.stringify([raj]) }, f.keys);
  assert.ok(a.includes(`मु0अ0सं0 106/2026 धारा 281/106(1) BNS ${AAD} अभियुक्त राज पुत्र राम सेवक निवासी कुटी मोहल्ला वार्ड 4 बछरावां का नाम प्रकाश में आया है। मुकदमा उपरोक्त की अग्रिम विवेचना अन्तर्गत धारा 281/106(1) BNS बनाम अभियुक्त राज पुत्र राम सेवक नि0 कुटी मोहल्ला वार्ड 4 बछरावां मो0 7380849580 के विरुद्ध सम्पादित की जायेगी ।`), a);
  const a2 = generateReport(f.vivran, { ...base, h8: 'हाँ', h8FIR: '1/26', h8Extra: '', h8Names: JSON.stringify([raj, sun]) }, f.keys);
  assert.match(a2, /मु0अ0सं0 1\/26 की विवेचना से अभियुक्तगण 1\.राज/);
  assert.match(a2, /अग्रिम विवेचना बनाम अभियुक्तगण 1\.राज पुत्र राम सेवक नि0 कुटी मोहल्ला वार्ड 4 बछरावां मो0 7380849580 2\.सुनीता पत्नी मोहन नि0 ग्राम अघौरा के विरुद्ध/);
  const b = generateReport(f.vivran, { ...base, h9: 'हाँ', h9FIR: '1/26', h9Names: JSON.stringify([sun]) }, f.keys);
  assert.match(b, new RegExp(`मु0अ0सं0 1/26 ${AAD} नामजद सुनीता पत्नी मोहन निवासी ग्राम अघौरा की नामजदगी गलत पायी गयी है। अतः मुकदमा उपरोक्त से अभियुक्त सुनीता पत्नी मोहन का नाम पृथक किया जाता है। तस्करा अंकित किया जाता है।`));
  const b2 = generateReport(f.vivran, { ...base, h9: 'हाँ', h9FIR: '1/26', h9Names: JSON.stringify([raj, sun]) }, f.keys);
  assert.match(b2, /अतः मुकदमा उपरोक्त से अभियुक्तगण 1\.राज पुत्र राम सेवक 2\.सुनीता पत्नी मोहन के नाम पृथक किये जाते हैं। तस्करा अंकित किया जाता है।/);
  assert.doesNotMatch(a + a2 + b + b2, /\{\{|\}\}/);
});

test('अग्रिम विवेचना धारा = पूर्व धारा + नई (बढ़ोत्तरी) / − हटाई (घटोत्तरी)', async () => {
  const M = await import('../src/lib/dharaMath.ts');
  assert.equal(M.joinDhara('281/125(b)/106(1) BNS', '118(1) BNS'), '281/125(b)/106(1)/118(1) BNS');
  assert.equal(M.joinDhara('115(2)/352 BNS', '118(1)'), '115(2)/352/118(1) BNS');
  assert.equal(M.joinDhara('115(2) BNS', '3(2)5 SC/ST Act'), '115(2) BNS व 3(2)5 SC/ST Act');
  assert.equal(M.minusDhara('281/125(b)/106(1) BNS', '106(1) BNS'), '281/125(b) BNS');
  assert.equal(M.minusDhara('281/125(b) BNS', '304 BNS'), '');
  const d = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  const f = d.formats.find((x: { id: string }) => x.id === 'sys-gd-fmt-wapsi');
  const out = generateReport(f.vivran, { pad: 'उपनिरीक्षक', OfficerName: 'क', h4: 'हाँ', h4FIR: '106/2026', h4Sec: '281/125(b)/106(1) BNS', h4Dhara: '106(1) BNS', h4PlusSec: '118(1) BNS' }, f.keys);
  assert.match(out, /^वापसी उ0नि0 व तस्करा बावत धारा घटोत्तरी व बढ़ोत्तरी सम्बन्धित मु0अ0सं0 106\/2026 धारा 281\/125\(b\)\/106\(1\) BNS/);
  assert.match(out, /अभियोग में धारा 106\(1\) BNS के अंतर्गत अपराध का घटित होना नहीं पाया गया तथा धारा 118\(1\) BNS के अंतर्गत अपराध का घटित होना पाया गया। अतः विवेचना से धारा 106\(1\) BNS का लोप तथा धारा 118\(1\) BNS की बढ़ोत्तरी की जाती है। अभियोग की अग्रिम विवेचना अंतर्गत धारा 281\/125\(b\)\/118\(1\) BNS में संपादित की जाएगी। तस्करा अंकित किया गया।$/m);
  const ghat = generateReport(f.vivran, { pad: 'उपनिरीक्षक', OfficerName: 'क', h4: 'हाँ', h4FIR: '1/26', h4Sec: '303(2)/109(1) BNS', h4Dhara: '303(2) BNS' }, f.keys);
  assert.match(ghat, /अभियोग में धारा 303\(2\) BNS के अंतर्गत अपराध का घटित होना नहीं पाया गया। अतः विवेचना से धारा 303\(2\) BNS का लोप किया जाता है। अभियोग की अग्रिम विवेचना अंतर्गत धारा 109\(1\) BNS में संपादित की जाएगी। तस्करा अंकित किया गया।/);
  assert.doesNotMatch(out, /\{\{|\}\}/);
});

test('घटोत्तरी: when the removed धारा is not in the पूर्व धारा, the अग्रिम विवेचना sentence is left out', async () => {
  const d = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  const f = d.formats.find((x: { id: string }) => x.id === 'sys-gd-fmt-wapsi');
  const out = generateReport(f.vivran, { pad: 'उपनिरीक्षक', OfficerName: 'क', h4: 'हाँ', h4FIR: '1/26', h4Sec: '281 BNS', h4Dhara: '304 BNS' }, f.keys);
  assert.match(out, /अतः विवेचना से धारा 304 BNS का लोप किया जाता है। तस्करा अंकित किया गया।$/m);
  assert.doesNotMatch(out, /अग्रिम विवेचना/);
});

test('126/135 + 170/135: the 135(3) report letters have no संलग्नक (owner), signature kept', () => {
  const d = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  for (const f of d.formats.filter((x: { id: string }) => /^sys-fmt-bnss1(26|70)-/.test(x.id))) {
    for (const L of f.vivran.split('[[पत्र]]')) {
      const head = /\[\[शीर्षक\]\][^\n]*/.exec(L)?.[0] ?? '';
      if (!/135\(3\) BNSS/.test(head) || /126\/135/.test(head)) continue;
      assert.doesNotMatch(L, /\[\[संलग्नक\]\]/, f.id);
      assert.match(L, /\[\[हस्ताक्षर\]\][\s\u200b]*\(\s*\{\{OfficerName\}\}/, f.id); // 126/135: 2 empty lines first (owner)
    }
  }
});

test('item_group tokens: {{sum:…}}, {{none:…}}, row {?col|yes|no}', () => {
  const keys = [{ key_name: 'A', field_type: 'item_group', label: 'A', is_required: 0, default_value: null }] as never;
  const rows = JSON.stringify([
    { name: 'रामू', mahila: '', cqty: '01', litre: '10' },
    { name: 'सुमन', mahila: 'हाँ', cqty: '02', litre: '२.५ लीटर' },
  ]);
  const t = '{{sum:A|litre}} / {{sum:A|cqty|00}} / {{none:A?mahila|पुरुष ही}}{{any:A?mahila|महिला भी}} / {{each:A|{?mahila|अभियुक्ता|अभियुक्त} {name}| व }}';
  assert.equal(generateReport(t, { A: rows }, keys), '12.5 / 03 / महिला भी / अभियुक्त रामू व अभियुक्ता सुमन');
  const one = JSON.stringify([{ name: 'रामू', mahila: '', litre: '10' }]);
  assert.equal(generateReport('{{none:A?mahila|अभियुक्त}}{{any:A?mahila|अभियुक्ता}}', { A: one }, keys), 'अभियुक्त');
});

test('item_group row {?col|yes|no} may hold {col} / {text~col} inside', () => {
  const keys = [{ key_name: 'A', field_type: 'item_group', label: 'A', is_required: 0, default_value: null }] as never;
  const rows = JSON.stringify([
    { name: 'अयूब', b: 'हाँ', from: '03.02', to: '13.02' },
    { name: 'आदिल', b: '', from: '03.02', to: '' },
  ]);
  const t = '{{each:A|{?b|{name} भर्ती {from} से{ ~to~ तक}|{name} परीक्षण {from}}| / }}';
  assert.equal(generateReport(t, { A: rows }, keys), 'अयूब भर्ती 03.02 से 13.02 तक / आदिल परीक्षण 03.02');
});

test('item_group row: nested {?a|…{?b|x|y}…|…}', () => {
  const keys = [{ key_name: 'A', field_type: 'item_group', label: 'A', is_required: 0, default_value: null }] as never;
  const rows = JSON.stringify([{ name: 'बबलू', own: '', f: '' }, { name: 'सीता', own: '', f: 'हाँ' }, { name: 'राम', own: 'जुर्म स्वीकार', f: '' }]);
  const t = '{{each:A|{name}: {?own|{own}|इंकार {?f|बता रही हैं|बता रहे हैं}}| / }}';
  assert.equal(generateReport(t, { A: rows }, keys), 'बबलू: इंकार बता रहे हैं / सीता: इंकार बता रही हैं / राम: जुर्म स्वीकार');
});

test('{{uniq:…}} — same text once (one मु0अ0सं0 for several items)', () => {
  const v = { Items: JSON.stringify([{ c: '37/24', isCase: 'हाँ' }, { c: '37/24', isCase: 'हाँ' }, { c: '45/24', isCase: 'हाँ' }, { c: 'x', isCase: '' }]) };
  assert.equal(generateReport('[{{uniq:Items?isCase|मु0अ0सं0 {c}| व }}]', v), '[मु0अ0सं0 37/24 व मु0अ0सं0 45/24]');
});

test('126/135: typed repeats tidied — ग्राम ग्राम, मध्य मध्य, । । (owner)', async () => {
  const { tidyRepeats } = await import('../src/lib/templateEngine.ts');
  assert.equal(tidyRepeats('कि ग्राम ग्राम अघौरा में'), 'कि ग्राम अघौरा में');
  assert.equal(tidyRepeats('के मध्य मध्य रास्ते'), 'के मध्य रास्ते');
  assert.equal(tidyRepeats('व्याप्त है । । जो'), 'व्याप्त है । जो');
  assert.equal(tidyRepeats('है।। उक्त'), 'है। उक्त');
  assert.equal(tidyRepeats('ग्रामीण ग्राम'), 'ग्रामीण ग्राम');
  assert.equal(tidyRepeats('राम का का अपने पड़ोसी'), 'राम का अपने पड़ोसी');
  assert.equal(tidyRepeats('काका का'), 'काका का');
  const f = JSON.parse(readFileSync('assets/seed/formats_seed.json', 'utf8')).formats
    ?? JSON.parse(readFileSync('assets/seed/formats_seed.json', 'utf8'));
  const beat = f.find((x: { id: string }) => x.id === 'sys-fmt-bnss126-beat');
  const P1 = JSON.stringify([P('राम', 'श्याम', '35')]);
  const out = generateReport(beat.vivran, { village: 'ग्राम अघौरा', FirstParty: 'प्रथम पक्ष', secondparty: 'द्वितीय पक्ष',
    firstpartyDetails: P1, secondpartyDetail: JSON.stringify([P('सोहन', 'गोपाल', '40')]), Matter: 'जमीन के विवाद को लेकर तनाव है' }, beat.keys);
  assert.match(out, /कि ग्राम अघौरा में प्रथम पक्ष के/);
  assert.match(out, /व द्वितीय पक्ष के 1\.सोहन/);
  assert.match(out, /के मध्य जमीन के विवाद को लेकर तनाव है । जो किसी/);
  assert.doesNotMatch(out, /ग्राम ग्राम|।\s*।|द्वित्तीय/);
});

test('GD वापसी — दाखिला वाहन: मुकदमा / लावारिस / सुरक्षार्थ (owner, sample approved)', async () => {
  const d = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  const f = d.formats.find((x: { id: string }) => x.id === 'sys-gd-fmt-wapsi');
  const defs: Record<string, string> = {};
  for (const k of f.keys) if (k.default_value && !/^(@|__)/.test(k.default_value) && k.field_type !== 'checkbox') defs[k.key_name] = k.default_value;
  const base = { ...defs, pad: 'उपनिरीक्षक', OfficerName: 'जीतेश सिंह', Hamrah: 'का0 अजय यादव', h3: 'हाँ', h3FIR: '123/24', h3Sec: '223 BNS' };
  const me = 'इस समय मैं उ0नि0 जीतेश सिंह मय हमराह का0 अजय यादव के रवानाशुदा रो0आम तारीखी इमरोजा से बाद देखभाल क्षेत्र, चेकिंग संदिग्ध व्यक्ति व वाहन, रोकथाम जुर्म जरायम, जाँच पेण्डिंग विवेचना, तलाश वांछित वारण्टी व अन्य दीगर कार्य सरकार मय 01 अदद वाहन';
  const tail = ' उक्त वाहन को थाना परिसर में सुरक्षित स्थान पर खड़ा कराकर सन्तरी पहरा की निगरानी में रखा गया। वाहन के दाखिला के सम्बन्ध में हे0मो0 को अवगत कराया गया। विस्तृत विवरण जरिये सीडी प्रेषित किया जाएगा।';
  assert.equal(generateReport(f.vivran, { ...base, doWapsi: 'हाँ', h3Why: 'मुकदमा' }, f.keys),
    `वापसी उ0नि0 व दाखिला 01 अदद वाहन सम्बन्धित मु0अ0सं0 123/24 धारा 223 BNS\n\n${me} के वापस थाना आया। कार्य विवरण इस प्रकार है – मु0अ0सं0 123/24 धारा 223 BNS से सम्बन्धित दुर्घटनाकारक वाहन 01 अदद स्कार्पियो रंग सफेद, रजिस्ट्रेशन संख्या UP-___ को घटनास्थल से उचित व्यवस्था कर थाना हाजा लाया।${tail}`);
  const l = generateReport(f.vivran, { ...base, doWapsi: 'हाँ', h3Why: 'लावारिस' }, f.keys);
  assert.match(l, /^वापसी उ0नि0 व दाखिला 01 अदद लावारिस वाहन\n\n/);
  assert.ok(l.includes(`${me} के वापस थाना आया। कार्य विवरण इस प्रकार है – दौराने क्षेत्र भ्रमण ग्राम रामपुर के पास नहर पटरी पर 01 अदद मोटरसाइकिल रंग काला, रजिस्ट्रेशन संख्या UP-___ लावारिस हालत में खड़ा मिला, जिसके स्वामी के सम्बन्ध में आस-पास पूछताछ करने पर कोई जानकारी नहीं हो सकी, जिसे घटनास्थल से उचित व्यवस्था कर थाना हाजा लाया।${tail}`));
  const s2 = generateReport(f.vivran, { ...base, doWapsi: 'हाँ', h3Why: 'सुरक्षार्थ' }, f.keys);
  assert.match(s2, /^वापसी उ0नि0 व दाखिला 01 अदद वाहन सुरक्षार्थ\n\n/);
  assert.match(s2, /के वापस थाना आया। कार्य विवरण इस प्रकार है – दौराने क्षेत्र भ्रमण ग्राम ___ के पास ___ मार्ग पर हुई सड़क दुर्घटना/);
  // 2 vehicles → वाहनों
  assert.match(generateReport(f.vivran, { ...base, doWapsi: 'हाँ', h3Why: 'मुकदमा', h3Count: '02' }, f.keys), /वाहनों के दाखिला के सम्बन्ध में/);
  const k = (n: string) => f.keys.find((x: { key_name: string }) => x.key_name === n);
  assert.equal(k('h3Extra'), undefined);
  // गिनती = number box (owner): "3" → 03 + वाहनों; 2+ → "उक्त वाहनों को" in कहाँ खड़ा किया; 1 → एकवचन; 0 rejected
  assert.equal(k('h3Count').field_type, 'number');
  const three = generateReport(f.vivran, { ...base, doWapsi: 'हाँ', h3Why: 'मुकदमा', h3Count: '3' }, f.keys);
  assert.match(three, /^वापसी उ0नि0 व दाखिला 03 अदद वाहन सम्बन्धित/);
  // वाहन टिक (owner): opening "…दीगर कार्य सरकार मय NN अदद वाहन/वाहनों के वापस थाना आया।"
  assert.match(three, /दीगर कार्य सरकार मय 03 अदद वाहनों के वापस थाना आया। कार्य विवरण/);
  assert.match(three, /उक्त वाहनों को थाना परिसर में सुरक्षित स्थान पर खड़ा कराकर सन्तरी पहरा की निगरानी में रखा गया। वाहनों के दाखिला/);
  const one = generateReport(f.vivran, { ...base, doWapsi: 'हाँ', h3Why: 'मुकदमा', h3Count: '1' }, f.keys);
  assert.match(one, /दाखिला 01 अदद वाहन/);
  assert.match(one, /दीगर कार्य सरकार मय 01 अदद वाहन के वापस थाना आया।/);
  assert.match(one, /उक्त वाहन को थाना परिसर .* वाहन के दाखिला/);
  assert.match(generateReport(f.vivran, { ...base, doWapsi: 'हाँ', h3Why: 'लावारिस', h3Count: '12' }, f.keys), /दाखिला 12 अदद लावारिस वाहन[\s\S]*उक्त वाहनों को/);
});

test('{{if:A,B|…}} = any of the keys filled / ticked; {{ifnot:A,B|…}} = none (owner, विवेचना में परिवर्तन)', () => {
  assert.equal(generateReport('{{if:a,b|X}}{{ifnot:a,b|Y}}', { a: '', b: 'हाँ' }), 'X');
  assert.equal(generateReport('{{if:a,b|X}}{{ifnot:a,b|Y}}', { a: '', b: '' }), 'Y');
  assert.equal(generateReport('{{if:a|X}}', { a: 'क' }), 'X');
});

test('विवेचना में परिवर्तन v12 (owner): नाम प्रकाश में / नामजदगी गलत like वापसी; no bare "अग्रिम विवेचना" line for नामजदगी गलत alone', () => {
  const d = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  const f = d.formats.find((x: { id: string }) => x.id === 'sys-gd-fmt-vivechana-parivartan');
  assert.ok(!f.keys.some((k: { key_name: string }) => /Reason$/.test(k.key_name)));
  const AAD = f.keys.find((k: { key_name: string }) => k.key_name === 'Aadhar').default_value;
  const raj = { name: 'राज', relationType: 'पुत्र', fatherOrHusbandName: 'राम सेवक', fullAddress: 'बछरावां', mobile: '7380849580' };
  const mohan = { name: 'मोहन', relationType: 'पुत्र', fatherOrHusbandName: 'श्याम', fullAddress: 'अघौरा' };
  const base = { pad: 'उपनिरीक्षक', OfficerName: 'क', FIRNo: '1/26', Sections: '303(2)/352 BNS', Aadhar: AAD };
  const hata = generateReport(f.vivran, { ...base, doNaamHata: 'हाँ', NaamHata: JSON.stringify([mohan]) }, f.keys);
  assert.ok(hata.includes(`मुकदमा उपरोक्त ${AAD} नामजद मोहन पुत्र श्याम निवासी अघौरा की नामजदगी गलत पायी गयी है। अतः मुकदमा उपरोक्त से अभियुक्त मोहन पुत्र श्याम का नाम पृथक किया जाता है। विवरण विवेचना जरिये सीडी प्रेषित है। तस्करा अंकित किया गया।`), hata);
  assert.doesNotMatch(hata, /अग्रिम विवेचना/);
  const add = generateReport(f.vivran, { ...base, doNaamAdd: 'हाँ', NaamAdd: JSON.stringify([raj]) }, f.keys);
  assert.match(add, /अवलोकन से अभियुक्त राज पुत्र राम सेवक निवासी बछरावां का नाम प्रकाश में आया है। अभियोग की अग्रिम विवेचना बनाम अभियुक्त राज पुत्र राम सेवक नि0 बछरावां मो0 7380849580 के विरुद्ध संपादित की जाएगी।/);
  const all = generateReport(f.vivran, { ...base, doGhat: 'हाँ', GhatSection: '303(2) BNS', doNaamAdd: 'हाँ', NaamAdd: JSON.stringify([raj]), doNaamHata: 'हाँ', NaamHata: JSON.stringify([mohan]) }, f.keys);
  assert.match(all, /लोप किया जाता है। विवेचना से अभियुक्त राज .* प्रकाश में आया है। विवेचना से नामजद मोहन .* पृथक किया जाता है। अभियोग की अग्रिम विवेचना अंतर्गत धारा 352 BNS बनाम अभियुक्त राज .* के विरुद्ध संपादित की जाएगी।/);
  const typed = generateReport(f.vivran, { ...base, doNaamAdd: 'हाँ', NaamAdd: JSON.stringify([raj]), FurtherAgainst: 'अभियुक्त राज' }, f.keys);
  assert.match(typed, /अग्रिम विवेचना बनाम अभियुक्त राज में संपादित/);
  assert.doesNotMatch(hata + add + all + typed, /\{\{|\}\}/);
});

test('वापसी व दाखिला वाहन v9 (owner): no शस्त्र-कारतूस tick / line', () => {
  const d = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  const f = d.formats.find((x: { id: string }) => x.id === 'sys-gd-fmt-vahan-dakhila');
  assert.ok(!f.keys.some((k: { key_name: string }) => k.key_name === 'doShastra'));
  assert.doesNotMatch(f.vivran, /शस्त्र-कारतूस|doShastra/);
});

test('वापसी व दाखिला वाहन v10 (owner): = the वापसी उ0नि0 🚗 दाखिला वाहन part (मुकदमा / लावारिस / सुरक्षार्थ)', () => {
  const d = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  const f = d.formats.find((x: { id: string }) => x.id === 'sys-gd-fmt-vahan-dakhila');
  const v: Record<string, string> = {};
  for (const k of f.keys) v[k.key_name] = k.default_value && !/^(__|@)/.test(k.default_value) ? k.default_value : '';
  Object.assign(v, { pad: 'उपनिरीक्षक', OfficerName: 'क', h3FIR: '1/26', h3Sec: '281 BNS' });
  const m = generateReport(f.vivran, { ...v, h3Count: '2' }, f.keys);
  assert.match(m, /^वापसी उ0नि0 व दाखिला 02 अदद वाहन सम्बन्धित मु0अ0सं0 1\/26 धारा 281 BNS\n\nइस समय मैं उ0नि0 क रवानाशुदा/);
  assert.match(m, /दीगर कार्य सरकार मय 02 अदद वाहनों के वापस थाना आया। कार्य विवरण इस प्रकार है – मु0अ0सं0 1\/26 धारा 281 BNS से सम्बन्धित .* उक्त वाहनों को .* वाहनों के दाखिला के सम्बन्ध में हे0मो0 को अवगत कराया गया। विस्तृत विवरण जरिये सीडी प्रेषित किया जाएगा।$/);
  assert.match(generateReport(f.vivran, { ...v, h3Why: 'लावारिस' }, f.keys), /^वापसी उ0नि0 व दाखिला 01 अदद लावारिस वाहन/);
  assert.match(generateReport(f.vivran, { ...v, h3Why: 'सुरक्षार्थ' }, f.keys), /^वापसी उ0नि0 व दाखिला 01 अदद वाहन सुरक्षार्थ/);
  assert.ok(!f.keys.some((k: { key_name: string }) => ['Vehicles', 'WapsiKaam', 'From', 'Lana'].includes(k.key_name)));
});

test('PRV उभय / एकपक्षीय: क्या करने लगे / आपने क्या किया / गिरफ्तारी की सूचना boxes (owner) — defaults print the old text, empty leaves the sentence out', () => {
  const d = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  const two = JSON.stringify([P('संगीता', 'रामदेव', '45'), P('रामू', 'रामदेव', '25')]);
  for (const id of ['sys-fmt-bnss170-prv-ubhay', 'sys-fmt-bnss170-prv']) {
    const f = d.formats.find((x: { id: string }) => x.id === id);
    const v: Record<string, string> = { pad: 'उपनिरीक्षक', OfficerName: 'जीतेश', village: 'अघौरा', ArrestTime: '13.30', InformedTo: 'परिजनों', Matter: 'जमीन को लेकर विवाद है।' };
    for (const k of f.keys) if (k.field_type === 'person_group') v[k.key_name] = two; else if (k.default_value && !(k.key_name in v)) v[k.key_name] = k.default_value;
    const out = generateReport(f.vivran, v, f.keys);
    if (id.endsWith('ubhay')) {
      assert.match(out, /के मध्य जमीन को लेकर विवाद है। पूछताछ के दौरान दोनों पक्ष तेज-तेज आवाज में .* होने लगे। मुझ उपनिरीक्षक द्वारा उभय पक्षों को काफी समझाया-बुझाया गया, .* धमकी देने लगे। क्षेत्र में परिशान्ति/);
      assert.match(out, /पालन किया गया। गिरफ्तारी की सूचना अभियुक्तगण के परिजनों को दी गयी।/);
      assert.equal(f.keys.find((k: { key_name: string }) => k.key_name === 'InformedTo'), undefined);
    } else {
      assert.match(out, /की जा रही थी। पूछताछ के दौरान 1\.संगीता पुत्र रामदेव 2\.रामू पुत्र रामदेव उपरोक्त तेज-तेज आवाज में चिल्लाते हुए कॉलर पर .* होने लगे। मुझ उपनिरीक्षक द्वारा उन्हें काफी समझाया-बुझाया गया, परन्तु वे नहीं माने। क्षेत्र में/);
      assert.match(out, /गिरफ्तारी की सूचना उक्त अभियुक्तगण के परिजनों को दी गयी।/);
    }
    const empty = generateReport(f.vivran, { ...v, Behaviour: '', OurAction: '' }, f.keys);
    assert.doesNotMatch(empty, /आमादा फौजदारी|समझाया-बुझाया|\{\{/, id);
    assert.match(empty, /(की जा रही थी।|विवाद है।) क्षेत्र में परिशान्ति/, id);
    // form order: the new boxes right after विवाद / अभियुक्त
    const order = [...f.keys].sort((a: { sort_order: number }, b: { sort_order: number }) => a.sort_order - b.sort_order).map((k: { key_name: string }) => k.key_name);
    const at = order.indexOf('Behaviour');
    assert.equal(order[at - 1], id.endsWith('ubhay') ? 'Matter' : 'Accused', id);
    assert.equal(order[at + 1], 'OurAction', id);
  }
});

test('170 formats: "… बजे हिरासत पुलिस में लिया गया।" everywhere — no धारा in that line (owner)', () => {
  const d = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  let n = 0;
  for (const f of d.formats) {
    assert.ok(!/BNSS हिरासत पुलिस/.test(f.vivran), f.id);
    n += f.vivran.split('बजे हिरासत पुलिस में लिया गया।').length - 1;
  }
  assert.equal(n, 3); // क्षेत्र भ्रमण (3) and थाने पर मुकदमा / प्रार्थना पत्र (3) now print the 6 GD खाने instead
});

test('170 उभय formats (owner): each 170 letter takes into custody ONLY its own पक्ष', () => {
  const d = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  for (const id of ['sys-fmt-bnss170-prv-ubhay']) { // प्रार्थना पत्र उभय = थाने पर 6 खाने now (own test)
    const f = d.formats.find((x: { id: string }) => x.id === id);
    assert.ok(!/उपरोक्त व द्वितीय पक्ष के \{\{secondpartyDetail#short\}\} उपरोक्त को समय/.test(f.vivran), id);
    const letters = f.vivran.split('[[पत्र]]');
    const one = letters.find((l: string) => l.includes('( बनाम- प्रथम पक्ष )'));
    const two = letters.find((l: string) => l.includes('( बनाम- द्वितीय पक्ष )'));
    assert.ok(one.includes('चारा न देख प्रथम पक्ष के {{firstpartyDetails#short}} उपरोक्त को समय करीब {{ArrestTime}} बजे हिरासत पुलिस में लिया गया।'), id);
    assert.ok(two.includes('चारा न देख द्वितीय पक्ष के {{secondpartyDetail#short}} उपरोक्त को समय करीब {{ArrestTime}} बजे हिरासत पुलिस में लिया गया।'), id);
  }
});

test('170 उभय formats (owner): गिरफ्तारी की सूचना = 2 required boxes, प्रथम पक्ष → letter 1, द्वितीय पक्ष → letter 2', () => {
  const d = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  for (const [id, a, b] of [['sys-fmt-bnss170-prv-ubhay', 'InformLine', 'InformLine2']]) { // प्रार्थना पत्र उभय: खाना 3 holds the सूचना now
    const f = d.formats.find((x: { id: string }) => x.id === id);
    const k = (n: string) => f.keys.find((x: { key_name: string }) => x.key_name === n);
    assert.equal(k(a).is_required, 1, id); assert.equal(k(b).is_required, 1, id);
    assert.equal(k(b).sort_order, k(a).sort_order + 1, id);
    assert.ok(!f.vivran.includes(`{{if:${a}`), id);
    const letters = f.vivran.split('[[पत्र]]');
    const one = letters.find((l: string) => l.includes('( बनाम- प्रथम पक्ष )'));
    const two = letters.find((l: string) => l.includes('( बनाम- द्वितीय पक्ष )'));
    assert.ok(one.includes(`{{${a}}}`) && !one.includes(`{{${b}}}`), id);
    assert.ok(two.includes(`{{${b}}}`) && !two.includes(`{{${a}}}`), id);
  }
});

test('183 बयान (owner): "… का बयान अन्तर्गत धारा 180 बीएनएसएस में दर्ज किया जा चुका है।" — no मेडिकल परीक्षण part, doMedical tick gone', () => {
  const d = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  const f = d.formats.find((x: { id: string }) => x.id === 'sys-fmt-bayan-183-patra');
  assert.ok(!JSON.stringify(f).includes('doMedical'));
  assert.ok(!f.vivran.includes('मेडिकल परीक्षण व'));
  assert.ok(f.vivran.includes('{{if:VAge| उम्र {{VAge}}}}** का बयान अन्तर्गत धारा {{if:Law=बीएनएसएस|180 बीएनएसएस}}'));
});

test('183 बयान v12 (owner): the "प्रथम बयान" line and its box are gone', () => {
  const d = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  const f = d.formats.find((x: { id: string }) => x.id === 'sys-fmt-bayan-183-patra');
  const all = JSON.stringify(f);
  assert.ok(!all.includes('FirstLine') && !all.includes('doFirst') && !f.vivran.includes('प्रथम बयान'));
  assert.ok(f.vivran.includes('दर्ज कराने हेतु अनुमति** प्रदान करने की कृपा करें।\n[[समापन]]'));
});

test('183 बयान v14 (owner): all 3 letters close "अतः प्रार्थना-पत्र सादर सेवा में प्रेषित है।" (CWC was "सादर।")', () => {
  const d = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  const f = d.formats.find((x: { id: string }) => x.id === 'sys-fmt-bayan-183-patra');
  assert.ok(!f.vivran.includes('[[समापन]] सादर।') && !f.vivran.includes('रिपोर्ट सादर सेवा'));
  assert.equal(f.vivran.split('[[समापन]] अतः प्रार्थना-पत्र सादर सेवा में प्रेषित है।').length - 1, 3);
});

test('GD वापसी 170 (owner, v35): 6 खाने in order, each its own paragraph; names + "चारों" from the cards («…» marks)', () => {
  const d = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  const f = d.formats.find((x: { id: string }) => x.id === 'sys-gd-fmt-wapsi');
  const v: Record<string, string> = {};
  for (const k of f.keys) v[k.key_name] = k.default_value && !/^(__|@)/.test(k.default_value) ? k.default_value : '';
  v.OfficerName = 'जीतेश सिंह';
  const P = (name: string, father: string, addr: string) => ({ name, relationType: 'पुत्र', fatherOrHusbandName: father, age: '20', fullAddress: addr, gender: 'पुरुष' });
  const four = JSON.stringify([P('शिवम यादव', 'सूरज कुमार', 'ग्राम असरेन्दा'), P('हरिकेश', 'ब्रजेश यादव', 'ग्राम पठानगांव'), P('विजय', 'छोटेलाल', 'ग्राम शम्भूखेड़ा'), P('दुर्गेश', 'श्रीकांत यादव', 'ग्राम पठानगांव')]);
  const base = { ...v, Hamrah: 'का0 रामसनेही', h2: 'हाँ', h2Kita: '02', h2Names: four };
  const w = generateReport(f.vivran, base, f.keys);
  assert.match(w, /^वापसी उ0नि0 व दाखिला 04 नफर अभियुक्तगण अन्तर्गत धारा 170 बीएनएसएस\n\nइस समय मैं उ0नि0 जीतेश सिंह मय हमराह का0 रामसनेही के रवानाशुदा रो0आम तारीखी इमरोजा से बाद देखभाल क्षेत्र, चेकिंग संदिग्ध व्यक्ति व वाहन, रोकथाम जुर्म जरायम, जांच पेण्डिंग विवेचना, तलाश वांछित वारण्टी एवं अन्य दीगर कार्य सरकार क्षेत्र भ्रमण में मामूर था कि दौराने क्षेत्र भ्रमण पीआरवी के माध्यम से सूचना प्राप्त हुई कि ग्राम ……… में/);
  assert.match(w, /मारपीट करने पर आमादा हैं।\n\nउक्त सूचना पर तत्काल मौके पर पहुंचा/);
  assert.match(w, /संभव नहीं हो सका।\n\nअतः धारा 170 बीएनएसएस .* उपरोक्त व्यक्तियों 1\. शिवम यादव पुत्र सूरज कुमार उम्र करीब 20 वर्ष निवासी ग्राम असरेन्दा, 2\. हरिकेश पुत्र ब्रजेश यादव उम्र करीब 20 वर्ष निवासी ग्राम पठानगांव, 3\. विजय .* तथा 4\. दुर्गेश पुत्र श्रीकांत यादव उम्र करीब 20 वर्ष निवासी ग्राम पठानगांव को समय करीब ……… बजे/);
  assert.match(w, /का पालन किया गया।\n\nथाना वापसी पर गिरफ्तारशुदा चारों व्यक्तियों की जामा तलाशी/);
  assert.match(w, /\n\nइसके उपरान्त गिरफ्तारशुदा व्यक्तियों को सरकारी कम्बल .*\n\nगिरफ्तारी एवं चालानी कार्यवाही .* प्रस्तुत करना सुनिश्चित करें।$/);
  assert.doesNotMatch(w, /«|»|\{\{|के जेर निगरानी|के वापस थाना आया|कार्य विवरण/);
  // 1 person: no "1.", «गिनती» and its space go
  const one = generateReport(f.vivran, { ...base, h2Names: JSON.stringify([P('रामू', 'श्याम', 'ग्राम अ')]) }, f.keys);
  assert.match(one, /उपरोक्त व्यक्तियों रामू पुत्र श्याम उम्र करीब 20 वर्ष निवासी ग्राम अ को समय/);
  assert.match(one, /थाना वापसी पर गिरफ्तारशुदा व्यक्तियों की/);
  // another work → "कार्य विवरण इस प्रकार है –" after box 6
  const more = generateReport(f.vivran, { ...base, doBeat: 'हाँ' }, f.keys);
  assert.match(more, /प्रस्तुत करना सुनिश्चित करें। कार्य विवरण इस प्रकार है – अपने बीट क्षेत्र में/);
  // an empty box is left out; box 1 empty → "…के वापस थाना आया।"
  const gap = generateReport(f.vivran, { ...base, h2R1: '', h2R5: '' }, f.keys);
  assert.match(gap, /दीगर कार्य सरकार के वापस थाना आया।\n\nउक्त सूचना/);
  assert.doesNotMatch(gap, /इसके उपरान्त/);
  // a typed "{{" in a box stays as typed
  assert.match(generateReport(f.vivran, { ...base, h2R6: 'क {{OfficerName}}' }, f.keys), /\n\nक \{\{OfficerName\}\}$/);
  assert.deepEqual(f.keys.filter((k: { key_name: string }) => /^h2R\d$/.test(k.key_name)).map((k: { label: string }) => k.label.slice(0, 2)), ['1.', '2.', '3.', '4.', '5.', '6.']);
  assert.ok(!f.keys.some((k: { key_name: string }) => ['h2Jama', 'h2Vivran', 'h2Suchna'].includes(k.key_name)));
});

test('GD वापसी h6 मुकदमे में दाखिला (owner): हैडिंग / वापसी लाइन "01 नफर … मय 01 किता गिरफ्तारी मेमो" + 3 खाने', () => {
  const d = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  const f = d.formats.find((x: { id: string }) => x.id === 'sys-gd-fmt-wapsi');
  const v: Record<string, string> = {};
  for (const k of f.keys) v[k.key_name] = k.default_value && !/^(__|@)/.test(k.default_value) ? k.default_value : '';
  v.OfficerName = 'जीतेश सिंह';
  for (const k of ['h6Vivran', 'h6Mal']) v[k] = v[k].replace(/\{\{OfficerName\}\}/g, 'जीतेश सिंह').replace('{{PoliceStation}}', 'बछरावाँ').replace('{{District}}', 'रायबरेली');
  const one = JSON.stringify([{ name: 'बसन्त', relationType: 'पुत्र', fatherOrHusbandName: 'स्व0 शंकर', fullAddress: 'ग्राम पश्चिमगांव', age: '34', gender: 'पुरुष' }]);
  const base = { ...v, h6: 'हाँ', h6Names: one, h6FIR: '548/2024', h6Sec: '115(2)/352 BNS', h6Mal: '80 रुपये चिटबन्दीशुदा थाना बछरावाँ जनपद रायबरेली' };
  // वापसी चालू
  const w = generateReport(f.vivran, base, f.keys);
  assert.match(w, /^वापसी उ0नि0 व दाखिला 01 नफर अभियुक्त सम्बन्धित मु0अ0सं0 548\/2024 धारा 115\(2\)\/352 BNS\n/);
  assert.match(w, /दीगर कार्य सरकार मय 01 नफर अभियुक्त सम्बन्धित मु0अ0सं0 548\/2024 धारा 115\(2\)\/352 BNS मय 01 किता गिरफ्तारी मेमो, अभियुक्त की जामा तलाशी से प्राप्त 80 रुपये चिटबन्दीशुदा थाना बछरावाँ जनपद रायबरेली के वापस थाना आया। कार्य विवरण इस प्रकार है – अभियुक्त की बाद लिवाने जामा तलाशी/);
  assert.doesNotMatch(w, /\{\{|दाखिल हवालात किया गया/);
  // वापसी, boxes empty → old short sentence; h6Mal empty → no जामा तलाशी part
  const w2 = generateReport(f.vivran, { ...base, h6Jama: '', h6Vivran: '', h6Suchna: '', h6Mal: '' }, f.keys);
  assert.match(w2, /मय 01 किता गिरफ्तारी मेमो के वापस थाना आया। कार्य विवरण इस प्रकार है – मु0अ0सं0 548\/2024 धारा 115\(2\)\/352 BNS से सम्बन्धित गिरफ्तारशुदा 01 नफर अभियुक्त बसन्त/);
});

test('170 क्षेत्र भ्रमण (owner): पत्र = खाने 1–3, last sheet "वापसी का GD प्रारूप" = खाने 1–6; रवानगी 2 तरीके; उभय names per letter', async () => {
  const P2 = (await import('../src/lib/printLayout.ts'));
  const d = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  const A = (name: string, father: string, age: string) => ({ ...P(name, father, age), fullAddress: 'ग्राम अघौरा थाना सलोन जनपद रायबरेली' });
  const W = 'देखभाल क्षेत्र, चेकिंग संदिग्ध व्यक्ति व वाहन, रोकथाम जुर्म जरायम, जांच पेण्डिंग विवेचना, तलाश वांछित वारण्टी एवं अन्य दीगर कार्य सरकार';
  for (const id of ['sys-fmt-bnss170-kshetra-ek', 'sys-fmt-bnss170-kshetra']) {
    const ub = id === 'sys-fmt-bnss170-kshetra';
    const f = d.formats.find((x: { id: string }) => x.id === id);
    const names = f.keys.map((k: { key_name: string }) => k.key_name);
    for (const gone of ['Purpose', 'Matter', 'Advice', 'ArrestTime', 'InformedTo', 'InformedTo2']) assert.ok(!names.includes(gone), `${id} ${gone}`);
    const order = [...f.keys].sort((a: { sort_order: number }, b: { sort_order: number }) => a.sort_order - b.sort_order).map((k: { key_name: string }) => k.key_name);
    assert.deepEqual(order.slice(order.indexOf('Kr1'), order.indexOf('Kr1') + 11), ['Kr1', 'Kr2', 'Kr3', 'Kr4', 'Kr5', 'Kr6', 'Remand', 'Hamrah', 'RawangiMode', 'RawangiNo', 'RawangiDate'], id);
    const v: Record<string, string> = { Magistrate: 'उप जिला मजिस्ट्रेट', Tehsil: 'सलोन', village: 'अघौरा', pad: 'उपनिरीक्षक', OfficerName: 'जीतेश सिंह', PoliceStation: 'सलोन', District: 'रायबरेली',
      Hamrah: 'का0 राम सिंह, का0 अजय यादव', RawangiMode: 'रपट संख्या व दिनांक', RawangiNo: '52', RawangiDate: '2026-03-12', Remand: '' };
    for (const k of f.keys) if (/^Kr\d$/.test(k.key_name)) v[k.key_name] = k.default_value;
    const one = [A('रामू', 'श्याम लाल', '35'), A('सुरेश', 'राम प्रसाद', '40')], two = [A('मोहन', 'हरि राम', '30'), A('सोहन', 'हरि राम', '28')];
    if (ub) { v.firstpartyDetails = JSON.stringify(one); v.secondpartyDetail = JSON.stringify(two); } else v.Accused = JSON.stringify(one);
    const marked = generateReport(f.vivran, v, f.keys, { keepMarkers: true });
    assert.doesNotMatch(marked, /\{\{|\}\}|«|»/, id);
    const sheets = marked.split('[[पत्र]]');
    assert.equal((P2.renderTextForPrint(marked).match(/class="doc-letter"/g) ?? []).length, ub ? 5 : 3, id);
    const gd = sheets[sheets.length - 1];
    assert.match(gd, /^\n\[\[बीच\]\] वापसी का GD प्रारूप\n/, id);
    const n = ub ? '04' : '02';
    assert.ok(gd.includes(`इस समय मैं उ0नि0 जीतेश सिंह मय हमराह का0 राम सिंह, का0 अजय यादव के रवानाशुदा रो0आम रपट संख्या 52 दिनांक 12.03.2026 से बाद ${W} मय गिरफ्तारशुदा व्यक्ति ${n} नफर मय ${ub ? '02' : '01'} किता चालानी 170/126/135 BNSS व ${n} किता गिरफ़्तारी मेमो के थाना हाजा उपस्थित आया। कार्य विवरण व गिरफ़्तारी विवरण इस प्रकार है – मैं उ0नि0 जीतेश सिंह मय हमराह का0 राम सिंह, का0 अजय यादव के रवानाशुदा रो0आम रपट संख्या 52 दिनांक 12.03.2026 से ${W} क्षेत्र भ्रमण में मामूर था कि दौराने क्षेत्र भ्रमण पीआरवी के माध्यम से सूचना प्राप्त हुई कि ग्राम अघौरा में `), id);
    const all = ub ? '1. रामू पुत्र श्याम लाल उम्र करीब 35 वर्ष निवासी ग्राम अघौरा थाना सलोन जनपद रायबरेली, 2. सुरेश पुत्र राम प्रसाद उम्र करीब 40 वर्ष निवासी ग्राम अघौरा थाना सलोन जनपद रायबरेली, 3. मोहन पुत्र हरि राम उम्र करीब 30 वर्ष निवासी ग्राम अघौरा थाना सलोन जनपद रायबरेली तथा 4. सोहन'
      : '1. रामू पुत्र श्याम लाल उम्र करीब 35 वर्ष निवासी ग्राम अघौरा थाना सलोन जनपद रायबरेली तथा 2. सुरेश पुत्र राम प्रसाद उम्र करीब 40 वर्ष निवासी ग्राम अघौरा थाना सलोन जनपद रायबरेली को समय करीब';
    assert.ok(gd.includes(`उपरोक्त व्यक्तियों ${all}`), id);
    assert.ok(gd.includes(`थाना वापसी पर गिरफ्तारशुदा ${ub ? 'चारों' : 'दोनों'} व्यक्तियों`), id);
    assert.ok(gd.includes(ub ? 'तथा दोनों चालानी रिपोर्ट' : 'तथा चालानी रिपोर्ट सम्बन्धित'), id);
    assert.equal(gd.split('\n\n').length, 7, id); // heading + 6 paragraphs
    // letters: only खाने 1–3, own पक्ष names; 4–6 only in the GD
    const letters = sheets.filter((s: string) => s.includes('रिपोर्ट चालानी अन्तर्गत धारा 170/126/135'));
    assert.equal(letters.length, ub ? 2 : 1, id);
    letters.forEach((l: string, i: number) => {
      assert.ok(l.includes(`सादर अवगत कराना है कि मैं उपनिरीक्षक जीतेश सिंह मय हमराह का0 राम सिंह, का0 अजय यादव के थाना हाजा से रवाना होकर ${W} क्षेत्र भ्रमण में मामूर था`), id);
      assert.ok(!l.includes('जामा तलाशी') && !l.includes('हवालात') && !l.includes('हेड मोहर्रिर'), id);
      const names = (i === 0 ? one : two).map((p) => p.name);
      assert.match(l, new RegExp(`उपरोक्त व्यक्तियों 1\\. ${names[0]} .* तथा 2\\. ${names[1]} .* को समय करीब`), id);
      if (ub) assert.ok(!l.includes(`उपरोक्त व्यक्तियों 1. ${(i === 0 ? two : one)[0].name}`), id);
      assert.match(l, /पालन किया गया।\n\nअतः माननीय न्यायालय से निवेदन है कि/, id);
    });
    // तरीका 2, no हमराह, empty 4–6
    const t2 = generateReport(f.vivran, { ...v, RawangiMode: 'तारीखी इमरोजा', Hamrah: '', Kr4: '', Kr5: '', Kr6: '' }, f.keys, { keepMarkers: true });
    const gd2 = t2.split('[[पत्र]]').pop()!;
    assert.ok(gd2.includes(`इस समय मैं उ0नि0 जीतेश सिंह रवानाशुदा रो0आम तारीखी इमरोजा से बाद ${W} मय`), id);
    assert.ok(gd2.includes(`इस प्रकार है – मैं उ0नि0 जीतेश सिंह रवानाशुदा रो0आम तारीखी इमरोजा से ${W} क्षेत्र`), id);
    assert.ok(!t2.includes('मय हमराह') && !t2.includes('रपट संख्या') && !gd2.includes('जामा तलाशी'), id);
    assert.equal(gd2.split('\n\n').length, 4, id);
    // रपट संख्या / दिनांक boxes show only for तरीका 1, side by side, filled from the open रवानगी GD
    const ro = (n: string) => JSON.parse(f.keys.find((k: { key_name: string }) => k.key_name === n).dropdown_options);
    assert.equal(ro('RawangiNo').showIf, 'RawangiMode=रपट संख्या व दिनांक'); assert.equal(ro('RawangiDate').showIf, 'RawangiMode=रपट संख्या व दिनांक');
    assert.equal(ro('RawangiNo').row, ro('RawangiDate').row); assert.equal(ro('RawangiDate').dateFormat, 'dd.mm.yyyy');
  }
});

test('{{A+B#…}} joins two groups (numbered on, counted together); markSets give one box a copy per letter', () => {
  const keys = [
    { key_name: 'a', label: 'a', field_type: 'person_group' }, { key_name: 'b', label: 'b', field_type: 'person_group' },
    { key_name: 'box', label: 'x', field_type: 'multiline', dropdown_options: JSON.stringify({ marks: { '«N»': '{{a#numc}}' }, markSets: { p2: { '«N»': '{{b#numc}}' }, all: { '«N»': '{{a+b#numc}}' } } }) },
  ] as never;
  const v = { a: JSON.stringify([P('क', 'ख', '30')]), b: JSON.stringify([P('ग', 'घ', '20'), { name: '' }, P('च', 'छ', '25')]), box: 'लोग «N» पकड़े' };
  assert.equal(generateReport('{{a+b#cnt}} | {{a+b#all}} | {{a+b#n|एक|कई}}', v, keys), '03 | तीनों | कई');
  const out = generateReport('{{box}}\n{{box__p2}}\n{{box__all}}', v, keys);
  const [l1, l2, l3] = out.split('\n');
  assert.match(l1, /^लोग क पुत्र ख .* पकड़े$/);
  assert.match(l2, /^लोग 1\. ग .* तथा 2\. च .* पकड़े$/);
  assert.match(l3, /^लोग 1\. क .*, 2\. ग .* तथा 3\. च .* पकड़े$/);
  assert.equal(generateReport('{{box__p2}}', { ...v, box: 'बिना निशान' }, keys), 'बिना निशान');
});

test('{{Key#niumr}} (owner, 170 थाने पर तस्करा GD): name, father, then निवासी <addr> उम्र करीब N वर्ष; one person no "1."', () => {
  const keys = [{ key_name: 'a', label: 'a', field_type: 'person_group' }] as never;
  const one = { a: JSON.stringify([P('नितेश', 'श्री कृष्ण', '24')]) };
  assert.match(generateReport('{{a#niumr}}', one, keys), /^नितेश पुत्र श्री कृष्ण निवासी .+ उम्र करीब 24 वर्ष$/);
  const two = { a: JSON.stringify([P('क', 'ख', '30'), P('ग', 'घ', '20')]) };
  assert.match(generateReport('{{a#niumr}}', two, keys), /^1\. क पुत्र ख निवासी .+ उम्र करीब 30 वर्ष तथा 2\. ग पुत्र घ निवासी .+ उम्र करीब 20 वर्ष$/);
});

test('{{Key#ladyhelp}} / #ladyjama / #hawalat (owner, अभियुक्ता के लिए महिला अधिकारी)', () => {
  const keys = [{ key_name: 'a', label: 'a', field_type: 'person_group' }] as never;
  const man = P('नितेश', 'श्री कृष्ण', '24');
  const woman = { ...P('सुनीता', 'रामू', '32'), relationType: 'पत्नी', gender: 'female', ladyCop: 'म0का0 रेखा' };
  const r = (tpl: string, list: unknown[]) => generateReport(tpl, { a: JSON.stringify(list) }, keys);
  assert.equal(r('{{a#ladyhelp}}', [man]), '');
  assert.equal(r('{{a#hawalat}}', [man]), 'हवालात मर्दाना');
  assert.equal(r('{{a#ladyhelp}}', [woman]), 'म0का0 रेखा की मदद से');
  assert.equal(r('{{a#ladyjama}}', [woman]), 'म0का0 रेखा द्वारा');
  assert.equal(r('{{a#hawalat}}', [woman]), 'हवालात महिला');
  assert.equal(r('{{a#ladyhelp}}', [man, woman]), '(अभियुक्ता सुनीता को म0का0 रेखा की मदद से)');
  assert.equal(r('{{a#ladyjama}}', [man, woman]), '(अभियुक्ता सुनीता की म0का0 रेखा द्वारा)');
  assert.equal(r('{{a#hawalat}}', [man, woman]), 'हवालात मर्दाना व हवालात महिला');
});

test('170 थाने पर (owner; मुकदमा v12, प्रार्थना पत्र v10, उभय v15): 6 खाने, "तस्करा का GD प्रारूप" sheet, no मौके / थाना वापसी, महिला अधिकारी from the card', () => {
  const d = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  const man = P('नितेश', 'श्री कृष्ण', '24');
  const woman = { ...P('सुनीता', 'रामू', '32'), relationType: 'पत्नी', gender: 'महिला', ladyCop: 'म0का0 रेखा' };
  for (const id of ['sys-fmt-bnss170-mukadma', 'sys-fmt-bnss170-prarthna', 'sys-fmt-bnss170-prarthna-ubhay']) {
    const f = d.formats.find((x: { id: string }) => x.id === id);
    const ub = id.endsWith('ubhay');
    const has = (n: string) => f.keys.some((k: { key_name: string }) => k.key_name === n);
    for (const n of ['GdStart', 'Kr1', 'Kr2', 'Kr3', 'Kr4', 'Kr5', 'Kr6']) {
      assert.ok(has(n), `${id} ${n}`);
      assert.equal(JSON.parse(f.keys.find((k: { key_name: string }) => k.key_name === n).dropdown_options).onePara, true, `${id} ${n}`);
    }
    for (const n of ['ArrestTime', 'InformedTo', 'InformLine', 'Matter', 'Behaviour', 'OurAction']) assert.ok(!has(n), `${id} ${n}`);
    for (const k of f.keys) {
      if (k.field_type === 'person_group') assert.ok(JSON.parse(k.dropdown_options).ladyCop?.label, `${id} ${k.key_name}`);
      if (/^Kr|GdStart/.test(k.key_name)) assert.doesNotMatch(k.default_value, /मौके|थाना वापसी|\n/, `${id} ${k.key_name}`);
    }
    assert.equal(f.keys.find((k: { key_name: string }) => k.key_name === 'Kr1').label, '1. थाने पर उपस्थिति');
    assert.match(f.vivran, /\[\[बीच\]\] तस्करा का GD प्रारूप[\s\S]*\[\[विवरण सीधा\]\] \{\{GdStart\}\} \{\{Kr1\}\}/);
    const run = (people: unknown[], second?: unknown[]) => {
      const v: Record<string, string> = { pad: 'उपनिरीक्षक', OfficerName: 'धर्मेन्द्र', FIRNO: '245/2026', SECTION: '115(2) बीएनएस', Complainant: 'वादी राम', Applicant: 'रंजना', Avedak: 'आवेदिका' };
      for (const k of f.keys) {
        if (k.field_type === 'person_group') v[k.key_name] = JSON.stringify(k.key_name === 'secondpartyDetail' ? (second ?? [P('मोहन', 'हरि', '30')]) : people);
        else if (!(k.key_name in v) && k.default_value && !String(k.default_value).startsWith('@')) v[k.key_name] = k.default_value;
      }
      const out = generateReport(f.vivran, v, f.keys);
      assert.doesNotMatch(out, /\{\{|«|मौके पर पहुंचा|थाना वापसी/, id);
      return out;
    };
    const m = run([man]);
    assert.match(m, /हवालात मर्दाना में/, id);
    assert.doesNotMatch(m, /की मदद से|हवालात महिला/, id);
    assert.match(m, /थाना हाजा पर ही गिरफ्तारशुदा/, id);
    if (!ub) {
      const w = run([woman]);
      assert.match(w, /सुनीता पत्नी रामू [^।]*को म0का0 रेखा की मदद से समय करीब/, id);
      assert.match(w, /जामा तलाशी म0का0 रेखा द्वारा नियमानुसार/, id);
      assert.match(w, /हवालात महिला में/, id);
      const x = run([man, woman]);
      assert.match(x, /\(अभियुक्ता सुनीता को म0का0 रेखा की मदद से\) समय करीब/, id);
      assert.match(x, /हवालात मर्दाना व हवालात महिला में/, id);
    } else {
      // only the second पक्ष has a woman: letter 1 says nothing, letter 2 and the GD name her
      const out = run([man], [woman]);
      const [l1, l2] = out.split('( बनाम- द्वितीय पक्ष )');
      assert.doesNotMatch(l1, /की मदद से/);
      assert.match(l2, /म0का0 रेखा की मदद से/);
      assert.match(out.slice(out.indexOf('तस्करा का GD प्रारूप')), /\(अभियुक्ता सुनीता को म0का0 रेखा की मदद से\)/);
    }
  }
});
