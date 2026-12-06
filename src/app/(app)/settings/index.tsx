/**
 * Settings Home — Grouped settings list with live search
 * Route: (app)/settings/index
 */
import { useState, useMemo, useCallback } from 'react';
import {
  BackHandler, View, Text, Pressable, ScrollView,
} from 'react-native';
import { router } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import {
  Search, User, Globe, Palette, Bell,
  Clock, SlidersHorizontal, Sparkles, Database, Download,
  Shield, Info, HelpCircle, ChevronRight, Settings, Landmark,
} from 'lucide-react-native';
import { useColorScheme } from 'nativewind';
import { useSettingsStore } from '@/hooks/useSettingsStore';
import { useWorkspace } from '@/context/WorkspaceContext';
import { THEME } from '@/lib/theme';
import { ROLES } from '@/lib/designTokens';
import { AppHeader } from '@/components/ui/ds/AppHeader';
import { AppDrawer } from '@/components/common/AppDrawer';
import { SearchBar } from '@/components/SearchBar';
import { matchesQuery } from '@/lib/searchUtils';
import { getOfficerLink, type OfficerLink } from '@/office/officerLink';
import { useGoHome } from '@/lib/goHome';


// ── Setting Item Definition ───────────────────────────────────────────────
interface SettingItem {
  id: string;
  icon: typeof Settings;
  color: string;
  titleKey: string;
  descKey: string;
  route: string;
  keywords: string[];
  badgeKey?: string;
}

const ALL_SETTINGS: SettingItem[] = [
  {
    id: 'profile',
    icon: User,
    color: '#1E3A5F',
    titleKey: 'settings.items.profile.title',
    descKey: 'settings.items.profile.desc',
    route: '/(app)/workspace-setup',
    keywords: ['profile', 'officer', 'name', 'rank', 'designation', 'posting', 'station', 'district', 'halka', 'beat', 'photo'],
  },
  {
    id: 'language',
    icon: Globe,
    color: '#1D4ED8',
    titleKey: 'settings.items.language.title',
    descKey: 'settings.items.language.desc',
    route: '/(app)/settings/language',
    keywords: ['language', 'hindi', 'english', 'bhasha', 'locale'],
  },
  {
    id: 'appearance',
    icon: Palette,
    color: '#7C3AED',
    titleKey: 'settings.items.appearance.title',
    descKey: 'settings.items.appearance.desc',
    route: '/(app)/settings/appearance',
    keywords: ['theme', 'dark', 'light', 'appearance', 'color', 'mode', 'system'],
  },
  {
    id: 'notifications',
    icon: Bell,
    color: '#D97706',
    titleKey: 'settings.items.notifications.title',
    descKey: 'settings.items.notifications.desc',
    route: '/(app)/settings/notifications',
    keywords: ['notification', 'alert', 'reminder', 'court', 'deadline', 'summary', 'push'],
  },
  {
    id: 'reminders',
    icon: Clock,
    color: '#F59E0B',
    titleKey: 'settings.items.reminders.title',
    descKey: 'settings.items.reminders.desc',
    route: '/(app)/settings/reminders',
    keywords: ['reminder', 'time', 'sound', 'snooze', 'repeat', 'alarm', 'schedule'],
  },
  {
    id: 'search',
    icon: SlidersHorizontal,
    color: '#0891B2',
    titleKey: 'settings.items.search.title',
    descKey: 'settings.items.search.desc',
    route: '/(app)/settings/search-prefs',
    keywords: ['search', 'history', 'suggestion', 'autocomplete', 'typo', 'highlight', 'instant'],
  },
  {
    id: 'ai',
    icon: Sparkles,
    color: '#7C3AED',
    titleKey: 'settings.items.ai.title',
    descKey: 'settings.items.ai.desc',
    route: '/(app)/settings/ai-assistant',
    keywords: ['ai', 'artificial intelligence', 'suggestions', 'draft', 'report', 'smart'],
  },
  {
    id: 'backup',
    icon: Database,
    color: '#10B981',
    titleKey: 'settings.items.backup.title',
    descKey: 'settings.items.backup.desc',
    route: '/(app)/settings/data-backup',
    keywords: ['backup', 'restore', 'data', 'database', 'sync', 'save'],
  },
  {
    id: 'export',
    icon: Download,
    color: '#0F766E',
    titleKey: 'settings.items.export.title',
    descKey: 'settings.items.export.desc',
    route: '/(app)/settings/import-export',
    keywords: ['export', 'import', 'pdf', 'json', 'reports', 'database', 'transfer'],
  },
  {
    id: 'security',
    icon: Shield,
    color: '#DC2626',
    titleKey: 'settings.items.security.title',
    descKey: 'settings.items.security.desc',
    route: '/(app)/settings/security',
    keywords: ['security', 'lock', 'pin', 'biometric', 'fingerprint', 'privacy', 'sensitive'],
  },
  {
    id: 'about',
    icon: Info,
    color: '#6B7280',
    titleKey: 'settings.items.about.title',
    descKey: 'settings.items.about.desc',
    route: '/(app)/settings/about',
    keywords: ['about', 'version', 'build', 'license', 'terms', 'privacy policy', 'release'],
  },
  {
    id: 'help',
    icon: HelpCircle,
    color: '#7C3AED',
    titleKey: 'settings.items.help.title',
    descKey: 'settings.items.help.desc',
    route: '/(app)/settings/help',
    keywords: ['help', 'support', 'guide', 'faq', 'bug', 'feedback', 'contact'],
  },
];

