/**
 * Notifications Settings Screen
 */
import { View, Text, ScrollView, Switch } from 'react-native';
import { Bell, Scale, Clock, BarChart2, Search, NotebookPen, FileWarning, ClipboardList, MapPin } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { useColorScheme } from 'nativewind';
import { THEME } from '@/lib/theme';
import { ROLES } from '@/lib/designTokens';
import { useSettingsStore, type SettingsState } from '@/hooks/useSettingsStore';
import { AppHeader } from '@/components/ui/ds/AppHeader';

type NotifKey = keyof Pick<SettingsState,
  'notifReminders' | 'notifCourtAlerts' | 'notifDeadlines' | 'notifDailySummary' | 'notifInvestigations' | 'notifCaseDiaryGap' | 'notifNkChalani' | 'notifPmBayan' | 'notifSceneGap'
>;

const NOTIF_ITEMS: { key: NotifKey; labelKey: string; descKey: string; icon: typeof Bell; color: string; nineAm?: boolean }[] = [
  { key: 'notifReminders', labelKey: 'settings.notifications.reminders', descKey: 'settings.notifications.remindersDesc', icon: Clock, color: '#2563EB' },
  { key: 'notifCourtAlerts', labelKey: 'settings.notifications.courtAlerts', descKey: 'settings.notifications.courtAlertsDesc', icon: Scale, color: '#1D4ED8' },
  { key: 'notifDeadlines', labelKey: 'settings.notifications.deadlines', descKey: 'settings.notifications.deadlinesDesc', icon: Bell, color: '#DC2626' },
  { key: 'notifDailySummary', labelKey: 'settings.notifications.dailySummary', descKey: 'settings.notifications.dailySummaryDesc', icon: BarChart2, color: '#10B981' },
  { key: 'notifInvestigations', labelKey: 'settings.notifications.investigations', descKey: 'settings.notifications.investigationsDesc', icon: Search, color: '#7C3AED' },
  { key: 'notifCaseDiaryGap', labelKey: 'settings.notifications.caseDiaryGap', descKey: 'settings.notifications.caseDiaryGapDesc', icon: NotebookPen, color: '#B45309', nineAm: true },
  { key: 'notifNkChalani', labelKey: 'settings.notifications.nkChalani', descKey: 'settings.notifications.nkChalaniDesc', icon: FileWarning, color: '#DC2626', nineAm: true },
  { key: 'notifSceneGap', labelKey: 'settings.notifications.sceneGap', descKey: 'settings.notifications.sceneGapDesc', icon: MapPin, color: '#EA580C', nineAm: true },
  { key: 'notifPmBayan', labelKey: 'settings.notifications.pmBayan', descKey: 'settings.notifications.pmBayanDesc', icon: ClipboardList, color: '#0891B2', nineAm: true },
];

/** M3 बैच 2 (owner, 2A): the 9 switches in 4 groups by work. */
const NOTIF_GROUPS: { labelKey: string; keys: NotifKey[] }[] = [
  { labelKey: 'settings.notifications.groupGeneral', keys: ['notifReminders', 'notifDailySummary'] },
  { labelKey: 'settings.notifications.groupCourtPp', keys: ['notifCourtAlerts', 'notifDeadlines'] },
  { labelKey: 'settings.notifications.groupFir', keys: ['notifInvestigations', 'notifCaseDiaryGap', 'notifSceneGap', 'notifPmBayan'] },
  { labelKey: 'settings.notifications.groupNk', keys: ['notifNkChalani'] },
];

export default function NotificationsScreen() {
  const { settings, update } = useSettingsStore();
  const { t } = useTranslation();
  const { colorScheme } = useColorScheme();
  const scheme = colorScheme === 'dark' ? 'dark' : 'light';
  const c = THEME[scheme];
  const r = ROLES[scheme];

  return (
    <View className="flex-1 bg-background">
      <AppHeader title={t('settings.notifications.title')} showBack />

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
        {NOTIF_GROUPS.map((group, gi) => {
          const items = group.keys.map((k) => NOTIF_ITEMS.find((n) => n.key === k)!).filter(Boolean);
          return (
            <View key={group.labelKey}>
              <Text style={{ fontSize: 14, fontWeight: '600', color: c.primary, marginTop: gi === 0 ? 0 : 16, marginBottom: 8, marginLeft: 4 }}>
                {t(group.labelKey)}
              </Text>
              <View style={{ backgroundColor: c.card, borderWidth: 1, borderColor: r.outlineVariant, borderRadius: 16, overflow: 'hidden' }}>
                {items.map((item, idx) => {
                  const Icon = item.icon;
                  const value = settings[item.key];
                  return (
                    <View
                      key={item.key}
                      style={{
                        flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingHorizontal: 14, paddingVertical: 10,
                        borderBottomWidth: idx < items.length - 1 ? 1 : 0, borderBottomColor: r.outlineVariant,
                      }}
                    >
                      <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: `${item.color}1A` }}>
                        <Icon size={18} color={item.color} />
                      </View>
                      <View className="flex-1">
                        <Text className="text-foreground" style={{ fontSize: 15, fontWeight: '600' }}>{t(item.labelKey)}</Text>
                        <Text numberOfLines={2} className="text-muted-foreground" style={{ fontSize: 13, marginTop: 2 }}>{t(item.descKey)}</Text>
                        {item.nineAm ? (
                          <View style={{ alignSelf: 'flex-start', marginTop: 6, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, backgroundColor: r.warningContainer }}>
                            <Text style={{ fontSize: 12, fontWeight: '600', color: r.onWarningContainer }}>{t('settings.notifications.nineAm')}</Text>
                          </View>
                        ) : null}
                      </View>
                      <Switch
                        value={value}
                        onValueChange={(v) => update(item.key, v)}
                        accessibilityLabel={t(item.labelKey)}
                        trackColor={{ false: r.outlineVariant, true: c.primary }}
                        thumbColor="#FFFFFF"
                      />
                    </View>
                  );
                })}
              </View>
            </View>
          );
        })}

        <View className="bg-secondary" style={{ borderRadius: 16, padding: 14, marginTop: 16 }}>
          <Text className="text-muted-foreground" style={{ fontSize: 13 }}>
            ℹ {t('settings.notifications.disclaimer')}
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}
