/**
 * Language Selection Screen
 */
import { View, Text, Pressable, ScrollView } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSettingsStore } from '@/hooks/useSettingsStore';
import { useColorScheme } from 'nativewind';
import { AppHeader } from '@/components/ui/ds/AppHeader';
import { THEME } from '@/lib/theme';
import { ROLES } from '@/lib/designTokens';
import i18n from '@/lib/i18n';

type LangOption = { value: 'en' | 'hi'; labelKey: string; native: string; descKey: string };

const LANGS: LangOption[] = [
  { value: 'en', labelKey: 'settings.language.english', native: 'English', descKey: 'settings.language.englishDesc' },
  { value: 'hi', labelKey: 'settings.language.hindi', native: 'हिन्दी', descKey: 'settings.language.hindiDesc' },
];

export default function LanguageScreen() {
  const { settings, update } = useSettingsStore();
  const { t } = useTranslation();
  const { colorScheme } = useColorScheme();
  const scheme = colorScheme === 'dark' ? 'dark' : 'light';
  const c = THEME[scheme];
  const r = ROLES[scheme];
  // हिन्दी first on screen (owner's sample 4B)
  const shown = [...LANGS].sort((a, b) => (a.value === 'hi' ? -1 : b.value === 'hi' ? 1 : 0));

  const handleSelect = (lang: LangOption) => {
    // 1. Persist to AsyncStorage (so next app launch reads the right language).
    update('language', lang.value);
    // 2. Tell i18next immediately — this triggers re-renders in every component
    //    using useTranslation() via react-i18next's internal event emitter.
    //    This is the authoritative live-switch; step 1 is just persistence.
    i18n.changeLanguage(lang.value);
    router.back();
  };

  return (
    <View className="flex-1 bg-background">
      <AppHeader title={t('settings.language.title')} subtitle={t('settings.language.subtitle')} showBack />

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
        {/* M3 बैच 2 (owner, 4B): one list surface, round "अ" / "A" tile, radio on the right, chosen row on primaryContainer */}
        <Text style={{ fontSize: 14, fontWeight: '600', color: c.primary, marginBottom: 8, marginLeft: 4 }}>{t('settings.language.selectLanguage')}</Text>
        <View style={{ backgroundColor: c.card, borderWidth: 1, borderColor: r.outlineVariant, borderRadius: 16, overflow: 'hidden' }}>
          {shown.map((lang, i) => {
            const selected = settings.language === lang.value;
            const fg = selected ? { color: r.onPrimaryContainer } : {};
            return (
              <Pressable
                key={lang.value}
                onPress={() => handleSelect(lang)}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={lang.native}
                style={{
                  flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingHorizontal: 14, paddingVertical: 10,
                  backgroundColor: selected ? r.primaryContainer : 'transparent',
                  borderBottomWidth: i < shown.length - 1 ? 1 : 0, borderBottomColor: r.outlineVariant,
                }}
              >
                <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: selected ? c.card : c.secondary }}>
                  <Text style={{ fontSize: 18, fontWeight: '700', color: selected ? c.primary : c.mutedForeground }}>
                    {lang.value === 'en' ? 'A' : 'अ'}
                  </Text>
                </View>
                <View className="flex-1">
                  <Text className="text-foreground" style={{ fontSize: 15, fontWeight: '600', ...fg }}>{lang.native}</Text>
                  <Text className="text-muted-foreground" style={{ fontSize: 13, marginTop: 2, ...fg }}>{t(lang.descKey)}</Text>
                </View>
                <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: selected ? c.primary : c.mutedForeground, alignItems: 'center', justifyContent: 'center' }}>
                  {selected ? <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: c.primary }} /> : null}
                </View>
              </Pressable>
            );
          })}
        </View>

        <View className="bg-secondary" style={{ borderRadius: 16, padding: 14, marginTop: 16 }}>
          <Text className="text-muted-foreground" style={{ fontSize: 13 }}>
            ℹ {t('settings.language.disclaimer')}
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}
