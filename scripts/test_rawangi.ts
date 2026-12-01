/** रवानगी उ0नि0 — 7 kinds. Run: node --experimental-strip-types --test scripts/test_rawangi.ts */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync } from 'node:fs';
register('data:text/javascript,' + encodeURIComponent(
  "export async function resolve(s, c, next) { if (s === 'expo-sqlite/localStorage/install') return { url: 'data:text/javascript,', shortCircuit: true }; try { return await next(s, c); } catch (e) { if (s.startsWith('.') && !/\\.[a-z]+$/.test(s)) return next(s + '.ts', c); throw e; } }",
));
(globalThis as Record<string, unknown>).__DEV__ = false;
const { generateReport } = await import('../src/lib/templateEngine.ts');
const seed = JSON.parse(readFileSync('assets/seed/formats_seed.json', 'utf8'));
const f = seed.formats.find((x: { id: string }) => x.id === 'sys-gd-fmt-rawangi-samanya');
const b = { pad: 'उपनिरीक्षक', OfficerName: 'जीतेश सिंह', Hamrah: 'का0 अजय यादव' };
const gen = (v: Record<string, string>) => generateReport(f.vivran, { ...b, ...v }, f.keys, {}) as string;

test('title and 7 kinds', () => {
  assert.equal(f.title, 'रवानगी उ0नि0');
  assert.equal(f.format_type, 'GD');
  assert.equal(JSON.parse(f.keys.find((k: { key_name: string }) => k.key_name === 'Kind').dropdown_options).options.length, 7);
});

test('क्षेत्र (default wording) and no हमराह', () => {
  assert.equal(gen({ Kind: 'क्षेत्र' }), 'रवानगी उ0नि0\n\nइस समय मैं उ0नि0 जीतेश सिंह मय हमराह का0 अजय यादव के क्षेत्र देखभाल, शांति व्यवस्था, संदिग्ध व्यक्ति व वाहन चेकिंग, रोकथाम जुर्म-जरायम तथा लंबित प्रार्थना पत्रों व विवेचनाओं के निस्तारण हेतु क्षेत्र में रवाना हुआ।');
  assert.match(gen({ Kind: 'क्षेत्र', Hamrah: '', pad: 'निरीक्षक' }), /^रवानगी निरीक्षक\n\nइस समय मैं निरीक्षक जीतेश सिंह क्षेत्र देखभाल/);
});

test('मुकदमा, न्यायालय, गैर प्रान्त, अन्य', () => {
  assert.match(gen({ Kind: 'मुकदमा', FIRNo: '284/2025', Sections: '352 बीएनएस', GoPlace: 'क्षेत्र' }), /^रवानगी उ0नि0 मु0अ0सं0 284\/2025 धारा 352 बीएनएस\n\n.*अजय यादव के मु0अ0सं0 284\/2025 धारा 352 बीएनएस की विवेचना.* हेतु क्षेत्र में रवाना हुआ।$/);
  assert.match(gen({ Kind: 'उच्च न्यायालय', HCourt: 'लखनऊ खंडपीठ', HWork: 'अन्य', HOther: 'जमानत पैरवी हेतु' }), /^रवानगी उ0नि0 मा0 उच्च न्यायालय खंडपीठ लखनऊ\n\n.*अजय यादव के जमानत पैरवी हेतु मा0 उच्च न्यायालय खंडपीठ लखनऊ को रवाना हुआ।$/);
  assert.match(gen({ Kind: 'उच्च न्यायालय', HCourt: 'इलाहाबाद', HWork: 'अन्य' }), /^रवानगी उ0नि0 मा0 उच्च न्यायालय इलाहाबाद\n\n.*यादव के मा0 उच्च न्यायालय इलाहाबाद को रवाना हुआ।$/);
  assert.match(gen({ Kind: 'जनपद न्यायालय', CWork: 'अन्य', CourtDist: 'लखनऊ' }), /^रवानगी उ0नि0 मा0 न्यायालय जनपद लखनऊ\n\n.*यादव के मा0 न्यायालय जनपद लखनऊ को रवाना हुआ।$/);
  assert.match(gen({ Kind: 'गैर प्रान्त', DestState: 'बिहार' }), /^रवानगी उ0नि0 गैर प्रान्त \(बिहार\)\n\n.*यादव के गैर प्रान्त बिहार को रवाना हुआ।$/);
  assert.match(gen({ Kind: 'अन्य', Other: 'परेड हेतु पुलिस लाइन' }), /^रवानगी उ0नि0\n\n.*यादव के परेड हेतु पुलिस लाइन रवाना हुआ।$/);
});

