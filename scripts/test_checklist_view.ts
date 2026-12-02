// node --experimental-strip-types --test scripts/test_checklist_view.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CRIME_GROUPS, STEP_FORMATS, checklistRows, groupCrimes, priorityCounts, priorityOf, stepFormatOf } from '../src/lib/knowledge/checklistView.ts';

const it = (id: string, priority: string, phase: string, sort_order: number) => ({ id, task_name: id, priority, phase, sort_order });
const items = [
  it('c', 'MANDATORY', 'IMMEDIATE', 1003), it('a', 'CONDITIONAL', 'IMMEDIATE', 1001), it('z', 'RECOMMENDED', 'CLOSURE', 1030),
  it('m', 'MANDATORY', 'INVESTIGATION', 1010), it('old2', 'RECOMMENDED', '', 0), it('old1', 'MANDATORY', '', 0), it('u', '', '', 0),
];

test('priority counts / unknown priority', () => {
  assert.deepEqual(priorityCounts(items), { MANDATORY: 3, CONDITIONAL: 1, RECOMMENDED: 2 });
  assert.equal(priorityOf('mandatory'), 'MANDATORY');
  assert.equal(priorityOf(null), '');
});

test('no crime → flat list, no numbers', () => {
  const r = checklistRows(items, null, '');
  assert.equal(r.length, items.length);
  assert.ok(r.every((x) => x.kind === 'item' && x.step === 0));
  assert.equal(checklistRows(items, null, 'MANDATORY').length, 3);
});

test('crime chosen → phases ① ② ③ ④ with own numbering', () => {
  const r = checklistRows(items, 'murder', '');
  const txt = r.map((x) => (x.kind === 'head' ? `${x.num}${x.count}` : `${x.item.id}${x.step}`)).join(' ');
  assert.equal(txt, '①2 a1 c2 ②1 m1 ③1 z1 ④3 old11 old22 u3');
  const m = checklistRows(items, 'murder', 'MANDATORY').map((x) => (x.kind === 'head' ? x.num : x.item.id)).join(' ');
  assert.equal(m, '① c ② m ④ old1');
});

test('crime groups keep order, leftovers in अन्य', () => {
  const g = groupCrimes([{ id: 'theft' }, { id: 'murder' }, { id: 'xyz' }]);
  assert.deepEqual(g.map((x) => [x.title, x.items.map((c) => c.id)]), [['शरीर सम्बन्धी', ['murder']], ['सम्पत्ति', ['theft']], ['अन्य', ['xyz']]]);
  const all = CRIME_GROUPS.flatMap((x) => x.ids);
  assert.equal(new Set(all).size, all.length);
});

test('step formats: own id wins; every mapped format exists in the seed', () => {
  assert.equal(stepFormatOf({ step_code: 'MUR_INQUEST' })?.id, 'sys-fmt-cd-panchayatnama-pm-avlokan');
  assert.equal(stepFormatOf({ step_code: 'MUR_INQUEST', auto_generate_format_id: 'x' })?.id, 'x');
  assert.equal(stepFormatOf({ step_code: 'NOPE' }), null);
  const seed = readFileSync(new URL('../assets/seed/formats_seed.json', import.meta.url), 'utf8');
  for (const f of Object.values(STEP_FORMATS)) assert.ok(seed.includes(`"id": "${f.id}"`), f.id);
});
