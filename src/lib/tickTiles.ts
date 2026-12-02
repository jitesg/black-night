/**
 * Ticks in one line (owner, sample approved — 183 बयान "पत्र 1 / 2 / 3"): neighbouring checkbox keys whose dropdown_options carry
 * {"tiles": {"id": "<group>", "title": "<heading>", "short": "<tile name>", "sub": "<small text>", "need": "<message when none>"}}
 * are drawn as ONE row of tiles (first member draws the row, the others draw nothing). Values unchanged ("हाँ" / ""). Pure —
 * tests scripts/test_tick_tiles.ts.
 */

export interface TileCfg { id: string; title?: string; short?: string; sub?: string; need?: string }
interface KeyLike { key_name: string; field_type?: string | null; dropdown_options?: string | null; sort_order?: number | null }

/** The key's tile settings, or null (not a tile tick). */
export function tileCfgOf(fieldType: string | null | undefined, options: string | null | undefined): TileCfg | null {
  if (fieldType !== 'checkbox') return null;
  try {
    const t = (JSON.parse(String(options ?? '')) as { tiles?: Record<string, unknown> } | null)?.tiles;
    if (!t || typeof t !== 'object' || typeof t.id !== 'string' || !t.id) return null;
    const s = (x: unknown) => (typeof x === 'string' && x.trim() ? x : undefined);
    return { id: t.id, title: s(t.title), short: s(t.short), sub: s(t.sub), need: s(t.need) };
  } catch { return null; }
}

/** The group of `key` in form order: its members, and whether `key` is the one that draws the row (the first). */
export function tileGroupOf<K extends KeyLike>(key: K, allKeys: readonly K[]): { first: boolean; members: K[] } | null {
  const cfg = tileCfgOf(key.field_type, key.dropdown_options);
  if (!cfg) return null;
  const members = allKeys
    .filter((k) => tileCfgOf(k.field_type, k.dropdown_options)?.id === cfg.id)
    .slice()
    .sort((a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0));
  if (!members.length) return null;
  return { first: members[0].key_name === key.key_name, members };
}

/** A tick value counts as on (same rule as the template's {{if:…}}). */
export function tileOn(v: string | null | undefined): boolean {
  const t = String(v ?? '').trim();
  return !!t && !/^(नहीं|no|false|0)$/i.test(t);
}
