/** रवानगी → वापसी अलर्ट. Run: node --experimental-strip-types --test scripts/test_rawangi_alert.ts */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('data:text/javascript,' + encodeURIComponent(
  "export async function resolve(s, c, next) { if (s === 'expo-sqlite/localStorage/install') return { url: 'data:text/javascript,', shortCircuit: true }; try { return await next(s, c); } catch (e) { if (s.startsWith('.') && !/\\.[a-z]+$/.test(s)) return next(s + '.ts', c); throw e; } }",
));
(globalThis as Record<string, unknown>).__DEV__ = false;
const R = await import('../src/lib/rawangiAlert.ts');

const t = (h: number, m = 0) => Math.floor(new Date(2026, 11, 1, h, m).getTime() / 1000);
const gd = (id: string, gd_type: string, at: number, text = 'रवानगी उ0नि0\n\nइस समय मैं …', out: number | null = null) =>
  ({ id, gd_type, vivran_content: text, created_at: at, rawangi_out: out });

test('open until a later वापसी; one वापसी closes all before it', () => {
  assert.equal(R.openRawangis([gd('a', 'रवानगी', t(10))]).length, 1);
  assert.equal(R.openRawangis([gd('a', 'रवानगी', t(10)), gd('b', 'वापसी', t(14))]).length, 0);
  assert.equal(R.openRawangis([gd('b', 'वापसी', t(9)), gd('a', 'रवानगी', t(10))]).length, 1);
  assert.equal(R.openRawangis([gd('a', 'रवानगी', t(8)), gd('c', 'रवानगी', t(9)), gd('b', 'वापसी', t(14))]).length, 0);
  assert.equal(R.openRawangis([gd('a', 'रवानगी', t(10)), gd('x', 'तस्करा', t(11))]).length, 1);
  const c = R.closedBy([gd('a', 'रवानगी', t(10)), gd('b', 'वापसी', t(14, 45))]);
  assert.equal(R.hhmm(c.get('a')!), '14:45');
  // old ms rows
  assert.equal(R.openRawangis([gd('a', 'रवानगी', t(10) * 1000), gd('b', 'वापसी', t(14))]).length, 0);
});

test('बाहर = गैर प्रान्त / गैर जनपद / उच्च न्यायालय; जनपद न्यायालय = क्षेत्र (owner); saved flag wins', () => {
  assert.equal(R.isOutsideRawangi('रवानगी उ0नि0 गैर प्रान्त राज्य बिहार'), true);
  assert.equal(R.isOutsideRawangi('मा0 उच्च न्यायालय खंडपीठ लखनऊ'), true);
  assert.equal(R.isOutsideRawangi('मा0 न्यायालय जनपद रायबरेली (जनपद न्यायालय)'), false);
  assert.equal(R.isOutsideRawangi('क्षेत्र देखभाल'), false);
  assert.equal(R.openRawangis([gd('a', 'रवानगी', t(10), 'उच्च न्यायालय')])[0].out, true);
  assert.equal(R.openRawangis([gd('a', 'रवानगी', t(10), 'उच्च न्यायालय', 0)])[0].out, false);
  assert.equal(R.openRawangis([gd('a', 'रवानगी', t(10), 'क्षेत्र', 1)])[0].out, true);
});

test('reminders every 8 h (क्षेत्र) / 24 h (बाहर), future only', () => {
  const o = R.openRawangis([gd('a', 'रवानगी', t(10))])[0];
  const now = new Date(2026, 11, 1, 19, 0);
  const r = R.reminderTimes(o, now, 3);
  assert.deepEqual(r.map((d) => `${d.getDate()} ${R.hhmm(d)}`), ['2 02:00', '2 10:00', '2 18:00']);
  assert.equal(R.reminderText(o, r[0]).title, '⏰ 16 घंटे हो गए — वापसी GD नहीं लिखी');
  const out = { ...o, out: true };
  const r2 = R.reminderTimes(out, new Date(2026, 11, 1, 11, 0), 2);
  assert.deepEqual(r2.map((d) => `${d.getDate()} ${R.hhmm(d)}`), ['2 10:00', '3 10:00']);
  assert.equal(R.reminderText(out, r2[0]).title, '⏰ 1 दिन हो गए — वापसी GD नहीं लिखी');
});

test('lock: only वापसी while open; heading only (no body)', () => {
  const open = R.openRawangis([gd('a', 'रवानगी', t(10), 'रवानगी उ0नि0 (उच्च न्यायालय)\n\nइस समय मैं उ0नि0 राम …')]);
  assert.equal(R.mayCreateGd('तस्करा', open), false);
  assert.equal(R.mayCreateGd('रवानगी', open), false);
  assert.equal(R.mayCreateGd('वापसी', open), true);
  assert.equal(R.mayCreateGd('तस्करा', []), true);
  assert.equal(open[0].heading, 'रवानगी उ0नि0 (उच्च न्यायालय)');
  assert.equal(R.sinceLabel(new Date(2026, 11, 1, 10), new Date(2026, 11, 1, 13, 10)), '3 घंटे 10 मिनट');
  assert.equal(R.sinceLabel(new Date(2026, 11, 1, 10), new Date(2026, 11, 3, 14)), '2 दिन 4 घंटे');
});

