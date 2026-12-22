// AI GD लेखक rules — node --experimental-strip-types --test scripts/test_gd_ai.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  GD_AI_KINDS, MAX_GUIDE, cleanGdAnswer, entryText, guideFor, needsWapsiFirst, pairProblem, splitEntryText,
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
