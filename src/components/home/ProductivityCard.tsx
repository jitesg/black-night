/**
 * Home "मेरा काम" — only मुकदमा / न्यायालय / प्रार्थना पत्र (owner, design P1), look = home v3 (Material Design 3, owner approved).
 * Title row: "मेरा काम" (TYPE.title) + an M3 segmented button हफ़्ता / ✓ महीना (40dp, touch 48dp; the chosen one also shows ✓).
 * One list surface (no shadow, dividers): per module "<got word> n · <done word> m · लंबित k (/ total)" + its ring %, then the green
 * "कुल उत्पादकता · done / got निपटाए · p%" strip. Rules in src/lib/productivity.ts; colours / type in src/lib/designTokens.ts.
 */
import { memo, useState, type ComponentType } from 'react';
import { Pressable, Text, View } from 'react-native';
import Svg, { Circle, Text as SvgText } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { useColorScheme } from 'nativewind';
import { Landmark, Mail, Scale } from 'lucide-react-native';
import { THEME } from '@/lib/theme';
import { rowPct, type ProdRow, type ProdStats } from '@/lib/productivity';
import { useHomeScale, useHomeType } from '@/components/home/HomeScale';
import { ROLES, MIN_TOUCH, SHAPE, moduleColor, moduleTint, touchSlop, type ModuleKey, type Scheme } from '@/lib/designTokens';

type Icon = ComponentType<{ size: number; color: string; strokeWidth?: number }>;

const Ring = memo(function Ring({ pct, color, text, k = 1 }: { pct: number; color: string; text: string; k?: number }) {
  const s = Math.round(46 * k); const r = s / 2 - 5; const c = 2 * Math.PI * r;
  return (
    <Svg width={s} height={s}>
      <Circle cx={s / 2} cy={s / 2} r={r} stroke={`${color}33`} strokeWidth={6} fill="none" />
      {pct > 0 ? (
        <Circle cx={s / 2} cy={s / 2} r={r} stroke={color} strokeWidth={6} fill="none" strokeLinecap="round"
          strokeDasharray={`${(c * pct) / 100} ${c}`} transform={`rotate(-90 ${s / 2} ${s / 2})`} />
      ) : null}
      <SvgText x={s / 2} y={s / 2 + 4} textAnchor="middle" fontSize={Math.round(11 * k)} fontWeight="700" fill={text}>{`${pct}%`}</SvgText>
    </Svg>
  );
});

/** Total still pending per module, whatever its date; fir also has its total. */
export interface PendingNow { fir: number; firTotal: number; court: number; pp: number }

