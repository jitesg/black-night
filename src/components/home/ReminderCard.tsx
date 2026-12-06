/**
 * Home स्मरणपत्र — design v3 (owner, Material Design 3 sample approved; was the "⚠ समय निकला / 📅 आने वाले" card).
 *  • "समय निकला · n" = errorContainer card (red only for real overdue papers — M3: error colour is for errors, not for attention),
 *    max 3 rows, title row + "सब देखें" text button → सूचनाएँ.
 *  • Then the papers due today / in the next 14 days as a plain list (surface, dividers, no shadow): amber "आज" / blue "n दिन"
 *    chip; max 3 rows + "+n और" → सूचनाएँ. Nothing due → nothing shown (same data as before: dashboardRepo reminders).
 * Rules / colours: src/lib/designTokens.ts (ROLES, MODULE_COLORS, TYPE, MIN_TOUCH). Every row is a button with a spoken label.
 */
import { memo } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useColorScheme } from 'nativewind';
import { ChevronRight } from 'lucide-react-native';
import { THEME } from '@/lib/theme';
import { isoToDmy } from '@/lib/dateDisplay';
import { useHomeType } from '@/components/home/HomeScale';
import { ROLES, MIN_TOUCH, SHAPE, moduleColor, moduleTint, touchSlop, type Scheme } from '@/lib/designTokens';
import type { ReminderItem } from '@/lib/db/dashboardRepo';

const MAX_OVER = 3;
const MAX_NEXT = 3;
const NOTICES_ROUTE = '/(app)/notifications';
const go = (route: string) => router.push(route as never);

/** dashboard module → design module key */
const keyOf = (m: string) => (m === 'Nyayalay' ? 'court' : 'pp') as 'court' | 'pp';

/** The paper's main line: type · reference */
function mainLine(r: ReminderItem): string {
  const kind = r.kind ?? r.title;
  return r.ref ? `${kind} · ${r.ref}` : kind;
}

const OverRow = memo(function OverRow({ item, s, first }: { item: ReminderItem; s: Scheme; first: boolean }) {
  const { t } = useTranslation();
  const R = ROLES[s];
  const TYPE = useHomeType();
  const days = t('home.daysOver', { days: Math.abs(item.daysLeft) });
  return (
    <Pressable
      onPress={() => go(item.route)}
      accessibilityRole="button"
      accessibilityLabel={`${mainLine(item)}, ${days}`}
      style={{
        flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: MIN_TOUCH, paddingVertical: 8,
        borderTopWidth: first ? 0 : 1, borderTopColor: `${R.onErrorContainer}22`,
      }}
    >
      <Text numberOfLines={1} textBreakStrategy="simple" style={{ ...TYPE.body, flex: 1, color: R.onErrorContainer }}>
        <Text style={{ fontWeight: '700' }}>{item.kind ?? item.title}</Text>
        {item.ref ? ` · ${item.ref}` : ''}
      </Text>
      <View style={{ borderRadius: SHAPE.small, paddingHorizontal: 8, paddingVertical: 2, backgroundColor: THEME[s].card }}>
        <Text numberOfLines={1} textBreakStrategy="simple" style={{ ...TYPE.label, color: R.onErrorContainer }}>{days}</Text>
      </View>
    </Pressable>
  );
});

