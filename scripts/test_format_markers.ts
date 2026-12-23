/**
 * Tests for layout marks in formats (src/lib/formatMarkers.ts).
 * Run: node --experimental-strip-types --test scripts/test_format_markers.ts
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync } from 'node:fs';

register('data:text/javascript,' + encodeURIComponent(
  "export async function resolve(s, c, next) { try { return await next(s, c); } catch (e) { if (s.startsWith('.') && !/\\.[a-z]+$/.test(s)) return next(s + '.ts', c); throw e; } }",
));
(globalThis as Record<string, unknown>).__DEV__ = false;
const M = await import('../src/lib/formatMarkers.ts');
const E = await import('../src/lib/formatParsingEngine.ts');
const P = await import('../src/lib/printLayout.ts');

const SAMPLE = [
  '[[पत्र]]',
  '[[शीर्षक]] रिपोर्ट चालानी अन्तर्गत धारा 126/135 BNSS थाना बछरावा',
  '',
  '[[सेवा में]] सेवा मे,',
  'श्रीमान उपजिलामजिस्ट्रेट महोदय',
  '[[पक्ष]] वादी- उ0नि0 जीतेश सिंह',
  'प्रथम पक्ष',
  '[[महोदय]] महोदय,',
  '[[विवरण]] निवेदन है कि … रिपोर्ट … कृपा करें।',
  '',
  '[[समापन]] रिपोर्ट सादर सेवा मे प्रेषित है ।',
  '[[गवाह]] गवाहान – द्वितीय पक्ष',
  '',
  '[[संलग्नक]] संलग्नक -',
  'रिपोर्ट चालानी 01 वर्क | (जीतेश सिंह)',
  'नकल रपट 1 वर्क | उ0नि0',
  '',
  '[[पत्र]]',
  '[[बीच]] न्यायालय उपजिला मजिस्ट्रेट',
  'नोटिस अन्तर्गत धारा 130',
  '[[दोनों ओर]] शासन | बनाम कुसुम आदि',
  '[[विवरण]] अधोहस्ताक्षरी के समक्ष …',
  '',
  'मैं थानाध्यक्ष …',
  '[[दाएँ]] उपजिला मजिस्ट्रेट, तहसील महराजगंज',
].join('\n');

test('marks are detected and read', () => {
  assert.equal(M.hasFormatMarkers(SAMPLE), true);
  assert.equal(M.hasFormatMarkers('सेवा मे,\n[[SADHARAN]]'), false);
  assert.deepEqual(M.readMark('[[सेवा में]] सेवा मे,'), { role: 'sewa', rest: 'सेवा मे,' });
  assert.equal(M.readMark('[[अनजान]] x'), null);
});

test('letters split at [[पत्र]] and sections come from the marks', () => {
  const letters = E.splitIntoSubLetters(SAMPLE);
  assert.equal(letters.length, 2);
  const m = E.parseIntoDocumentModel(letters[0]);
  assert.equal(m.marked, true);
  assert.match(m.header, /^रिपोर्ट चालानी/);
  assert.deepEqual(m.sewaMein, ['सेवा मे,', 'श्रीमान उपजिलामजिस्ट्रेट महोदय']);
  assert.deepEqual(m.parties, ['वादी- उ0नि0 जीतेश सिंह', 'प्रथम पक्ष']);
  assert.equal(m.salutation, 'महोदय,');
  // "रिपोर्ट" inside the body does not start a new letter or a closing
  assert.equal(m.body.length, 1);
  assert.equal(m.closing, 'रिपोर्ट सादर सेवा मे प्रेषित है ।');
  assert.equal(m.attachments.length, 2);
  const n = E.parseIntoDocumentModel(letters[1]);
  assert.deepEqual(n.bodyBlocks?.map((b) => b.kind), ['center', 'center', 'split', 'para', 'para', 'right']);
});

test('print: one sheet per letter, attachments 1, 2 with signature column', () => {
  const html = P.renderTextForPrint(SAMPLE);
  assert.equal((html.match(/class="doc-letter"/g) ?? []).length, 2);
  assert.match(html, /class="att">1\. रिपोर्ट चालानी 01 वर्क<\/td><td class="sig">\(जीतेश सिंह\)/);
  assert.match(html, /class="att">2\. नकल रपट 1 वर्क<\/td><td class="sig">उ0नि0/);
  assert.match(html, /doc-center">न्यायालय उपजिला मजिस्ट्रेट/);
  assert.match(html, /doc-split"><tr><td>शासन<\/td><td>बनाम कुसुम आदि/);
  assert.match(html, /doc-right">उपजिला मजिस्ट्रेट/);
  assert.doesNotMatch(html, /\[\[/);
});

test('strip: no marks left, attachments numbered again', () => {
  const plain = M.stripFormatMarkers(SAMPLE);
  assert.doesNotMatch(plain, /\[\[/);
  assert.match(plain, /^1\.\tरिपोर्ट चालानी 01 वर्क\t+\(जीतेश सिंह\)$/m);
  assert.match(plain, /^2\.\tनकल रपट 1 वर्क\t+उ0नि0$/m);
  assert.match(plain, /^सेवा मे,$/m);
});

test('editor HTML keeps the layout after a round trip (and after an added line)', () => {
  const models = E.splitIntoSubLetters(SAMPLE).map(E.parseIntoDocumentModel);
  const editorHtml = E.renderModelsForEditor(models);
  assert.equal(M.hasEditorMarks(editorHtml), true);
  const direct = P.renderTextForPrint(SAMPLE);
  const back = P.renderTextForPrint(M.editorHtmlToMarkedText(editorHtml));
  assert.equal(back, direct);
  // The user presses Enter in the body: the new div copies data-fmt="विवरण".
  const edited = editorHtml.replace('कृपा करें।</div>', 'कृपा करें।</div><div data-fmt="विवरण" style="">नया पैरा</div>');
  const html2 = P.renderTextForPrint(M.editorHtmlToMarkedText(edited));
  assert.match(html2, /<p>नया पैरा<\/p>/);
  assert.equal((html2.match(/class="doc-letter"/g) ?? []).length, 2);
});

test('owner 126/135 formats: 7 sheets each (last = सिपाही note / GD प्रारूप), attachments 1-3 on the 126/135 letters only, nothing lost', () => {
  const d = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  const fmts = d.formats.filter((f: { id: string }) => f.id.startsWith('sys-fmt-bnss126'));
  assert.equal(fmts.length, 6); // + प्रार्थना पत्र जांच
  for (const f of fmts) {
    assert.equal(M.hasFormatMarkers(f.vivran), true, f.id);
    const html = P.renderTextForPrint(f.vivran);
    // Last sheet: "चालानी का GD प्रारूप" (बीट + यक्ष बीट: below "सिपाही के लिए बीट सूचना").
    assert.equal((html.match(/class="doc-letter"/g) ?? []).length, 7, f.id);
    assert.match(html, /doc-center">चालानी का GD प्रारूप<\/p><p>[^<]*आया जहाँ पर जांच मे ज्ञात हुआ कि/, f.id);
    assert.equal((html.match(/doc-closing/g) ?? []).length, 4, f.id);
    // संलग्नक only on the two 126/135 letters — the 135(3) letters have none (owner)
    assert.deepEqual((html.match(/class="att">\d+/g) ?? []).map((x: string) => x.slice(12)), ['1', '2', '3', '1', '2', '3'], f.id);
    assert.doesNotMatch(html, /\[\[/, f.id);
  }
});

test('[[सूची]]: lines stay separate, left, no indent; gap after a right line', () => {
  const t = '[[पत्र]]\n[[विवरण]] क्षेत्राधिकार के अन्तर्गत आता है।\n\n[[सूची]] 1.राम\n2.श्याम नि0गण ग्राम क\n\n[[विवरण]] मैं थानाध्यक्ष …\n[[दाएँ]] उपजिला मजिस्ट्रेट\n[[विवरण]] प्रतिलिप - …';
  const m = E.parseIntoDocumentModel(E.splitIntoSubLetters(t)[0]);
  assert.deepEqual(m.bodyBlocks?.map((b) => b.kind), ['para', 'line', 'line', 'para', 'right', 'para']);
  const html = P.renderTextForPrint(t);
  assert.match(html, /<p class="doc-line">1\.राम<\/p><p class="doc-line">2\.श्याम नि0गण ग्राम क<\/p>/);
  assert.match(P.LETTER_SHEET_CSS, /p\.doc-right \+ p:not\(\.doc-right\) \{ margin-top: 1\.5em/);
  const back = P.renderTextForPrint(M.editorHtmlToMarkedText(E.renderModelsForEditor([m])));
  assert.equal(back, html);
});

test('party headings: प्रथम पक्ष alone and "( बनाम- एकपक्षीय )" are centred, bold, underlined', () => {
  assert.equal(P.isPartyHeading('प्रथम पक्ष'), true);
  assert.equal(P.isPartyHeading('( बनाम- एकपक्षीय )'), true);
  assert.equal(P.isPartyHeading('( बनाम- द्वितीय पक्ष  )'), true);
  assert.equal(P.isPartyHeading('राज्य द्वारा- उ0नि0 जीतेश सिंह'), false);
  const t = '[[पत्र]]\n[[शीर्षक]] रिपोर्ट\n[[सेवा में]] सेवा में,\nश्रीमान\n[[पक्ष]] राज्य द्वारा- उ0नि0 क\n( बनाम- एकपक्षीय )\n1.राम\n[[महोदय]] महोदय,\n[[विवरण]] क';
  assert.match(P.renderTextForPrint(t), /<p class="party-head">\( बनाम- एकपक्षीय \)<\/p>/);
  const ed = E.renderModelsForEditor([E.parseIntoDocumentModel(E.splitIntoSubLetters(t)[0])]);
  assert.match(ed, /text-align:center;"><b><u>\( बनाम- एकपक्षीय \)<\/u><\/b>/);
});

test('**bold** in a body paragraph: <b> in print + editor, kept after the editor round trip, stripped in plain text', () => {
  const t = '[[पत्र]]\n[[शीर्षक]] रिपोर्ट\n[[सेवा में]] सेवा में,\nश्रीमान\n[[महोदय]] महोदय,\n[[विवरण]] पहला पैरा।\n\n**अतः रिमांड स्वीकृत करने की कृपा करें।**\n[[बीच]] बीच की लाइन';
  const html = P.renderTextForPrint(t);
  assert.match(html, /<p><b>अतः रिमांड स्वीकृत करने की कृपा करें।<\/b><\/p>/);
  const ed = E.renderModelsForEditor([E.parseIntoDocumentModel(E.splitIntoSubLetters(t)[0])]);
  assert.match(ed, /<b>अतः रिमांड/);
  assert.equal(P.renderTextForPrint(M.editorHtmlToMarkedText(ed)), html);
  assert.doesNotMatch(M.stripFormatMarkers(t), /\*\*/);
  assert.deepEqual(M.splitInlineBold('क **ख** ग'), [{ text: 'क ', bold: false }, { text: 'ख', bold: true }, { text: ' ग', bold: false }]);
});

