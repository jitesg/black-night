/**
 * Tablet split view — left pane on Home and on the modules that have no list pane yet (owner, sample approved): the app menu
 * that a phone opens with ☰, always open. Officer + थाना on top, then डैशबोर्ड · the work modules (with their pending count from
 * Home — amber, red when some are late) · ज्ञान / प्रारूप / हाल के कार्य · सेटिंग्स. A tap = ONE navigation (splitPane.menuMove).
 * Colours / type: designTokens (M3) + THEME.
 */
import { memo, type ComponentType } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useColorScheme } from 'nativewind';
import {
  BookMarked, BookOpen, History, LayoutDashboard, LayoutTemplate, Library, Scale, Scroll, Settings, ShieldAlert, Landmark,
} from 'lucide-react-native';
import { THEME } from '@/lib/theme';
import { ROLES, TYPE, MIN_TOUCH, SHAPE, moduleColor, moduleTint, type ModuleKey, type Scheme } from '@/lib/designTokens';
import { useWorkspace } from '@/context/WorkspaceContext';
import { useMenuCounts } from '@/lib/menuCounts';
import { menuMove, moduleOfPath } from '@/lib/splitPane';
import { paneGo } from './paneNav';

type Icon = ComponentType<{ size: number; color: string; strokeWidth?: number }>;
interface Item { id: string; labelKey: string; icon: Icon; route: string; mod?: ModuleKey }

const GROUPS: Item[][] = [
  [{ id: 'home', labelKey: 'drawer.navDashboard', icon: LayoutDashboard, route: '/(app)/home' }],
  [
    { id: 'mukadma', labelKey: 'drawer.navMukadma', icon: Scale, route: '/(app)/mukadma', mod: 'fir' },
    { id: 'nyayalay', labelKey: 'drawer.navNyayalay', icon: Landmark, route: '/(app)/nyayalay', mod: 'court' },
    { id: 'prarthna-patra', labelKey: 'drawer.navPrarthna', icon: Scroll, route: '/(app)/prarthna-patra', mod: 'pp' },
    { id: 'gd', labelKey: 'drawer.navGd', icon: BookMarked, route: '/(app)/gd', mod: 'gd' },
    { id: 'nirodhatmak', labelKey: 'drawer.navNirodhatmak', icon: ShieldAlert, route: '/(app)/nirodhatmak', mod: 'nk' },
    { id: 'halka', labelKey: 'drawer.navHalka', icon: BookOpen, route: '/(app)/halka', mod: 'halka' },
  ],
  [
    { id: 'knowledge', labelKey: 'drawer.navKnowledge', icon: Library, route: '/(app)/knowledge', mod: 'report' },
    { id: 'formats', labelKey: 'drawer.navFormats', icon: LayoutTemplate, route: '/(app)/formats' },
    { id: 'recent-tasks', labelKey: 'drawer.navRecent', icon: History, route: '/(app)/recent-tasks' },
  ],
  [{ id: 'settings', labelKey: 'drawer.navSettings', icon: Settings, route: '/(app)/settings' }],
];

const MenuRow = memo(function MenuRow({ item, active, s, count, onPress }: {
  item: Item; active: boolean; s: Scheme; count?: { n: number; late?: boolean }; onPress: () => void;
}) {
  const { t } = useTranslation();
  const C = THEME[s];
  const R = ROLES[s];
  const I = item.icon;
  const label = t(item.labelKey);
  const iconColor = item.mod ? moduleColor(item.mod, s) : active ? R.onPrimaryContainer : C.mutedForeground;
  const tile = item.mod ? moduleTint(item.mod, s) : active ? 'transparent' : R.surfaceContainer;
  const n = count?.n ?? 0;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="menuitem"
      accessibilityState={{ selected: active }}
      accessibilityLabel={n > 0 ? `${label}, ${n}` : label}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: MIN_TOUCH + 2, paddingHorizontal: 10, borderRadius: SHAPE.medium,
        backgroundColor: active ? R.primaryContainer : 'transparent' }}
    >
      <View style={{ width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: tile }}>
        <I size={18} color={iconColor} strokeWidth={2} />
      </View>
      <Text numberOfLines={1} textBreakStrategy="simple"
        style={{ ...TYPE.body, fontSize: 15, flex: 1, fontWeight: active ? '600' : '400', color: active ? R.onPrimaryContainer : C.foreground }}>
        {label}
      </Text>
      {n > 0 ? (
        <View style={{ borderRadius: 999, paddingHorizontal: 8, paddingVertical: 1,
          backgroundColor: count?.late ? R.errorContainer : R.warningContainer }}>
          <Text numberOfLines={1} textBreakStrategy="simple"
            style={{ ...TYPE.label, color: count?.late ? R.onErrorContainer : R.onWarningContainer }}>
            {n > 99 ? '99+' : n}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
});

export const AppMenuPane = memo(function AppMenuPane({ width }: { width: number }) {
  const { colorScheme } = useColorScheme();
  const s: Scheme = colorScheme === 'dark' ? 'dark' : 'light';
  const C = THEME[s];
  const R = ROLES[s];
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const current = moduleOfPath(pathname);
  const counts = useMenuCounts();
  const { workspace } = useWorkspace();
  const name = workspace.officer_name || '';
  const place = [workspace.police_station, workspace.district].filter(Boolean).join(', ');
  return (
    <View style={{ width, backgroundColor: C.card, borderRightWidth: 1, borderRightColor: R.outlineVariant, paddingTop: insets.top }}>
      {name || place ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 12,
          borderBottomWidth: 1, borderBottomColor: R.outlineVariant }}>
          <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: R.primaryContainer, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ ...TYPE.title, color: R.onPrimaryContainer }}>{(name || place).slice(0, 1)}</Text>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            {name ? <Text numberOfLines={1} textBreakStrategy="simple" style={{ ...TYPE.itemTitle, fontSize: 15, color: C.foreground }}>{name}</Text> : null}
            {place ? <Text numberOfLines={1} textBreakStrategy="simple" style={{ ...TYPE.bodySmall, color: C.mutedForeground }}>{place}</Text> : null}
          </View>
        </View>
      ) : null}
      <ScrollView contentContainerStyle={{ padding: 8, paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
        {GROUPS.map((g, gi) => (
          <View key={gi} style={{ borderTopWidth: gi ? 1 : 0, borderTopColor: R.outlineVariant, paddingTop: gi ? 6 : 0, marginTop: gi ? 6 : 0, gap: 2 }}>
            {g.map((it) => (
              <MenuRow key={it.id} item={it} s={s} active={current === it.id} count={counts[it.id]}
                onPress={() => paneGo(menuMove(pathname, it.id), it.route)} />
            ))}
          </View>
        ))}
      </ScrollView>
    </View>
  );
});