const NextRow = memo(function NextRow({ item, s, first }: { item: ReminderItem; s: Scheme; first: boolean }) {
  const { t } = useTranslation();
  const p = THEME[s];
  const R = ROLES[s];
  const TYPE = useHomeType();
  const k = keyOf(item.module);
  const today = item.daysLeft === 0;
  const chip = today ? t('home.today') : t('home.daysLeftShort', { days: item.daysLeft });
  const date = item.deadline ? isoToDmy(item.deadline) : '';
  const badge = item.module === 'Nyayalay' ? t('home.activity.courtBadge') : t('home.activity.ppBadge');
  return (
    <Pressable
      onPress={() => go(item.route)}
      accessibilityRole="button"
      accessibilityLabel={`${mainLine(item)}, ${chip}`}
      style={{
        flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: MIN_TOUCH + 8, paddingVertical: 10,
        borderTopWidth: first ? 0 : 1, borderTopColor: R.outlineVariant,
      }}
    >
      <View style={{ width: 40, height: 40, borderRadius: SHAPE.medium, alignItems: 'center', justifyContent: 'center', backgroundColor: moduleTint(k, s) }}>
        <Text numberOfLines={1} textBreakStrategy="simple" style={{ ...TYPE.label, color: moduleColor(k, s) }}>{badge}</Text>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} textBreakStrategy="simple" style={{ ...TYPE.itemTitle, color: p.foreground }}>{mainLine(item)}</Text>
        {date ? (
          <Text numberOfLines={1} textBreakStrategy="simple" style={{ ...TYPE.bodySmall, color: p.mutedForeground }}>{`${t('home.lastDate')} ${date}`}</Text>
        ) : null}
      </View>
      <View style={{
        borderRadius: SHAPE.small, paddingHorizontal: 8, paddingVertical: 2,
        backgroundColor: today ? R.warningContainer : moduleTint('court', s),
      }}>
        <Text numberOfLines={1} textBreakStrategy="simple" style={{ ...TYPE.label, color: today ? R.onWarningContainer : moduleColor('court', s) }}>{chip}</Text>
      </View>
      <ChevronRight size={16} color={p.mutedForeground} />
    </Pressable>
  );
});

export const ReminderCard = memo(function ReminderCard({ reminders }: { reminders: readonly ReminderItem[] }) {
  const { t } = useTranslation();
  const { colorScheme } = useColorScheme();
  const s: Scheme = colorScheme === 'dark' ? 'dark' : 'light';
  const p = THEME[s];
  const R = ROLES[s];
  const TYPE = useHomeType();
  // reminders come sorted by daysLeft (oldest overdue first)
  const over = reminders.filter((r) => r.daysLeft < 0);
  const next = reminders.filter((r) => r.daysLeft >= 0);
  if (!over.length && !next.length) return null;
  const moreNext = next.length - MAX_NEXT;
  return (
    <View style={{ gap: 10 }}>
      {over.length ? (
        <View style={{ backgroundColor: R.errorContainer, borderRadius: SHAPE.large, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text numberOfLines={1} textBreakStrategy="simple" style={{ ...TYPE.title, color: R.onErrorContainer, flexShrink: 1 }}>{`${t('home.reminderOverdue')} · ${over.length}`}</Text>
            <Pressable
              onPress={() => go(NOTICES_ROUTE)}
              accessibilityRole="button"
              accessibilityLabel={t('home.seeAllShort')}
              hitSlop={touchSlop(24)}
              style={{ paddingHorizontal: 6, paddingVertical: 2 }}
            >
              <Text numberOfLines={1} textBreakStrategy="simple" style={{ ...TYPE.itemTitle, color: R.onErrorContainer }}>{t('home.seeAll')}</Text>
            </Pressable>
          </View>
          {over.slice(0, MAX_OVER).map((r, i) => <OverRow key={r.id} item={r} s={s} first={i === 0} />)}
          {over.length > MAX_OVER ? (
            <Pressable onPress={() => go(NOTICES_ROUTE)} accessibilityRole="button" style={{ minHeight: MIN_TOUCH, justifyContent: 'center', borderTopWidth: 1, borderTopColor: `${R.onErrorContainer}22` }}>
              <Text style={{ ...TYPE.label, color: R.onErrorContainer }}>{t('home.moreRemindersSeeAll', { count: over.length - MAX_OVER })}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {next.length ? (
        <View style={{ backgroundColor: p.card, borderRadius: SHAPE.large, paddingHorizontal: 16 }}>
          {next.slice(0, MAX_NEXT).map((r, i) => <NextRow key={r.id} item={r} s={s} first={i === 0} />)}
          {moreNext > 0 ? (
            <Pressable onPress={() => go(NOTICES_ROUTE)} accessibilityRole="button" style={{ minHeight: MIN_TOUCH, justifyContent: 'center', borderTopWidth: 1, borderTopColor: R.outlineVariant }}>
              <Text style={{ ...TYPE.label, color: R.successText }}>{t('home.moreRemindersSeeAll', { count: moreNext })}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
});
