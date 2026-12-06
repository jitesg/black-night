/**
 * Appearance Settings Screen — Theme selection
 *
 * Calls colorScheme.set() from nativewind so the entire app repaints
 * immediately (no restart needed). The choice is also persisted via
 * useSettingsStore so _layout.tsx can re-apply it on the next cold boot.
 */
import { View, Text, Pressable, ScrollView } from 'react-native';
import { Sun, Moon, Smartphone } from 'lucide-react-native';
import { colorScheme, useColorScheme } from 'nativewind';
import { useTranslation } from 'react-i18next';
import { useSettingsStore } from '@/hooks/useSettingsStore';
import { AppHeader } from '@/components/ui/ds/AppHeader';
import { THEME } from '@/lib/theme';
import { ROLES } from '@/lib/designTokens';

/** Mini phone picture of one theme (3A) — header strip, a green tile, a grey line; system = half light / half dark. */
function MiniPhone({ kind }: { kind: 'light' | 'dark' | 'system' }) {
  type Pal = { bg: string; strip: string; tile: string; line: string };
  const L: Pal = { bg: THEME.light.card, strip: ROLES.light.surfaceContainer, tile: ROLES.light.primaryContainer, line: ROLES.light.outlineVariant };
  const D: Pal = { bg: THEME.dark.card, strip: ROLES.dark.surfaceContainer, tile: ROLES.dark.primaryContainer, line: ROLES.dark.outlineVariant };
  const half = (p: Pal) => (
    <View style={{ flex: 1, backgroundColor: p.bg }}>
      <View style={{ height: 14, backgroundColor: p.strip }} />
      <View style={{ height: 8, borderRadius: 4, margin: 6, marginBottom: 0, backgroundColor: p.tile }} />
      <View style={{ height: 8, borderRadius: 4, margin: 6, width: '60%', backgroundColor: p.line }} />
    </View>
  );
  return (
    <View style={{ height: 92, borderRadius: 10, overflow: 'hidden', flexDirection: 'row', borderWidth: 1, borderColor: kind === 'dark' ? D.line : L.line }}>
      {kind === 'dark' ? half(D) : half(L)}
      {kind === 'system' ? half(D) : null}
    </View>
  );
}

type ThemeOption = {
  value: 'light' | 'dark' | 'system';
  labelKey: string;
  descKey: string;
  icon: typeof Sun;
  color: string;
};

const THEMES: ThemeOption[] = [
  { value: 'light',  labelKey: 'settings.appearance.light',  descKey: 'settings.appearance.lightDesc',  icon: Sun,       color: '#F59E0B' },
  { value: 'dark',   labelKey: 'settings.appearance.dark',   descKey: 'settings.appearance.darkDesc',   icon: Moon,      color: '#818CF8' },
  { value: 'system', labelKey: 'settings.appearance.system', descKey: 'settings.appearance.systemDesc', icon: Smartphone, color: '#10B981' },
];

export default function AppearanceScreen() {
  const { settings, update } = useSettingsStore();
  const { colorScheme: active } = useColorScheme();
  const { t } = useTranslation();

  const handleSelect = (value: 'light' | 'dark' | 'system') => {
    // 1. Apply immediately — NativeWind repropagates to all className consumers.
    colorScheme.set(value);
    // 2. Persist for cold-boot restore in _layout.tsx.
    update('theme', value);
  };

  const scheme = active === 'dark' ? 'dark' : 'light';
  const c = THEME[scheme];
  const r = ROLES[scheme];
  const chosen = THEMES.find((x) => x.value === settings.theme) ?? THEMES[2];

  return (
    <View className="flex-1 bg-background">
      <AppHeader title={t('settings.appearance.title')} subtitle={t('settings.appearance.subtitle')} showBack />

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
        {/* M3 बैच 2 (owner, 3A): 3 tiles in one line with a mini phone picture; chosen = 2 dp green border + ✓ */}
        <Text style={{ fontSize: 14, fontWeight: '600', color: c.primary, marginBottom: 8, marginLeft: 4 }}>{t('settings.appearance.theme')}</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {THEMES.map((themeItem) => {
            const selected = settings.theme === themeItem.value;
            const Icon = themeItem.icon;
            return (
              <Pressable
                key={themeItem.value}
                onPress={() => handleSelect(themeItem.value)}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={t(themeItem.labelKey)}
                style={{
                  flex: 1, padding: 8, borderRadius: 16, backgroundColor: c.card,
                  borderWidth: selected ? 2 : 1, borderColor: selected ? c.primary : r.outlineVariant,
                }}
              >
                <MiniPhone kind={themeItem.value} />
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, marginTop: 8, minHeight: 24 }}>
                  {selected ? null : <Icon size={14} color={themeItem.color} />}
                  <Text
                    numberOfLines={1}
                    className="text-foreground"
                    style={{ fontSize: 14, fontWeight: '600', ...(selected ? { color: c.primary } : {}) }}
                  >
                    {selected ? '✓ ' : ''}{t(themeItem.labelKey)}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
        <Text className="text-muted-foreground" style={{ fontSize: 13, marginTop: 8, marginHorizontal: 4 }}>{t(chosen.descKey)}</Text>

        <Text style={{ fontSize: 14, fontWeight: '600', color: c.primary, marginTop: 20, marginBottom: 8, marginLeft: 4 }}>{t('settings.appearance.futureFeatures')}</Text>
        <View style={{ backgroundColor: c.card, borderWidth: 1, borderColor: r.outlineVariant, borderRadius: 16, overflow: 'hidden', opacity: 0.7 }}>
          {[
            { labelKey: 'settings.appearance.accentColor',   descKey: 'settings.appearance.accentColorDesc' },
            { labelKey: 'settings.appearance.dynamicTheme',  descKey: 'settings.appearance.dynamicThemeDesc' },
          ].map((f, i) => (
            <View
              key={f.labelKey}
              style={{
                flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingHorizontal: 14, paddingVertical: 10,
                borderBottomWidth: i === 0 ? 1 : 0, borderBottomColor: r.outlineVariant,
              }}
            >
              <View className="flex-1">
                <Text className="text-foreground" style={{ fontSize: 15, fontWeight: '600' }}>{t(f.labelKey)}</Text>
                <Text className="text-muted-foreground" style={{ fontSize: 13, marginTop: 2 }}>{t(f.descKey)}</Text>
              </View>
              <View className="bg-secondary" style={{ borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 }}>
                <Text textBreakStrategy="simple" numberOfLines={1} className="text-muted-foreground" style={{ fontSize: 12, fontWeight: '600' }}>{t('settings.appearance.comingSoon')}</Text>
              </View>
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}