test('सूचनाएँ card: warn, red after the reminder time; route opens a वापसी GD', async () => {
  const { buildNoticeCards, noticeBadgeCount } = await import('../src/lib/noticeCards.ts');
  const o = R.openRawangis([gd('a', 'रवानगी', t(10))]);
  const c = buildNoticeCards({ rawangi: o }, new Date(2026, 11, 1, 13, 10));
  assert.equal(c.length, 1);
  assert.equal(c[0].kind, 'rawangi');
  assert.equal(c[0].level, 'warn');
  assert.equal(c[0].when, '3 घंटे 10 मिनट');
  assert.equal(c[0].route, '/(app)/gd/add-gd?type=वापसी');
  assert.equal(noticeBadgeCount(c), 1);
  assert.equal(buildNoticeCards({ rawangi: o }, new Date(2026, 11, 1, 18, 30))[0].level, 'over');
  assert.doesNotMatch(c[0].body, /इस समय मैं/); // heading only, never the body
});

test('रवानगी रपट नं0 + दिनांक → इमरोजा / द्विरोजा / तारीखी dd.mm.yyyy in the 4 GD formats', async () => {
  const { rojaWord } = await import('../src/lib/formatDerived.ts');
  const { generateReport } = await import('../src/lib/templateEngine.ts');
  const { readFileSync } = await import('node:fs');
  const today = new Date(2026, 11, 1);
  assert.equal(rojaWord('2026-12-01', today), 'तारीखी इमरोजा');
  assert.equal(rojaWord('2026-11-30', today), 'तारीखी द्विरोजा');
  assert.equal(rojaWord('2026-11-29', today), 'तारीखी 29.11.2026');
  assert.equal(rojaWord('29/11/2026', today), 'तारीखी 29.11.2026');
  assert.equal(rojaWord('', today), 'तारीखी इमरोजा');
  const seed = JSON.parse(readFileSync('assets/seed/formats_seed.json', 'utf8')).formats;
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const now = new Date(); const y = new Date(now); y.setDate(now.getDate() - 1);
  for (const id of ['sys-gd-fmt-wapsi', 'sys-gd-fmt-abhiyukt-dakhila', 'sys-gd-fmt-vivechana-parivartan', 'sys-gd-fmt-vahan-dakhila']) {
    const f = seed.find((x: { id: string }) => x.id === id);
    const v = { pad: 'उपनिरीक्षक', OfficerName: 'क', doWapsi: 'हाँ', Mode: 'मैं वापस आकर दाखिल कर रहा (वापसी)' };
    assert.match(String(generateReport(f.vivran, { ...v, RawangiNo: '12', RawangiDate: iso(now) }, f.keys)), /रवानाशुदा रो0आम रपट नं0 12 तारीखी इमरोजा से बाद/, id);
    assert.match(String(generateReport(f.vivran, { ...v, RawangiNo: '12', RawangiDate: iso(y) }, f.keys)), /रवानाशुदा रो0आम रपट नं0 12 तारीखी द्विरोजा से बाद/, id);
    assert.match(String(generateReport(f.vivran, { ...v, RawangiDate: '2026-01-05' }, f.keys)), /रवानाशुदा रो0आम तारीखी 05\.01\.2026 से बाद/, id);
    assert.match(String(generateReport(f.vivran, v, f.keys)), /रवानाशुदा रो0आम तारीखी इमरोजा से बाद/, id);
    const k = f.keys.findIndex((x: { key_name: string }) => x.key_name === 'Hamrah');
    assert.deepEqual([f.keys[k + 1].key_name, f.keys[k + 2].key_name], ['RawangiNo', 'RawangiDate'], id);
  }
});

test('rawangiHeading: GD विवरण saved as editor HTML → plain first line (owner: "<div>इस समय …" showed in the GD strip)', () => {
  assert.equal(R.rawangiHeading('<div>रवानगी उ0नि0 क्षेत्र</div><div><br></div><div>इस समय मैं &amp; हमराह</div>'), 'रवानगी उ0नि0 क्षेत्र');
  assert.equal(R.rawangiHeading('<p>इस&nbsp;समय सलमान</p>'), 'इस समय सलमान');
  assert.equal(R.rawangiHeading('रवानगी उ0नि0\nइस समय'), 'रवानगी उ0नि0');
});
