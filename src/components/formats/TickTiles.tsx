/**
 * One row of tick tiles (owner, sample approved — 183 बयान "पत्र 1 / पत्र 2 / पत्र 3"): heading + ⓘ, equal tiles (name bold +
 * small text), tap = on / off (green border + tint + ✓), count line "✓ n पत्र बनेंगे" / red "need" message. Rules: src/lib/tickTiles.ts.
 */
import React from 'react';
import { Pressable, Text, View, type TextStyle } from 'react-native';
import { Check } from 'lucide-react-native';
import { useColorScheme } from 'nativewind';
import { THEME } from '@/lib/theme';
import { T } from '@/lib/typography';
import { LabelWithHint } from '@/components/ui/FieldHintLink';
import { tileCfgOf, tileOn } from '@/lib/tickTiles';

interface TileKey { key_name: string; label?: string | null; field_type?: string | null; dropdown_options?: string | null }

export function TickTilesRow({ members, values, onChange, hint }: {
  members: TileKey[]; values: Record<string, string>; onChange: (keyName: string, value: string) => void; hint?: string;
}) {
  const { colorScheme } = useColorScheme();
  const dark = colorScheme === 'dark';
  const c = THEME[dark ? 'dark' : 'light'];
  const green = dark ? '#4ADE80' : '#15803D';
  const cfg0 = tileCfgOf(members[0]?.field_type, members[0]?.dropdown_options);
  const onCount = members.filter((m) => tileOn(values[m.key_name])).length;
  const title = cfg0?.title ?? '';
  return (
    <View style={{ gap: T.space.xs }}>
      {title ? (
        <LabelWithHint hint={hint} title={title}>
          <Text style={{ ...T.caption1, color: c.mutedForeground, fontWeight: T.weight.medium } as TextStyle}>{title}</Text>
        </LabelWithHint>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {members.map((m) => {
          const cfg = tileCfgOf(m.field_type, m.dropdown_options);
          const on = tileOn(values[m.key_name]);
          const name = cfg?.short ?? String(m.label ?? m.key_name);
          return (
            <Pressable
              key={m.key_name}
              onPress={() => onChange(m.key_name, on ? '' : 'हाँ')}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              accessibilityLabel={cfg?.sub ? `${name}, ${cfg.sub}` : name}
              style={{
                flex: 1, minWidth: 0, borderRadius: 12, paddingHorizontal: 9, paddingTop: 8, paddingBottom: 10,
                borderWidth: on ? 1.5 : 1, borderColor: on ? green : c.border, backgroundColor: on ? `${green}14` : c.card,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text numberOfLines={1} style={{ flex: 1, fontSize: 14, fontWeight: '700', color: on ? green : c.foreground }}>{name}</Text>
                <View style={{
                  width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center',
                  borderWidth: 1.5, borderColor: on ? green : c.border, backgroundColor: on ? green : 'transparent',
                }}>
                  {on ? <Check size={11} color={dark ? '#0F1A14' : '#FFFFFF'} strokeWidth={3} /> : null}
                </View>
              </View>
              {cfg?.sub ? <Text style={{ fontSize: 11.5, lineHeight: 17, color: c.mutedForeground, marginTop: 2 }}>{cfg.sub}</Text> : null}
            </Pressable>
          );
        })}
      </View>
      <Text style={{ fontSize: 12, fontWeight: '700', color: onCount ? green : c.destructive }}>
        {onCount ? `✓ ${onCount} ${cfg0?.short?.replace(/\s*\d+$/, '') || ''} बनेंगे`.replace(/\s+/g, ' ') : (cfg0?.need ?? 'कम से कम एक चुनें')}
      </Text>
    </View>
  );
}
