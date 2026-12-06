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

test('पंक्ति वाली field (owner): a typed cell shows its sentence — निरीक्षण घटना स्थल "दिशा … में …"', async () => {
  const f = fmt('sys-fmt-cd-nirikshan-ghatnasthal');
  const keys = f.keys as never[];
  const vals: Record<string, string> = { Mark: 'A', PLACEOFINCIDENT: 'ग्राम अ', Dirs: JSON.stringify([{ dir: 'उत्तर', what: 'साहू रेस्टारेंट' }, { dir: 'पूर्व', what: '' }]) };
  const gen = (v: Record<string, string>) => generateReport(f.vivran, v, keys);
  const r1 = L.buildLivePreview(gen, vals, keys, 'Dirs', { row: 0, col: 'what' });
  const s1 = L.sentenceSegments(r1!)!.map((s: { t: string; kind: string }) => (s.kind === 'cur' ? `[${s.t}]` : s.t)).join('');
  assert.match(s1, /घटना स्थल के दिशा उत्तर में \[साहू रेस्टारेंट\], दिशा पूर्व में  स्थित है।/);
  const r2 = L.buildLivePreview(gen, vals, keys, 'Dirs', { row: 1, col: 'what' });
  const s2 = L.sentenceSegments(r2!)!.map((s: { t: string; kind: string }) => (s.kind === 'cur' ? `[${s.t}]` : s.t)).join('');
  assert.match(s2, /दिशा पूर्व में \[______\] स्थित है।/);
  // bad JSON / missing row → unchanged, no crash
  assert.equal(L.wrapCell('x', { row: 0, col: 'a' }), 'x');
  assert.equal(L.wrapCell('[]', { row: 3, col: 'a' }), '[]');
});

test('cell label: "(जैसे: …)" goes into the box only', async () => {
  const { splitCellLabel } = await import('../src/lib/hintParts.ts');
  assert.deepEqual(splitCellLabel('इस दिशा में क्या है (जैसे: साहू रेस्टारेंट)'), { label: 'इस दिशा में क्या है', placeholder: 'जैसे: साहू रेस्टारेंट' });
  assert.deepEqual(splitCellLabel('मोबाइल (वैकल्पिक)'), { label: 'मोबाइल (वैकल्पिक)', placeholder: 'मोबाइल (वैकल्पिक)' });
});

test('long box: the strip shows only the part around the cursor (owner: it ran off the screen)', () => {
  const word = 'शब्द ';
  const long = 'वादी ने बताया कि ' + L.CUR_OPEN + word.repeat(120) + 'अंत' + L.CUR_CLOSE + ' तथा आगे की बात।';
  const flat = (segs: { t: string }[] | null) => (segs ?? []).map((s) => s.t).join('');
  const atEnd = L.sentenceSegments(long, 1);
  assert.ok(flat(atEnd).length <= L.MAX_CUR_SHOW + 20, 'short');
  assert.ok(flat(atEnd).includes('अंत'), 'cursor at the end → the end is shown');
  assert.ok(flat(atEnd).startsWith('…'));
  const atStart = L.sentenceSegments(long, 0);
  assert.ok(flat(atStart).startsWith('वादी ने बताया'), 'cursor at the start → the sentence start kept');
  assert.ok(flat(atStart).trimEnd().endsWith('…'));
  const short = 'क ' + L.CUR_OPEN + 'छोटा' + L.CUR_CLOSE + ' ख।';
  assert.equal(flat(L.sentenceSegments(short, 0.5)), flat(L.sentenceSegments(short)), 'short box unchanged');
});
