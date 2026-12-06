/** Person details as cards (owner, चरण 3): expand, #prose, #name. Run: node --experimental-strip-types --test scripts/test_person_cards.ts */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync } from 'node:fs';
register('data:text/javascript,' + encodeURIComponent(
  "export async function resolve(s, c, next) { if (s === 'expo-sqlite/localStorage/install') return { url: 'data:text/javascript,', shortCircuit: true }; try { return await next(s, c); } catch (e) { if (s.startsWith('.') && !/\\.[a-z]+$/.test(s)) return next(s + '.ts', c); throw e; } }",
));
(globalThis as Record<string, unknown>).__DEV__ = false;
const { generateReport } = await import('../src/lib/templateEngine.ts');
const { deriveFormatValues } = await import('../src/lib/formatDerived.ts');
const seed = JSON.parse(readFileSync('assets/seed/formats_seed.json', 'utf8'));
const fmt = (id: string) => seed.formats.find((f: { id: string }) => f.id === id);
const P = (name: string, rel: string, father: string, addr: string, age = '') => ({ name, relationType: rel, fatherOrHusbandName: father, fullAddress: addr, age });

test('expand: a card fills the old single keys (age|वर्ष suffix, #2 = second card)', () => {
  const keys = [{ key_name: 'V', field_type: 'person_group', dropdown_options: JSON.stringify({ expand: { VName: 'name', VAge: 'age|वर्ष', Second: '#2:name', Addr: 'fullAddress' } }) }];
  const out = deriveFormatValues({ V: JSON.stringify([P('आरती', 'पुत्री', 'राज', 'ग्राम अ', '15'), P('सीता', 'पत्नी', 'राम', '')]) }, keys as never);
  assert.equal(out.VName, 'आरती');
  assert.equal(out.VAge, '15 वर्ष');
  assert.equal(out.Second, 'सीता');
  assert.equal(out.Addr, 'ग्राम अ');
  assert.equal(deriveFormatValues({ V: '' }, keys as never).VAge, '');
});

test('#prose: one person without "1.", #name = names only', () => {
  const keys = [{ key_name: 'A', field_type: 'person_group' }];
  const one = JSON.stringify([P('रामू', 'पुत्र', 'श्याम', 'ग्राम अ')]);
  const two = JSON.stringify([P('रामू', 'पुत्र', 'श्याम', 'ग्राम अ'), P('सोनू', 'पुत्र', 'मोहन', 'ग्राम अ')]);
  assert.equal(generateReport('{{A#prose}}', { A: one }, keys as never).trim(), 'रामू पुत्र श्याम निवासी ग्राम अ');
  assert.equal(generateReport('{{A#prose}}', { A: two }, keys as never).trim(), '1.रामू पुत्र श्याम 2.सोनू पुत्र मोहन निवासीगण ग्राम अ');
  assert.equal(generateReport('{{A#name}}', { A: two }, keys as never).trim(), 'रामू व सोनू');
});

