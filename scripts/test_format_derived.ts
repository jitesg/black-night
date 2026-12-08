import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countFromOf, deriveFormatValues, followCount, groupCardCount, paharFromTime } from '../src/lib/formatDerived.ts';

test('पहर from time', () => {
  assert.equal(paharFromTime('05.00'), 'सुबह');
  assert.equal(paharFromTime('10.59'), 'सुबह');
  assert.equal(paharFromTime('11:00'), 'दिन');
  assert.equal(paharFromTime('15.45'), 'दिन');
  assert.equal(paharFromTime('16.00'), 'शाम');
  assert.equal(paharFromTime('18.59'), 'शाम');
  assert.equal(paharFromTime('19.00'), 'रात');
  assert.equal(paharFromTime('02.10'), 'रात');
  assert.equal(paharFromTime('24'), 'रात');
  assert.equal(paharFromTime(''), '');
  assert.equal(paharFromTime('करीब'), '');
});

const keys = [
  { key_name: 'T', field_type: 'text' },
  { key_name: 'P', field_type: 'dropdown', dropdown_options: '{"options":["समय से","सुबह","दिन","शाम","रात"],"paharFrom":"T"}' },
  { key_name: 'Accused', field_type: 'item_group', dropdown_options: '{"columns":[{"key":"name"},{"key":"mahila","type":"check"}]}' },
  { key_name: 'JT', field_type: 'item_group', dropdown_options: '{"columns":[{"key":"by"},{"key":"who","type":"ref","ref":"Accused"},{"key":"how"}]}' },
];

test('पहर filled only when empty / "समय से"', () => {
  assert.equal(deriveFormatValues({ T: '21.30', P: '' }, keys).P, 'रात');
  assert.equal(deriveFormatValues({ T: '21.30', P: 'समय से' }, keys).P, 'रात');
  assert.equal(deriveFormatValues({ T: '21.30', P: 'शाम' }, keys).P, 'शाम');
});

test('picked person fields copied', () => {
  const v = deriveFormatValues({
    Accused: JSON.stringify([{ name: 'रामू', mahila: '' }, { name: 'सुमन', mahila: 'हाँ' }]),
    JT: JSON.stringify([{ by: 'का0 अमित', who: 'सुमन', how: 'x' }, { by: 'का0 ब', who: 'कोई और', how: 'y' }]),
  }, keys);
  const rows = JSON.parse(v.JT);
  assert.equal(rows[0].who_mahila, 'हाँ');
  assert.equal(rows[0].who_name, 'सुमन');
  assert.equal(rows[1].who_mahila, undefined);
});

test('input not changed', () => {
  const input = { T: '07.00', P: '' };
  deriveFormatValues(input, keys);
  assert.equal(input.P, '');
});

test('endWith adds the danda once', () => {
  const k = [{ key_name: 'JT', field_type: 'item_group', dropdown_options: '{"columns":[{"key":"how","endWith":"।"}]}' }];
  const rows = JSON.parse(deriveFormatValues({ JT: JSON.stringify([{ how: 'नोट मिले' }, { how: 'नोट मिले। ' }, { how: 'x.' }, { how: '' }]) }, k).JT);
  assert.deepEqual(rows.map((r: { how: string }) => r.how), ['नोट मिले।', 'नोट मिले।', 'x।', '']);
});

test('flags, fallback, groupInto', () => {
  const k = [
    { key_name: 'Accused', field_type: 'item_group', dropdown_options: '{"columns":[{"key":"name"}]}' },
    { key_name: 'Items', field_type: 'item_group', dropdown_options: JSON.stringify({
      columns: [{ key: 'who', type: 'ref', ref: 'Accused' }, { key: 'what' }, { key: 'from' },
        { key: 'kind', type: 'choice', flags: { isCase: 'मुकदमे का माल', isOwn: 'अपनी चीज़' } }, { key: 'case', fallback: 'FIRNo' }],
      groupInto: { key: 'Accused', match: 'who', by: 'name', field: 'found', row: '{from} से {what}', sep: ' व ' } }) },
  ];
  const v = deriveFormatValues({
    FIRNo: '37/24',
    Accused: JSON.stringify([{ name: 'रौनक' }, { name: 'लखन' }]),
    Items: JSON.stringify([
      { who: 'रौनक', what: 'बिछिया', from: 'जेब', kind: 'मुकदमे का माल', case: '' },
      { who: 'रौनक', what: 'मोबाइल', from: 'हाथ', kind: 'अपनी चीज़', case: '' },
      { who: 'लखन', what: 'टैबलेट', from: 'झोला', kind: 'मुकदमे का माल', case: '45/24' }]),
  }, k);
  const items = JSON.parse(v.Items);
  assert.equal(items[0].isCase, 'हाँ'); assert.equal(items[1].isCase, ''); assert.equal(items[1].isOwn, 'हाँ');
  assert.equal(items[0].case, '37/24'); assert.equal(items[2].case, '45/24');
  const acc = JSON.parse(v.Accused);
  assert.equal(acc[0].found, 'जेब से बिछिया व हाथ से मोबाइल');
  assert.equal(acc[1].found, 'झोला से टैबलेट');
});

