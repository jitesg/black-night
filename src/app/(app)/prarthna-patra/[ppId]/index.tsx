import { useState, useCallback } from 'react';
import { ReportExportButtons } from '@/components/common/ReportExportButtons';
import { markedToEditorHtml } from '@/lib/reportLayout';
import { useTranslation } from 'react-i18next';
import { View, Text, ScrollView, Pressable, ActivityIndicator } from 'react-native';
import { htmlToPlainText, stripHtmlTags } from '@/lib/stringUtils';
import { router, useLocalSearchParams } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import {
  Pencil, Calendar, Zap,
} from 'lucide-react-native';
import { AppHeader, HeaderIconBtn } from '@/components/ui/ds/AppHeader';
import { AttachmentsSection } from '@/components/common/AttachmentsSection';
import { OfficeOriginBanner, isFromOffice } from '@/office/OfficeOrigin';
import {
  getPPWithDetails,
  daysUntilDeadline,
  PETITION_TYPE_LABELS,
  isActionWorkflow,
  type PPWithDetails,
} from '@/lib/db/prarthnaPatraRepo';
import { isoToDmy as dmyDate } from '@/lib/dateDisplay';
import { useColorScheme } from 'nativewind';
import { THEME } from '@/lib/theme';
import {
  BarButton, DetailBar, DetailCard, DetailHero, DetailSection, PersonList, type ChipKind,
} from '@/components/common/DetailParts';

const PP_ACCENT = '#2D52B8';

// ── Helpers ───────────────────────────────────────────────────────────────

/** Section heading (owner, M3 चरण 4): 16 / 600 (was tiny uppercase). */
function SectionHeader({ title }: { title: string }) {
  return (
    <Text accessibilityRole="header" className="text-foreground" style={{ fontSize: 16, fontWeight: '600', marginTop: 20, marginBottom: 8 }}>
      {title}
    </Text>
  );
}

/** "रामपाल पुत्र श्यामलाल"; an old row without सम्बन्ध → "रामपाल (पिता/पति: श्यामलाल)". */
function personName(name: string, relation: string | undefined, father: string): string {
  if (!father?.trim()) return name;
  const rel = (relation ?? '').trim();
  return rel ? `${name} ${rel} ${father}` : `${name} (पिता/पति: ${father})`;
}
/** मकान, ग्राम …, थाना …, जनपद … (empty parts left out; parts the typed address already names are not repeated). */
function placeLine(addr: string, village: string, ps: string, dist: string): string {
  const a = (addr ?? '').trim();
  const parts = [a];
  if (village && !a.includes(village)) parts.push(`ग्राम ${village}`);
  if (ps && !a.includes(ps)) parts.push(`थाना ${ps}`);
  if (dist && !a.includes(dist)) parts.push(`जनपद ${dist}`);
  return parts.filter(Boolean).join(', ');
}

// ── Screen ────────────────────────────────────────────────────────────────