test('[[तालिका]]: bordered table (heading row bold), blank line ends it, same after the editor round trip', () => {
  const t = '[[पत्र]]\n[[बीच]] पुलिस फार्म नं0 33\n[[तालिका]] क | ख | ग\n1 | 2 | 3\n\n[[हस्ताक्षर]] (राम)';
  const m = E.parseIntoDocumentModel(E.splitIntoSubLetters(t)[0]);
  assert.deepEqual(m.bodyBlocks?.map((b) => b.kind), ['center', 'table']);
  const html = P.renderTextForPrint(t);
  assert.match(html, /<table class="doc-table"><tr><th>क<\/th><th>ख<\/th><th>ग<\/th><\/tr><tr><td style="height:60mm">1<\/td><td style="height:60mm">2<\/td><td style="height:60mm">3<\/td><\/tr><\/table>/);
  const ed = E.renderModelsForEditor([m]);
  assert.equal(P.renderTextForPrint(M.editorHtmlToMarkedText(ed)), html);
  assert.match(M.stripFormatMarkers(t), /क \| ख \| ग/);
});

test('[[चित्र]]: named picture centred in print + editor round trip, dropped from plain text; unknown name prints nothing', () => {
  const t = '[[पत्र]]\n[[बीच]] फोटो लाश\n[[विवरण]] मृतक राम\n[[चित्र]] फोटो-लाश-पुरुष\n[[हस्ताक्षर]] (राम)';
  const m = E.parseIntoDocumentModel(E.splitIntoSubLetters(t)[0]);
  assert.deepEqual(m.bodyBlocks?.map((b) => b.kind), ['center', 'para', 'image']);
  const html = P.renderTextForPrint(t);
  assert.match(html, /<p class="doc-image"><img src="data:image\/png;base64,iVBOR/);
  assert.equal(P.renderTextForPrint(M.editorHtmlToMarkedText(E.renderModelsForEditor([m]))), html);
  assert.doesNotMatch(M.stripFormatMarkers(t), /फोटो-लाश-पुरुष/);
  assert.doesNotMatch(P.renderTextForPrint(t.replace('फोटो-लाश-पुरुष', 'कुछ-और')), /<img/);
});

test('[[तालिका]] options: "(12mm)" row height, "#" heading row, a row without "|" spans the width — kept after the editor round trip', () => {
  const t = '[[पत्र]]\n[[बीच]] अवकाश\n[[तालिका]] (12mm) थाना प्रभारी की संस्तुति | दिवस | कब से कब तक | हस्ताक्षर\n |  |  | \n# क्षेत्राधिकारी की संस्तुति | दिवस | कब से कब तक | हस्ताक्षर\n |  |  | \nसहमत हो तो केवल हस्ताक्षर करें।\n\n[[हस्ताक्षर]] (राम)';
  const tb = M.parseTableBlock('(12mm) a | b\n | \n# c | d\nनोट');
  assert.equal(tb.heightMm, 12);
  assert.equal(tb.cols, 2);
  assert.deepEqual(tb.rows.map((r) => [r.head, r.full]), [[true, false], [false, false], [true, false], [false, true]]);
  const html = P.renderTextForPrint(t);
  assert.equal((html.match(/<th>/g) ?? []).length, 8);
  assert.match(html, /<td style="height:12mm"><\/td>/);
  assert.match(html, /<td class="full" colspan="4">सहमत हो तो केवल हस्ताक्षर करें।<\/td>/);
  const m = E.parseIntoDocumentModel(E.splitIntoSubLetters(t)[0]);
  assert.equal(P.renderTextForPrint(M.editorHtmlToMarkedText(E.renderModelsForEditor([m]))), html);
  const plain = M.stripFormatMarkers(t);
  assert.doesNotMatch(plain, /\(12mm\)|^#/m);
  assert.match(plain, /^क्षेत्राधिकारी की संस्तुति \| दिवस/m);
});

test('**bold** also works in [[सूची]] lines (print + editor round trip)', () => {
  const t = '[[पत्र]]\n[[सूची]] **जनता दर्शन संख्या –** 232/25\n**आवेदक का नाम –** राम';
  const html = P.renderTextForPrint(t);
  assert.match(html, /<p class="doc-line"><b>जनता दर्शन संख्या –<\/b> 232\/25<\/p><p class="doc-line"><b>आवेदक का नाम –<\/b> राम<\/p>/);
  const m = E.parseIntoDocumentModel(E.splitIntoSubLetters(t)[0]);
  assert.equal(P.renderTextForPrint(M.editorHtmlToMarkedText(E.renderModelsForEditor([m]))), html);
});

test('**bold** also works in [[पक्ष]] lines', () => {
  const t = '[[पत्र]]\n[[सेवा में]] सेवा में,\nश्रीमान\n[[पक्ष]] **1. आवेदक –** राम\n[[महोदय]] महोदय,\n[[विवरण]] पाठ';
  const html = P.renderTextForPrint(t);
  assert.match(html, /<p><b>1\. आवेदक –<\/b> राम<\/p>/);
  const m = E.parseIntoDocumentModel(E.splitIntoSubLetters(t)[0]);
  assert.equal(P.renderTextForPrint(M.editorHtmlToMarkedText(E.renderModelsForEditor([m]))), html);
});

test('[[तालिका]] column widths [a/b/c] and ⏎ line breaks in a cell (print + editor round trip)', () => {
  const t = '[[पत्र]]\n[[तालिका]] (6mm) [8/27/65] क्र0 | विषय | विवरण\n1 | घटना | ए– दिनांक – 01.01.2025 ⏎ बी– FIR – 02.01.2025';
  const tb = M.parseTableBlock('(6mm) [8/27/65] a | b | c\n1 | 2 | 3');
  assert.deepEqual(tb.widths, [8, 27, 65]);
  assert.equal(tb.heightMm, 6);
  const html = P.renderTextForPrint(t);
  assert.match(html, /<col style="width:8%"><col style="width:27%"><col style="width:65%">/);
  assert.match(html, /ए– दिनांक – 01\.01\.2025<br>बी– FIR – 02\.01\.2025/);
  const m = E.parseIntoDocumentModel(E.splitIntoSubLetters(t)[0]);
  assert.equal(P.renderTextForPrint(M.editorHtmlToMarkedText(E.renderModelsForEditor([m]))), html);
  assert.doesNotMatch(M.stripFormatMarkers(t), /⏎|\[8\//);
});

test('126/135 formats: "अतः श्रीमान जी…" and the 135(3) "अतः महोदय…" are their own paragraphs (owner)', async () => {
  const { generateReport } = await import('../src/lib/templateEngine.ts');
  const seed = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  const person = (name: string) => ({ name, relationType: 'पुत्र', fatherOrHusbandName: 'श्याम', age: '35', fullAddress: 'ग्राम अ' });
  for (const f of seed.formats.filter((x: { id: string }) => x.id.startsWith('sys-fmt-bnss126-'))) {
    const v: Record<string, string> = {};
    for (const k of f.keys) v[k.key_name] = 'X';
    v.firstpartyDetails = JSON.stringify([person('राम')]);
    v.secondpartyDetail = JSON.stringify([person('सोहन')]);
    const html = P.renderTextForPrint(generateReport(f.vivran, v, f.keys, { keepMarkers: true }));
    assert.equal((html.match(/<p>अतः श्रीमान जी से निवेदन है कि शान्ति/g) ?? []).length, 2, f.id);
    assert.equal((html.match(/<p>अतः महोदय से निवेदन/g) ?? []).length, 2, f.id);
    assert.doesNotMatch(html, /[।|] (अतः )?(श्रीमान जी|महोदय) से निवेदन/, f.id);
  }
});

test('थाना क्षेत्र भ्रमण: the द्वितीय पक्ष letter asks to bind द्वितीय पक्ष (was "उभय पक्ष")', async () => {
  const { generateReport } = await import('../src/lib/templateEngine.ts');
  const seed = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  const f = seed.formats.find((x: { id: string }) => x.id === 'sys-fmt-bnss126-thanabhraman');
  const person = (name: string) => ({ name, relationType: 'पुत्र', fatherOrHusbandName: 'श्याम', age: '35', fullAddress: 'ग्राम अ' });
  const v: Record<string, string> = {};
  for (const k of f.keys) v[k.key_name] = 'X';
  Object.assign(v, { FirstParty: 'प्रथम पक्ष', secondparty: 'द्वितीय पक्ष', firstpartyDetails: JSON.stringify([person('राम')]), secondpartyDetail: JSON.stringify([person('सोहन')]) });
  const out = generateReport(f.vivran, v, f.keys);
  assert.match(out, /कायम रखने हेतु द्वितीय पक्ष उपरोक्त को अधिक से अधिक/);
  assert.doesNotMatch(out, /कायम रखने हेतु उभय पक्ष उपरोक्त/);
});

test('थाना क्षेत्र भ्रमण: हमराह box → "मय हमराह का0 सुखराम के थाना हाजा"; empty → as before', async () => {
  const { generateReport } = await import('../src/lib/templateEngine.ts');
  const seed = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  const f = seed.formats.find((x: { id: string }) => x.id === 'sys-fmt-bnss126-thanabhraman');
  const person = (name: string) => ({ name, relationType: 'पुत्र', fatherOrHusbandName: 'श्याम', age: '35', fullAddress: 'ग्राम अ' });
  const v: Record<string, string> = {};
  for (const k of f.keys) v[k.key_name] = 'X';
  Object.assign(v, { pad: 'उपनिरीक्षक', firstpartyDetails: JSON.stringify([person('राम')]), secondpartyDetail: JSON.stringify([person('सोहन')]) });
  const withH = generateReport(f.vivran, { ...v, Hamrah: 'का0 सुखराम' }, f.keys);
  assert.equal((withH.match(/मैं उपनिरीक्षक मय हमराह का0 सुखराम के थाना हाजा से रवाना/g) ?? []).length, 2);
  const noH = generateReport(f.vivran, { ...v, Hamrah: '' }, f.keys);
  assert.equal((noH.match(/मैं उपनिरीक्षक मय हमराह थाना हाजा से रवाना/g) ?? []).length, 2);
});

test('126/135: no "आज दिनांक" in the 126/135 letters, 130 notice "दिनांक ..........", no गवाहान line / boxes (owner, sample A)', async () => {
  const { generateReport } = await import('../src/lib/templateEngine.ts');
  const seed = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  const person = (name: string) => ({ name, relationType: 'पुत्र', fatherOrHusbandName: 'श्याम', age: '35', fullAddress: 'ग्राम अ' });
  const fs = seed.formats.filter((x: { id: string }) => x.id.startsWith('sys-fmt-bnss126-'));
  assert.equal(fs.length, 6);
  for (const f of fs) {
    for (const gone of ['DateOfAction', 'Gawah1', 'Gawah2', 'doGawah']) {
      assert.ok(!f.keys.some((k: { key_name: string }) => k.key_name === gone) && !f.vivran.includes(gone), `${f.id} ${gone}`);
    }
    assert.ok(!f.vivran.includes('[[गवाह]]'), f.id);
    const v: Record<string, string> = {};
    for (const k of f.keys) v[k.key_name] = 'X';
    Object.assign(v, { FirstParty: 'प्रथम पक्ष', secondparty: 'द्वितीय पक्ष', firstpartyDetails: JSON.stringify([person('राम')]), secondpartyDetail: JSON.stringify([person('सोहन')]) });
    const out = generateReport(f.vivran, v, f.keys);
    assert.doesNotMatch(out, /आज दिनांक/, f.id);
    assert.doesNotMatch(out, /गवाहान|गवाही देंगे/, f.id);
    assert.equal((out.match(/निवेदन है कि (मुझ|मैं) /g) ?? []).length, 2, f.id);
    assert.equal((out.match(/भा0ना0सुं0सं0 दिनांक \.{10} द्वारा अवगत कराया गया/g) ?? []).length, 2, f.id);
    const html = P.renderTextForPrint(generateReport(f.vivran, v, f.keys, { keepMarkers: true }));
    assert.doesNotMatch(html, /doc-witness/, f.id);
  }
});

test('126/135: the 135(3) letters have 2 empty lines above the signature (owner)', async () => {
  const { generateReport } = await import('../src/lib/templateEngine.ts');
  const seed = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  const person = (name: string) => ({ name, relationType: 'पुत्र', fatherOrHusbandName: 'श्याम', age: '35', fullAddress: 'ग्राम अ' });
  for (const f of seed.formats.filter((x: { id: string }) => x.id.startsWith('sys-fmt-bnss126-'))) {
    const v: Record<string, string> = {};
    for (const k of f.keys) v[k.key_name] = 'X';
    Object.assign(v, { OfficerName: 'जीतेश सिंह', firstpartyDetails: JSON.stringify([person('राम')]), secondpartyDetail: JSON.stringify([person('सोहन')]) });
    const html = P.renderTextForPrint(generateReport(f.vivran, v, f.keys, { keepMarkers: true }));
    const letters135 = html.split('<div class="doc-letter">').filter((x: string) => x.includes('135(3) BNSS थाना'));
    assert.equal(letters135.length, 2, f.id);
    for (const l of letters135) {
      assert.match(l, /<td class="sig">​<\/td><\/tr><tr><td class="att"><\/td><td class="sig">​<\/td><\/tr><tr><td class="att"><\/td><td class="sig">\( ?जीतेश सिंह\)/, f.id);
    }
  }
});

test('[[सूची अंदर]]: list lines moved in (print class, editor padding, round trip) — 130 notice names (owner)', async () => {
  const marked = '[[पत्र]]\n[[बीच]] नोटिस\n[[विवरण]] पैरा।\n\n[[सूची अंदर]] 1.राम पुत्र श्याम\n2.मोहन पुत्र श्याम\n\n[[विवरण]] अगला पैरा।';
  const html = P.renderTextForPrint(marked);
  assert.equal((html.match(/<p class="doc-line doc-line-in">/g) ?? []).length, 2);
  const ed = E.renderModelsForEditor([M.parseMarkedLetter(M.splitMarkedLetters(marked)[0])]);
  assert.match(ed, /data-fmt="सूची अंदर"/);
  assert.match(M.editorHtmlToMarkedText(ed), /\[\[सूची अंदर\]\] 1\.राम पुत्र श्याम/);
  const { generateReport } = await import('../src/lib/templateEngine.ts');
  const seed = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  for (const f of seed.formats.filter((x: { id: string }) => x.id.startsWith('sys-fmt-bnss126-'))) {
    // NOW (owner): the 130 notice names sit on the left edge with one blank line above and below
    assert.equal((f.vivran.match(/\[\[सूची\]\] \u200b\n\{\{(firstpartyDetails|secondpartyDetail)#list\}\}\n\u200b/g) ?? []).length, 2, f.id);
    assert.doesNotMatch(f.vivran, /\[\[सूची अंदर\]\]/, f.id);
    assert.doesNotMatch(generateReport(f.vivran, {}, f.keys), /\[\[सूची/, f.id);
  }
});

test('130 नोटिस (owner): no indent, blank lines around names / अतः मैं / both signatures, "शासन | बनाम | नाम" on one line, प्रेषित', async () => {
  const { generateReport } = await import('../src/lib/templateEngine.ts');
  const D = await import('../src/lib/reportDocxExport.ts').catch(() => null);
  const seed = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  const fs = seed.formats.filter((x: { id: string }) => x.id.startsWith('sys-fmt-bnss126-'));
  assert.equal(fs.length, 6);
  const card = JSON.stringify([{ name: 'रामपाल', relationType: 'पुत्र', fatherOrHusbandName: 'श्यामलाल', age: '45', fullAddress: 'ग्राम अघौरा', gender: 'पुरुष' }]);
  for (const f of fs) {
    assert.doesNotMatch(f.vivran, /प्रषित/, f.id);
    const v: Record<string, string> = { Tehsil: 'महराजगंज', Magistrate: 'उप जिला मजिस्ट्रेट', District: 'रायबरेली', PoliceStation: 'बछरावां', firstpartyDetails: card, secondpartyDetail: card };
    const marked: string = generateReport(f.vivran, v, f.keys, { keepMarkers: true });
    const notices = marked.split('[[पत्र]]').filter((x) => x.includes('नोटिस अन्तर्गत धारा 130'));
    assert.equal(notices.length, 2, f.id);
    for (const n of notices) {
      assert.match(n, /\[\[दोनों ओर\]\] शासन \| बनाम \| रामपाल\n/, f.id);
      assert.doesNotMatch(n, /\[\[विवरण\]\]|\[\[सूची अंदर\]\]/, f.id);
      assert.match(n, /\[\[सूची\]\] \u200b\n\n\[\[विवरण सीधा\]\] अतः मैं/, f.id);
      // signature in 2 lines (owner, A): "उप जिला मजिस्ट्रेट" / "तहसील … जनपद …", both right
      assert.equal((n.match(/\[\[सूची\]\] \u200b\n\u200b\n\[\[दाएँ\]\] उप जिला मजिस्ट्रेट\nतहसील महराजगंज जनपद रायबरेली\n\[\[सूची\]\] \u200b\n\u200b/g) ?? []).length, 2, f.id);
      assert.doesNotMatch(n, /\[\[दाएँ\]\] [^\n]*मजिस्ट्रेट, तहसील/, f.id);
      assert.match(n, /प्रेषित कि विपक्षी/, f.id);
      const html = P.renderTextForPrint('[[पत्र]]' + n);
      assert.equal((html.match(/<p class="doc-right">उप जिला मजिस्ट्रेट<\/p><p class="doc-right">तहसील महराजगंज जनपद रायबरेली<\/p>/g) ?? []).length, 2, f.id);
      assert.match(html, /<table class="doc-split doc-split3"><tr><td>शासन<\/td><td class="mid">बनाम<\/td><td>रामपाल<\/td>/, f.id);
      assert.doesNotMatch(html, /doc-line-in/, f.id);
      assert.equal((html.match(/<p>/g) ?? []).length, 0, f.id); // every body paragraph = doc-flat (no first-line indent)
      // editor round trip keeps the three parts
      const ed = E.renderModelsForEditor([M.parseMarkedLetter(M.splitMarkedLetters('[[पत्र]]' + n)[0])]);
      assert.match(M.editorHtmlToMarkedText(ed), /\[\[दोनों ओर\]\] शासन \| बनाम \| रामपाल/, f.id);
    }
    if (D) assert.ok(D.buildReportDocx(marked), f.id);
  }
  // a two-part line stays as before
  assert.match(P.renderTextForPrint('[[पत्र]]\n[[दोनों ओर]] बाएँ | दाएँ\n'), /<table class="doc-split"><tr><td>बाएँ<\/td><td>दाएँ<\/td>/);
});

test('वाहन तकनीकी निरीक्षण: new अतः line (वाहन / वाहनों) and signature 3 lines lower (owner)', async () => {
  const { generateReport } = await import('../src/lib/templateEngine.ts');
  const seed = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  const f = seed.formats.find((x: { id: string }) => x.id === 'sys-fmt-vehicle-technical-inspection');
  const base = { FIRNumber: '297/2025', Sections: '281 बीएनएस', VehiclePlace: 'थाना परिसर में', pad: 'उपनिरीक्षक', OfficerName: 'जीतेश सिंह', PoliceStation: 'बछरावां', District: 'रायबरेली' };
  const one: string = generateReport(f.vivran, { ...base, Vehicles: JSON.stringify([{ role: 'दुर्घटनाकारक', vtype: 'ट्रक', vno: 'UP33 AT 1234' }]) }, f.keys, { keepMarkers: true });
  assert.match(one, /अतः महोदय से निवेदन है कि उपरोक्त वाहन का तकनीकी मुआयना कराने हेतु संबंधित को आदेशित कर तकनीकी निरीक्षण रिपोर्ट उपलब्ध कराने की कृपा करें, जिससे मुकदमा उपरोक्त का निस्तारण किया जा सके।/);
  assert.doesNotMatch(one, /कष्ट करें/);
  assert.match(one, /\[\[हस्ताक्षर\]\] ​\n​\n​\n\(जीतेश सिंह\)/);
  const two: string = generateReport(f.vivran, { ...base, Vehicles: JSON.stringify([{ role: 'दुर्घटनाकारक', vtype: 'ट्रक', vno: 'A1' }, { role: 'दुर्घटनाग्रस्त', vtype: 'बाइक', vno: 'B2' }]) }, f.keys, { keepMarkers: true });
  assert.match(two, /अतः महोदय से निवेदन है कि उपरोक्त वाहनों का तकनीकी मुआयना/);
});

test('126/135 formats (owner): "उप जिला मजिस्ट्रेट" — never उपजिलामजिस्ट्रेट / उपजिला मजिस्ट्रेट', () => {
  const s = readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8');
  assert.ok(!s.includes('उपजिलामजिस्ट्रेट') && !s.includes('उपजिला मजिस्ट्रेट'));
});

test('183 बयान v15 (owner): bold — विषय line, मु0अ0सं0 + धारा, पीड़ित name … उम्र, the अनुमति part (letters 1, 2); विषय bold in print / editor round trip', async () => {
  const { generateReport } = await import('../src/lib/templateEngine.ts');
  const seed = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  const f = seed.formats.find((x: { id: string }) => x.id === 'sys-fmt-bayan-183-patra');
  const v: Record<string, string> = {};
  for (const k of f.keys) if (k.default_value && !/^(__|@)/.test(k.default_value)) v[k.key_name] = k.default_value;
  Object.assign(v, {
    FIRNo: '77/2026', Sections: '8/20 NDPS Act', PoliceStation: 'बछरावा', District: 'रायबरेली', OfficerName: 'क',
    Victim: JSON.stringify([{ name: 'राजू', relationType: 'पुत्र', fatherOrHusbandName: 'ओमप्रकाश', fullAddress: 'ग्राम पश्चिम गाँव थाना बछरावा रायबरेली', age: '22' }]),
    VAge: '22 वर्ष',
  });
  const html = P.renderTextForPrint(generateReport(f.vivran, v, f.keys, { keepMarkers: true }));
  assert.match(html, /<p><b>विषय – मु0अ0सं0 77\/2026 धारा 8\/20 NDPS Act थाना बछरावा जनपद रायबरेली से सम्बन्धित पीड़ित राजू का धारा 183 बीएनएसएस के अन्तर्गत बयान दर्ज कराये जाने के सम्बन्ध में।<\/b><\/p>/);
  assert.match(html, /निवेदन है कि <b>मु0अ0सं0 77\/2026 धारा 8\/20 NDPS Act<\/b> थाना/);
  assert.match(html, /पीड़ित <b>राजू पुत्र ओमप्रकाश निवासी ग्राम पश्चिम गाँव थाना बछरावा रायबरेली उम्र 22 वर्ष<\/b>/);
  assert.match(html, /<b>धारा 183 बीएनएसएस में दर्ज कराने हेतु अनुमति<\/b> प्रदान/);
  assert.match(html, /<b>धारा 183 बीएनएसएस के अन्तर्गत अंकित बयान का अवलोकन करने की अनुमति<\/b> प्रदान/);
  assert.doesNotMatch(html, /\*\*/);
  // editor: a bold विषय survives the round trip
  const { markedToEditorHtml } = await import('../src/lib/reportLayout.ts');
  const { editorHtmlToMarkedText } = await import('../src/lib/formatMarkers.ts');
  const back = editorHtmlToMarkedText(markedToEditorHtml('[[पत्र]]\n[[विषय]] **विषय – क**\n[[विवरण]] ख'));
  assert.match(back, /\[\[विषय\]\] \*\*विषय – क\*\*/);
});

test('[[विवरण सीधा]]: body paragraph WITHOUT the first-line indent (print class, editor, round trip) — 170 थाने पर GD (owner)', () => {
  const marked = '[[पत्र]]\n[[विवरण]] सादर अवगत कराना है कि पत्र।\n\n[[बीच]] तस्करा का GD प्रारूप\n\n[[विवरण सीधा]] इस समय थाना हाजा पर\nमौजूद।';
  const model = M.parseMarkedLetter(M.splitMarkedLetters(marked)[0]);
  assert.deepEqual(model.bodyBlocks!.filter((b) => b.kind === 'para').map((b) => [b.text, !!b.flat]),
    [['सादर अवगत कराना है कि पत्र।', false], ['इस समय थाना हाजा पर मौजूद।', true]]);
  const html = P.renderTextForPrint(marked);
  assert.match(html, /<p class="doc-flat">इस समय थाना हाजा पर मौजूद।<\/p>/);
  assert.match(html, /<p>सादर अवगत/);
  assert.match(P.LETTER_SHEET_CSS, /p\.doc-flat \{ text-indent: 0; \}/);
  const ed = E.renderModelsForEditor([model]);
  assert.match(ed, /data-fmt="विवरण सीधा" style="text-align:justify;text-indent:0;"/);
  const back = M.editorHtmlToMarkedText(ed);
  assert.match(back, /\[\[विवरण सीधा\]\] इस समय थाना हाजा पर मौजूद।/);
  assert.match(back, /\[\[विवरण\]\] सादर अवगत/);
});

test('चालानी (owner): सेवा में की 3 लाइन + "वादी" / "राज्य द्वारा" बोल्ड — 6 × 126/135 + 7 × 170 (A4, editor round trip, plain text)', async () => {
  const { generateReport } = await import('../src/lib/templateEngine.ts');
  const seed = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  const fs = seed.formats.filter((x: { id: string }) => /^sys-fmt-bnss(126|170)-/.test(x.id));
  assert.equal(fs.length, 13);
  const v = { Magistrate: 'उप जिला मजिस्ट्रेट', Tehsil: 'महराजगंज', District: 'रायबरेली', PoliceStation: 'बछरावां', pad: 'उपनिरीक्षक', OfficerName: 'राम सिंह' };
  for (const f of fs) {
    const marked: string = generateReport(f.vivran, v, f.keys, { keepMarkers: true });
    const letters = marked.split('[[पत्र]]').filter((x) => x.includes('[[सेवा में]]'));
    assert.ok(letters.length >= 2, f.id);
    for (const l of letters) {
      assert.match(l, /\[\[सेवा में\]\] \*\*सेवा मे[ं]? ?,\*\*\n\*\*(न्याया0 )?श्रीमान उप जिला मजिस्ट्रेट महोदय,?\*\*\n\*\*तहसील महराजगंज जनपद रायबरेली।?\*\*/, f.id);
      assert.match(l, /\[\[पक्ष\]\] \*\*(वादी|राज्य द्वारा)\*\*- उपनिरीक्षक राम सिंह/, f.id);
      const html = P.renderTextForPrint('[[पत्र]]' + l);
      assert.match(html, /<p class="sewa-label"><b>सेवा मे[ं]? ?,<\/b><\/p>\n<p class="sewa-line"><b>/, f.id);
      assert.match(html, /<b>(वादी|राज्य द्वारा)<\/b>- उपनिरीक्षक/, f.id);
      const ed = E.renderModelsForEditor([M.parseMarkedLetter(M.splitMarkedLetters('[[पत्र]]' + l)[0])]);
      const back = M.editorHtmlToMarkedText(ed);
      assert.match(back, /\*\*सेवा मे[ं]? ?,\*\*/, f.id);
      assert.match(back, /\*\*(वादी|राज्य द्वारा)\*\*-/, f.id);
    }
    assert.doesNotMatch(generateReport(f.vivran, v, f.keys), /\*\*/, f.id);
  }
});

test('चालानी (owner): "बीएनएसएस" → "BNSS" (text + box defaults) and संलग्नक "3. 135(3) BNSS वर्क -01 वर्क"', async () => {
  const { generateReport } = await import('../src/lib/templateEngine.ts');
  const seed = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  const fs = seed.formats.filter((x: { id: string }) => /^sys-fmt-bnss(126|170)-/.test(x.id));
  assert.equal(fs.length, 13);
  for (const f of fs) {
    assert.doesNotMatch(JSON.stringify(f), /बीएनएसएस/, f.id);
    assert.doesNotMatch(f.vivran, /135\(3\) वर्क/, f.id);
    if (f.id.startsWith('sys-fmt-bnss126-')) {
      const out: string = generateReport(f.vivran, {}, f.keys);
      assert.equal((out.match(/135\(3\) BNSS वर्क -01 वर्क/g) ?? []).length, 2, f.id);
      assert.match(out, /धारा 126\/135 BNSS में चालान/, f.id);
    }
  }
});

test('126/135 letters (owner): party heading "( बनाम- प्रथम पक्ष )" / "( बनाम- द्वितीय पक्ष )" — centred bold underlined (A4, editor)', async () => {
  const { generateReport } = await import('../src/lib/templateEngine.ts');
  const seed = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  const fs = seed.formats.filter((x: { id: string }) => x.id.startsWith('sys-fmt-bnss126-'));
  assert.equal(fs.length, 6);
  for (const f of fs) {
    const v = Object.fromEntries(f.keys.map((k: { key_name: string; default_value?: string }) => [k.key_name, k.default_value ?? '']));
    const marked: string = generateReport(f.vivran, v, f.keys, { keepMarkers: true });
    assert.equal((marked.match(/^\( बनाम- प्रथम पक्ष \)$/gm) ?? []).length, 1, f.id);
    assert.equal((marked.match(/^\( बनाम- द्वितीय पक्ष \)$/gm) ?? []).length, 1, f.id);
    assert.doesNotMatch(marked, /^(प्रथम|द्वितीय) पक्ष$/m, f.id);
    const html = P.renderTextForPrint(marked);
    assert.match(html, /<p class="party-head">\( बनाम- प्रथम पक्ष \)<\/p>/, f.id);
    assert.match(html, /<p class="party-head">\( बनाम- द्वितीय पक्ष \)<\/p>/, f.id);
    const ed = E.renderModelsForEditor(M.splitMarkedLetters(marked).map((x: string) => M.parseMarkedLetter(x)));
    assert.match(ed, /text-align:center;[^>]*><b><u>\( बनाम- प्रथम पक्ष \)<\/u><\/b>/, f.id);
  }
});
