/**
 * "📋 कॉपी" on each sample of a GD format's ⓘ info note (owner): the text under one h2 heading — up to the next h / h2 / head —
 * as clean plain text ("**" bold marks dropped, "………" kept for the officer to fill). Pure — tests scripts/test_info_copy.ts.
 */
import type { InfoBlock } from './formatInfo';

const unbold = (s: string) => String(s ?? '').replace(/\*\*(.+?)\*\*/g, '$1');

/** Plain text of the blocks after `index` (an h2) until the next heading; '' when nothing copyable follows. */
export function sampleTextAfter(blocks: readonly InfoBlock[], index: number): string {
  const parts: string[] = [];
  for (let i = index + 1; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.t === 'h' || b.t === 'h2' || b.t === 'head') break;
    if (b.t === 'p') parts.push(unbold(b.x).trim());
    else if (b.t === 'ul' || b.t === 'check') parts.push(b.i.map((x) => `• ${unbold(x).trim()}`).join('\n'));
    else if (b.t === 'ol') parts.push(b.i.map((x, j) => `${j + 1}. ${unbold(x).trim()}`).join('\n'));
    else if (b.t === 'box') parts.push(unbold(b.label ? `${b.label}: ${b.x}` : b.x).trim());
  }
  return parts.filter(Boolean).join('\n\n');
}

/** Only the GD formats' notes get the copy buttons (owner). */
export function infoCopyAllowed(formatId: string | null | undefined): boolean {
  return String(formatId ?? '').startsWith('sys-gd-fmt-');
}

/** "………" (2+ ellipsis characters) or 4+ dots = a blank the officer still has to fill. */
export const BLANK_SOURCE = '[\\u2026]{2,}|\\.{4,}';

/** How many blanks are left in the (plain) text. */
export function countBlanks(text: string): number {
  return (String(text ?? '').match(new RegExp(BLANK_SOURCE, 'g')) ?? []).length;
}

/**
 * GD type for a sample put into a NEW GD ("✍️ ये भरें" from the प्रारूप list): by the sample's title — starts with वापसी → वापसी,
 * has रवानगी → रवानगी, has तस्करा → तस्करा — else by the note (रवानगी note → रवानगी, others → तस्करा).
 */
export function gdTypeForSample(formatId: string, title: string): 'रवानगी' | 'वापसी' | 'तस्करा' {
  const t = String(title ?? '').replace(/^\s*\(\d+\)\s*/, '');
  if (/^वापसी/.test(t)) return 'वापसी';
  if (t.includes('रवानगी')) return 'रवानगी';
  if (t.includes('तस्करा')) return 'तस्करा';
  return formatId === 'sys-gd-fmt-rawangi-samanya' ? 'रवानगी' : 'तस्करा';
}

/**
 * Script for the GD विवरण editor WebView (pell): tapping inside a "………" selects the whole blank (owner: no deleting dot by
 * dot), blanks are painted yellow with the CSS Highlight API where the WebView has it (no change to the saved HTML), and
 * window.__isBlankNext() selects the next blank after the cursor (first one when none is after it).
 */
export const BLANK_FILL_SCRIPT = `(function(){
if (window.__isBlankOn) return true; window.__isBlankOn = 1;
var SRC = ${JSON.stringify(BLANK_SOURCE)};
function box(){ return document.querySelector('.pell-content'); }
function runs(){ var out = [], c = box(); if (!c) return out; var w = document.createTreeWalker(c, NodeFilter.SHOW_TEXT), n;
  while ((n = w.nextNode())) { var re = new RegExp(SRC, 'g'), m; while ((m = re.exec(n.data))) out.push([n, m.index, m.index + m[0].length]); }
  return out; }
function rangeOf(r){ var g = document.createRange(); g.setStart(r[0], r[1]); g.setEnd(r[0], r[2]); return g; }
function pick(r){ var s = window.getSelection(); s.removeAllRanges(); s.addRange(rangeOf(r));
  var el = r[0].parentElement; if (el && el.scrollIntoView) el.scrollIntoView({ block: 'center' }); }
function paint(){ try { if (!window.CSS || !CSS.highlights || typeof Highlight === 'undefined') return;
  var h = new Highlight(); runs().forEach(function(r){ h.add(rangeOf(r)); }); CSS.highlights.set('isblank', h); } catch (e) {} }
try { var st = document.createElement('style'); st.textContent = '::highlight(isblank){background-color:#FDE68A;color:#111827;}'; document.head.appendChild(st); } catch (e) {}
function onTap(){ setTimeout(function(){ var s = window.getSelection(); if (!s.rangeCount || !s.isCollapsed) return;
  var n = s.anchorNode, o = s.anchorOffset; if (!n || n.nodeType !== 3) return;
  var re = new RegExp(SRC, 'g'), m; while ((m = re.exec(n.data))) { if (o >= m.index && o <= m.index + m[0].length) { pick([n, m.index, m.index + m[0].length]); return; } } }, 0); }
var c = box(); if (c) { c.addEventListener('click', onTap);
  var t = null; new MutationObserver(function(){ clearTimeout(t); t = setTimeout(paint, 120); }).observe(c, { childList: true, subtree: true, characterData: true }); }
paint();
window.__isBlankNext = function(){ var rs = runs(); if (!rs.length) return; var s = window.getSelection(), cur = s.rangeCount ? s.getRangeAt(0) : null, r = rs[0];
  if (cur) { for (var i = 0; i < rs.length; i++) { var g = rangeOf(rs[i]); if (g.compareBoundaryPoints(Range.START_TO_START, cur) > 0) { r = rs[i]; break; } } }
  var b = box(); if (b) b.focus(); pick(r); };
})(); true;`;
