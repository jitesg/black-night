/**
 * TickGroupBox — "डिब्बे" for many tick boxes (owner, वापसी GD, design D sample approved).
 *  • TickGroupBox: closed = icon, title, count circle and ONE second line (owner, M3 sample approved): grey `sub` while nothing is
 *    chosen, else the chosen works' short names in green "a · b · c" (+n pill) — the box never grows (were emoji chips on 2–4 lines,
 *    and a bright solid-green count); count circle = tonal primaryContainer. Open = one row per work
 *    (icon, name, small line, switch), "सब हटाएँ" / "✓ हो गया (n)". Only one box is open at a time (parent holds it).
 *  • TickCards: "✍️ भरें (n)" — one card per chosen work (number, name, box tag, fold ▸, ✕ = untick) with
 *    that work's own fields inside (rendered by the screen, so they behave exactly as before).
 *  • कामों का क्रम (owner, design A): with the box option "orderKey" the cards follow the officer's order (tick order) and
 *    each card has ▲ ▼ — the GD prints the works in the same order (template {{order:…}} parts; src/lib/tickGroup.ts).
 * Values stay the member checkbox keys ("हाँ" / '') — print unchanged. Rules: src/lib/tickGroup.ts
 */
import React, { memo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { ChevronDown, ChevronRight, ChevronUp, X } from 'lucide-react-native';
import { useColorScheme } from 'nativewind';
import { Text } from '@/components/ui/text';
import { THEME } from '@/lib/theme';
import { HintLink } from '@/components/ui/FieldHintLink';
import { chosenInOrder, chosenMembers, rowIdOf, tickGroupConfig } from '@/lib/tickGroup';
import { isTicked } from '@/lib/templateEngine';
import { ROLES } from '@/lib/designTokens';
import type { KeyDefForRender } from '@/lib/templateEngine';

type Key = KeyDefForRender & { id?: string; label?: string | null };

function useColors() {
  const { colorScheme } = useColorScheme();
  const dark = colorScheme === 'dark';
  const c = THEME[dark ? 'dark' : 'light'];
  return { c, dark, green: c.primary, tint: dark ? '#4ADE8014' : '#16A34A12', tint2: dark ? '#4ADE8028' : '#16A34A24', off: dark ? '#3A4A40' : '#D1D5DB' };
}

function Switch({ on }: { on: boolean }) {
  const { green, off } = useColors();
  return (
    <View style={{ width: 42, height: 25, borderRadius: 13, padding: 3, justifyContent: 'center', backgroundColor: on ? green : off }}>
      <View style={{
        width: 19, height: 19, borderRadius: 10, backgroundColor: '#FFFFFF', alignSelf: on ? 'flex-end' : 'flex-start',
        shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 2, shadowOffset: { width: 0, height: 1 }, elevation: 2,
      }} />
    </View>
  );
}

/** chosen works named on the closed box's second line; the rest = "+n" */
const MAX_NAMES = 3;

function hintOf(raw: string | null | undefined): string | undefined {
  try { const v = JSON.parse(String(raw ?? '')) as { hint?: unknown }; return typeof v.hint === 'string' ? v.hint : undefined; } catch { return undefined; }
}

export const TickGroupBox = memo(function TickGroupBox({ keyDef, values, onChange, onTick, open, onToggle }: {
  keyDef: Key;
  values: Record<string, string>;
  onChange: (key: string, value: string) => void;
  /** tick / untick a work (also keeps the work order) — else onChange(key, 'हाँ' | '') */
  onTick?: (key: string, on: boolean) => void;
  open: boolean;
  onToggle: (key: string) => void;
}) {
  const setTick = (k: string, on: boolean) => (onTick ? onTick(k, on) : onChange(k, on ? 'हाँ' : ''));
  const { c, dark, green, tint, tint2 } = useColors();
  const R = ROLES[dark ? 'dark' : 'light'];
  const cfg = tickGroupConfig(keyDef.dropdown_options);
  const chosen = chosenMembers(cfg, values);
  const n = chosen.length;
  const title = keyDef.label || keyDef.key_name;
  return (
    <View style={{ backgroundColor: c.card, borderWidth: 1, borderColor: c.border, borderRadius: 16, overflow: 'hidden' }}>
      <Pressable
        onPress={() => onToggle(keyDef.key_name)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${title}, ${n}`}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12 }}
      >
        <View style={{ width: 38, height: 38, borderRadius: 11, backgroundColor: n ? R.primaryContainer : tint2, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontSize: 18 }}>{cfg.icon || '☑'}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={{ flexShrink: 1, fontSize: 15, fontWeight: '700', color: c.foreground }}>{title}</Text>
            <HintLink text={hintOf(keyDef.dropdown_options)} title={title} iconOnly />
          </View>
          {/* ONE second line, same height chosen or not: grey sub / green chosen names + "+n" */}
          {n > 0 ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 1, minWidth: 0 }}>
              <Text numberOfLines={1} textBreakStrategy="simple" style={{ flexShrink: 1, fontSize: 13, fontWeight: '600', color: R.successText }}>
                {chosen.slice(0, MAX_NAMES).map((m) => m.short).join(' · ')}
              </Text>
              {n > MAX_NAMES ? (
                <View style={{ borderRadius: 999, paddingHorizontal: 7, backgroundColor: R.primaryContainer }}>
                  <Text numberOfLines={1} textBreakStrategy="simple" style={{ fontSize: 12, fontWeight: '700', color: R.onPrimaryContainer }}>{`+${n - MAX_NAMES}`}</Text>
                </View>
              ) : null}
            </View>
          ) : cfg.sub ? (
            <Text numberOfLines={1} style={{ fontSize: 13, color: c.mutedForeground, marginTop: 1 }}>{cfg.sub}</Text>
          ) : null}
        </View>
        <View style={{ minWidth: 24, height: 24, borderRadius: 12, paddingHorizontal: 7, alignItems: 'center', justifyContent: 'center', backgroundColor: n ? R.primaryContainer : c.secondary }}>
          <Text style={{ fontSize: 12.5, fontWeight: '700', color: n ? R.onPrimaryContainer : c.mutedForeground }}>{n}</Text>
        </View>
        <View style={{ transform: [{ rotate: open ? '90deg' : '0deg' }] }}>
          <ChevronRight size={18} color={c.mutedForeground} />
        </View>
      </Pressable>

      {open ? (
        <View style={{ borderTopWidth: 1, borderTopColor: c.border }}>
          {cfg.members.map((m, i) => {
            const on = isTicked(values[m.key]);
            return (
              <Pressable
                key={m.key}
                onPress={() => setTick(m.key, !on)}
                accessibilityRole="switch"
                accessibilityState={{ checked: on }}
                accessibilityLabel={m.label}
                style={{
                  flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 14, paddingVertical: 11,
                  borderTopWidth: i ? 1 : 0, borderTopColor: c.border, backgroundColor: on ? tint : 'transparent',
                }}
              >
                <View style={{ width: 30, height: 30, borderRadius: 9, backgroundColor: on ? tint2 : c.secondary, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ fontSize: 15 }}>{m.icon}</Text>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ fontSize: 14, fontWeight: '600', color: on ? green : c.foreground }}>{m.label}</Text>
                  {m.sub ? <Text style={{ fontSize: 12, color: c.mutedForeground }}>{m.sub}</Text> : null}
                </View>
                <Switch on={on} />
              </Pressable>
            );
          })}
          <View style={{ flexDirection: 'row', gap: 8, padding: 10, borderTopWidth: 1, borderTopColor: c.border, backgroundColor: c.secondary }}>
            <Pressable
              onPress={() => cfg.members.forEach((m) => { if (isTicked(values[m.key])) setTick(m.key, false); })}
              style={{ borderWidth: 1, borderColor: c.border, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10, alignItems: 'center', justifyContent: 'center' }}
            >
              <Text style={{ fontSize: 13.5, fontWeight: '700', color: c.mutedForeground }}>सब हटाएँ</Text>
            </Pressable>
            <Pressable
              onPress={() => onToggle(keyDef.key_name)}
              style={{ flex: 1, backgroundColor: green, borderRadius: 10, paddingVertical: 10, alignItems: 'center', justifyContent: 'center' }}
            >
              <Text style={{ fontSize: 13.5, fontWeight: '700', color: c.primaryForeground }}>{`✓ हो गया (${n})`}</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </View>
  );
});

/** "✍️ भरें (n)" — one card per chosen work with its own fields inside. */
export function TickCards<K extends Key>({ groups, values, onChange, onTick, onMove, fieldsOf, renderField }: {
  groups: K[];
  values: Record<string, string>;
  onChange: (key: string, value: string) => void;
  onTick?: (key: string, on: boolean) => void;
  /** ▲ (-1) / ▼ (+1) — shown only when the boxes keep a work order */
  onMove?: (key: string, dir: -1 | 1) => void;
  fieldsOf: (member: string) => K[];
  renderField: (key: K) => React.ReactNode;
}) {
  const { c, green } = useColors();
  const [fold, setFold] = useState<Record<string, boolean>>({});
  const { items, orderKey } = chosenInOrder(groups.map((g) => g.dropdown_options), values);
  const canMove = !!orderKey && !!onMove && items.length > 1;
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 }}>
        <Text style={{ fontSize: 13, fontWeight: '700', color: c.mutedForeground }}>{`✍️ भरें (${items.length})`}</Text>
        <View style={{ flex: 1, height: 1, backgroundColor: c.border }} />
      </View>
      {items.length === 0 ? (
        <View style={{ borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.border, borderRadius: 14, padding: 16, alignItems: 'center' }}>
          <Text style={{ fontSize: 13, color: c.mutedForeground, textAlign: 'center' }}>ऊपर डिब्बा खोलकर काम चुनें</Text>
        </View>
      ) : items.map(({ m, tag }, i) => {
        const folded = !!fold[m.key];
        const fields = fieldsOf(m.key);
        return (
          <View key={m.key} style={{ backgroundColor: c.card, borderWidth: 1, borderColor: c.border, borderRadius: 14, overflow: 'hidden' }}>
            <Pressable
              onPress={() => setFold((p) => ({ ...p, [m.key]: !p[m.key] }))}
              accessibilityRole="button"
              accessibilityState={{ expanded: !folded }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 10, borderBottomWidth: folded || !fields.length ? 0 : 1, borderBottomColor: c.border }}
            >
              <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: green, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontSize: 12, fontWeight: '700', color: c.primaryForeground }}>{i + 1}</Text>
              </View>
              <Text style={{ flex: 1, fontSize: 14.5, fontWeight: '700', color: c.foreground }}>{`${m.icon} ${m.label}`}</Text>
              {tag && !canMove ? (
                <View style={{ backgroundColor: c.secondary, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 }}>
                  <Text style={{ fontSize: 11, color: c.mutedForeground }}>{tag}</Text>
                </View>
              ) : null}
              {fields.length ? (
                <View style={{ transform: [{ rotate: folded ? '0deg' : '90deg' }] }}>
                  <ChevronRight size={16} color={c.mutedForeground} />
                </View>
              ) : null}
              {canMove ? (
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {([-1, 1] as const).map((dir) => {
                    const off = dir === -1 ? i === 0 : i === items.length - 1;
                    const Icon = dir === -1 ? ChevronUp : ChevronDown;
                    return (
                      <Pressable
                        key={dir}
                        onPress={() => onMove?.(m.key, dir)}
                        disabled={off}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityState={{ disabled: off }}
                        accessibilityLabel={`${m.label} ${dir === -1 ? 'ऊपर करें' : 'नीचे करें'}`}
                        style={{ width: 32, height: 32, borderRadius: 8, borderWidth: 1, borderColor: c.border, backgroundColor: c.secondary, alignItems: 'center', justifyContent: 'center', opacity: off ? 0.3 : 1 }}
                      >
                        <Icon size={16} color={c.foreground} />
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}
              <Pressable
                onPress={() => (onTick ? onTick(m.key, false) : onChange(m.key, ''))}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={`${m.label} हटाएँ`}
                style={{ width: 28, height: 28, borderRadius: 14, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, alignItems: 'center', justifyContent: 'center' }}
              >
                <X size={14} color={c.mutedForeground} />
              </Pressable>
            </Pressable>
            {!folded && fields.length ? (
              <View style={{ paddingHorizontal: 12, paddingTop: 4, paddingBottom: 12, gap: 14 }}>
                {fields.map((k, j) => {
                  // {"row": id} neighbours side by side (घटाई गई धारा | बढ़ाई गई धारा)
                  const row = rowIdOf(k.dropdown_options);
                  if (row && j > 0 && rowIdOf(fields[j - 1].dropdown_options) === row) return null;
                  if (row && rowIdOf(fields[j + 1]?.dropdown_options) === row) {
                    const mates = [k];
                    for (let n = j + 1; n < fields.length && rowIdOf(fields[n].dropdown_options) === row; n++) mates.push(fields[n]);
                    return (
                      <View key={k.key_name} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
                        {mates.map((m) => <View key={m.key_name} style={{ flex: 1, minWidth: 0 }}>{renderField(m)}</View>)}
                      </View>
                    );
                  }
                  return <React.Fragment key={k.key_name}>{renderField(k)}</React.Fragment>;
                })}
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}