test('NBW / सम्मन / मृत्यु आख्या', () => {
  const w = { Kind: 'वारंट', Hamrah: '', OfficerName: 'चन्द्रपाल सिंह', WCourt: 'माननीय न्यायालय विशेष न्यायिक मजिस्ट्रेट कोर्ट सं0 25', WCaseNo: '795/20', WFir: '409/18', WSec: '60(1) आबकारी अधिनियम',
    WCard: JSON.stringify([{ name: 'दिलीप कुमार', relationType: 'पुत्र', fatherOrHusbandName: 'विजय कुमार', fullAddress: 'असरेंदा पो0 गुनजौली मौरावा उन्नाव' }]) };
  assert.equal(gen({ ...w, WType: 'NBW' }), 'रवानगी उ0नि0 वारंटी सम्बन्धित मु0अ0सं0 409/18 धारा 60(1) आबकारी अधिनियम\n\nइस समय मैं उ0नि0 चन्द्रपाल सिंह थाना हाजा से माननीय न्यायालय विशेष न्यायिक मजिस्ट्रेट कोर्ट सं0 25 द्वारा निर्गत NBW/Summon वाद सं0 795/20 अ0सं0 409/18 धारा 60(1) आबकारी अधिनियम से सम्बन्धित वारंटी दिलीप कुमार पुत्र विजय कुमार निवासी असरेंदा पो0 गुनजौली मौरावा उन्नाव की गिरफ्तारी / तलाश / निष्पादन हेतु रवाना हुआ।');
  assert.match(gen({ ...w, WType: 'सम्मन' }), /^रवानगी उ0नि0 सम्मन के तामीला में सम्बन्धित मु0अ0सं0 409\/18 धारा [\s\S]*थाना हाजा से [\s\S]* द्वारा निर्गत समन वाद सं0 795\/20 [\s\S]*से सम्बन्धित वारंटी दिलीप कुमार [\s\S]*की गिरफ्तारी \/ तलाश \/ निष्पादन हेतु रवाना हुआ।$/);
  assert.equal(gen({ ...w, WType: 'मृत्यु आख्या' }), 'रवानगी उ0नि0 मृत्यु आख्या जाँच\n\nइस समय मैं उ0नि0 चन्द्रपाल सिंह थाना हाजा से माननीय न्यायालय विशेष न्यायिक मजिस्ट्रेट कोर्ट सं0 25 महोदय द्वारा निर्गत वाद सं0 795/20, अ0सं0 409/18, धारा 60(1) आबकारी अधिनियम से सम्बन्धित मृतक दिलीप कुमार पुत्र विजय कुमार निवासी असरेंदा पो0 गुनजौली मौरावा उन्नाव की मृत्यु के सम्बन्ध में मृत्यु जांच आख्या तैयार किये जाने हेतु जारी आदेश/निर्देश के अनुपालन में आवश्यक जांच एवं कार्यवाही किये जाने हेतु रवाना हुआ।');
  // शा0 प्रति box removed (owner)
  assert.ok(!f.keys.some((k: { key_name: string }) => k.key_name === 'WVs'));
  assert.doesNotMatch(f.vivran, /शा0 प्रति/);
});

