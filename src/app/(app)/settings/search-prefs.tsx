/**
 * Search Preferences Screen
 */
import { View, ScrollView } from 'react-native';
import { Search, History, Sparkles, Type, Brain, Zap, Highlighter, Gauge } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { useSettingsStore, type SettingsState } from '@/hooks/useSettingsStore';
import { AppHeader } from '@/components/ui/ds/AppHeader';
import { GroupHead, ListSurface, NoteBox, ToggleRow } from '@/components/settings/SettingParts';

type SearchPrefKey = keyof Pick<SettingsState,
  'searchHistory' | 'smartSuggestions' | 'autocomplete' | 'predictiveSearch' |
  'typoTolerance' | 'highlightMatches' | 'instantSearch'
>;

const PREFS: { key: SearchPrefKey; labelKey: string; descKey: string; icon: typeof Search; color: string }[] = [
  { key: 'searchHistory',    labelKey: 'settings.search.history',        descKey: 'settings.search.historyDesc',        icon: History,     color: '#6B7280' },
  { key: 'smartSuggestions', labelKey: 'settings.search.suggestions',    descKey: 'settings.search.suggestionsDesc',    icon: Sparkles,    color: '#2563EB' },
  { key: 'autocomplete',     labelKey: 'settings.search.autocomplete',   descKey: 'settings.search.autocompleteDesc',   icon: Type,        color: '#1D4ED8' },
  { key: 'predictiveSearch', labelKey: 'settings.search.predictive',     descKey: 'settings.search.predictiveDesc',     icon: Brain,       color: '#7C3AED' },
  { key: 'typoTolerance',    labelKey: 'settings.search.typoTolerance',  descKey: 'settings.search.typoToleranceDesc',  icon: Zap,         color: '#10B981' },
  { key: 'highlightMatches', labelKey: 'settings.search.highlight',      descKey: 'settings.search.highlightDesc',      icon: Highlighter, color: '#F59E0B' },
  { key: 'instantSearch',    labelKey: 'settings.search.instant',        descKey: 'settings.search.instantDesc',        icon: Gauge,       color: '#0891B2' },
];

/** M3 बैच 3 (owner, 3A): two groups — while searching / suggestions and history. */
const PREF_GROUPS: { labelKey: string; keys: SearchPrefKey[] }[] = [
  { labelKey: 'settings.search.groupWhile', keys: ['instantSearch', 'typoTolerance', 'highlightMatches'] },
  { labelKey: 'settings.search.groupSuggest', keys: ['searchHistory', 'smartSuggestions', 'autocomplete', 'predictiveSearch'] },
];

export default function SearchPrefsScreen() {
  const { settings, update } = useSettingsStore();
  const { t } = useTranslation();

  return (
    <View className="flex-1 bg-background">
      <AppHeader title={t('settings.search.title')} showBack />

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
        {PREF_GROUPS.map((group, gi) => {
          const items = group.keys.map((k) => PREFS.find((p) => p.key === k)!).filter(Boolean);
          return (
            <View key={group.labelKey}>
              <GroupHead first={gi === 0}>{t(group.labelKey)}</GroupHead>
              <ListSurface>
                {items.map((pref, idx) => (
                  <ToggleRow
                    key={pref.key}
                    icon={pref.icon}
                    color={pref.color}
                    title={t(pref.labelKey)}
                    desc={t(pref.descKey)}
                    value={settings[pref.key]}
                    onChange={(v) => update(pref.key, v)}
                    last={idx === items.length - 1}
                  />
                ))}
              </ListSurface>
            </View>
          );
        })}

        <NoteBox>{`ℹ ${t('settings.search.disclaimer')}`}</NoteBox>
      </ScrollView>
    </View>
  );
}
