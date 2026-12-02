/** Ticks in one line (owner). Run: node --experimental-strip-types --test scripts/test_tick_tiles.ts */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const { tileCfgOf, tileGroupOf, tileOn } = await import('../src/lib/tickTiles.ts');

test('tileCfgOf: only checkboxes with {"tiles": {id}}', () => {
  assert.deepEqual(tileCfgOf('checkbox', '{"tiles":{"id":"p","short":"पत्र 1"}}'), { id: 'p', title: undefined, short: 'पत्र 1', sub: undefined, need: undefined });
  assert.equal(tileCfgOf('text', '{"tiles":{"id":"p"}}'), null);
  assert.equal(tileCfgOf('checkbox', '{"hint":"x"}'), null);
  assert.equal(tileCfgOf('checkbox', 'bad'), null);
});

test('183 बयान: पत्र 1 / 2 / 3 = one tile row drawn by doL1; values / text unchanged', () => {
  const seed = JSON.parse(readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8'));
  const f = seed.formats.find((x: { id: string }) => x.id === 'sys-fmt-bayan-183-patra');
  const by = (n: string) => f.keys.find((k: { key_name: string }) => k.key_name === n);
  const g1 = tileGroupOf(by('doL1'), f.keys)!;
  assert.equal(g1.first, true);
  assert.deepEqual(g1.members.map((k: { key_name: string }) => k.key_name), ['doL1', 'doL2', 'doL3']);
  assert.equal(tileGroupOf(by('doL2'), f.keys)!.first, false);
  assert.equal(tileGroupOf(by('Law'), f.keys), null);
  assert.equal(tileCfgOf('checkbox', by('doL1').dropdown_options)!.title, 'कौन से पत्र बनाने हैं');
  for (const n of ['doL1', 'doL2', 'doL3']) { assert.equal(by(n).field_type, 'checkbox'); assert.equal(by(n).default_value, 'हाँ'); }
});

test('tileOn', () => {
  assert.equal(tileOn('हाँ'), true); assert.equal(tileOn(''), false); assert.equal(tileOn('नहीं'), false); assert.equal(tileOn(undefined), false);
});