test('ⓘ note = owner Formatted_Police_Log.docx (names masked)', () => {
  const n = JSON.parse(readFileSync('assets/format-info/sys-gd-fmt-rawangi-samanya.json', 'utf8'));
  assert.equal(n.blocks[0].title, 'पुलिस दैनिक रपट / रवानगी एवं आमद विवरण');
  assert.equal(n.blocks.filter((b: { t: string }) => b.t === 'h').length, 2);
  assert.equal(n.blocks.filter((b: { t: string }) => b.t === 'h2').length, 37);
  assert.ok(!JSON.stringify(n).match(/\[[A-Z]{1,2}\]/));
  assert.match(readFileSync('src/lib/formatInfo.ts', 'utf8'), /'sys-gd-fmt-rawangi-samanya': \(\) => require\('..\/..\/assets\/format-info\/sys-gd-fmt-rawangi-samanya.json'\)/);
});

test('प्रान्त का नाम = the format own box, not the settings राज्य (owner)', async () => {
  const g = await import('../src/lib/globalKeyEngine.ts');
  // the box shows in the form (State was taken for the workspace key and hidden)
  assert.ok(g.filterDynamicKeys(f.keys).some((k: { key_name: string }) => k.key_name === 'DestState'));
  assert.doesNotMatch(f.vivran, /\{\{State\}\}/);
  // the settings राज्य is neither used nor required by this format
  const ws = { police_station: 'बछरावां', district: 'रायबरेली', state: '', halka: '', beat: '', officer_name: 'जीतेश सिंह' };
  const r = g.resolveGlobalKeys(f.vivran, ws);
  assert.deepEqual(g.emptyWorkspaceKeys(g.withEmptyWorkspaceKeys(f.vivran, r.autoValues)), []);
  assert.match(gen({ Kind: 'गैर प्रान्त', DestState: 'बिहार' }), /गैर प्रान्त बिहार को रवाना हुआ।$/);
});

test('वारंट: अ0सं0 / धारा optional (owner) — empty parts left out', () => {
  const w = { Kind: 'वारंट', Hamrah: '', OfficerName: 'चन्द्रपाल सिंह', WType: 'NBW', WCourt: 'श्रीमान मुख्य न्यायिक मजिस्ट्रेट (CJM)', WCaseNo: '77/26',
    WCard: JSON.stringify([{ name: 'रामू', relationType: 'पुत्र', fatherOrHusbandName: 'श्याम', fullAddress: 'ग्राम अघौरा' }]) };
  assert.equal(gen(w), 'रवानगी उ0नि0 वारंटी\n\nइस समय मैं उ0नि0 चन्द्रपाल सिंह थाना हाजा से श्रीमान मुख्य न्यायिक मजिस्ट्रेट (CJM) द्वारा निर्गत NBW/Summon वाद सं0 77/26 से सम्बन्धित वारंटी रामू पुत्र श्याम निवासी ग्राम अघौरा की गिरफ्तारी / तलाश / निष्पादन हेतु रवाना हुआ।');
  assert.match(gen({ ...w, WSec: '323 भादवि' }), /^रवानगी उ0नि0 वारंटी सम्बन्धित धारा 323 भादवि\n\n.*वाद सं0 77\/26 धारा 323 भादवि से सम्बन्धित/);
  assert.match(gen({ ...w, WType: 'मृत्यु आख्या' }), /महोदय द्वारा निर्गत वाद सं0 77\/26 से सम्बन्धित मृतक रामू/);
  assert.match(gen({ ...w, WFir: '23' }), /^रवानगी उ0नि0 वारंटी सम्बन्धित मु0अ0सं0 23\n\n.*वाद सं0 77\/26 अ0सं0 23 से सम्बन्धित/);
  const k = (n: string) => f.keys.find((x: { key_name: string }) => x.key_name === n);
  assert.equal(k('WFir').is_required, 0); assert.equal(k('WSec').is_required, 0);
  assert.equal(k('WCaseNo').is_required, 1); assert.equal(k('WCourt').is_required, 1);
});

