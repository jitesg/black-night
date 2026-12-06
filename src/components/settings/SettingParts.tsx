/**
 * SettingParts — M3 list pieces for the settings screens (owner, M3 बैच 3: सुरक्षा, खोज, रिमाइंडर सेटिंग).
 * Same look as बैच 2 (settings home / सूचनाएँ): group head 14 / 600 THEME primary, ONE list surface (outlineVariant border, radius 16),
 * rows 60 dp with a 40 dp round tint icon, title 15 / 600, line 13, switches in THEME primary, values in successText.
 */
import type { ComponentType, ReactNode } from 'react';
import { Pressable, Switch, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useColorScheme } from 'nativewind';
import { ChevronRight } from 'lucide-react-native';
import { THEME } from '@/lib/theme';
import { ROLES } from '@/lib/designTokens';

type Roles = { [K in keyof (typeof ROLES)['light']]: string };
type IconT = ComponentType<{ size?: number; color?: string }>;

export function useSettingColors() {
  const { colorScheme } = useColorScheme();
  const scheme = colorScheme === 'dark' ? 'dark' : 'light';
  return { c: THEME[scheme], r: ROLES[scheme] as Roles, dark: scheme === 'dark' };
}

export function GroupHead({ children, first }: { children: ReactNode; first?: boolean }) {
  const { c } = useSettingColors();
  return (
    <Text style={{ fontSize: 14, fontWeight: '600', color: c.primary, marginTop: first ? 0 : 16, marginBottom: 8, marginLeft: 4 }}>
      {children}
    </Text>
  );
}

export function ListSurface({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { c, r } = useSettingColors();
  return (
    <View style={[{ backgroundColor: c.card, borderWidth: 1, borderColor: r.outlineVariant, borderRadius: 16, overflow: 'hidden' }, style]}>
      {children}
    </View>
  );
}

export function IconTile({ icon: Icon, color, size = 40 }: { icon: IconT; color: string; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: `${color}1A` }}>
      <Icon size={18} color={color} />
    </View>
  );
}

interface RowBase {
  icon: IconT;
  color: string;
  title: string;
  desc?: string;
  /** no divider under it */
  last?: boolean;
  /** faded + not touchable (e.g. PIN while ऐप लॉक is off) */
  dim?: boolean;
  /** extra content under the text (full row width after the icon) */
  below?: ReactNode;
}

function RowShell({ last, dim, children, onPress, label }: {
  last?: boolean; dim?: boolean; children: ReactNode; onPress?: () => void; label: string;
}) {
  const { r } = useSettingColors();
  const style: ViewStyle = {
    flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingHorizontal: 14, paddingVertical: 10,
    borderBottomWidth: last ? 0 : 1, borderBottomColor: r.outlineVariant, opacity: dim ? 0.45 : 1,
  };
  if (!onPress) return <View style={style}>{children}</View>;
  return (
    <Pressable onPress={dim ? undefined : onPress} disabled={dim} accessibilityRole="button" accessibilityLabel={label} style={style}>
      {children}
    </Pressable>
  );
}

function RowText({ title, desc, value, below }: { title: string; desc?: string; value?: string; below?: ReactNode }) {
  const { r } = useSettingColors();
  return (
    <View className="flex-1">
      <Text className="text-foreground" style={{ fontSize: 15, fontWeight: '600' }}>{title}</Text>
      {value ? <Text style={{ fontSize: 13, fontWeight: '600', color: r.successText, marginTop: 2 }}>{value}</Text> : null}
      {desc ? <Text className="text-muted-foreground" style={{ fontSize: 13, marginTop: 2 }}>{desc}</Text> : null}
      {below}
    </View>
  );
}

/** Row with an on / off switch. */
export function ToggleRow({ value, onChange, ...p }: RowBase & { value: boolean; onChange: (v: boolean) => void }) {
  const { c, r } = useSettingColors();
  return (
    <RowShell last={p.last} dim={p.dim} label={p.title}>
      <IconTile icon={p.icon} color={p.color} />
      <RowText title={p.title} desc={p.desc} below={p.below} />
      <Switch
        value={value}
        disabled={p.dim}
        onValueChange={onChange}
        accessibilityLabel={p.title}
        trackColor={{ false: r.outlineVariant, true: c.primary }}
        thumbColor="#FFFFFF"
      />
    </RowShell>
  );
}

/** Row that opens something: current value in green under the title, › on the right. */
export function ValueRow({ value, onPress, ...p }: RowBase & { value?: string; onPress: () => void }) {
  const { c } = useSettingColors();
  return (
    <RowShell last={p.last} dim={p.dim} onPress={onPress} label={p.title}>
      <IconTile icon={p.icon} color={p.color} />
      <RowText title={p.title} value={value} desc={p.desc} below={p.below} />
      <ChevronRight size={18} color={c.mutedForeground} />
    </RowShell>
  );
}

/** ℹ note on the secondary surface (the old bg-muted/50 box). */
export function NoteBox({ children, tone = 'plain', style }: { children: ReactNode; tone?: 'plain' | 'warning'; style?: StyleProp<ViewStyle> }) {
  const { c, r } = useSettingColors();
  const warn = tone === 'warning';
  return (
    <View style={[{ borderRadius: 16, padding: 14, marginTop: 16, backgroundColor: warn ? r.warningContainer : c.secondary }, style]}>
      {typeof children === 'string' ? (
        <Text style={{ fontSize: 13, color: warn ? r.onWarningContainer : c.mutedForeground }}>{children}</Text>
      ) : children}
    </View>
  );
}
