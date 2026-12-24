/**
 * स्मार्ट चालानी — rough text → 126/135 format values (src/lib/smartChalani.ts), checked against the real seed formats and the
 * real template engine. Run: node --experimental-strip-types --test scripts/test_smart_chalani.ts
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync } from 'node:fs';

register('data:text/javascript,' + encodeURIComponent(
  "export async function resolve(s, c, next) { if (s === 'expo-sqlite/localStorage/install') return { url: 'data:text/javascript,', shortCircuit: true }; try { return await next(s, c); } catch (e) { if (s.startsWith('.') && !/\\.[a-z]+$/.test(s)) return next(s + '.ts', c); throw e; } }",
));
(globalThis as Record<string, unknown>).__DEV__ = false;
const S = await import('../src/lib/smartChalani.ts');
const { generateReport } = await import('../src/lib/templateEngine.ts');

const OWNER = 'प्रथम पक्ष रामपाल पुत्र श्यामलाल उम्र 45 व मोहन पुत्र रामपाल उम्र 22, द्वितीय पक्ष सुरेश पुत्र बाबूलाल उम्र 40, सभी निवासी ग्राम अघौरा, रास्ते से निकलने को लेकर झगड़ा, बीट सूचना GD नं0 23';

test("owner's example is split without AI", () => {
  const ex = S.ruleExtract(OWNER);
  assert.equal(ex.source, 'beat');
  assert.equal(ex.refNo, '23');
  assert.equal(ex.village, 'अघौरा');
  assert.deepEqual(ex.firstParty.map((p) => [p.name, p.relation, p.father, p.age, p.village]),
    [['रामपाल', 'पुत्र', 'श्यामलाल', '45', 'अघौरा'], ['मोहन', 'पुत्र', 'रामपाल', '22', 'अघौरा']]);
  assert.deepEqual(ex.secondParty.map((p) => [p.name, p.father, p.age]), [['सुरेश', 'बाबूलाल', '40']]);
  assert.equal(ex.dispute, 'रास्ते से निकलने को लेकर झगड़ा');
  assert.equal(S.matterFromDispute(ex.dispute), 'रास्ते से निकलने को लेकर हुए वाद विवाद के कारण कसीदगी व तनाव व्याप्त है');
});

test('other sources, dates, women, बनाम', () => {
  const a = S.ruleExtract('NCR नं0 45/2026 दिनांक 12.12.2026, सीता पत्नी राम उम्र 30 बनाम गीता पुत्री श्याम उम्र 25 निवासी ग्राम भदोखर, मेड़ काटने को लेकर विवाद');
  assert.equal(a.source, 'ncr');
  assert.equal(a.refNo, '45/2026');
  assert.equal(a.refDate, '12/12/2026');
  assert.equal(a.firstParty[0].relation, 'पत्नी');
  assert.equal(a.secondParty[0].name, 'गीता');
  assert.equal(a.village, 'भदोखर');
  const b = S.ruleExtract('मु0अ0सं0 230/2026 धारा 115(2), 352 बीएनएस, प्रथम पक्ष राजू पुत्र कल्लू, द्वितीय पक्ष बबलू पुत्र छोटे, ग्राम सरैनी');
  assert.equal(b.source, 'mukadma');
  assert.equal(b.refNo, '230/2026');
  assert.match(b.sections, /^115\(2\), 352 बीएनएस$/);
  assert.equal(S.ruleExtract('प्रार्थना पत्र रामू पुत्र श्यामू बनाम कालू पुत्र भोलू').source, 'prarthna');
  assert.equal(S.ruleExtract('किसी का नाम नहीं').source, 'unknown');
  assert.equal(S.sourceOrDefault('unknown'), 'beat');
});

test('AI answer is checked again; AI gaps filled from the rule split', () => {
  assert.equal(S.cleanAiExtract(null), null);
  assert.equal(S.cleanAiExtract({ firstParty: [], secondParty: [] }), null);
  const ai = S.cleanAiExtract({
    source: 'hack', refNo: 7, refDate: '99/99/2026', sections: '', applicant: '',
    firstParty: [{ name: 'श्री रामपाल', relation: 'बेटा', father: 'श्यामलाल', age: '45 वर्ष', village: 'ग्राम अघौरा', address: '' }],
    secondParty: [{ name: '' }], village: '', dispute: 'के मध्य रास्ते को लेकर विवाद।',
  });
  assert.ok(ai);
  assert.equal(ai.source, 'unknown');
  assert.equal(ai.refNo, '');
  assert.equal(ai.refDate, '');
  assert.deepEqual([ai.firstParty[0].name, ai.firstParty[0].relation, ai.firstParty[0].age, ai.firstParty[0].village], ['रामपाल', '', '45', 'अघौरा']);
  assert.equal(ai.secondParty.length, 0);
  assert.equal(ai.dispute, 'रास्ते को लेकर विवाद');
  const m = S.mergeExtract(ai, S.ruleExtract(OWNER));
  assert.equal(m.source, 'beat');
  assert.equal(m.refNo, '23');
  assert.equal(m.firstParty[0].name, 'रामपाल');
  assert.equal(m.secondParty[0].name, 'सुरेश');
});

test('matter sentence', () => {
  assert.equal(S.matterFromDispute('मेड़ काटने'), 'मेड़ काटने को लेकर हुए वाद विवाद के कारण कसीदगी व तनाव व्याप्त है');
  assert.equal(S.matterFromDispute('जमीन के बँटवारे के कारण'), 'जमीन के बँटवारे के कारण उत्पन्न वाद विवाद से कसीदगी व तनाव व्याप्त है');
  assert.equal(S.matterFromDispute('नाली के पानी को लेकर हुए वाद विवाद के कारण कसीदगी व तनाव व्याप्त है।'), 'नाली के पानी को लेकर हुए वाद विवाद के कारण कसीदगी व तनाव व्याप्त है');
  assert.equal(S.matterFromDispute(''), '');
});

test('every 126/135 format: letters built from the split, names in, no {{token}} left', () => {
  const d = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  const ex = S.ruleExtract(OWNER);
  for (const src of S.CHALANI_SOURCES) {
    const f = d.formats.find((x: { id: string }) => x.id === src.formatId);
    assert.ok(f, src.formatId);
    const base: Record<string, string> = { PoliceStation: 'बछरावां', District: 'रायबरेली', OfficerName: 'राम सिंह' };
    for (const k of f.keys) {
      const dv = k.default_value as string | null;
      if (dv && !dv.startsWith('@') && !dv.startsWith('__FROM_')) base[k.key_name] = dv;
    }
    const v = { ...base, ...S.chalaniValues(ex, src.id, { thana: 'बछरावां', district: 'रायबरेली', stamp: 1, today: '2026-12-19', tehsil: 'महराजगंज' }) };
    const out = generateReport(f.vivran, v, f.keys);
    assert.doesNotMatch(out, /\{\{|\}\}/, src.id);
    assert.match(out, /रामपाल पुत्र श्यामलाल/, src.id);
    assert.match(out, /सुरेश पुत्र बाबूलाल/, src.id);
    assert.match(out, /ग्राम अघौरा/, src.id);
    assert.match(out, /तहसील महराजगंज/, src.id);
    assert.match(out, /रास्ते से निकलने को लेकर हुए वाद विवाद/, src.id);
    // owner: no "आज दिनांक" in the letters; the 130 notice keeps a blank "दिनांक .........." (filled by hand)
    assert.doesNotMatch(out, /आज दिनांक|19\/12\/2026/, src.id);
    assert.match(out, /भा0ना0सुं0सं0 दिनांक \.{10} द्वारा/, src.id);
    if (src.id === 'beat') assert.match(out, /जीडी न0 23/);
    if (src.id === 'mukadma') assert.ok(out.includes(S.BLANK), 'missing मु0अ0सं0 left as a blank');
  }
});

test('problems list', () => {
  const ex = S.ruleExtract(OWNER);
  assert.deepEqual(S.chalaniProblems(ex, 'beat', 'महराजगंज'), ['GD की तारीख नहीं मिली']);
  assert.ok(S.chalaniProblems(ex, 'beat', '').includes('तहसील नहीं मिली'));
  assert.ok(S.chalaniProblems(S.ruleExtract(''), 'mukadma', 'x').includes('मु0अ0सं0 नहीं मिला'));
});

test('"निवासी X" without ग्राम, dispute inside a clause with names', () => {
  const ex = S.ruleExtract('रामपाल पुत्र श्यामलाल निवासी अघौरा और सुरेश पुत्र बाबूलाल निवासी अघौरा के बीच खेत की मेड़ को लेकर विवाद');
  assert.equal(ex.village, 'अघौरा');
  assert.deepEqual([ex.firstParty[0].name, ex.secondParty[0].name, ex.secondParty[0].village], ['रामपाल', 'सुरेश', 'अघौरा']);
  assert.equal(ex.dispute, 'खेत की मेड़ को लेकर विवाद');
});

test('type first: its own boxes, typed values win, found values fill empty boxes', () => {
  const ex = S.ruleExtract(OWNER);
  assert.deepEqual(S.TYPE_FIELDS.beat.map((f) => f.key), ['refNo', 'refDate']);
  assert.deepEqual(S.missingTypeFields('beat', {}), ['GD नं0', 'GD की तारीख']);
  assert.deepEqual(S.missingTypeFields('yaksh', {}), []);
  assert.deepEqual(S.foundForBoxes(ex, 'beat', {}), { refNo: '23' });
  assert.deepEqual(S.foundForBoxes(ex, 'beat', { refNo: '99' }), {});
  const a = S.applyTyped(ex, 'beat', { refNo: '25', refDate: '2026-12-18' });
  assert.equal(a.source, 'beat');
  assert.equal(a.refNo, '25');
  assert.equal(a.refDate, '18/12/2026');
  const m = S.applyTyped(ex, 'mukadma', { refNo: '230/2026', sections: '115(2) बीएनएस' });
  assert.deepEqual([m.refNo, m.sections], ['230/2026', '115(2) बीएनएस']);
  const v = S.chalaniValues(a, 'beat', { thana: 'x', district: 'y', stamp: 1, today: '2026-12-19', tehsil: 't' });
  assert.equal(v.GD, '25');
  assert.equal(v.DateOfBeet, '2026-12-18');
  const h = S.chalaniValues(ex, 'thanabhraman', { thana: 'x', district: 'y', stamp: 1, today: '2026-12-19', tehsil: 't', hamrah: 'का0 राजू' });
  assert.equal(h.Hamrah, 'का0 राजू');
});

test('AI spelling corrections are kept and marked', () => {
  const ai = S.cleanAiExtract({
    source: 'beat', refNo: '', refDate: '', sections: '', applicant: '',
    firstParty: [{ name: 'रामपाल', relation: 'पुत्र', father: 'श्यामलाल', age: '45', village: 'अघौरा', address: '' }],
    secondParty: [], village: 'अघौरा', dispute: 'रास्ते से निकलने को लेकर',
    corrections: [{ from: 'रामपल', to: 'रामपाल' }, { from: 'x', to: 'x' }, { bad: 1 }, { from: 'रासते', to: 'रास्ते' }],
  });
  assert.ok(ai);
  assert.deepEqual(ai.corrections, [{ from: 'रामपल', to: 'रामपाल' }, { from: 'रासते', to: 'रास्ते' }]);
  assert.deepEqual(S.mergeExtract(ai, S.ruleExtract(OWNER)).corrections, ai.corrections);
  assert.deepEqual(S.markCorrected('1. रामपाल पुत्र श्यामलाल', ai.corrections), [
    { t: '1. ', fixed: false }, { t: 'रामपाल', fixed: true }, { t: ' पुत्र श्यामलाल', fixed: false },
  ]);
  assert.deepEqual(S.markCorrected('abc', []), [{ t: 'abc', fixed: false }]);
  assert.equal(S.cleanAiExtract({ firstParty: [{ name: 'क' }], secondParty: [] })?.corrections?.length, 0);
});

const VIV = 'खेत की मेड़ को लेकर लगभग दो वर्ष से विवाद चला आ रहा है । पूर्व में गाँव में पंचायत भी हो चुकी है जिसके चलते दोनों पक्षों में कसीदगी व तनाव व्याप्त है';

test('AI विवरण: cleaned, goes into Matter in every letter (and stays in the preview window), checks catch new facts', async () => {
  assert.equal(S.cleanVivran('के मध्य ' + VIV + ' ।'), VIV);
  assert.equal(S.cleanVivran('छोटा'), '');
  assert.equal(S.cleanVivran(5), '');
  const ai = S.cleanAiExtract({
    source: 'beat', refNo: '23', refDate: '', sections: '', applicant: '',
    firstParty: [{ name: 'रामपाल', relation: 'पुत्र', father: 'श्यामलाल', age: '45', village: 'अघौरा', address: '' }],
    secondParty: [{ name: 'सुरेश', relation: 'पुत्र', father: 'बाबूलाल', age: '40', village: 'अघौरा', address: '' }],
    village: 'अघौरा', dispute: 'खेत की मेड़ को लेकर', vivran: VIV + '।', corrections: [],
  });
  assert.ok(ai);
  assert.equal(ai.vivran, VIV);
  const ex = S.mergeExtract(ai, S.ruleExtract(OWNER));
  assert.equal(ex.vivran, VIV);
  assert.equal(S.matterOf(ex), VIV);
  assert.equal(S.matterOf({ ...ex, vivran: undefined }), S.matterFromDispute('खेत की मेड़ को लेकर'));
  assert.equal(S.mergeExtract(null, S.ruleExtract(OWNER)).vivran, undefined);

  const d = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  const f = d.formats.find((x: { id: string }) => x.id === 'sys-fmt-bnss126-beat');
  const base: Record<string, string> = { PoliceStation: 'बछरावां', District: 'रायबरेली', OfficerName: 'राम सिंह' };
  for (const k of f.keys) { const dv = k.default_value as string | null; if (dv && !dv.startsWith('@') && !dv.startsWith('__FROM_')) base[k.key_name] = dv; }
  const v = { ...base, ...S.chalaniValues(ex, 'beat', { thana: 'बछरावां', district: 'रायबरेली', stamp: 1, today: '2026-12-19', tehsil: 'महराजगंज' }) };
  const out = generateReport(f.vivran, v, f.keys);
  assert.ok(out.split(VIV).length - 1 >= 4, 'विवरण in every letter');
  const { markParts } = await import('../src/lib/infoCopy.ts');
  const parts = markParts(out, VIV);
  assert.deepEqual(parts.map((x) => x.on), [false, true, false]);
  assert.ok(parts[0].t.startsWith('… ') && parts[0].t.length < 175 && parts[0].t.includes('के मध्य'));
  assert.ok(parts[2].t.endsWith(' …') && parts[2].t.length < 110);
  assert.deepEqual(markParts('abc', 'zz'), [{ t: 'abc', on: false }]);
  assert.ok(!out.includes('व्याप्त है । ।'));

  const rough = OWNER.replace('रास्ते से निकलने को लेकर झगड़ा', 'खेत की मेड़ को लेकर झगड़ा, दो साल पुराना, पंचायत हुई थी');
  const ok = S.chalaniChecks({ ex, source: 'beat', tehsil: 'महराजगंज', roughText: rough, builtPlain: out, nowPlain: out });
  assert.ok(ok.every((c) => c.ok || c.text.includes('तारीख') || c.text.includes('भरनी बाकी')), JSON.stringify(ok));
  assert.ok(ok.some((c) => c.text.startsWith('AI के विवरण में कोई नई')));
  // the editor lost a name and the 126/135 line
  const cut = out.replace('सुरेश', 'X').replace(/126\/135/, '');
  const bad = S.chalaniChecks({ ex, source: 'beat', tehsil: 'महराजगंज', roughText: rough, builtPlain: out, nowPlain: cut });
  assert.ok(bad.some((c) => !c.ok && c.text.includes('सुरेश')));
  assert.ok(bad.some((c) => !c.ok && c.text.includes('126/135')));
  // the AI made up a date, a name and a धारा
  const made = { ...ex, vivran: 'दिनांक 20.12.2026 को मोहन पुत्र कल्लू ने धारा 352 का झगड़ा किया जिससे तनाव व्याप्त है' };
  const w = S.chalaniChecks({ ex: made, source: 'beat', tehsil: 'महराजगंज', roughText: rough, builtPlain: out, nowPlain: out }).find((c) => c.text.startsWith('विवरण में'));
  assert.ok(w && !w.ok);
  assert.match(w.text, /20\.12\.2026/);
  assert.match(w.text, /धारा/);
});

test('विवरण samples: names masked, closest first, built-in when none saved, chips', () => {
  assert.equal(S.maskVivran('रामपाल व सुरेश के बीच अघौरा में खेत की मेड़ को लेकर विवाद है, मो0 9876500001', ['रामपाल', 'सुरेश', 'अघौरा', '']),
    '……… व ……… के बीच ……… में खेत की मेड़ को लेकर विवाद है, मो0 ………');
  assert.equal(S.maskVivran('छोटा', []), '');
  const none = S.pickVivranSamples('खेत की मेड़', 'beat', []);
  assert.ok(none.startsWith('- '));
  assert.ok(none.split('\n')[0].includes('मेड़'), 'closest built-in first');
  const own = S.pickVivranSamples('नाली के पानी को लेकर', 'beat', [{ text: 'नाली के पानी को लेकर विवाद प्रचलित है जिससे तनाव व्याप्त है', source: 'beat' }]);
  assert.ok(own.split('\n')[0].includes('नाली'));
  assert.ok(own.split('\n').length <= 4);
  assert.equal(S.addChip('', 'विवाद पुराना है'), 'विवाद पुराना है');
  assert.equal(S.addChip('पंचायत हुई,', 'विवाद पुराना है'), 'पंचायत हुई, विवाद पुराना है');
  assert.equal(S.addChip('विवाद पुराना है', 'विवाद पुराना है'), 'विवाद पुराना है');
});

test('"AI ने समझा" card boxes: unchanged → same split; edited → names, age, people, गाँव, विवरण follow', () => {
  const ex = { ...S.ruleExtract(OWNER), vivran: 'रास्ते से निकलने को लेकर वाद विवाद हुआ' };
  const boxes = { first: S.peopleText(ex.firstParty), second: S.peopleText(ex.secondParty), place: S.placeText(ex) };
  assert.equal(boxes.first, '1. रामपाल पुत्र श्यामलाल, 45 वर्ष\n2. मोहन पुत्र रामपाल, 22 वर्ष');
  assert.equal(boxes.place, 'ग्राम अघौरा · रास्ते से निकलने को लेकर वाद विवाद हुआ');
  assert.deepEqual(S.applyCardEdits(ex, boxes), ex);
  const ed = S.applyCardEdits(ex, {
    first: '1. रामपाल पुत्र श्याम लाल, 46 वर्ष',
    second: '1. सुरेश पुत्र बाबूलाल, 40 वर्ष\n2. गीता पत्नी सुरेश उम्र 38\n\n3. राजू',
    place: 'ग्राम कनवा · खेत की मेड़ को लेकर वाद विवाद हुआ।',
  });
  assert.deepEqual(ed.firstParty.map((p) => [p.name, p.relation, p.father, p.age, p.village]), [['रामपाल', 'पुत्र', 'श्याम लाल', '46', 'कनवा']]);
  assert.deepEqual(ed.secondParty.map((p) => [p.name, p.relation, p.father, p.age]),
    [['सुरेश', 'पुत्र', 'बाबूलाल', '40'], ['गीता', 'पत्नी', 'सुरेश', '38'], ['राजू', '', '', '']]);
  assert.equal(ed.village, 'कनवा');
  assert.equal(ed.vivran, 'खेत की मेड़ को लेकर वाद विवाद हुआ');
  // no AI विवरण → the short dispute is what changes
  const noAi = S.ruleExtract(OWNER);
  assert.equal(S.applyCardEdits(noAi, { first: S.peopleText(noAi.firstParty), second: S.peopleText(noAi.secondParty), place: 'ग्राम अघौरा · नाली का झगड़ा' }).dispute, 'नाली का झगड़ा');
  // the edited card builds a real चालानी
  for (const src of ['beat', 'ncr'] as const) {
    const out = buildFor(src, ed);
    assert.match(out, /श्याम लाल/); assert.match(out, /गीता/); assert.match(out, /कनवा/); assert.match(out, /खेत की मेड़/);
  }
});

function buildFor(src: 'beat' | 'ncr', ex: ReturnType<typeof S.ruleExtract>): string {
  const d = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  const f = d.formats.find((x: { id: string }) => x.id === S.formatIdOf(src));
  const base: Record<string, string> = { PoliceStation: 'बछरावां', District: 'रायबरेली', OfficerName: 'राम सिंह' };
  for (const k of f.keys) {
    const dv = k.default_value as string | null;
    if (dv && !dv.startsWith('@') && !dv.startsWith('__FROM_')) base[k.key_name] = dv;
  }
  return generateReport(f.vivran, { ...base, ...S.chalaniValues(ex, src, { thana: 'बछरावां', district: 'रायबरेली', stamp: 1, today: '2026-12-19', tehsil: 'महराजगंज' }) }, f.keys);
}

// ── 170/126/135 गिरफ्तारी चालानी (owner, 1A 2A 3A) ────────────────────────────
const C7 = await import('../src/lib/smartChalani170.ts');
const ROUGH_170 = 'रामपाल पुत्र श्यामलाल उम्र 45 व मोहन पुत्र रामपाल उम्र 22 बनाम सुरेश पुत्र बाबूलाल उम्र 40, सभी निवासी ग्राम अघौरा, नाली के पानी को लेकर मारपीट पर आमादा, 14:30 बजे गिरफ्तार, सूचना पिता श्यामलाल को दी';

test('170: kinds → the 7 formats; मुकदमा only एकपक्षीय', () => {
  const d = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  const ids = new Set(d.formats.map((x: { id: string }) => x.id));
  const got = new Set<string>();
  for (const k of C7.KINDS_170) for (const sd of ['ek', 'ubhay'] as const) { const id = C7.formatId170(k.id, sd); assert.ok(ids.has(id), id); got.add(id); }
  assert.equal(got.size, 7);
  assert.equal(C7.formatId170('mukadma', 'ubhay'), 'sys-fmt-bnss170-mukadma');
});

test('170: time / सूचना without AI; ek puts everyone in one list', () => {
  const r = C7.ruleExtra170(ROUGH_170);
  assert.equal(r.arrestTime, '14.30');
  assert.equal(r.inform, 'पिता श्यामलाल');
  assert.equal(C7.normTime('9 बजे'), '09.00');
  assert.equal(C7.normTime('25:10'), '');
  const ek = C7.merge170(S.ruleExtract(ROUGH_170), null, r, 'ek');
  assert.equal(ek.firstParty.length, 3);
  assert.equal(ek.secondParty.length, 0);
  assert.equal(C7.prefillBox('… समय करीब ……… बजे नियमानुसार …', ek), '… समय करीब 14.30 बजे नियमानुसार …');
});

test('170 3A guard: only the ……… may change, «marks» stay', () => {
  const def = 'उक्त सूचना पर पाया कि प्रथम पक्ष के ……… तथा द्वितीय पक्ष के ……… के मध्य ……… बात को लेकर विवाद हो रहा था। ग्राम «गाँव» में।';
  const ok = C7.acceptFilled(def, 'उक्त सूचना पर पाया कि प्रथम पक्ष के रामपाल व मोहन तथा द्वितीय पक्ष के सुरेश के मध्य नाली के पानी की बात को लेकर विवाद हो रहा था। ग्राम «गाँव» में।');
  assert.ok(ok);
  assert.deepEqual(ok.fills, ['रामपाल व मोहन', 'सुरेश', 'नाली के पानी की']);
  assert.equal(C7.acceptFilled(def, def.replace('विवाद हो रहा था', 'झगड़ा था').replace(/………/g, 'x')), null, 'fixed words changed');
  assert.equal(C7.acceptFilled(def, def.replace('«गाँव»', 'अघौरा').replace(/………/g, 'x')), null, 'mark dropped');
  const keep = C7.acceptFilled(def, def);
  assert.ok(keep);
  assert.deepEqual(keep.fills, []);
});

test('every 170 format: letters built from the split, names + time in, no {{token}} left', () => {
  const d = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  for (const k of C7.KINDS_170) for (const sd of ['ek', 'ubhay'] as const) {
    if (k.id === 'mukadma' && sd === 'ubhay') continue;
    const id = C7.formatId170(k.id, sd);
    const f = d.formats.find((x: { id: string }) => x.id === id);
    const ex = C7.merge170(S.ruleExtract(ROUGH_170), null, C7.ruleExtra170(ROUGH_170), sd);
    const base: Record<string, string> = { PoliceStation: 'बछरावां', District: 'रायबरेली', OfficerName: 'राम सिंह' };
    const boxes: Record<string, string> = {};
    for (const key of f.keys) {
      const dv = key.default_value as string | null;
      if (dv && !dv.startsWith('@') && !dv.startsWith('__FROM_')) base[key.key_name] = dv;
      if (dv && (C7.BOX_KEYS as readonly string[]).includes(key.key_name)) boxes[key.key_name] = C7.prefillBox(dv, ex);
    }
    const typed = k.id === 'mukadma' ? { refNo: '230/2026', sections: '115(2) बीएनएस', complainant: 'वादिनी रेनू पत्नी धीरज' } : {};
    const v = { ...base, ...C7.values170(ex, k.id, sd, { thana: 'बछरावां', district: 'रायबरेली', stamp: 1, today: '2026-12-19', tehsil: 'महराजगंज', typed, boxes }) };
    const out = generateReport(f.vivran, v, f.keys);
    assert.doesNotMatch(out, /\{\{|\}\}|«|»/, id);
    assert.match(out, /रामपाल पुत्र श्यामलाल/, id);
    assert.match(out, /सुरेश पुत्र बाबूलाल/, id);
    assert.match(out, /14\.30 बजे/, id);
    assert.match(out, /तहसील महराजगंज/, id);
    assert.match(out, /170/, id);
    if (k.id === 'mukadma') assert.match(out, /230\/2026/);
    const checks = C7.checks170({ ex, kind: k.id, side: sd, typed, tehsil: 'महराजगंज', roughText: ROUGH_170, fills: [], builtPlain: out, nowPlain: out });
    assert.ok(checks.some((c) => c.ok && /गिरफ्तार व्यक्ति/.test(c.text)), id);
    if (sd === 'ubhay') assert.ok(checks.some((c) => c.ok && /प्रथम पक्ष 2 · द्वितीय पक्ष 1/.test(c.text)), id);
  }
});