test('तस्करा ⓘ note = owner\'s 9 GD samples (पूछताछ / सुपुर्दगी / सुलह), registered', () => {
  const n = JSON.parse(readFileSync('assets/format-info/sys-gd-fmt-taskara.json', 'utf8'));
  assert.equal(n.blocks[0].t, 'head');
  assert.deepEqual(n.blocks.filter((b: { t: string }) => b.t === 'h').map((b: { x: string }) => b.x), ['1. पूछताछ', '2. सुपुर्दगी', '3. सुलह समझौता']);
  assert.equal(n.blocks.filter((b: { t: string }) => b.t === 'h2').length, 9);
  assert.equal(n.blocks.filter((b: { t: string }) => b.t === 'p').length, 9);
  assert.match(readFileSync('src/lib/formatInfo.ts', 'utf8'), /'sys-gd-fmt-taskara': \(\) => require\('..\/..\/assets\/format-info\/sys-gd-fmt-taskara.json'\)/);
});

test('अभियुक्त दाखिला ⓘ note = owner\'s 4 GD samples; every note numbers its samples (1)… again in each section', () => {
  const d = JSON.parse(readFileSync('assets/format-info/sys-gd-fmt-abhiyukt-dakhila.json', 'utf8'));
  assert.equal(d.blocks.filter((b: { t: string }) => b.t === 'h2').length, 4);
  const text = JSON.stringify(d);
  for (const hidden of ['बछरावां', 'रायबरेली', 'शिहोरी', 'बनासकाठा', 'धर्मेन्द्र सिंह यादव', 'जीतेश सिंह', '6359625465']) assert.ok(!text.includes(hidden), hidden);
  assert.match(readFileSync('src/lib/formatInfo.ts', 'utf8'), /'sys-gd-fmt-abhiyukt-dakhila': \(\) => require/);
  for (const f of ['sys-gd-fmt-taskara', 'sys-gd-fmt-abhiyukt-dakhila', 'sys-gd-fmt-rawangi-samanya']) {
    const n = JSON.parse(readFileSync(`assets/format-info/${f}.json`, 'utf8'));
    let k = 0;
    for (const b of n.blocks) {
      if (b.t === 'h') k = 0;
      else if (b.t === 'h2') { k += 1; assert.ok(b.x.startsWith(`(${k})`), `${f}: ${b.x.slice(0, 20)}`); }
    }
  }
});

test('मुकदमा: "के" only with हमराह, कहाँ रवाना = typed box (default क्षेत्र, quick words)', () => {
  const k = f.keys.find((x: { key_name: string }) => x.key_name === 'GoPlace');
  assert.equal(k.default_value, 'क्षेत्र');
  assert.equal(k.is_required, 1);
  assert.deepEqual(JSON.parse(k.dropdown_options).quick, ['क्षेत्र', 'गैर जनपद', 'गैर प्रदेश', 'क्षेत्र व गैर जनपद']);
  const r = gen({ Kind: 'मुकदमा', FIRNo: '284/2025', Sections: '352 बीएनएस', GoPlace: 'गैर जनपद लखनऊ' });
  assert.match(r, /मय हमराह का0 अजय यादव के मु0अ0सं0 284\/2025/);
  assert.match(r, /गिरफ्तारी\/तलाश हेतु गैर जनपद लखनऊ में रवाना हुआ।$/);
  assert.doesNotMatch(r, /क्षेत्र\/ गैर जनपद\/ गैर प्रदेश/);
  const n = gen({ Kind: 'मुकदमा', FIRNo: '284/2025', Sections: '352 बीएनएस', GoPlace: 'क्षेत्र', Hamrah: '' });
  assert.match(n, /इस समय मैं उ0नि0 जीतेश सिंह मु0अ0सं0 284\/2025/);
  assert.doesNotMatch(n, / के मु0अ0सं0|सिंह,/);
});

test('बिना हमराह: no "के"; किस काम से has the quick list (all 3 kinds)', () => {
  assert.match(gen({ Kind: 'उच्च न्यायालय', HCourt: 'इलाहाबाद', HWork: 'अन्य', Hamrah: '' }), /जीतेश सिंह मा0 उच्च न्यायालय इलाहाबाद को रवाना हुआ।$/);
  assert.match(gen({ Kind: 'गैर प्रान्त', DestState: 'बिहार', Hamrah: '' }), /जीतेश सिंह गैर प्रान्त बिहार को रवाना हुआ।$/);
  // "मय हमराह X" without "के" only in the two न्यायालय works whose wording the owner gave that way (रिमाण्ड, 183 बयान)
  assert.equal(f.vivran.split('{{if:Hamrah| मय हमराह {{Hamrah}}}}').length - 1, 2);
  const p = f.keys.find((x: { key_name: string }) => x.key_name === 'Purpose');
  assert.equal(JSON.parse(p.dropdown_options).quick.length, 4);
});