test('weight + copy', async () => {
  const { kgText } = await import('../src/lib/formatDerived.ts');
  assert.equal(kgText(1200), '01 किलो 200 ग्राम');
  assert.equal(kgText(250), '250 ग्राम');
  assert.equal(kgText(2000), '02 किलो');
  assert.equal(kgText(0), '');
  const k = [{ key_name: 'Acc', field_type: 'item_group', dropdown_options: JSON.stringify({ columns: [{ key: 'name' }, { key: 'kg' }, { key: 'gm' }], copy: ['Drug'], weight: { kg: 'kg', gm: 'gm', rowField: 'wt', total: 'TotalWt' } }) }];
  const v = deriveFormatValues({ Drug: 'गांजा', Acc: JSON.stringify([{ name: 'अ', kg: '1', gm: '200' }, { name: 'ब', kg: '', gm: '850' }]) }, k);
  const rows = JSON.parse(v.Acc);
  assert.equal(rows[0].wt, '01 किलो 200 ग्राम'); assert.equal(rows[1].wt, '850 ग्राम'); assert.equal(rows[0].Drug, 'गांजा');
  assert.equal(v.TotalWt, '02 किलो 50 ग्राम');
});

test('कुल दिवस: days from → to, both days counted, "03"; locked spec from dropdown_options', async () => {
  const { daysBetweenInclusive, daysSpecOf } = await import('../src/lib/formatDerived.ts');
  assert.equal(daysBetweenInclusive('2026-11-20', '2026-11-22'), '03');
  assert.equal(daysBetweenInclusive('20/11/2026', '20/11/2026'), '01');
  assert.equal(daysBetweenInclusive('2026-02-25', '2026-03-05'), '09');
  assert.equal(daysBetweenInclusive('2026-01-01', '2026-04-10'), '100');
  assert.equal(daysBetweenInclusive('2026-11-22', '2026-11-20'), '');
  assert.equal(daysBetweenInclusive('', '2026-11-20'), '');
  assert.deepEqual(daysSpecOf('{"daysFrom":"A","daysTo":"B"}'), { from: 'A', to: 'B' });
  assert.equal(daysSpecOf('{"hint":"x"}'), null);
});

test('हमराह box: one clean line (oneLine)', async () => {
  const { oneLineText, isOneLineKey } = await import('../src/lib/formatDerived.ts');
  assert.equal(oneLineText('का0 अजय  यादव\n\nका0 विजय कुमार ,\nहे0का0 मनोज कुमार, म0का0 सुनीता देवी'),
    'का0 अजय यादव, का0 विजय कुमार, हे0का0 मनोज कुमार, म0का0 सुनीता देवी');
  assert.equal(oneLineText('  का0 अजय ,, का0 विजय,  '), 'का0 अजय, का0 विजय');
  assert.equal(oneLineText('का0 अजय,का0 विजय'), 'का0 अजय, का0 विजय');
  assert.equal(oneLineText('\n  \n'), '');
  assert.equal(oneLineText('का0 अजय यादव'), 'का0 अजय यादव');
  assert.equal(isOneLineKey('{"hint":"x","oneLine":true}'), true);
  assert.equal(isOneLineKey('{"hint":"x"}'), false);
  const out = deriveFormatValues({ Hamrah: 'का0 अजय\nका0 विजय', Other: 'a\nb' }, [
    { key_name: 'Hamrah', field_type: 'multiline', dropdown_options: '{"oneLine": true}' },
    { key_name: 'Other', field_type: 'multiline' },
  ] as never);
  assert.equal(out.Hamrah, 'का0 अजय, का0 विजय');
  assert.equal(out.Other, 'a b'); // other multiline boxes flow (one running paragraph)
});

