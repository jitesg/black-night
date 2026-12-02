// node --experimental-strip-types --test scripts/test_info_copy.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { infoCopyAllowed, sampleTextAfter } from '../src/lib/infoCopy.ts';

test('text under one h2 until the next heading, bold marks dropped', () => {
  const blocks = [
    { t: 'h2', x: '(1) a' }, { t: 'p', x: 'मैं उ0नि0 ……… **रवाना** हुआ।' }, { t: 'p', x: 'दूसरा' },
    { t: 'h2', x: '(2) b' }, { t: 'ol', i: ['x', 'y'] }, { t: 'h', x: 'H' }, { t: 'p', x: 'z' },
  ] as never;
  assert.equal(sampleTextAfter(blocks, 0), 'मैं उ0नि0 ……… रवाना हुआ।\n\nदूसरा');
  assert.equal(sampleTextAfter(blocks, 3), '1. x\n2. y');
});

test('only GD formats; every sample of the 3 GD notes has text', () => {
  assert.equal(infoCopyAllowed('sys-gd-fmt-taskara'), true);
  assert.equal(infoCopyAllowed('sys-fmt-notice-179-bnss'), false);
  for (const id of ['sys-gd-fmt-rawangi-samanya', 'sys-gd-fmt-taskara', 'sys-gd-fmt-abhiyukt-dakhila']) {
    const blocks = JSON.parse(readFileSync(new URL(`../assets/format-info/${id}.json`, import.meta.url), 'utf8')).blocks;
    blocks.forEach((b: { t: string }, i: number) => { if (b.t === 'h2') assert.ok(sampleTextAfter(blocks, i).length > 10, `${id} #${i}`); });
  }
});
