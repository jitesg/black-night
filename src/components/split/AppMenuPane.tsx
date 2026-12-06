/**
 * Tablet split view — left pane on Home and on the modules that have no list pane yet (owner, sample approved): the app menu
 * that a phone opens with ☰, always open. Officer + थाना on top, then डैशबोर्ड · the work modules (with their pending count from
 * Home — amber, red when some are late) · ज्ञान / प्रारूप / हाल के कार्य · सेटिंग्स. A tap = ONE navigation (splitPane.menuMove).
 * Like the phone drawer (owner): the profile card is always there (name + थाना, or "प्रोफ़ाइल भरें" when the settings are empty → सेटिंग्स),
 * "त्वरित पहुँच" shows the same ⭐ pinned items (usePinnedItems — one shared list with the drawer), and a long press on a module pins / unpins it.
 * Colours / type: designTokens (M3) + THEME.
 */
import { memo, type ComponentType } from 'react';
import { Platform, Pressable, ScrollView, Text, ToastAndroid, View } from 'react-native';
import { usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useColorScheme } from 'nativewind';
import {
  BookMarked, BookOpen, ChevronRight, History, Star, LayoutDashboard, LayoutTemplate, Library, Scale, Scroll, Settings, ShieldAlert, Landmark,
} from 'lucide-react-native';
import { THEME } from '@/lib/theme';
import { ROLES, TYPE, MIN_TOUCH, SHAPE, moduleColor, moduleTint, type ModuleKey, type Scheme } from '@/lib/designTokens';
import { useWorkspace } from '@/context/WorkspaceContext';
import { useMenuCounts } from '@/lib/menuCounts';
import { usePinnedItems, type PinnedItem } from '@/hooks/usePinnedItems';
import { menuMove, moduleOfPath } from '@/lib/splitPane';
import { paneGo } from './paneNav';

type Icon = ComponentType<{ size: number; color: string; strokeWidth?: number }>;
interface Item { id: string; labelKey: string; icon: Icon; route: string; mod?: ModuleKey }

/** the phone drawer's pin ids (usePinnedItems is shared with it) — only प्रार्थना पत्र differs from the route name */
const PIN_ID: Record<string, string> = { 'prarthna-patra': 'prarthna' };
const pinIdOf = (it: Item) => PIN_ID[it.id] ?? it.id;
const PINNABLE = new Set(['mukadma', 'nyayalay', 'prarthna-patra', 'gd', 'nirodhatmak', 'halka', 'knowledge', 'formats']);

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

const MenuRow = memo(function MenuRow({ item, active, s, count, onPress, onLongPress, pinned }: {
  item: Item; active: boolean; s: Scheme; count?: { n: number; late?: boolean }; onPress: () => void;
  /** pin / unpin (त्वरित पहुँच) — like the phone drawer */
  onLongPress?: () => void; pinned?: boolean;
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
      onLongPress={onLongPress}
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
      {pinned ? <Star size={13} color={R.successText} fill={R.successText} /> : null}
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
  const { t } = useTranslation();
  const name = workspace.officer_name || '';
  const place = [workspace.police_station, workspace.district].filter(Boolean).join(' · ');
  const filled = !!(name || place);
  const { items: pinned, pinItem, unpinItem, isPinned } = usePinnedItems();
  /** open a route from the pane: one router action, by its module (splitPane.menuMove) */
  const open = (route: string) => paneGo(menuMove(pathname, moduleOfPath(route.replace('/(app)', ''))), route);
  /** long press on a module = pin / unpin it (same list + toast as the phone drawer) */
  const togglePin = (it: Item) => {
    const id = pinIdOf(it);
    const label = t(it.labelKey);
    const was = isPinned(id);
    if (was) unpinItem(id);
    else {
      const item: PinnedItem = { id, label, labelKey: it.labelKey, iconKey: id, color: it.mod ? moduleColor(it.mod, 'light') : C.primary, route: it.route };
      pinItem(item);
    }
    if (Platform.OS === 'android') {
      ToastAndroid.show(t(was ? 'drawer.unpinnedToast' : 'drawer.pinnedToast', { name: label }), ToastAndroid.SHORT);
    }
  };
  return (
    <View style={{ width, backgroundColor: C.card, borderRightWidth: 1, borderRightColor: R.outlineVariant, paddingTop: insets.top }}>
      {/* profile card — always shown (like the phone drawer); empty settings → "प्रोफ़ाइल भरें" */}
      <Pressable
        onPress={() => open('/(app)/settings')}
        accessibilityRole="button"
        accessibilityLabel={filled ? `${name || t('drawer.officerDefault')}, ${place}` : t('drawer.fillProfile')}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 10, margin: 10, marginBottom: 4, padding: 12, borderRadius: SHAPE.large,
          backgroundColor: R.surfaceContainer, borderWidth: 1, borderColor: R.outlineVariant }}
      >
        <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: R.primaryContainer, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ ...TYPE.title, color: R.onPrimaryContainer }}>{(name || t('drawer.officerDefault')).slice(0, 1)}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} textBreakStrategy="simple" style={{ ...TYPE.itemTitle, fontSize: 15, color: C.foreground }}>
            {name || t('drawer.officerDefault')}
          </Text>
          <Text numberOfLines={1} textBreakStrategy="simple"
            style={{ ...TYPE.bodySmall, color: place ? C.mutedForeground : R.successText, fontWeight: place ? '400' : '600' }}>
            {place || t('drawer.fillProfile')}
          </Text>
        </View>
        <ChevronRight size={16} color={C.mutedForeground} />
      </Pressable>
      <ScrollView contentContainerStyle={{ padding: 8, paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
        {/* त्वरित पहुँच — the ⭐ pinned items (same list as the phone drawer); long press a chip = unpin */}
        {pinned.length ? (
          <View style={{ paddingHorizontal: 4, paddingBottom: 8, marginBottom: 6, borderBottomWidth: 1, borderBottomColor: R.outlineVariant }}>
            <Text numberOfLines={1} textBreakStrategy="simple" style={{ ...TYPE.label, fontWeight: '400', color: C.mutedForeground, marginBottom: 6, marginLeft: 4 }}>
              {t('drawer.quickAccess')}
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {pinned.slice(0, 6).map((p) => {
                const label = p.labelKey ? t(p.labelKey) : p.label;
                return (
                  <Pressable key={p.id} onPress={() => open(p.route)} onLongPress={() => unpinItem(p.id)}
                    accessibilityRole="button" accessibilityLabel={label} accessibilityHint={t('home.pinnedHintShort')}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 36, paddingHorizontal: 12, borderRadius: 999,
                      backgroundColor: R.primaryContainer }}>
                    <Star size={12} color={R.onPrimaryContainer} fill={R.onPrimaryContainer} />
                    <Text numberOfLines={1} textBreakStrategy="simple" style={{ ...TYPE.label, fontSize: 13, color: R.onPrimaryContainer }}>{label}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}
        {GROUPS.map((g, gi) => (
          <View key={gi} style={{ borderTopWidth: gi ? 1 : 0, borderTopColor: R.outlineVariant, paddingTop: gi ? 6 : 0, marginTop: gi ? 6 : 0, gap: 2 }}>
            {g.map((it) => (
              <MenuRow key={it.id} item={it} s={s} active={current === it.id} count={counts[it.id]}
                onPress={() => paneGo(menuMove(pathname, it.id), it.route)}
                onLongPress={PINNABLE.has(it.id) ? () => togglePin(it) : undefined} pinned={PINNABLE.has(it.id) && isPinned(pinIdOf(it))} />
            ))}
          </View>
        ))}
      </ScrollView>
    </View>
  );
});