test('बढ़ने वाले box: flow / lines tidy', async () => {
  const { tidyFlow, tidyLines, multilineModeOf } = await import('../src/lib/formatDerived.ts');
  assert.equal(tidyFlow('\nउपरोक्त विषयक   प्रार्थना पत्र की  \nजांच की गयी।\n\n\n\nजांच से पाया गया कि विवाद आपसी है।\n'),
    'उपरोक्त विषयक प्रार्थना पत्र की जांच की गयी।\n\nजांच से पाया गया कि विवाद आपसी है।');
  assert.equal(tidyLines('\nश्रीमान पुलिस अधीक्षक  \nजनपद   रायबरेली।\n\n\n'), 'श्रीमान पुलिस अधीक्षक\nजनपद रायबरेली।');
  assert.equal(tidyLines('a\n\n\n\nb'), 'a\n\nb');
  const m = (key_name: string, label: string, o?: string) => multilineModeOf({ key_name, label, dropdown_options: o });
  assert.equal(m('Addressee', 'किसको (सेवा में के नीचे की लाइनें)'), 'lines');
  assert.equal(m('Attachments', 'संलग्नक (हर लाइन पर एक)'), 'lines');
  assert.equal(m('Sections', 'धारा'), 'lines');
  assert.equal(m('h4Dhara', 'किस धारा की घटोत्तरी'), 'lines');
  assert.equal(m('GhatReason', 'घटोत्तरी का कारण — पूरा वाक्य (जैसे: अभियोग में धारा …)'), 'flow');
  assert.equal(m('GumshudaTalash', 'गुमशुदा / अपहृत की पतारसी व तलाश — विवरण'), 'flow');
  assert.equal(m('Findings', 'जांच में क्या पाया (पूरा विवरण)'), 'flow');
  assert.equal(m('X', 'कुछ', '{"lines": true}'), 'lines');
  const out = deriveFormatValues({ Findings: 'की\nजांच', ToOther: 'क\nख' }, [
    { key_name: 'Findings', field_type: 'multiline', label: 'जांच में क्या पाया' },
    { key_name: 'ToOther', field_type: 'multiline', label: 'सेवा में के नीचे की लाइनें' },
  ] as never);
  assert.equal(out.Findings, 'की जांच');
  assert.equal(out.ToOther, 'क\nख');
});