// ── Group definitions (use translation keys for labels) ───────────────────
const GROUPS = [
  // प्रोफ़ाइल = the card on top (1B) — still found by search
  { labelKey: 'settings.groups.account',      ids: ['language', 'appearance'] },
  { labelKey: 'settings.groups.alertsSearch', ids: ['notifications', 'reminders', 'search'] },
  { labelKey: 'settings.groups.aiData',       ids: ['ai', 'backup', 'export'] },
  { labelKey: 'settings.groups.security',     ids: ['security'] },
  { labelKey: 'settings.groups.information',  ids: ['about', 'help'] },
];

// ── Setting row (M3 बैच 2, 1B): 60 dp, 40 dp round icon tile, title 15 / 600, line 13 ──
function SettingRow({ item, isLast, divider }: { item: SettingItem; isLast: boolean; divider: string }) {
  const { t } = useTranslation();
  const Icon = item.icon;
  return (
    <Pressable
      onPress={() => router.push(item.route as never)}
      accessibilityRole="button"
      accessibilityLabel={t(item.titleKey)}
      style={{
        flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingHorizontal: 14, paddingVertical: 10,
        borderBottomWidth: isLast ? 0 : 1, borderBottomColor: divider,
      }}
    >
      <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: `${item.color}1A` }}>
        <Icon size={18} color={item.color} />
      </View>
      <View className="flex-1">
        <View className="flex-row items-center gap-2">
          <Text className="text-foreground" style={{ fontSize: 15, fontWeight: '600' }}>{t(item.titleKey)}</Text>
          {item.badgeKey ? (
            <View className="rounded-full bg-muted px-2.5 py-1">
              <Text textBreakStrategy="simple" className="text-xs font-semibold text-muted-foreground">{t(item.badgeKey)}</Text>
            </View>
          ) : null}
        </View>
        <Text className="text-muted-foreground" style={{ fontSize: 13, marginTop: 2 }}>{t(item.descKey)}</Text>
      </View>
      <ChevronRight size={18} color="#9CA3AF" />
    </Pressable>
  );
}

