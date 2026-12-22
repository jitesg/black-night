// node --experimental-strip-types --test scripts/test_copilot_safe_context.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSafeCopilotContext, scrubNumbers, MAX_SAFE_CONTEXT } from '../src/ai/copilotSafeContext.ts';

// A FIR row as the app holds it — personal fields must never reach the text.
const fir = {
  section: '115(2), 352, 351(3) BNS', crime_type: 'मारपीट',
  fir_number: '235/2025', complainant_name: 'रामपाल', complainant_mobile: '9876500001',
  complainant_address: 'ग्राम अघौरा', date_of_occurrence: '2025-11-30',
};

test('only धारा, crime type and कार्यवाही names + status', () => {
  const out = buildSafeCopilotContext({
    fir,
    karyvahi: [
      { name: 'वादी का बयान', status: 'COMPLETED', is_completed: 1, priority: 'MANDATORY', vivran: 'रामपाल ने बताया…' } as never,
      { name: 'घटनास्थल निरीक्षण', status: 'PENDING', is_completed: 0, priority: 'MANDATORY' },
      { name: 'MLC अवलोकन', is_completed: 0 },
    ],
  });
  assert.match(out, /धारा: 115\(2\), 352, 351\(3\) BNS/);
  assert.match(out, /अपराध का प्रकार: मारपीट/);
  assert.match(out, /कार्यवाहियाँ \(1\/3 पूर्ण\)/);
  assert.match(out, /- वादी का बयान \(अनिवार्य\) — पूर्ण/);
  assert.match(out, /- घटनास्थल निरीक्षण \(अनिवार्य\) — लंबित/);
  assert.match(out, /- MLC अवलोकन — लंबित/);
  for (const bad of ['235/2025', 'रामपाल', '9876500001', 'अघौरा', '2025-11-30', 'बताया']) assert.ok(!out.includes(bad), bad);
});

test('numbers typed into a कार्यवाही name are hidden', () => {
  assert.equal(scrubNumbers('रामू मो0 9876500001 से पूछताछ'), 'रामू मो0 …… से पूछताछ');
  assert.equal(scrubNumbers('+91 9876500001'), '……');
  assert.equal(scrubNumbers('धारा 115(2) BNS'), 'धारा 115(2) BNS');
});

test('no FIR → a plain line; knowledge text kept; size capped', () => {
  const out = buildSafeCopilotContext({ fir: null, knowledge: [{ title: 'BNSS 35', category: 'Law', snippet: 'गिरफ्तारी…' }] });
  assert.match(out, /कोई मुकदमा खुला नहीं है।/);
  assert.match(out, /\[Law\] BNSS 35: गिरफ्तारी…/);
  const big = buildSafeCopilotContext({ fir, karyvahi: Array.from({ length: 200 }, (_, i) => ({ name: `कार्यवाही ${'क'.repeat(70)} ${i}` })) });
  assert.ok(big.length <= MAX_SAFE_CONTEXT);
  assert.ok((big.match(/^- /gm) ?? []).length <= 40);
});