test('सामान्य पत्र: किसको + जनपद box → सेवा में lines', async () => {
  const { addresseeWithDistrict } = await import('../src/lib/formatDerived.ts');
  // सामान्य पत्र v7 (owner): the जनपद box = the whole last line, as typed
  assert.equal(addresseeWithDistrict('श्रीमान पुलिस आयुक्त महोदय', 'कमिश्नरेट लखनऊ', true), 'श्रीमान पुलिस आयुक्त महोदय,\nकमिश्नरेट लखनऊ।');
  assert.equal(addresseeWithDistrict('श्रीमान पुलिस अधीक्षक महोदय', 'जनपद- उन्नाव', true), 'श्रीमान पुलिस अधीक्षक महोदय,\nजनपद- उन्नाव।');
  assert.equal(addresseeWithDistrict('श्रीमान पुलिस अधीक्षक महोदय', 'जनपद रायबरेली', true), 'श्रीमान पुलिस अधीक्षक महोदय,\nजनपद रायबरेली।');
  assert.equal(addresseeWithDistrict('श्रीमान पुलिस अधीक्षक महोदय', 'रायबरेली', true), 'श्रीमान पुलिस अधीक्षक महोदय,\nजनपद रायबरेली।');
  assert.equal(addresseeWithDistrict('श्रीमान पुलिस अधीक्षक महोदय', 'जनपद', true), 'श्रीमान पुलिस अधीक्षक महोदय।');
  assert.equal(addresseeWithDistrict('श्रीमान पुलिस अधीक्षक महोदय,\nजनपद रायबरेली।', 'कमिश्नरेट कानपुर नगर', true), 'श्रीमान पुलिस अधीक्षक महोदय,\nकमिश्नरेट कानपुर नगर।');
  assert.equal(addresseeWithDistrict('श्रीमान पुलिस अधीक्षक महोदय', '', true), 'श्रीमान पुलिस अधीक्षक महोदय।');
  assert.equal(addresseeWithDistrict('श्रीमान प्रतिसार निरीक्षक महोदय', 'पुलिस लाइन्स\nजनपद उन्नाव', true), 'श्रीमान प्रतिसार निरीक्षक महोदय,\nपुलिस लाइन्स,\nजनपद उन्नाव।');
  assert.equal(addresseeWithDistrict('श्रीमान पुलिस अधीक्षक महोदय', 'रायबरेली'), 'श्रीमान पुलिस अधीक्षक महोदय,\nजनपद रायबरेली।');
  assert.equal(addresseeWithDistrict('श्रीमान क्षेत्राधिकारी महोदय\nसर्किल बछरावां', 'लखनऊ'), 'श्रीमान क्षेत्राधिकारी महोदय,\nसर्किल बछरावां,\nजनपद लखनऊ।');
  assert.equal(addresseeWithDistrict('श्रीमान पुलिस अधीक्षक महोदय,', 'जनपद रायबरेली'), 'श्रीमान पुलिस अधीक्षक महोदय,\nजनपद रायबरेली।');
  assert.equal(addresseeWithDistrict('श्रीमान पुलिस अधीक्षक महोदय', ''), 'श्रीमान पुलिस अधीक्षक महोदय।');
  // old typed "जनपद …" line gives way to the box
  assert.equal(addresseeWithDistrict('श्रीमान पुलिस अधीक्षक महोदय,\nजनपद रायबरेली।', 'उन्नाव'), 'श्रीमान पुलिस अधीक्षक महोदय,\nजनपद उन्नाव।');
  const out = deriveFormatValues({ Addressee: 'श्रीमान पुलिस अधीक्षक महोदय', ToDistrict: 'रायबरेली' }, [
    { key_name: 'Addressee', field_type: 'multiline', label: 'किसको (पद / कार्यालय)', dropdown_options: '{"withDistrict": "ToDistrict"}' },
    { key_name: 'ToDistrict', field_type: 'text', label: 'जनपद' },
  ] as never);
  assert.equal(out.Addressee, 'श्रीमान पुलिस अधीक्षक महोदय,\nजनपद रायबरेली।');
});

test('धारा boxes start at one line (owner) — isDharaKey finds all 43 धारा keys of the seed, not सेवा में / हमराह / विवरण', async () => {
  const { isDharaKey } = await import('../src/lib/formatDerived.ts');
  const { readFileSync } = await import('node:fs');
  for (const k of ['SECTION', 'Sections', 'Section', 'h4Dhara', 'h5Sec', 'BadhSection', 'GhatSection', 'NewSections']) {
    assert.equal(isDharaKey({ key_name: k, label: '' }), true, k);
  }
  for (const k of ['Addressee', 'Hamrah', 'Matter', 'Facts', 'Subject']) assert.equal(isDharaKey({ key_name: k, label: 'किसको' }), false, k);
  assert.equal(isDharaKey({ key_name: 'X', label: 'धारा (अभी तक की)' }), true);
  assert.equal(isDharaKey({ key_name: 'WSec', label: 'धारा (वैकल्पिक)' }), true); // by its label
  const seed = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8')) as
    { formats: { keys?: { key_name: string; label?: string; field_type?: string }[] }[] };
  const n = seed.formats.flatMap((f) => f.keys ?? []).filter((k) => k.field_type === 'multiline' && isDharaKey(k)).length;
  assert.equal(n, 43);
});

test('every मु0अ0सं0 box has its धारा box (same showIf) so a picked मुकदमा fills both — वापसी उ0नि0 h3 / h6–h9 had none (owner)', async () => {
  const { readFileSync } = await import('node:fs');
  type K = { key_name: string; default_value?: string | null; dropdown_options?: string | null };
  const seed = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8')) as { id: string; keys: K[] }[] | { formats: { id: string; keys: K[] }[] };
  const formats = Array.isArray(seed) ? seed : seed.formats;
  const showIf = (k: K) => { try { const o = JSON.parse(k.dropdown_options || '{}'); return (o && typeof o === 'object' && o.showIf) || ''; } catch { return ''; } };
  const bad: string[] = [];
  for (const f of formats) {
    const no = f.keys.filter((k) => String(k.default_value ?? '').startsWith('@FIR.fir_number'));
    const sec = f.keys.filter((k) => String(k.default_value ?? '').startsWith('@FIR.section'));
    if (!sec.length) continue;
    for (const k of no) if (!sec.some((s) => showIf(s) === showIf(k))) bad.push(`${f.id}:${k.key_name}`);
  }
  assert.deepEqual(bad, []);
});

