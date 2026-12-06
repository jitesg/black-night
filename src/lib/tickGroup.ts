/**
 * tickGroup.ts — "डिब्बे" for many tick boxes (owner, वापसी GD design D).
 * A key with field_type "tick_group" holds, in dropdown_options:
 *   {"icon":"📌","sub":"…","tag":"मुकदमा","members":[{"key":"h1","icon":"📄","label":"…","sub":"…","short":"…"}]}
 * Its member keys are normal checkbox keys ("हाँ" / ''), drawn inside the box instead of one by one; a key whose
 * showIf names a member (a clause equal to the member key, e.g. "h3 & h3Why=मुकदमा") belongs to that member's card.
 * Values / print are unchanged — only how the officer picks the ticks. Pure — tests: scripts/test_tick_group.ts
 */
import { isTicked, parseOrderList, sortByOrder } from './templateEngine';
import { keyShowIf } from './formatShowIf';

export interface TickMember { key: string; icon: string; label: string; sub: string; short: string }
export interface TickGroupConfig { icon: string; sub: string; tag: string; members: TickMember[] }
interface KeyLike { key_name: string; field_type?: string; dropdown_options?: string | null }

export function tickGroupConfig(raw: string | null | undefined): TickGroupConfig {
  let v: Record<string, unknown> = {};
  try { v = JSON.parse(String(raw ?? '')) as Record<string, unknown>; } catch { /* plain */ }
  const s = (x: unknown) => (typeof x === 'string' ? x : '');
  const members = Array.isArray(v.members) ? v.members : [];
  return {
    icon: s(v.icon), sub: s(v.sub), tag: s(v.tag),
    members: members
      .filter((m): m is Record<string, unknown> => !!m && typeof m === 'object' && typeof (m as { key?: unknown }).key === 'string')
      .map((m) => ({ key: s(m.key), icon: s(m.icon), label: s(m.label) || s(m.key), sub: s(m.sub), short: s(m.short) || s(m.label) })),
  };
}

export const isTickGroup = (k: KeyLike) => k.field_type === 'tick_group';

/** member key → its box key, for every tick_group in the list */
export function tickMemberMap(keys: KeyLike[]): Map<string, string> {
  const m = new Map<string, string>();
  for (const k of keys) if (isTickGroup(k)) for (const x of tickGroupConfig(k.dropdown_options).members) m.set(x.key, k.key_name);
  return m;
}

/** the member whose card this key goes into ('' = none): first showIf clause that is a bare member key */
export function cardMemberOf(key: KeyLike, members: Map<string, string>): string {
  if (members.has(key.key_name)) return '';
  for (const part of keyShowIf(key).split('&')) {
    const c = part.trim();
    if (members.has(c)) return c;
  }
  return '';
}

export const chosenMembers = (cfg: TickGroupConfig, values: Record<string, string>) =>
  cfg.members.filter((m) => isTicked(values[m.key]));

/** key option {"row": "<id>"} → neighbouring keys with the same id sit side by side (formats/fill + the डिब्बे cards) */
export function rowIdOf(raw: string | null | undefined): string {
  try { const v = JSON.parse(String(raw ?? '')) as { row?: unknown }; return typeof v.row === 'string' ? v.row : ''; } catch { return ''; }
}

/**
 * कामों का क्रम (owner, वापसी GD design A: "जो कार्यवाही करुँगा वो order wise"): tick_group option {"orderKey": "WorkOrder"} →
 * values[orderKey] = the chosen works in the officer's order ("doPP,h3,…"; tick order, ▲ ▼ on the "भरें" cards). The template's
 * {{order:Key}} … {{part:x}} … {{/order}} prints the parts in that order. No list (old drafts) = the boxes' own order.
 */
export function orderKeyOf(raw: string | null | undefined): string {
  try { const v = JSON.parse(String(raw ?? '')) as { orderKey?: unknown }; return typeof v.orderKey === 'string' ? v.orderKey : ''; } catch { return ''; }
}

/** chosen works of all boxes, in the officer's order (+ the order key, '' = fixed order) */
export function chosenInOrder(groupOpts: (string | null | undefined)[], values: Record<string, string>): { items: { m: TickMember; tag: string }[]; orderKey: string } {
  const items: { m: TickMember; tag: string }[] = [];
  let orderKey = '';
  for (const raw of groupOpts) {
    const cfg = tickGroupConfig(raw);
    orderKey = orderKey || orderKeyOf(raw);
    for (const m of chosenMembers(cfg, values)) items.push({ m, tag: cfg.tag });
  }
  return { items: orderKey ? sortByOrder(items, (x) => x.m.key, parseOrderList(values[orderKey])) : items, orderKey };
}

/** the order list after ticking (→ last) / unticking a work */
export function orderAfterTick(groupOpts: (string | null | undefined)[], values: Record<string, string>, key: string, on: boolean): string {
  const keys = chosenInOrder(groupOpts, values).items.map((x) => x.m.key).filter((k) => k !== key);
  if (on) keys.push(key);
  return keys.join(',');
}

/** the order list after moving a chosen work one place up (-1) / down (+1) */
export function orderAfterMove(groupOpts: (string | null | undefined)[], values: Record<string, string>, key: string, dir: -1 | 1): string {
  const keys = chosenInOrder(groupOpts, values).items.map((x) => x.m.key);
  const i = keys.indexOf(key);
  const j = i + dir;
  if (i >= 0 && j >= 0 && j < keys.length) [keys[i], keys[j]] = [keys[j], keys[i]];
  return keys.join(',');
}