test('जनपद न्यायालय — किस काम से (owner, 8 works; sample approved)', () => {
  const acc = JSON.stringify([{ name: 'गुलशन चौहान', relationType: 'पुत्र', fatherOrHusbandName: 'रामअवध चौहान', age: '23', fullAddress: 'ग्राम उत्तरगांवा थाना गंभीरपुर जनपद आजमगढ़' }]);
  const vic = JSON.stringify([{ name: 'कु0 श्रद्धा पाल', relationType: 'पुत्री', fatherOrHusbandName: 'सुरेश कुमार पाल', fullAddress: 'ग्राम चुरूवा थाना बछरावां जनपद रायबरेली' }]);
  const c = { Kind: 'जनपद न्यायालय', Hamrah: 'म0का0 प्रिया', CourtDist: 'रायबरेली', CFir: '227/2025', CSec: '64(1)/332(b)/351(3) BNS', CAcc: acc, CVictim: vic, CSaath: 'उनके परिजनो' };
  const me = 'रवानगी उ0नि0 मा0 न्यायालय जनपद रायबरेली\n\nइस समय मैं उ0नि0 जीतेश सिंह मय हमराह म0का0 प्रिया';
  const F = 'मु0अ0सं0 227/2025 धारा 64(1)/332(b)/351(3) BNS';
  const A = 'गुलशन चौहान पुत्र रामअवध चौहान उम्र करीब 23 वर्ष निवासी ग्राम उत्तरगांवा थाना गंभीरपुर जनपद आजमगढ़';
  assert.equal(gen({ ...c, CWork: 'रिमाण्ड' }), `${me} वास्ते ${F} से सम्बन्धित अभियुक्त ${A} का रिमाण्ड लेने हेतु मय प्रपत्रो के माननीय न्यायालय रवाना हुए।`);
  assert.match(gen({ ...c, CWork: 'रिमाण्ड', Hamrah: '' }), /उ0नि0 जीतेश सिंह वास्ते .* माननीय न्यायालय रवाना हुआ।$/);
  assert.equal(gen({ ...c, CWork: 'आरोप पत्र' }), `${me} के थाना हाजा से ${F} से सम्बन्धित मूल केस डायरी मय आरोप पत्र दाखिल करने हेतु माननीय न्यायालय रायबरेली रवाना हुए।`);
  assert.equal(gen({ ...c, CWork: '183 बयान' }), `${me} मय ${F} से सम्बन्धित पीड़िता कु0 श्रद्धा पाल पुत्री सुरेश कुमार पाल निवासिनी ग्राम चुरूवा थाना बछरावां जनपद रायबरेली का अन्तर्गत धारा 183 बीएनएसएस बयान दर्ज कराने हेतु उनके परिजनो को हमराह कर माननीय न्यायालय रायबरेली रवाना हुए।`);
  assert.match(gen({ ...c, CWork: '183 बयान', CSaath: '' }), /बयान दर्ज कराने हेतु माननीय न्यायालय रायबरेली रवाना हुए।$/);
  assert.equal(gen({ ...c, CWork: 'जमानत' }), `${me} के ${F} से सम्बन्धित अभियुक्त ${A} के जमानत प्रार्थना पत्र की पैरवी हेतु मा0 न्यायालय जनपद रायबरेली को रवाना हुआ।`);
  assert.equal(gen({ ...c, CWork: 'गवाही', CVad: 'एस0टी0 125/2025' }), `${me} के ${F} से सम्बन्धित वाद सं0 एस0टी0 125/2025 में गवाही (साक्ष्य) हेतु मा0 न्यायालय जनपद रायबरेली को रवाना हुआ।`);
  assert.equal(gen({ ...c, CWork: 'तामील आख्या', CTVad: '795/20', CTPerson: JSON.stringify([{ name: 'रामू', relationType: 'पुत्र', fatherOrHusbandName: 'श्याम', fullAddress: 'ग्राम अघौरा' }]) }),
    `${me} के वाद सं0 795/20 से सम्बन्धित रामू पुत्र श्याम निवासी ग्राम अघौरा के सम्मन / वारंट की तामील आख्या प्रस्तुत करने हेतु मा0 न्यायालय जनपद रायबरेली को रवाना हुआ।`);
  assert.equal(gen({ ...c, CWork: 'केस डायरी' }), `${me} के ${F} से सम्बन्धित केस डायरी सहित उपस्थित होने हेतु मा0 न्यायालय जनपद रायबरेली को रवाना हुआ।`);
  // Purpose is now only for गैर प्रान्त; CSec is a धारा box (grows from 1 line)
  const k = (n: string) => f.keys.find((x: { key_name: string }) => x.key_name === n);
  assert.equal(JSON.parse(k('Purpose').dropdown_options).showIf, 'Kind=गैर प्रान्त');
  assert.equal(k('CSec').field_type, 'multiline');
  assert.equal(k('CSec').default_value, '@FIR.section');
  // ▾ menu: every work carries its small line (what it asks for)
  assert.ok(JSON.parse(k('CWork').dropdown_options).options.every((o: { sub?: string }) => o.sub));
});