export default function PPDetailScreen() {
  const { t } = useTranslation();
  const { colorScheme } = useColorScheme();
  const C = THEME[colorScheme === 'dark' ? 'dark' : 'light'];
  const { ppId } = useLocalSearchParams<{ ppId: string }>();
  const [pp, setPP] = useState<PPWithDetails | null>(null);
  const [loading, setLoading] = useState(true);

  useFocusEffect(useCallback(() => {
    (async () => {
      setLoading(true);
      try {
        const data = ppId ? await getPPWithDetails(ppId) : null;
        setPP(data);
        // office कागज़ opened → no longer "नया"; the कार्यालय sees "देखा" (चरण ग)
        if (data?.office_task_id && data.office_new) {
          void import('@/office/officerSync').then((m) => m.markOfficeSeen('pp', data.id)).catch(() => {});
        }
      } finally {
        setLoading(false);
      }
    })();
  }, [ppId]));

  if (loading) {
    return (
      <View className="flex-1 bg-background items-center justify-center">
        <ActivityIndicator />
      </View>
    );
  }

  if (!pp) {
    return (
      <View className="flex-1 bg-background items-center justify-center px-8">
        <Text className="text-base font-semibold text-muted-foreground">{t('prarthnaPatra.detail.notFound')}</Text>
        <Pressable onPress={() => router.back()} className="mt-4 active:opacity-70">
          <Text className="text-sm text-primary">{t('prarthnaPatra.detail.goBack')}</Text>
        </Pressable>
      </View>
    );
  }

  const days = daysUntilDeadline(pp.deadline_date, pp.status);
  const done = pp.status === 'Nistarit' || pp.status === 'Finished';
  const dayLabel = done
    ? null
    : days > 0 ? t('prarthnaPatra.dayLabel.remaining', { count: days })
    : days === 0 ? t('prarthnaPatra.dayLabel.dueToday')
    : t('prarthnaPatra.dayLabel.overdue', { count: Math.abs(days) });
  const dayKind: ChipKind = days > 0 ? 'plain' : days === 0 ? 'warn' : 'error';
  const chip = done
    ? { text: `✓ ${t('prarthnaPatra.status.nistarit')}`, kind: 'done' as const }
    : days < 0 ? { text: t('fir.list.filterPending'), kind: 'error' as const }
    : { text: t('fir.list.filterPending'), kind: 'warn' as const };
  const first = pp.complainants[0];
  const heroName = first?.name
    ? (pp.complainants.length > 1 ? `${first.name} व ${pp.complainants.length - 1} अन्य` : first.name)
    : PETITION_TYPE_LABELS[pp.petition_type];

  const useActionFlow = isActionWorkflow(pp.petition_type);

  return (
    <View className="flex-1 bg-background">
      <AppHeader
        title={t('prarthnaPatra.title')}
        subtitle={pp.date_of_receipt ? `प्राप्ति ${dmyDate(pp.date_of_receipt)}` : undefined}
        onBack={() => router.back()}
        variant="navy"
        rightActions={
          // was a white pencil on a white header — invisible on the phone (owner); theme colour now
          <HeaderIconBtn
            icon={Pencil}
            onPress={() => router.push(`/(app)/prarthna-patra/add?editId=${pp.id}` as never)}
            label="प्रार्थना पत्र संपादित करें"
          />
        }
      />

      <ScrollView
        contentContainerClassName="px-4 pb-8"
        showsVerticalScrollIndicator={false}
        contentInsetAdjustmentBehavior="automatic"
      >
        {/* ── कार्यालय से आया (चरण ग) ── */}
        {isFromOffice(pp) ? <View className="mt-4"><OfficeOriginBanner row={pp} /></View> : null}

        {/* ── Main card (owner, M3 चरण 4): type + status, first आवेदक, days, प्राप्ति / अंतिम तिथि, जांचकर्ता ── */}
        <DetailHero
          kicker={PETITION_TYPE_LABELS[pp.petition_type]}
          accent={PP_ACCENT}
          chip={chip}
          title={heroName}
          day={dayLabel ? { text: dayLabel, kind: dayKind } : null}
          facts={[
            { label: 'प्राप्ति', value: dmyDate(pp.date_of_receipt) },
            { label: t('prarthnaPatra.detail.deadlineDate'), value: dmyDate(pp.deadline_date) },
          ]}
          line={{ icon: '👮', label: t('prarthnaPatra.detail.investigator'), value: pp.investigator_name }}
        >
          {pp.disposal_date ? (
            <Text style={{ fontSize: 14, color: C.mutedForeground, marginTop: 4 }}>
              ✓ {t('prarthnaPatra.detail.disposalDate')}: <Text style={{ fontWeight: '600', color: C.cardForeground }}>{dmyDate(pp.disposal_date)}</Text>
            </Text>
          ) : null}
        </DetailHero>

        {/* ── आवेदक ── */}
        <DetailSection title="आवेदक" count={pp.complainants.length}>
          <PersonList accent={PP_ACCENT} people={pp.complainants.map((c) => ({
            key: c.id,
            tag: /पुत्री|पत्नी/.test(c.relation ?? '') ? 'आवेदिका' : 'आवेदक',
            name: personName(c.name, c.relation, c.father_husband_name),
            phone: [c.mobile, c.alternate_mobile].filter(Boolean).join(', '),
            address: placeLine(c.full_address, c.village, c.police_station, c.district),
            extra: [c.age ? `उम्र ${c.age}` : '', c.jati].filter(Boolean).join(' · '),
          }))} />
        </DetailSection>

        {/* ── Matter ── */}
        {pp.matter ? (
          <DetailSection title={t('prarthnaPatra.detail.sectionMatter')}>
            <DetailCard padded>
              <Text style={{ fontSize: 14, lineHeight: 24, color: C.cardForeground }}>{stripHtmlTags(pp.matter)}</Text>
            </DetailCard>
          </DetailSection>
        ) : null}

        {/* ── विपक्षी ── */}
        {pp.accused.length > 0 && (
          <DetailSection title="विपक्षी" count={pp.accused.length}>
            <PersonList accent={PP_ACCENT} people={pp.accused.map((a) => ({
              key: a.id,
              tag: 'विपक्षी',
              name: personName(a.name, a.relation, a.father_name),
              phone: [a.mobile, a.alternate_mobile].filter(Boolean).join(', '),
              address: placeLine(a.full_address, a.village, a.police_station, a.district),
              extra: [a.age ? `उम्र ${a.age}` : '', a.jati, a.remarks].filter(Boolean).join(' · '),
            }))} />
          </DetailSection>
        )}

        {/* ── संलग्न कागज़ (owner) ── */}
        <View className="mt-5">
          <AttachmentsSection module="pp" parentId={pp.id} accent="#2D52B8" />
        </View>

        {/* ── Report section ── */}
        {pp.report && (
          <>
            <SectionHeader title={t('prarthnaPatra.detail.sectionReport')} />
            <View
              className="bg-card border border-border rounded-2xl p-4"
              style={{ borderCurve: 'continuous' }}
            >
              <View className="flex-row items-center gap-2 mb-3">
                <Calendar size={14} color="#6B7280" />
                <Text className="text-xs text-muted-foreground">
                  {t('prarthnaPatra.detail.reportDate', { date: dmyDate(pp.report.report_preparation_date) })}
                </Text>
              </View>
              <Text className="text-sm text-foreground leading-6">{/* editor HTML → keep its line breaks */}{htmlToPlainText(pp.report.report_content).trim()}</Text>
              {/* A4 प्रीव्यू + .doc without opening the आख्या (owner); the format's layout when it was saved unchanged —
                  under a thin divider, both buttons equal width (owner, design क) */}
              <View className="bg-border" style={{ height: 1, marginTop: 14, marginBottom: 12 }} />
              <ReportExportButtons
                size="small"
                source={pp.report.report_marked ? markedToEditorHtml(pp.report.report_marked) : pp.report.report_content}
                title={`${PETITION_TYPE_LABELS[pp.petition_type]} आख्या`}
              />
            </View>
          </>
        )}

        {/* ── Actions section (Beat / NCR) ── */}
        {useActionFlow && pp.actions.length > 0 && (
          <>
            <SectionHeader title={t('prarthnaPatra.detail.sectionActions', { count: pp.actions.length })} />
            {pp.actions.map((action) => (
              <View
                key={action.id}
                className="bg-card border border-border rounded-2xl p-4 mb-3"
                style={{ borderCurve: 'continuous' }}
              >
                <View className="flex-row items-center gap-2 mb-2">
                  <Zap size={14} color="#2D52B8" />
                  <Text className="text-xs text-muted-foreground">
                    {t('prarthnaPatra.detail.actionDate', { date: dmyDate(action.action_date) })}
                  </Text>
                  {action.action_type ? (
                    <View className="rounded-full bg-secondary ml-auto px-2.5 py-1">
                      <Text textBreakStrategy="simple" className="text-xs text-muted-foreground">{action.action_type === 'BNSS Karyavahi' ? 'BNSS कार्यवाही' : action.action_type}</Text>
                    </View>
                  ) : null}
                </View>
                {action.format_title ? (
                  <Text className="text-xs text-muted-foreground mb-1">
                    {t('prarthnaPatra.detail.actionFormat', { title: action.format_title })}
                  </Text>
                ) : null}
                {/* editor HTML → keep its paragraphs (was stripHtmlTags: lines ran together) */}
                <Text className="text-sm text-foreground leading-6">{htmlToPlainText(action.action_content).trim()}</Text>
                <View className="mt-2 self-start rounded-full px-2.5 py-1"
                  style={{ backgroundColor: action.is_complete ? '#D1FAE5' : '#FEF3C7' }}>
                  <Text textBreakStrategy="simple" className="text-xs font-semibold"
                    style={{ color: action.is_complete ? '#065F46' : '#92400E' }}>
                    {action.is_complete ? t('prarthnaPatra.status.nistarit') : t('fir.list.filterPending')}
                  </Text>
                </View>
                {/* A4 प्रीव्यू + .doc like the आख्या card (owner) — under a thin divider, equal width */}
                <View className="bg-border" style={{ height: 1, marginTop: 14, marginBottom: 12 }} />
                <ReportExportButtons
                  size="small"
                  source={action.action_content}
                  title={`${PETITION_TYPE_LABELS[pp.petition_type]} कार्यवाही`}
                />
              </View>
            ))}
          </>
        )}

      </ScrollView>

      {/* Main action fixed at the bottom (owner, M3 चरण 4) */}
      <DetailBar>
        {useActionFlow ? (
          <BarButton
            label={t('prarthnaPatra.detail.takeActionBtn')}
            icon={<Zap size={16} color="#fff" />}
            color={PP_ACCENT}
            onPress={() => router.push(`/(app)/prarthna-patra/${pp.id}/take-action` as never)}
          />
        ) : (
          <BarButton
            label={pp.status === 'Pending' ? t('prarthnaPatra.detail.addReportBtn') : t('prarthnaPatra.detail.viewEditReportBtn')}
            color={pp.status === 'Pending' ? PP_ACCENT : '#15803D'}
            onPress={() => router.push(`/(app)/prarthna-patra/${pp.id}/report` as never)}
          />
        )}
      </DetailBar>
    </View>
  );
}