// ── Profile card (1B): name + थाना · जनपद on primaryContainer → प्रोफ़ाइल (same route as the old row) ──
function ProfileCard() {
  const { t } = useTranslation();
  const { workspace } = useWorkspace();
  const { colorScheme } = useColorScheme();
  const scheme = colorScheme === 'dark' ? 'dark' : 'light';
  const r = ROLES[scheme];
  const name = (workspace.officer_name ?? '').trim();
  const place = [workspace.police_station, workspace.district].map((v) => (v ?? '').trim()).filter(Boolean);
  const line = place.length ? place.map((v, i) => (i === 0 ? `थाना ${v}` : `जनपद ${v}`)).join(' · ') : t('drawer.fillProfile');
  return (
    <Pressable
      onPress={() => router.push('/(app)/workspace-setup' as never)}
      accessibilityRole="button"
      accessibilityLabel={t('settings.items.profile.title')}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 16, backgroundColor: r.primaryContainer }}
    >
      <View style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: r.onPrimaryContainer }}>
        {name ? (
          <Text style={{ color: r.primaryContainer, fontSize: 18, fontWeight: '700' }}>{name[0]}</Text>
        ) : (
          <User size={20} color={r.primaryContainer} />
        )}
      </View>
      <View className="flex-1">
        <Text numberOfLines={1} style={{ color: r.onPrimaryContainer, fontSize: 16, fontWeight: '600' }}>{name || t('drawer.officerDefault')}</Text>
        <Text numberOfLines={2} style={{ color: r.onPrimaryContainer, fontSize: 13, marginTop: 2 }}>{line}</Text>
      </View>
      <ChevronRight size={18} color={r.onPrimaryContainer} />
    </Pressable>
  );
}

