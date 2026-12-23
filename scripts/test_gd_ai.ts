// AI GD लेखक rules — node --experimental-strip-types --test scripts/test_gd_ai.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  GD_AI_KINDS, MAX_GUIDE, MAX_SAMPLES, cleanGdAnswer, entryText, guideFor, needsWapsiFirst, pairProblem, pickSamples, splitEntryText,
  type GdSample,
} from '../src/lib/gdAi.ts';

const GUIDE = JSON.parse(readFileSync(new URL('../assets/gd-ai/gd_guide.json', import.meta.url), 'utf8')) as { sections: Record<string, string> };

test('every kind names only real guide sections and fits the function cap', () => {
  for (const k of GD_AI_KINDS) {
    for (const s of k.sections) assert.ok(GUIDE.sections[s], `${k.id}: section ${s} missing`);
    const g = guideFor(k.id, GUIDE.sections);
    assert.ok(g.length > 1000 && g.length <= MAX_GUIDE, `${k.id}: guide ${g.length}`);
    assert.ok(g.startsWith('## Common phrases'), `${k.id}: common phrases first`);
  }
  // every numbered type of the owner's skill is reachable from some tile
  for (const key of Object.keys(GUIDE.sections)) {
    assert.ok(GD_AI_KINDS.some((k) => k.sections.includes(key)), `section ${key} used by no tile`);
  }
});

test('guideFor stops on a section boundary at the cap', () => {
  const big = { common: 'a'.repeat(15000), '1': 'b'.repeat(8000), '9': 'c' };
  const g = guideFor('rawangi', big);
  // the next part would pass the cap → stop there (later parts left out too, so the order stays)
  assert.equal(g, 'a'.repeat(15000));
});

test('cleanGdAnswer keeps a good answer and drops odd parts', () => {
  const a = cleanGdAnswer({
    entries: [
      { gdType: 'वापसी', heading: ' वापसी उ0नि0 ', body: 'इस समय …' },
      { gdType: 'xyz', heading: 'तस्करा', body: 'सूचना …' },
      { gdType: 'अन्य', heading: '', body: '' },
    ],
    correctedInput: '',
    added: ['संतरी पहरा', '', 5],
    unverified: [],
    tips: [{ bad: 'के साथ', good: 'मय हमराह', why: 'GD की भाषा' }, { bad: '', good: 'x', why: '' }, 1, 2, 3, 4],
    ask: '',
    corrections: [{ from: 'अप 33', to: 'UP33' }, { from: 'a', to: 'a' }],
  });
  assert.ok(a);
  assert.deepEqual(a.entries.map((e) => e.gdType), ['वापसी', 'अन्य']);
  assert.equal(a.entries[0].heading, 'वापसी उ0नि0');
  assert.deepEqual(a.added, ['संतरी पहरा']);
  assert.equal(a.tips.length, 1);
  assert.deepEqual(a.corrections, [{ from: 'अप 33', to: 'UP33' }]);
  assert.equal(cleanGdAnswer({ entries: [] }), null);
  assert.equal(cleanGdAnswer(null), null);
});

test('entry text ↔ heading + body', () => {
  const t = entryText({ heading: 'रवानगी उ0नि0', body: 'पहला।\n\n\n\nदूसरा।' });
  assert.equal(t, 'रवानगी उ0नि0\nपहला।\n\nदूसरा।');
  assert.deepEqual(splitEntryText(t), { heading: 'रवानगी उ0नि0', body: 'पहला।\n\nदूसरा।' });
  assert.deepEqual(splitEntryText('  सिर्फ़ शीर्षक '), { heading: 'सिर्फ़ शीर्षक', body: '' });
});

test('रवानगी → वापसी pairs (4A / 4B) and the save rule', () => {
  assert.equal(needsWapsiFirst('wapsi', true), false);
  assert.equal(needsWapsiFirst('taskara', true), true);
  assert.equal(needsWapsiFirst('taskara', false), false);
  assert.equal(pairProblem([{ gdType: 'वापसी' }, { gdType: 'तस्करा' }], true), '');
  assert.ok(pairProblem([{ gdType: 'तस्करा' }], true));
  assert.equal(pairProblem([{ gdType: 'तस्करा' }], false), '');
  assert.ok(pairProblem([{ gdType: 'रवानगी' }, { gdType: 'तस्करा' }], false));
  assert.equal(pairProblem([{ gdType: 'रवानगी' }, { gdType: 'वापसी' }], false), '');
  assert.ok(pairProblem([], false));
});

const SAMPLES = (JSON.parse(readFileSync(new URL('../assets/gd-ai/gd_samples.json', import.meta.url), 'utf8')) as { samples: GdSample[] }).samples;

test('app GD samples: every tile has some, no mobile numbers, approved templates first', () => {
  for (const k of ['rawangi', 'wapsi', 'taskara', 'majroob'] as const) assert.ok(SAMPLES.some((x) => x.kinds.includes(k)), k);
  for (const x of SAMPLES) assert.ok(!/(?<!\d)[6-9]\d{9}(?!\d)/.test(x.text), `${x.id}: mobile number left`);
  assert.ok(SAMPLES[0].approved);
});

test('pickSamples: the closest samples of the tile, within the cap', () => {
  const leave = pickSamples('rawangi', 'मुझे तीन दिन के आकस्मिक अवकाश पर रवाना की GD बनाओ', SAMPLES);
  assert.ok(leave.startsWith('### (अधिकारी का मंज़ूर ढाँचा) रवानगी उ0नि0 अवकाश पर'), leave.slice(0, 80));
  assert.ok(leave.length <= MAX_SAMPLES);
  const court = pickSamples('rawangi', 'पीड़िता का 183 बयान कराने न्यायालय जा रहा हूँ', SAMPLES);
  assert.ok(/पीड़िता/.test(court.split('\n')[0] + court), court.slice(0, 120));
  const sulah = pickSamples('taskara', 'दोनों पक्षों में सुलह समझौता हो गया', SAMPLES);
  assert.ok(sulah.split('\n')[0].includes('सुलह'), sulah.slice(0, 80));
  // a tile never gets another tile's samples
  assert.ok(!pickSamples('taskara', 'रवानगी', SAMPLES).includes('### रवानगी'));
  assert.equal(pickSamples('fir', 'मुकदमा', []), '');
});

test('pickSamples: a typo still finds the right samples; another work\'s template never wins on its bonus', () => {
  // owner's bug: "न्यायलय" (typo) found no court sample → the क्षेत्र भ्रमण template won → wrong GD
  const typo = pickSamples('rawangi', 'मेरी न्यायलय कार्य सरकार हेतु रवानगी kro', SAMPLES);
  assert.ok(typo.startsWith('### रवानगी उ0नि0 माननीय न्यायालय'), typo.slice(0, 80));
  assert.ok(!typo.includes('क्षेत्र भ्रमण'), 'no क्षेत्र भ्रमण template for a court GD');
  const area = pickSamples('rawangi', 'क्षेत्र में रवानगी', SAMPLES);
  assert.ok(area.startsWith('### (अधिकारी का मंज़ूर ढाँचा) रवानगी उ0नि0 मय हमराह – क्षेत्र भ्रमण'), area.slice(0, 80));
  assert.equal((area.match(/मंज़ूर ढाँचा/g) || []).length, 2, 'the अवकाश template is not marked as the one to copy');
  // nothing but common words → no samples (the AI asks instead of copying an unrelated template)
  assert.equal(pickSamples('rawangi', 'रवानगी करो', SAMPLES), '');
});
