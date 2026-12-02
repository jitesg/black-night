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