test('converted formats print the card people (वापसी, तस्करा, फर्द पीड़िता, 183, मेडिकल)', () => {
  const w = fmt('sys-gd-fmt-wapsi');
  assert.ok(!w.keys.some((k: { key_name: string }) => /Nafar$/.test(k.key_name)));
  const r = generateReport(w.vivran, { doWapsi: '', h8: 'हाँ', h8FIR: '1/26', h8Names: JSON.stringify([P('रामू', 'पुत्र', 'श्याम', 'ग्राम अ')]), pad: 'उपनिरीक्षक', OfficerName: 'क' }, w.keys);
  assert.match(r, /अभियुक्त रामू पुत्र श्याम निवासी ग्राम अ का नाम प्रकाश में आया है।/);
  const b = fmt('sys-fmt-bayan-183-patra');
  const r2 = generateReport(b.vivran, { doL1: 'हाँ', Law: 'बीएनएसएस', Victim: JSON.stringify([P('आरती', 'पुत्री', 'राज', 'ग्राम म', '15')]), FIRNo: '1/24' }, b.keys);
  assert.match(r2, /पीड़िता आरती पुत्री राज निवासिनी ग्राम म उम्र 15 वर्ष/);
  const m = fmt('sys-fmt-cd-medical-avlokan');
  const r3 = generateReport(m.vivran, { p1Role: 'मजरूब', p1Card: JSON.stringify([P('रमेश', 'पुत्र', 'राजेन्द्र', 'ग्राम म', '45')]), p1Mlc: 'हाँ', p1MlcDate: '1.1.25' }, m.keys);
  assert.match(r3, /रमेश पुत्र राजेन्द्र निवासी ग्राम म उम्र 45 वर्ष/);
  for (const f of [w, b, m, fmt('sys-gd-fmt-taskara'), fmt('sys-fmt-fard-peedita-baramadgi')]) {
    const names = new Set(f.keys.map((k: { key_name: string }) => k.key_name));
    for (const t of f.vivran.matchAll(/\{\{(?:if:|ifnot:)?([A-Za-z0-9_]+)/g)) {
      const k = t[1];
      const derived = f.keys.some((kd: { dropdown_options?: string }) => (kd.dropdown_options ?? '').includes(`"${k}"`));
      if (!names.has(k) && !derived && !['each', 'count', 'any', 'none', 'sum', 'seq', 'dhara', 'uniq', 'cnt', 'ticks', 'order', 'part'].includes(k)) {
        assert.fail(`${f.id}: {{${k}}} has no field`);
      }
    }
  }
});

test('batch 2: बेल नोटिस, 35(3) नोटिस, पंचायतनामा/PM, फार्म 33, PM रिपोर्ट पत्र print the card', () => {
  const acc = JSON.stringify([P('रामचन्द्र', 'पुत्र', 'भिखारी', 'ग्राम भग्तिन खेड़ा थाना बछरावां जनपद रायबरेली')]);
  const b = fmt('sys-fmt-bail-notice-aakhya');
  assert.match(generateReport(b.vivran, { AccCard: acc }, b.keys), /अभि0 का नाम रामचन्द्र पुत्र भिखारी निवासी ग्राम भग्तिन खेड़ा/);
  const n = fmt('sys-fmt-notice-35-3-bnss');
  const rn = generateReport(n.vivran, { AccCard: acc }, n.keys);
  assert.match(rn, /रामचन्द्र पुत्र भिखारी निवासी ग्राम भग्तिन खेड़ा थाना बछरावां जनपद रायबरेली/);
  assert.match(rn, /अभियुक्त के हस्ताक्षर/);
  const woman = JSON.stringify([P('सीता', 'पत्नी', 'राम', 'ग्राम अ')]);
  assert.match(generateReport(n.vivran, { AccCard: woman }, n.keys), /अभियुक्ता के हस्ताक्षर/);
  // relation left empty on the card → पुत्र
  assert.match(generateReport(n.vivran, { AccCard: JSON.stringify([P('रामू', '', 'श्याम', 'ग्राम अ')]) }, n.keys), /रामू पुत्र श्याम/);
  const d = JSON.stringify([P('नेवल किशोर', 'पुत्र', 'राम आधार', 'नेवाजखेड़ा थाना हरचन्द्रपुर जनपद रायबरेली', '25')]);
  const pn = fmt('sys-fmt-cd-panchayatnama-pm-avlokan');
  const rp = generateReport(pn.vivran, { doPan: 'हाँ', Gender: 'मृतक', DCard: d }, pn.keys);
  assert.match(rp, /मृतक नेवल किशोर पुत्र राम आधार निवासी नेवाजखेड़ा थाना हरचन्द्रपुर जनपद रायबरेली उम्र 25 वर्ष/);
  const p33 = fmt('sys-fmt-postmortem-33');
  const r33 = generateReport(p33.vivran, { Gender: 'मृतक', DCard: d, PoliceStation: 'बछरावां', District: 'रायबरेली' }, p33.keys);
  assert.match(r33, /मृतक नेवल किशोर पुत्र राम आधार निवासी नेवाजखेड़ा थाना हरचन्द्रपुर जनपद रायबरेली उम्र 25 वर्ष का शव/);
  assert.doesNotMatch(r33, /जनपद रायबरेली थाना/);
  const pr = fmt('sys-fmt-postmortem-report-request');
  assert.match(generateReport(pr.vivran, { DeadCard: d }, pr.keys), /मृतक नेवल किशोर पुत्र राम आधार उम्र करीब 25 वर्ष निवासी नेवाजखेड़ा थाना हरचन्द्रपुर जनपद रायबरेली का पोस्टमार्टम/);
  for (const f of [b, n, pn, p33, pr]) {
    const names = new Set(f.keys.map((k: { key_name: string }) => k.key_name));
    for (const t of f.vivran.matchAll(/\{\{(?:if:|ifnot:)?([A-Za-z0-9_]+)/g)) {
      const k = t[1];
      const derived = f.keys.some((kd: { dropdown_options?: string }) => (kd.dropdown_options ?? '').includes(`"${k}"`));
      if (!names.has(k) && !derived && !['each', 'count', 'any', 'none', 'sum', 'seq', 'dhara', 'uniq', 'cnt', 'PoliceStation', 'District', 'OfficerName', 'Rank', 'PSName'].includes(k)) {
        assert.fail(`${f.id}: {{${k}}} has no field`);
      }
    }
  }
});

test('मेडिकल अवलोकन: सीटी स्कैन + सप्लीमेंट्री per person; डॉक्टर बयान: सप्लीमेंट्री बनाने वाले', () => {
  const m = fmt('sys-fmt-cd-medical-avlokan');
  const card = JSON.stringify([P('रमेश', 'पुत्र', 'राजेन्द्र', 'ग्राम म', '45')]);
  const r = generateReport(m.vivran, {
    p1Role: 'मजरूब', p1Card: card, p1Mlc: '', p1Ct: 'हाँ', p1CtDate: '15.07.2025', p1CtHosp: 'जिला अस्पताल रायबरेली', p1CtResult: 'सीटी हेड – NAD होना',
    p1Sup: 'हाँ', p1SupDate: '18.07.2025', p1SupHosp: 'सीएचसी बछरावां', p1SupDoc: 'इन्द्रभूषण', p1SupOpinion: 'चोट नं0 01 गंभीर प्रकृति की',
  }, m.keys);
  assert.match(r, /अवलोकन सी0टी0 स्कैन रिपोर्ट — मजरूब रमेश पुत्र राजेन्द्र निवासी ग्राम म उम्र 45 वर्ष का सी0टी0 स्कैन दिनांक 15\.07\.2025 को जिला अस्पताल रायबरेली में कराया गया है। रिपोर्ट में सीटी हेड – NAD होना अंकित है।/);
  assert.match(r, /अवलोकन सप्लीमेंट्री \(पूरक\) चिकित्सीय रिपोर्ट — मजरूब रमेश .* की सप्लीमेंट्री रिपोर्ट दिनांक 18\.07\.2025 को सीएचसी बछरावां में डॉ0 इन्द्रभूषण द्वारा तैयार की गयी है। रिपोर्ट में अंतिम राय चोट नं0 01 गंभीर प्रकृति की अंकित है।/);
  assert.doesNotMatch(r, /सी0टी0 स्कैन नं0|एम0एल0सी0\) नं0|\{\{/);
  // 2nd person hidden → nothing of theirs
  assert.doesNotMatch(generateReport(m.vivran, { p1Card: card, p1Mlc: '', p2Ct: 'हाँ', p2CtDate: 'x' }, m.keys), /सी0टी0/);
  const d = fmt('sys-fmt-cd-doctor-bayan');
  const pat = JSON.stringify([{ role: 'मजरूब', name: 'रमेश', from: '18.07.2025', inj: 'चोट नं0 01 गंभीर' }]);
  const base = { pad: 'उपनिरीक्षक', d1Hosp: 'सीएचसी', d1Name: 'इन्द्रभूषण', d1Who: 'मजरूब', d1Pat: pat, d1Close: 'मैं समर्थन करता हूँ' };
  const rs = generateReport(d.vivran, { ...base, d1Kind: 'सप्लीमेंट्री बनाने वाले' }, d.keys);
  assert.match(rs, /मजरूब का मेडिकल परीक्षण के बाद सप्लीमेंट्री \(पूरक\) रिपोर्ट बनाने वाले चिकित्सक डॉ0 इन्द्रभूषण/);
  assert.match(rs, /ने सप्लीमेंट्री रिपोर्ट व मेडिकल प्रपत्रों का अवलोकन करते हुए बताया कि दिनांक 18\.07\.2025 को मजरूब रमेश की सप्लीमेंट्री \(पूरक\) रिपोर्ट मेरे द्वारा तैयार की गयी थी। चोट नं0 01 गंभीर।/);
  const rt = generateReport(d.vivran, { ...base, d1Kind: 'इलाज करने वाले' }, d.keys);
  assert.match(rt, /मजरूब का मेडिकल करने वाले चिकित्सक/);
  assert.match(rt, /ने मेडिकल प्रपत्रों का अवलोकन करते हुए बताया कि दिनांक 18\.07\.2025 को मजरूब रमेश का मेडिकल परीक्षण मेरे द्वारा किया गया था।/);
  assert.doesNotMatch(rs + rt, /\{\{|\}\}/);
});

test('अभियुक्त का बयान v4 (owner): Accused = person cards ("asRows") — text unchanged, अभियुक्ता from the सम्बन्ध, own बयान per card', () => {
  const f = fmt('sys-fmt-cd-abhiyukt-bayan-35-3');
  const k = f.keys.find((x: { key_name: string }) => x.key_name === 'Accused');
  assert.equal(k.field_type, 'person_group');
  const o = JSON.parse(k.dropdown_options);
  assert.equal(o.asRows, true); assert.equal(o.cardText.field, 'own'); assert.equal(o.cardBadgeF, 'अभियुक्ता');
  const one = generateReport(f.vivran, { Bailable: 'हाँ', Accused: JSON.stringify([{ ...P('रामपाल', 'पुत्र', 'श्यामलाल', 'ग्राम अघौरा थाना बछरावां जनपद रायबरेली', '35'), mobile: '9876500001' }]) }, f.keys);
  assert.match(one, /तलाश की गयी तो रामपाल पुत्र श्यामलाल निवासी ग्राम अघौरा थाना बछरावां जनपद रायबरेली मो0 9876500001 उम्र करीब 35 वर्ष मौजूद मिला।/);
  assert.match(one, /बयान अभियुक्त — रामपाल पुत्र श्यामलाल .* पूछने पर जुर्म से इंकार करते हुए .* देना बता रहे हैं।/);
  const woman = generateReport(f.vivran, { Accused: JSON.stringify([{ ...P('सीता', 'पत्नी', 'राम', 'ग्राम अ'), own: 'मैं घटना के समय मायके में थी' }]) }, f.keys);
  assert.match(woman, /अभियुक्ता की तलाश .* मौजूद मिली।/);
  assert.match(woman, /बयान अभियुक्ता — सीता पत्नी राम निवासी ग्राम अ मैं घटना के समय मायके में थी।/);
  const two = generateReport(f.vivran, { Accused: JSON.stringify([P('क', 'पुत्र', 'ख', 'ग्राम अ'), P('ग', 'पुत्री', 'घ', 'ग्राम ब')]) }, f.keys);
  assert.match(two, /अभियुक्तगण की तलाश .* क पुत्र ख निवासी ग्राम अ व ग पुत्री घ निवासी ग्राम ब मौजूद मिले।/);
  assert.match(two, /बयान अभियुक्ता — ग पुत्री घ/);
  assert.doesNotMatch(one + woman + two, /\{|\}/);
});