// ── 3 quick tiles (1B): भाषा / थीम / ऐप लॉक — each opens its screen ──
function QuickTile({ icon: Icon, value, label, on, route }: {
  icon: typeof Settings; value: string; label: string; on?: boolean; route: string;
}) {
  const { colorScheme } = useColorScheme();
  const scheme = colorScheme === 'dark' ? 'dark' : 'light';
  const r = ROLES[scheme];
  const c = THEME[scheme];
  const fg = on ? r.onPrimaryContainer : c.foreground;
  return (
    <Pressable
      onPress={() => router.push(route as never)}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}`}
      style={{
        flex: 1, minHeight: 84, alignItems: 'center', justifyContent: 'center', paddingVertical: 10, paddingHorizontal: 6,
        borderRadius: 16, borderWidth: 1, borderColor: on ? r.primaryContainer : r.outlineVariant,
        backgroundColor: on ? r.primaryContainer : c.card,
      }}
    >
      <Icon size={20} color={on ? r.onPrimaryContainer : c.primary} />
      <Text numberOfLines={1} style={{ color: fg, fontSize: 14, fontWeight: '600', marginTop: 4 }}>{value}</Text>
      <Text numberOfLines={1} style={{ color: on ? r.onPrimaryContainer : c.mutedForeground, fontSize: 12, marginTop: 1 }}>{label}</Text>
    </Pressable>
  );
}

// ── कार्यालय link card ─────────────────────────────────────────────────────
function KaryalayCard() {
  const [link, setLink] = useState<OfficerLink | null>(null);
  const { colorScheme } = useColorScheme();
  const r = ROLES[colorScheme === 'dark' ? 'dark' : 'light'];
  useFocusEffect(useCallback(() => { setLink(getOfficerLink()); }, []));
  return (
    <Pressable onPress={() => router.push('/(app)/settings/karyalay' as never)} accessibilityLabel="कार्यालय से जुड़ें">
      <View
        className="flex-row items-center gap-3 bg-card"
        style={{ minHeight: 60, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 16, borderWidth: 1, borderColor: link ? r.successText : r.outlineVariant }}
      >
        <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: '#1E3A5F' }}>
          <Landmark size={18} color="#FFFFFF" />
        </View>
        <View className="flex-1">
          <Text className="text-foreground" style={{ fontSize: 15, fontWeight: '600', ...(link ? { color: r.successText } : {}) }}>{link ? 'कार्यालय से जुड़े हैं ✓' : 'कार्यालय से जुड़ें'}</Text>
          <Text className="text-muted-foreground" style={{ fontSize: 13, marginTop: 2 }}>
            {link
              ? `थाना ${link.thana} · ${link.office.join(', ') || 'कार्यालय'}`
              : 'थाना कार्यालय से मिला 6 अंक का कोड डालें — फिर कागज़ सीधे app में आएँगे'}
          </Text>
        </View>
        <ChevronRight size={18} color="#9CA3AF" />
      </View>
    </Pressable>
  );
}

// ── Main Screen ───────────────────────────────────────────────────────────
export default function SettingsScreen() {
  const { t } = useTranslation();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [query, setQuery] = useState('');
  const { settings } = useSettingsStore();
  const { colorScheme } = useColorScheme();
  const scheme = colorScheme === 'dark' ? 'dark' : 'light';
  const roles = ROLES[scheme];
  const c = THEME[scheme];
  const listBox = { backgroundColor: c.card, borderWidth: 1, borderColor: roles.outlineVariant, borderRadius: 16, overflow: 'hidden' as const };

  // Reset search on focus (e.g. navigating back from sub-screen)
  useFocusEffect(useCallback(() => { setQuery(''); }, []));

  const goHome = useGoHome();
  // Back → Dashboard: module root screens always return to home, never exit app.
  useFocusEffect(useCallback(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      goHome(); // back to the Home below (no new Home) — src/lib/goHome.ts
      return true;
    });
    return () => sub.remove();
  }, [goHome]));

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim();
    if (!q) return null;
    return ALL_SETTINGS.filter(
      (s) => matchesQuery(q, t(s.titleKey), t(s.descKey), s.keywords.join(' ')),
    );
  }, [query, t]);

  const langLabel = settings.language === 'hi' ? 'हिन्दी' : 'English';
  const themeLabel = settings.theme === 'light' ? t('settings.appearance.light') : settings.theme === 'dark' ? t('settings.appearance.dark') : t('settings.tileSystem');

  return (
    <View className="flex-1 bg-background">
      <AppDrawer visible={drawerOpen} onClose={() => setDrawerOpen(false)} />
      <AppHeader title={t('settings.title')} onMenuPress={() => setDrawerOpen(true)} />
      <View className="px-4 pt-3 pb-2 border-b border-border bg-background">
        <SearchBar
          value={query}
          onChangeText={setQuery}
          placeholder={t('settings.searchPlaceholder')}
          variant="light"
          accessibilityLabel={t('settings.searchAccessibility')}
        />
      </View>

      {/* ── Search results ── */}
      {filtered !== null ? (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 18 }} showsVerticalScrollIndicator={false}>
          {filtered.length === 0 ? (
            <View className="items-center py-16 gap-3">
              <Search size={28} color="#D1D5DB" />
              <Text className="text-sm text-muted-foreground text-center">
                {t('settings.noResultsFor', { query })}
              </Text>
            </View>
          ) : (
            <>
              <Text style={{ fontSize: 14, fontWeight: '600', color: c.primary, marginBottom: 8, marginLeft: 4 }}>
                {t('settings.resultCount', { count: filtered.length })}
              </Text>
              <View style={listBox}>
                {filtered.map((item, idx) => (
                  <SettingRow key={item.id} item={item} isLast={idx === filtered.length - 1} divider={roles.outlineVariant} />
                ))}
              </View>
            </>
          )}
        </ScrollView>
      ) : (
        /* ── Grouped list ── */
        <ScrollView keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 18, paddingBottom: 60 }}
          showsVerticalScrollIndicator={false}
        >
          {/* M3 बैच 2 (owner, 1B): profile card → 3 quick tiles → कार्यालय → groups (the old 3-part summary strip = the tiles) */}
          <ProfileCard />
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
            <QuickTile icon={Globe} value={langLabel} label={t('settings.summaryLanguage')} route="/(app)/settings/language" />
            <QuickTile icon={Palette} value={themeLabel} label={t('settings.summaryTheme')} route="/(app)/settings/appearance" />
            <QuickTile
              icon={Shield}
              value={settings.appLock ? `✓ ${t('settings.summaryOn')}` : t('settings.summaryOff')}
              label={t('settings.summaryAppLock')}
              on={!!settings.appLock}
              route="/(app)/settings/security"
            />
          </View>
          <View style={{ marginTop: 10 }}>
            <KaryalayCard />
          </View>

          {GROUPS.map((group) => {
            const items = group.ids
              .map((id) => ALL_SETTINGS.find((s) => s.id === id))
              .filter(Boolean) as SettingItem[];
            if (!items.length) return null;
            return (
              <View key={group.labelKey}>
                <Text style={{ fontSize: 14, fontWeight: '600', color: c.primary, marginTop: 16, marginBottom: 8, marginLeft: 4 }}>
                  {t(group.labelKey)}
                </Text>
                <View style={listBox}>
                  {items.map((item, idx) => (
                    <SettingRow key={item.id} item={item} isLast={idx === items.length - 1} divider={roles.outlineVariant} />
                  ))}
                </View>
              </View>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}
