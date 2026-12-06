// node --experimental-strip-types --test scripts/test_screen_size.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { homeTwoColumns, isLargeScreen, sidePadding } from '../src/lib/screenSize.ts';

test('phones stay portrait, tablets / opened foldables may turn', () => {
  assert.equal(isLargeScreen(411, 915), false, 'normal phone');
  assert.equal(isLargeScreen(915, 411), false, 'phone held sideways is still a phone');
  assert.equal(isLargeScreen(600, 960), true, '7" tablet');
  assert.equal(isLargeScreen(1280, 800), true, '10" tablet landscape');
  assert.equal(isLargeScreen(673, 841), true, 'opened foldable');
  assert.equal(isLargeScreen(0, 0), false);
  assert.equal(isLargeScreen(Number.NaN, 900), false);
});

test('tablet layout: A = centred 720 dp, Home B = two columns when lying', () => {
  assert.equal(sidePadding(411, 915), 0, 'phone unchanged');
  assert.equal(sidePadding(915, 411), 0, 'phone sideways unchanged');
  assert.equal(sidePadding(1280, 800), 280, 'tablet lying → 720 in the middle');
  assert.equal(sidePadding(800, 1280), 40, 'tablet standing');
  assert.equal(sidePadding(700, 1000), 0, 'narrower than 720 → full width');
  assert.equal(sidePadding(1280, 800, 1040), 120, 'home two columns');
  assert.equal(homeTwoColumns(1280, 800), true);
  assert.equal(homeTwoColumns(800, 1280), false, 'tablet standing → one column');
  assert.equal(homeTwoColumns(915, 411), false, 'phone sideways never');
});

import { SPLIT_MIN_DP, splitPaneWidth, splitView } from '../src/lib/screenSize.ts';
import { firIdOfPath, firMove, menuMove, moduleOfPath, paneKindFor } from '../src/lib/splitPane.ts';

test('split view (सूची + विवरण): only a large screen lying down', () => {
  assert.equal(splitView(1280, 800), true, '10" tablet lying');
  assert.equal(splitView(1024, 768), true, 'small tablet lying');
  assert.equal(splitView(800, 1280), false, 'tablet standing');
  assert.equal(splitView(915, 411), false, 'phone sideways');
  assert.equal(splitView(411, 915), false, 'phone');
  assert.equal(splitView(SPLIT_MIN_DP - 1, 700), false);
  assert.equal(splitPaneWidth(1280), 384, '30 %');
  assert.equal(splitPaneWidth(900), 280, 'not under 280');
  assert.equal(splitPaneWidth(2000), 400, 'not over 400');
});

test('which left pane a route gets', () => {
  assert.equal(moduleOfPath('/'), 'home');
  assert.equal(moduleOfPath('/home'), 'home');
  assert.equal(moduleOfPath('/mukadma/abc/details'), 'mukadma');
  assert.equal(paneKindFor('/home'), 'menu');
  assert.equal(paneKindFor('/mukadma'), 'fir');
  assert.equal(paneKindFor('/mukadma/abc/karyvahi'), 'fir');
  assert.equal(paneKindFor('/gd/add-gd'), 'menu');
  assert.equal(paneKindFor('/map'), 'none');
  assert.equal(paneKindFor('/app-lock'), 'none');
  assert.equal(firIdOfPath('/mukadma'), null);
  assert.equal(firIdOfPath('/mukadma/add-fir'), null);
  assert.equal(firIdOfPath('/mukadma/fir-1/add-case-diary?x=1'), 'fir-1');
  assert.equal(firIdOfPath('/gd/fir-1'), null);
});

test('pane taps: one navigation each, stack stays short', () => {
  assert.equal(menuMove('/home', 'gd'), 'push');
  assert.equal(menuMove('/gd/add-gd', 'nyayalay'), 'replace');
  assert.equal(menuMove('/gd/add-gd', 'gd'), 'dismissTo');
  assert.equal(menuMove('/nyayalay', 'home'), 'dismissTo');
  assert.equal(firMove('/mukadma'), 'push');
  assert.equal(firMove('/mukadma/add-fir'), 'push');
  assert.equal(firMove('/mukadma/fir-1/view-case-diary'), 'replace');
});