test('170 उभय formats: "विवाद" box comes after द्वितीय पक्ष (owner) — keys are shown by sort_order', async () => {
  const { readFileSync } = await import('node:fs');
  const d = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8')) as { formats: { id: string; keys: { key_name: string; sort_order: number }[] }[] };
  for (const id of ['sys-fmt-bnss170-prv-ubhay']) { // क्षेत्र भ्रमण + प्रार्थना पत्र उभय: no विवाद box any more (6 खाने)
    const f = d.formats.find((x) => x.id === id)!;
    const so = (n: string) => f.keys.find((k) => k.key_name === n)!.sort_order;
    assert.ok(so('Matter') > so('secondpartyDetail'), id);
  }
});

test('BNSS कार्यवाही: मजिस्ट्रेट box first, तहसील second (owner); no fixed "उप जिला मजिस्ट्रेट" left in the text', async () => {
  const { readFileSync } = await import('node:fs');
  const d = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8')) as { formats: { id: string; format_type: string; keys: { key_name: string; sort_order: number }[] }[] };
  const fs = d.formats.filter((f) => f.format_type === 'BNSS Karyavahi' && f.keys.some((k) => k.key_name === 'Tehsil'));
  assert.equal(fs.length, 13);
  for (const f of fs) {
    const order = [...f.keys].sort((a, b) => a.sort_order - b.sort_order).map((k) => k.key_name);
    assert.deepEqual(order.slice(0, 2), ['Magistrate', 'Tehsil'], f.id);
    const m = f.keys.find((k) => k.key_name === 'Magistrate') as unknown as { default_value: string; is_required: number };
    assert.equal(m.default_value, 'उप जिला मजिस्ट्रेट', f.id);
    assert.equal(m.is_required, 1, f.id);
    const v = (f as unknown as { vivran: string }).vivran;
    assert.ok(v.includes('{{Magistrate}}') && !v.includes('उप जिला मजिस्ट्रेट'), f.id);
  }
});

test('countFrom (owner, वापसी गिरफ्तारी मेमो, option B): box follows the card count until typed otherwise', () => {
  const g = (...n: string[]) => JSON.stringify(n.map((name) => ({ name })));
  assert.equal(countFromOf('{"countFrom": "h2Names"}'), 'h2Names');
  assert.equal(countFromOf('{"showIf": "h2"}'), '');
  assert.equal(groupCardCount(g('रामू', '', 'मोहन')), 2);
  assert.equal(groupCardCount('x'), 0);
  assert.equal(followCount(g(''), g('रामू'), ''), '1');            // first card filled → 1
  assert.equal(followCount(g('रामू'), g('रामू', 'मोहन'), '1'), '2'); // still following → 2
  assert.equal(followCount(g('रामू'), g('रामू', 'मोहन'), '5'), null); // typed by hand → stays
  assert.equal(followCount(g('रामू'), g('रामू'), '1'), null);       // count same → nothing
  assert.equal(followCount(g('रामू'), g(''), '1'), '');            // last card emptied → box empty
});

test('{"onePara": true}: a multiline box prints as ONE paragraph — blank lines joined (owner, 170 थाने पर खाने)', async () => {
  const { isOneParaKey } = await import('../src/lib/formatDerived.ts');
  assert.equal(isOneParaKey('{"onePara": true}'), true);
  assert.equal(isOneParaKey('{"hint": "x"}'), false);
  const k = [
    { key_name: 'Kr1', label: '1. थाने पर उपस्थिति', field_type: 'multiline', dropdown_options: '{"onePara": true}' },
    { key_name: 'Note', label: 'विवरण', field_type: 'multiline', dropdown_options: null },
  ] as never;
  const v = deriveFormatValues({ Kr1: 'मैं थाने पर था।\n\nआवेदक आये।\nपूछताछ की।  ', Note: 'क।\n\nख।' }, k);
  assert.equal(v.Kr1, 'मैं थाने पर था। आवेदक आये। पूछताछ की।');
  assert.equal(v.Note, 'क।\n\nख।'); // others keep the blank line = new paragraph
});
