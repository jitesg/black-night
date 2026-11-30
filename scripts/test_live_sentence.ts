/** टाइप करते समय वाक्य (owner). Run: node --experimental-strip-types --test scripts/test_live_sentence.ts */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync } from 'node:fs';
register('data:text/javascript,' + encodeURIComponent(
  "export async function resolve(s, c, next) { if (s === 'expo-sqlite/localStorage/install') return { url: 'data:text/javascript,', shortCircuit: true }; try { return await next(s, c); } catch (e) { if (s.startsWith('.') && !/\\.[a-z]+$/.test(s)) return next(s + '.ts', c); throw e; } }",
));
(globalThis as Record<string, unknown>).__DEV__ = false;
const { generateReport } = await import('../src/lib/templateEngine.ts');
const L = await import('../src/lib/liveSentence.ts');
const seed = JSON.parse(readFileSync('assets/seed/formats_seed.json', 'utf8'));
type F = { id: string; vivran: string; keys: { key_name: string; field_type: string; default_value: string | null }[] };
const fmt = (id: string): F => seed.formats.find((x: F) => x.id === id);
const defaults = (f: F) => Object.fromEntries(f.keys.filter((k) => k.default_value && !k.default_value.startsWith('@')).map((k) => [k.key_name, k.default_value as string]));
const text = (s: { t: string }[] | null) => (s ?? []).map((x) => x.t).join('');

test('sentence around the typed box, typed part marked', () => {
  const f = fmt('sys-fmt-fard-peedita-baramadgi');
  const gen = (v: Record<string, string>) => generateReport(f.vivran, v, f.keys);
  const r = L.buildLivePreview(gen, { ...defaults(f), SpotPlace: 'बस अड्डा', Clothes: 'लाल सूट' }, f.keys, 'SpotPlace');
  const s = L.sentenceSegments(r as string)!;
  assert.match(text(s), /^तभी मुखबिर खास ने आकर सूचना दी .* बस अड्डा पर खड़ी हुई है, .*बरामद की जा सकती है।$/);
  assert.deepEqual(s.filter((x) => x.kind === 'cur').map((x) => x.t), ['बस अड्डा']);
  // empty box → blank line
  const e = L.sentenceSegments(L.buildLivePreview(gen, defaults(f), f.keys, 'Clothes') as string)!;
  assert.deepEqual(e.filter((x) => x.kind === 'cur').map((x) => x.t), [L.BLANK]);
  // no private marks / workspace placeholder ever shown
  assert.doesNotMatch(text(e), /[-]|__FROM_APP/);
});

test('full view: current paragraph found, other filled boxes green', () => {
  const f = fmt('sys-fmt-fard-peedita-baramadgi');
  const gen = (v: Record<string, string>) => generateReport(f.vivran, v, f.keys);
  const r = L.buildLivePreview(gen, { ...defaults(f), SpotPlace: 'बस अड्डा', Clothes: 'लाल सूट' }, f.keys, 'Clothes') as string;
  const { paras, curPara } = L.fullSegments(r);
  assert.ok(curPara >= 0);
  assert.ok(paras[curPara].some((x) => x.kind === 'cur' && x.t === 'लाल सूट'));
  assert.ok(paras.flat().some((x) => x.kind === 'other' && x.t === 'बस अड्डा'));
});

test('multi-line box keeps its mark on every line', () => {
  const { paras } = L.fullSegments(`a ${L.CUR_OPEN}x\ny${L.CUR_CLOSE} b`);
  assert.deepEqual(paras.map((p) => p.filter((s) => s.kind === 'cur').map((s) => s.t)), [['x'], ['y']]);
});

test('box not in the report (other choice) → null; long sentence cut with …', () => {
  assert.equal(L.buildLivePreview(() => 'कुछ नहीं', {}, [{ key_name: 'A', field_type: 'text' }], 'A'), null);
  const long = 'क '.repeat(200) + L.CUR_OPEN + 'X' + L.CUR_CLOSE + ' ख'.repeat(200) + '।';
  const t = text(L.sentenceSegments(long));
  assert.ok(t.startsWith('…') && t.endsWith('…') && t.includes('X') && t.length < 320);
});

test('every predefined format: most typed boxes show a sentence', () => {
  let all = 0, found = 0;
  for (const f of seed.formats as F[]) {
    const gen = (v: Record<string, string>) => generateReport(f.vivran, v, f.keys as never);
    for (const k of f.keys) {
      if (!L.isLiveKey(k)) continue;
      all++;
      const r = L.buildLivePreview(gen, defaults(f), f.keys, k.key_name);
      if (r && L.sentenceSegments(r)) found++;
    }
  }
  // the rest hang on a choice / tick that is off by default (shown once it is picked)
  assert.ok(found / all > 0.6, `${found}/${all}`);
  console.log(`typed boxes with a sentence on an empty form: ${found}/${all}`);
});