export const ProductivityCard = memo(function ProductivityCard({ stats, pending, go }: {
  stats: ProdStats; pending: PendingNow; go: (route: string) => void;
}) {
  const { t } = useTranslation();
  const { colorScheme } = useColorScheme();
  const s: Scheme = colorScheme === 'dark' ? 'dark' : 'light';
  const C = THEME[s];
  const R = ROLES[s];
  const TYPE = useHomeType();
  const k = useHomeScale();
  const [when, setWhen] = useState<'week' | 'month'>('month');
  const p = stats[when];

  const rows: { key: ModuleKey & ('fir' | 'court' | 'pp'); icon: Icon; title: string; got: string; done: string; route: string; row: ProdRow; pend: string }[] = [
    { key: 'fir', icon: Scale, title: t('home.prod.fir'), got: t('home.prod.firGot'), done: t('home.prod.firDone'), route: '/(app)/mukadma', row: p.fir,
      pend: pending.firTotal > 0 ? t('home.prod.pendingOf', { n: pending.fir, total: pending.firTotal }) : t('home.prod.pending', { n: pending.fir }) },
    { key: 'court', icon: Landmark, title: t('home.prod.court'), got: t('home.prod.got'), done: t('home.prod.done'), route: '/(app)/nyayalay', row: p.court,
      pend: t('home.prod.pending', { n: pending.court }) },
    { key: 'pp', icon: Mail, title: t('home.prod.pp'), got: t('home.prod.got'), done: t('home.prod.done'), route: '/(app)/prarthna-patra', row: p.pp,
      pend: t('home.prod.pending', { n: pending.pp }) },
  ];

  // M3 segmented button: outlined pill, the chosen part = primaryContainer + "✓ "
  const seg = (k: 'week' | 'month', label: string, first: boolean) => {
    const on = when === k;
    return (
      <Pressable onPress={() => setWhen(k)} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={label}
        hitSlop={{ top: touchSlop(40), bottom: touchSlop(40) }}
        style={{
          minHeight: 40, justifyContent: 'center', paddingHorizontal: 14,
          borderLeftWidth: first ? 0 : 1, borderLeftColor: R.outlineVariant,
          backgroundColor: on ? R.primaryContainer : 'transparent',
        }}>
        {/* "simple": the chosen "✓ महीना" was cut to "✓ मही…" (Android's Hindi width bug, owner's tablet photo) */}
        <Text numberOfLines={1} textBreakStrategy="simple" style={{ ...TYPE.body, fontWeight: on ? '600' : '400', color: on ? R.onPrimaryContainer : C.mutedForeground }}>
          {on ? `✓ ${label}` : label}
        </Text>
      </Pressable>
    );
  };

  return (
    <View style={{ gap: 10 }}>
      {/* title + हफ़्ता / महीना */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <Text accessibilityRole="header" numberOfLines={1} textBreakStrategy="simple" style={{ ...TYPE.title, color: C.foreground, flexShrink: 1 }}>{t('home.prod.title')}</Text>
        <View style={{ flexDirection: 'row', borderWidth: 1, borderColor: R.outlineVariant, borderRadius: 999, overflow: 'hidden' }}>
          {seg('week', t('home.prod.weekShort'), true)}
          {seg('month', t('home.prod.monthShort'), false)}
        </View>
      </View>

      <View style={{ backgroundColor: C.card, borderRadius: SHAPE.large, paddingHorizontal: 16 }}>
        {rows.map((r, i) => {
          const color = moduleColor(r.key, s);
          const I = r.icon;
          return (
            <Pressable key={r.key} onPress={() => go(r.route)} accessibilityRole="button" accessibilityLabel={r.title}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: MIN_TOUCH + 12, paddingVertical: 10,
                borderTopWidth: i ? 1 : 0, borderTopColor: R.outlineVariant }}>
              <View style={{ width: Math.round(40 * k), height: Math.round(40 * k), borderRadius: SHAPE.medium, alignItems: 'center', justifyContent: 'center', backgroundColor: moduleTint(r.key, s) }}>
                <I size={Math.round(20 * k)} color={color} strokeWidth={2} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} textBreakStrategy="simple" style={{ ...TYPE.itemTitle, color: C.foreground }}>{r.title}</Text>
                <Text numberOfLines={2} style={{ ...TYPE.bodySmall, color: C.mutedForeground }}>
                  {`${r.got} `}<Text style={{ fontWeight: '700', color: C.foreground }}>{r.row.got}</Text>
                  {` · ${r.done} `}<Text style={{ fontWeight: '700', color: R.successText }}>{r.row.done}</Text>
                  {' · '}<Text style={{ fontWeight: '700', color: R.warningText }}>{r.pend}</Text>
                </Text>
              </View>
              <Ring pct={rowPct(r.row)} color={color} text={C.foreground} k={k} />
            </Pressable>
          );
        })}

        {/* कुल उत्पादकता */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12,
          paddingHorizontal: 12, paddingVertical: 10, borderRadius: SHAPE.medium, backgroundColor: R.primaryContainer }}>
          <Text numberOfLines={2} style={{ ...TYPE.bodySmall, flex: 1, color: R.onPrimaryContainer }}>
            {t('home.prod.total', { done: p.done, got: p.got })}
          </Text>
          <Text style={{ ...TYPE.stat, fontSize: Math.round(18 * k), color: R.onPrimaryContainer }}>{`${p.pct}%`}</Text>
        </View>
      </View>
    </View>
  );
});