test('उच्च न्यायालय — किस काम से (owner, 5 works like जनपद न्यायालय)', () => {
  const acc = JSON.stringify([{ name: 'गुलशन चौहान', relationType: 'पुत्र', fatherOrHusbandName: 'रामअवध चौहान', age: '23', fullAddress: 'ग्राम उत्तरगांवा' }]);
  const c = { Kind: 'उच्च न्यायालय', HCourt: 'लखनऊ खंडपीठ', HFir: '227/2025', HSec: '64(1) BNS', HAcc: acc };
  const me = 'रवानगी उ0नि0 मा0 उच्च न्यायालय खंडपीठ लखनऊ\n\nइस समय मैं उ0नि0 जीतेश सिंह मय हमराह का0 अजय यादव के';
  const end = ' मा0 उच्च न्यायालय खंडपीठ लखनऊ को रवाना हुआ।';
  assert.equal(gen({ ...c, HWork: 'जमानत' }), `${me} मु0अ0सं0 227/2025 धारा 64(1) BNS से सम्बन्धित अभियुक्त गुलशन चौहान पुत्र रामअवध चौहान उम्र करीब 23 वर्ष निवासी ग्राम उत्तरगांवा के जमानत प्रार्थना पत्र की पैरवी हेतु${end}`);
  assert.equal(gen({ ...c, HWork: 'केस डायरी' }), `${me} मु0अ0सं0 227/2025 धारा 64(1) BNS से सम्बन्धित केस डायरी सहित उपस्थित होने हेतु${end}`);
  assert.equal(gen({ ...c, HWork: 'आख्या' }), `${me} मु0अ0सं0 227/2025 धारा 64(1) BNS से सम्बन्धित शपथ पत्र / आख्या दाखिल करने हेतु${end}`);
  assert.equal(gen({ ...c, HWork: 'रिट', HWrit: '1234/2025', HWritFir: '227/2025' }), `${me} रिट याचिका सं0 1234/2025 से सम्बन्धित मु0अ0सं0 227/2025 की पैरवी हेतु${end}`);
  assert.equal(gen({ ...c, HWork: 'रिट', HWrit: '1234/2025' }), `${me} रिट याचिका सं0 1234/2025 की पैरवी हेतु${end}`);
  const k = (n: string) => f.keys.find((x: { key_name: string }) => x.key_name === n);
  assert.ok(JSON.parse(k('HWork').dropdown_options).options.every((o: { sub?: string }) => o.sub));
  assert.equal(k('HSec').default_value, '@FIR.section');
});
