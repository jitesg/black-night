/** डिब्बे (tick_group). Run: node --experimental-strip-types --test scripts/test_tick_group.ts */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync } from 'node:fs';
register('data:text/javascript,' + encodeURIComponent(
  "export async function resolve(s, c, next) { if (s === 'expo-sqlite/localStorage/install') return { url: 'data:text/javascript,', shortCircuit: true }; try { return await next(s, c); } catch (e) { if (s.startsWith('.') && !/\\.[a-z]+$/.test(s)) return next(s + '.ts', c); throw e; } }",
));
(globalThis as Record<string, unknown>).__DEV__ = false;
const T = await import('../src/lib/tickGroup.ts');
const f = JSON.parse(readFileSync('assets/seed/formats_seed.json', 'utf8')).formats.find((x: { id: string }) => x.id === 'sys-gd-fmt-wapsi');

test('वापसी: 2 boxes hold all 17 ticks (h5 merged into h4); every member is a checkbox key', () => {
  const boxes = f.keys.filter(T.isTickGroup);
  assert.deepEqual(boxes.map((b: { label: string }) => b.label), ['मुकदमा सम्बन्धी वापसी', 'वापसी में किये काम']);
  const m = T.tickMemberMap(f.keys);
  assert.equal(m.size, 17);
  for (const k of m.keys()) assert.equal(f.keys.find((x: { key_name: string }) => x.key_name === k)?.field_type, 'checkbox', k);
});

test('fields go into their member card', () => {
  const m = T.tickMemberMap(f.keys);
  const of = (n: string) => T.cardMemberOf(f.keys.find((x: { key_name: string }) => x.key_name === n), m);
  assert.equal(of('h3Detail'), 'h3');
  assert.equal(of('h4PlusSec'), 'h4');
  assert.equal(of('h4Calc'), 'h4');
  assert.equal(of('VivechanaKaryawahi'), 'doVivechana');
  assert.equal(of('Hamrah'), '');
  assert.equal(of('h3'), '');
  // no field is left outside a card except the top ones
  const loose = f.keys.filter((k: { key_name: string; field_type: string }) => !T.isTickGroup(k) && !m.has(k.key_name) && !T.cardMemberOf(k, m)).map((k: { key_name: string }) => k.key_name);
  assert.deepEqual(loose, ['doWapsi', 'pad', 'OfficerName', 'Hamrah', 'RawangiNo', 'RawangiDate']);
});

test('chosen members in box order', () => {
  const cfg = T.tickGroupConfig(f.keys.find((k: { key_name: string }) => k.key_name === 'BoxCase').dropdown_options);
  assert.deepEqual(T.chosenMembers(cfg, { h4: 'हाँ', h1: 'हाँ', h2: '' }).map((x) => x.key), ['h1', 'h4']);
  assert.equal(T.tickGroupConfig('x').members.length, 0);
});
