/**
 * Home "और काम" (owner): what "मेरा काम" (ProductivityCard) does not show — निरोधात्मक, रिपोर्ट इस हफ़्ते, आज की GD.
 * Look = home v3 (Material Design 3, owner approved): ONE plain surface split in 3 parts by thin lines (M3: numbers are one group, not
 * three cards; no gradients — the old gradient tiles drew white text at 3.2:1 contrast). Only the count carries the module colour
 * (big text, ≥ 3:1). Every part opens its module, like the old tiles. Words from i18n (home.summary.*).
 * (Older looks: design F bento with मुकदमा / न्यायालय / प्रार्थना पत्र tiles, then 3 gradient tiles — both replaced.)
 */
import { memo } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useColorScheme } from 'nativewind';
import { THEME } from '@/lib/theme';
import { useHomeType } from '@/components/home/HomeScale';
import { ROLES, MIN_TOUCH, SHAPE, moduleColor, type ModuleKey, type Scheme } from '@/lib/designTokens';

export const SummaryBento = memo(function SummaryBento({ nkTotal, reportsWeek, reportsToday, gdToday, go }: {
  nkTotal: number; reportsWeek: number; reportsToday: number; gdToday: number;
  /** open a module route */
  go: (route: string) => void;
}) {
  const { t } = useTranslation();
  const { colorScheme } = useColorScheme();
  const s: Scheme = colorScheme === 'dark' ? 'dark' : 'light';
  const C = THEME[s];
  const R = ROLES[s];
  const TYPE = useHomeType();
  const parts: { key: ModuleKey; n: number; label: string; route: string }[] = [
    { key: 'nk', n: nkTotal, label: t('home.summary.nkShort'), route: '/(app)/nirodhatmak' },
    { key: 'report', n: reportsWeek, label: `${t('home.summary.reports')} · ${t('home.summary.reportsToday', { n: reportsToday })}`, route: '/(app)/recent-tasks' },
    { key: 'gd', n: gdToday, label: t('home.summary.gd'), route: '/(app)/gd' },
  ];
  return (
    <View style={{ flexDirection: 'row', backgroundColor: C.card, borderRadius: SHAPE.large, overflow: 'hidden' }}>
      {parts.map((x, i) => (
        <Pressable
          key={x.key}
          onPress={() => go(x.route)}
          accessibilityRole="button"
          accessibilityLabel={`${x.label}: ${x.n}`}
          style={{ flex: 1, minHeight: MIN_TOUCH + 24, paddingHorizontal: 12, paddingVertical: 12, justifyContent: 'center',
            borderLeftWidth: i ? 1 : 0, borderLeftColor: R.outlineVariant }}
        >
          <Text style={{ ...TYPE.stat, color: moduleColor(x.key, s) }}>{x.n}</Text>
          <Text numberOfLines={2} style={{ ...TYPE.label, fontWeight: '400', color: C.mutedForeground }}>{x.label}</Text>
        </Pressable>
      ))}
    </View>
  );
});
