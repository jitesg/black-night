/**
 * Home "स्मरणपत्र" (owner, sample approved): two groups — "⚠ समय निकला" (every overdue paper, oldest first) and "📅 आने वाले"
 * (today … 14 days) — each row = module tile (न्या / प्रा), type (bold) · the paper's reference · "अंतिम तिथि dd/mm/yyyy", chip
 * red "n दिन ऊपर" / amber "आज" / blue "n दिन बाकी". "सब देखें ›" and "+n और" open सूचनाएँ. Shows at most 6 rows.
 */
import { memo } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useColorScheme } from 'nativewind';
import { Bell } from 'lucide-react-native';
import { THEME } from '@/lib/theme';
import { T } from '@/lib/typography';
import { isoToDmy } from '@/lib/dateDisplay';
import { SectionHeader } from '@/components/ui/ds';
import type { ReminderItem } from '@/lib/db/dashboardRepo';

const MAX_ROWS = 6;
const NOTICES_ROUTE = '/(app)/notifications';
/** module tile colours (प्रार्थना पत्र = the app's PP blue) */
const TILE = {
  light: { Nyayalay: '#1D4ED8', 'Prarthna Patra': '#2D52B8' },
  dark: { Nyayalay: '#93C5FD', 'Prarthna Patra': '#93A8F0' },
} as const;
const CHIP = {
  light: { over: ['#DC2626', '#FEE2E2'], today: ['#B45309', '#FEF3C7'], left: ['#1D4ED8', '#DBEAFE'] },
  dark: { over: ['#F87171', '#F8717126'], today: ['#FBBF24', '#FBBF2422'], left: ['#93C5FD', '#60A5FA22'] },
} as const;

const Row = memo(function Row({ item, last, dark }: { item: ReminderItem; last: boolean; dark: boolean }) {
  const { t } = useTranslation();
  const p = dark ? THEME.dark : THEME.light;
  const tileColor = (dark ? TILE.dark : TILE.light)[item.module as keyof typeof TILE.light] ?? item.color;
  const chips = dark ? CHIP.dark : CHIP.light;
  const [fg, bg] = item.daysLeft < 0 ? chips.over : item.daysLeft === 0 ? chips.today : chips.left;
  const chipText = item.daysLeft < 0
    ? t('home.daysOver', { days: Math.abs(item.daysLeft) })
    : item.daysLeft === 0 ? t('home.today') : t('home.daysLeftShort', { days: item.daysLeft });
  const badge = item.module === 'Nyayalay' ? t('home.activity.courtBadge') : t('home.activity.ppBadge');
  const kind = item.kind ?? item.title;
  const date = item.deadline ? isoToDmy(item.deadline) : '';
  return (
    <Pressable
      onPress={() => router.push(item.route as never)}
      accessibilityRole="button"
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: last ? 0 : 1, borderBottomColor: p.muted }}
    >
      <View style={{ width: 38, height: 38, borderRadius: 11, backgroundColor: `${tileColor}22`, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontSize: 12, fontWeight: '800', color: tileColor }}>{badge}</Text>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ ...T.footnote, fontWeight: '700', color: p.foreground }}>{kind}</Text>
        {item.ref ? (
          <Text numberOfLines={1} style={{ ...T.caption1, color: p.mutedForeground, marginTop: 1 }}>{item.ref}</Text>
        ) : null}
        {date ? (
          <Text numberOfLines={1} style={{ ...T.caption2, color: p.mutedForeground, marginTop: 2 }}>
            {`${t('home.lastDate')} `}<Text style={{ fontWeight: '700' }}>{date}</Text>
          </Text>
        ) : null}
      </View>
      <View style={{ borderRadius: 999, paddingHorizontal: 11, paddingVertical: 4, backgroundColor: bg }}>
        <Text numberOfLines={1} style={{ ...T.caption1, fontWeight: '700', color: fg }}>{chipText}</Text>
      </View>
    </Pressable>
  );
});

export const ReminderCard = memo(function ReminderCard({ reminders }: { reminders: readonly ReminderItem[] }) {
  const { t } = useTranslation();
  const { colorScheme } = useColorScheme();
  const dark = colorScheme === 'dark';
  const p = dark ? THEME.dark : THEME.light;
  if (!reminders.length) return null;
  // reminders come sorted by daysLeft (oldest overdue first); the 6 shown rows keep that order
  const shownRows = reminders.slice(0, MAX_ROWS);
  const over = shownRows.filter((r) => r.daysLeft < 0);
  const next = shownRows.filter((r) => r.daysLeft >= 0);
  const overAll = reminders.filter((r) => r.daysLeft < 0).length;
  const nextAll = reminders.length - overAll;
  const openAll = () => router.push(NOTICES_ROUTE as never);
  const head = (text: string, color: string, top: number) => (
    <Text style={{ ...T.caption1, fontWeight: '800', color, paddingTop: top, paddingBottom: 2 }}>{text}</Text>
  );
  return (
    <View style={{ gap: 10 }}>
      <SectionHeader
        title={t('home.reminders')}
        icon={<Bell size={13} color={p.mutedForeground} />}
        actionLabel={t('home.seeAllShort')}
        onAction={openAll}
      />
      <View
        className="shadow-sm shadow-black/5"
        style={{ backgroundColor: p.card, borderRadius: 20, paddingHorizontal: 16, paddingBottom: 4, borderCurve: 'continuous' } as object}
      >
        {over.length ? head(`⚠ ${t('home.reminderOverdue')} · ${overAll}`, dark ? CHIP.dark.over[0] : CHIP.light.over[0], 12) : null}
        {over.map((r, i) => <Row key={r.id} item={r} dark={dark} last={i === over.length - 1 && !next.length} />)}
        {next.length ? head(`📅 ${t('home.reminderUpcoming')} · ${nextAll}`, p.mutedForeground, over.length ? 14 : 12) : null}
        {next.map((r, i) => <Row key={r.id} item={r} dark={dark} last={i === next.length - 1} />)}
        {reminders.length > MAX_ROWS ? (
          <Pressable onPress={openAll} accessibilityRole="button" style={{ paddingVertical: 12, alignItems: 'center', borderTopWidth: 1, borderTopColor: p.muted }}>
            <Text style={{ ...T.caption1, fontWeight: '700', color: dark ? '#FBBF24' : '#B45309' }}>
              {t('home.moreRemindersSeeAll', { count: reminders.length - MAX_ROWS })}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
});
