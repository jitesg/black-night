/** Design tokens (owner, M3 plan चरण 0): every text / background pair is readable. Run: node --experimental-strip-types --test scripts/test_design_tokens.ts */
import { test } from 'node:test';
import assert from 'node:assert/strict';
const D = await import('../src/lib/designTokens.ts');

// theme.ts base colours (kept in step by hand — theme.ts imports React Navigation, so it is not loaded here)
const BASE = {
  light: { card: '#FFFFFF', background: '#F7FAF5', foreground: '#111827', mutedForeground: '#5D6B5D' },
  dark: { card: '#1C2B22', background: '#14201A', foreground: '#F1F5F9', mutedForeground: '#9CAFA3' },
} as const;

/** a colour at `a` opacity over a background (the tinted icon tiles) */
function over(bg: string, fg: string, a: number): string {
  const c = (h: string, i: number) => parseInt(h.replace('#', '').slice(i, i + 2), 16);
  return '#' + [0, 2, 4].map((i) => Math.round(c(fg, i) * a + c(bg, i) * (1 - a)).toString(16).padStart(2, '0')).join('');
}

test('contrastRatio: known pairs', () => {
  assert.equal(Math.round(D.contrastRatio('#000000', '#FFFFFF')), 21);
  assert.equal(D.contrastRatio('#16A34A', '#FFFFFF').toFixed(1), '3.3'); // why the brand green is not used for small text
});

test('M3 roles: every on* colour on its container ≥ 4.5:1 (light + dark)', () => {
  for (const s of ['light', 'dark'] as const) {
    const R = D.ROLES[s];
    for (const [on, bg] of [['onPrimaryContainer', 'primaryContainer'], ['onErrorContainer', 'errorContainer'], ['onWarningContainer', 'warningContainer']] as const) {
      assert.ok(D.contrastRatio(R[on], R[bg]) >= 4.5, `${s} ${on}`);
    }
    for (const k of ['successText', 'warningText'] as const) {
      assert.ok(D.contrastRatio(R[k], BASE[s].card) >= 4.5, `${s} ${k} on card`);
      assert.ok(D.contrastRatio(R[k], R.primaryContainer) >= 3, `${s} ${k} on primaryContainer`);
    }
    assert.ok(D.contrastRatio(BASE[s].mutedForeground, R.surfaceContainer) >= 4.5, `${s} muted text on surfaceContainer`);
    assert.ok(D.contrastRatio(BASE[s].foreground, R.surfaceContainer) >= 7, `${s} text on surfaceContainer`);
  }
});

test('module colours: readable as text on the card and on their own tinted tile (light + dark)', () => {
  for (const s of ['light', 'dark'] as const) {
    for (const k of Object.keys(D.MODULE_COLORS) as (keyof typeof D.MODULE_COLORS)[]) {
      const c = D.moduleColor(k, s);
      assert.ok(D.contrastRatio(c, BASE[s].card) >= 4.5, `${s} ${k} on card ${D.contrastRatio(c, BASE[s].card).toFixed(2)}`);
      const tile = over(BASE[s].card, c, 0x14 / 255);
      assert.ok(D.contrastRatio(c, tile) >= 4.5, `${s} ${k} on its tile ${D.contrastRatio(c, tile).toFixed(2)}`);
      assert.equal(D.moduleTint(k, s), `${c}14`);
    }
  }
});

test('type roles / touch', () => {
  assert.ok(Object.values(D.TYPE).every((t) => t.fontSize >= 12), 'no text under 12');
  assert.equal(D.TYPE.body.fontSize, 14);
  assert.equal(D.MIN_TOUCH, 48);
  assert.equal(D.touchSlop(24), 12);
  assert.equal(D.touchSlop(60), 0);
});

test('scaleType: tablet Home ~15 % bigger, phone unchanged', () => {
  assert.equal(D.scaleType(1), D.TYPE, 'phone = same object');
  const big = D.scaleType(1.15);
  assert.equal(big.title.fontSize, 18);
  assert.equal(big.label.fontSize, 14);
  assert.equal(big.title.fontWeight, D.TYPE.title.fontWeight);
  assert.ok(big.headline.lineHeight > D.TYPE.headline.lineHeight);
  assert.equal(D.TYPE.title.fontSize, 16, 'original roles untouched');
});
