import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator, BackHandler, Pressable, ScrollView,
  Text, View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { stripHtmlTags } from '@/lib/stringUtils';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFocusEffect } from '@react-navigation/native';
import {
  Bell, Calendar, CheckSquare, Pencil,
  FileText, Square,
} from 'lucide-react-native';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  getNyayalayDocWithDetails,
  getNyayalayReport,
  updateChecklistItems,
  computeReminderInfo,
  nylDaysUntilDeadline,
  todayStr,
  DOC_TYPE_LABELS,
  type NyayalayDocWithDetails,
  type NyayalayReport,
  type NyayalayChecklistItem,
} from '@/lib/db/nyayalayRepo';
import { AppHeader, HeaderIconBtn } from '@/components/ui/ds/AppHeader';
import { AttachmentsSection } from '@/components/common/AttachmentsSection';
import { OfficeOriginBanner, isFromOffice } from '@/office/OfficeOrigin';
import { AddFromFormatCard } from '@/components/ui/ds/AddFromFormatCard';
import { isoToDmy } from '@/lib/dateDisplay';
import { useColorScheme } from 'nativewind';
import { THEME } from '@/lib/theme';
import { MODULE_COLORS } from '@/lib/designTokens';
import { cardFromCourtRow } from '@/lib/personCard';
import { BarButton, DetailBar, DetailHero, DetailSection, InfoList, PersonList, type DetailPerson } from '@/components/common/DetailParts';

const MODULE_COLOR = '#1D4ED8';

// ── Shared UI helpers ────────────────────────────────────────────────────

function ReminderPanel({
  doc,
}: { doc: NyayalayDocWithDetails }) {
  const { t } = useTranslation();
  const info = computeReminderInfo(
    doc.doc_type, doc.sub_type, doc.deadline_date, doc.status
  );
  const bg = info.isActive
    ? (doc.deadline_date < todayStr() ? '#FEF2F2' : '#EFF6FF')
    : '#F0FDF4';
  const borderColor = info.isActive
    ? (doc.deadline_date < todayStr() ? '#FECACA' : '#BFDBFE')
    : '#BBF7D0';
  const textColor = info.isActive
    ? (doc.deadline_date < todayStr() ? '#991B1B' : '#1D4ED8')
    : '#065F46';

  const statusLabelText = info.statusLabel === 'Finished'
    ? t('nyayalay.status.nistarit')
    : info.statusLabel === 'Overdue'
    ? t('nyayalay.status.overdue')
    : t('nyayalay.reminder.active');

  return (
    <View className="rounded-2xl p-4 mb-4"
      style={{ backgroundColor: bg, borderWidth: 1, borderColor, borderCurve: 'continuous' }}>
      <View className="flex-row items-center gap-2 mb-2">
        <Bell size={14} color={textColor} />
        <Text className="text-sm font-semibold" style={{ color: textColor }}>
          {t('nyayalay.reminder.title')}
        </Text>
      </View>
      <Text className="text-sm font-semibold mb-1" style={{ color: textColor }}>
        {info.category}
      </Text>
      <View className="flex-row items-center gap-2">
        <View className="rounded-full px-2.5 py-1"
          style={{ backgroundColor: info.isActive ? (doc.deadline_date < todayStr() ? '#FEE2E2' : '#DBEAFE') : '#DCFCE7' }}>
          <Text textBreakStrategy="simple" className="text-xs font-semibold" style={{ color: textColor }}>
            {statusLabelText}
          </Text>
        </View>
        <Calendar size={12} color={textColor} />
        <Text className="text-xs flex-1" style={{ color: textColor }}>{info.daysInfo}</Text>
      </View>
    </View>
  );
}

function ReportCard({ report }: { report: NyayalayReport }) {
  const { t } = useTranslation();
  return (
    <View className="bg-card border border-border rounded-2xl p-4 mb-4"
      style={{ borderCurve: 'continuous' }}>
      <View className="flex-row items-center gap-2 mb-3">
        <FileText size={14} color={MODULE_COLOR} />
        <Text className="text-base font-semibold text-foreground">
          {t('nyayalay.report.attachedReport')}
        </Text>
        <View className="rounded-full ml-auto px-2.5 py-1" style={{ backgroundColor: '#D1FAE5' }}>
          <Text textBreakStrategy="simple" className="text-xs font-semibold" style={{ color: '#065F46' }}>{t('nyayalay.report.savedBadge')}</Text>
        </View>
      </View>
      {report.format_title ? (
        <Text className="text-xs text-muted-foreground mb-1">{t('nyayalay.report.templatePrefix')}: {report.format_title}</Text>
      ) : null}
      <Text className="text-xs text-muted-foreground mb-2">{t('nyayalay.report.datePrefix')}: {isoToDmy(report.report_date)}</Text>
      <Text className="text-sm text-foreground leading-6" numberOfLines={6}>
        {stripHtmlTags(report.report_content)}
      </Text>
    </View>
  );
}

// ── Checklist Section (High Court) ────────────────────────────────────────

const CHECKLIST_KEY_MAP: Record<string, string> = {
  'bail-report': 'nyayalay.checklist.bailReport',
  'vadi-suchna': 'nyayalay.checklist.vadiSuchna',
  'dcrb-report': 'nyayalay.checklist.dcrbReport',
  'status-report': 'nyayalay.checklist.statusReport',
};
const CHECKLIST_LABEL_FALLBACK_MAP: Record<string, string> = {
  'Bail Report': 'nyayalay.checklist.bailReport',
  'Vadi Suchna': 'nyayalay.checklist.vadiSuchna',
  'DCRB Report': 'nyayalay.checklist.dcrbReport',
  'Status Report': 'nyayalay.checklist.statusReport',
};

function ChecklistSection({
  items, onChange,
}: {
  items: NyayalayChecklistItem[];
  onChange: (id: string, val: boolean) => void;
}) {
  const { t } = useTranslation();
  const done = items.filter((i) => i.is_done).length;
  const total = items.length;
  const pct = total ? Math.round((done / total) * 100) : 0;

  return (
    <View className="mb-4">
      <View className="flex-row items-center justify-between mb-2">
        <Text className="text-base font-semibold text-foreground">
          {t('nyayalay.checklist.title')}
        </Text>
        <Text className="text-xs text-muted-foreground">{done}/{total} · {pct}%</Text>
      </View>
      {/* Progress bar */}
      <View className="h-1.5 bg-muted rounded-full mb-4 overflow-hidden">
        <View className="h-full rounded-full"
          style={{ width: `${pct}%`, backgroundColor: pct === 100 ? '#10B981' : MODULE_COLOR }} />
      </View>
      {items.map((item) => {
        const itemKey = (item as unknown as { _key?: string })._key;
        const i18nKey = (itemKey && CHECKLIST_KEY_MAP[itemKey])
          ? CHECKLIST_KEY_MAP[itemKey]
          : CHECKLIST_LABEL_FALLBACK_MAP[item.label];
        const displayLabel = i18nKey ? t(i18nKey) : item.label;

        return (
          <Pressable
            key={item.id}
            onPress={() => onChange(item.id, !item.is_done)}
            className="flex-row items-center gap-3 py-3 border-b border-border active:opacity-70"
          >
            {item.is_done
              ? <CheckSquare size={18} color={MODULE_COLOR} />
              : <Square size={18} color="#9CA3AF" />}
            <Text className="flex-1 text-sm text-foreground"
              style={{ ...(item.is_done ? { color: '#6B7280' } : {}),
                textDecorationLine: item.is_done ? 'line-through' : 'none' }}>
              {displayLabel}
            </Text>
            {item.is_optional && (
              <Text className="text-xs text-muted-foreground">{t('nyayalay.checklist.optional')}</Text>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

export default function NyayalayDocDetailScreen() {
  const { docId } = useLocalSearchParams<{ docId: string }>();
  const { t } = useTranslation();
  const { colorScheme } = useColorScheme();
  const scheme = colorScheme === 'dark' ? 'dark' : 'light';
  const P = THEME[scheme];

  const [doc, setDoc] = useState<NyayalayDocWithDetails | null>(null);
  const [report, setReport] = useState<NyayalayReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Checklist local state (HC type)
  const [checklistItems, setChecklistItems] = useState<NyayalayChecklistItem[]>([]);
  const [checklistDirty, setChecklistDirty] = useState(false);
  const [backDialog, setBackDialog] = useState(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState('');

  const load = useCallback(async () => {
    if (!docId) return;
    setLoading(true);
    try {
      const [d, r] = await Promise.all([
        getNyayalayDocWithDetails(docId),
        getNyayalayReport(docId),
      ]);
      setDoc(d);
      // office कागज़ opened → no longer "नया"; the कार्यालय sees "देखा" (चरण ग)
      if (d?.office_task_id && d.office_new) {
        void import('@/office/officerSync').then((m) => m.markOfficeSeen('court', d.id)).catch(() => {});
      }
      setReport(r);
      if (d) setChecklistItems(d.checklist);
    } finally {
      setLoading(false);
    }
  }, [docId]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  // Hardware back protection for checklist changes
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (checklistDirty) { setBackDialog(true); return true; }
      return false;
    });
    return () => sub.remove();
  }, [checklistDirty]);

  const handleBack = () => {
    if (checklistDirty) setBackDialog(true);
    else router.back();
  };

  const handleChecklistToggle = (id: string, val: boolean) => {
    setChecklistItems((prev) =>
      prev.map((item) => item.id === id ? { ...item, is_done: val } : item)
    );
    setChecklistDirty(true);
  };

  const handleSaveChecklist = async () => {
    if (!docId) return;
    setSaving(true);
    try {
      await updateChecklistItems(
        checklistItems.map((i) => ({ id: i.id, is_done: i.is_done }))
      );
      setChecklistDirty(false);
      setSaveSuccessMsg(t('nyayalay.detail.checklistSaved'));
      setTimeout(() => setSaveSuccessMsg(''), 2500);
      // Reload doc so analytics + progress bar reflect the saved state
      await load();
    } catch {
      setSaveSuccessMsg(t('nyayalay.detail.checklistSaveFailed'));
      setTimeout(() => setSaveSuccessMsg(''), 2500);
    } finally {
      setSaving(false);
    }
  };

  // ── Navigation helpers ────────────────────────────────────────────────

  const goToReport = () => {
    router.push(`/(app)/nyayalay/${docId}/report` as never);
  };

  const goToSelectFormat = (options: { tag?: string; mode?: string; formatType?: string } = {}) => {
    const { tag, mode, formatType } = options;
    if (formatType) {
      router.push(
        `/(app)/nyayalay/select-format?docId=${docId}&mode=formatType&formatType=${encodeURIComponent(formatType)}` as never
      );
    } else if (tag) {
      router.push(`/(app)/nyayalay/select-format?docId=${docId}&tag=${tag}` as never);
    } else {
      router.push(`/(app)/nyayalay/select-format?docId=${docId}&mode=${mode ?? 'anya'}` as never);
    }
  };

  if (loading) {
    return (
      <View className="flex-1 bg-background items-center justify-center">
        <StatusBar style="dark" />
        <ActivityIndicator size="large" color={MODULE_COLOR} />
      </View>
    );
  }

  if (!doc) {
    return (
      <View className="flex-1 bg-background items-center justify-center px-5">
        <StatusBar style="dark" />
        <Text className="text-base text-muted-foreground">{t('nyayalay.detail.docNotFound')}</Text>
        <Pressable onPress={() => router.back()} className="mt-4 active:opacity-70">
          <Text className="text-sm" style={{ color: MODULE_COLOR }}>{t('common.back')}</Text>
        </Pressable>
      </View>
    );
  }

  const days = nylDaysUntilDeadline(doc.deadline_date, doc.status);
  const isFinished = doc.status === 'Finished';
  const isOverdue = !isFinished && days < 0;

  const statusLabel = isFinished
    ? t('nyayalay.status.nistarit')
    : isOverdue
    ? t('nyayalay.status.overdue')
    : t('fir.list.filterPending');

  const dayLabel = isFinished
    ? t('nyayalay.status.nistarit')
    : days > 0
    ? t('nyayalay.daysLeft', { count: days, days })
    : days === 0
    ? t('nyayalay.dueToday')
    : t('nyayalay.daysOverdue', { count: Math.abs(days), days: Math.abs(days) });

  const accused = doc.persons.filter((p) => p.person_type === 'accused');
  const appellants = doc.persons.filter((p) => p.person_type === 'appellant');

  // ── Main card + details (owner, M3 चरण 4 — every type) ─────────────
  const typeWord = DOC_TYPE_LABELS[doc.doc_type] ? t(`nyayalay.docType.${doc.doc_type}`) : doc.doc_type;
  const heroTitle = doc.court_name || doc.document_title || typeWord;
  const firText = doc.fir_number ? `${doc.fir_number}/${doc.fir_year}${doc.fir_ps ? ` — ${doc.fir_ps}` : ''}` : '';
  const toPeople = (list: typeof accused, tag: string): DetailPerson[] => list.map((p) => {
    const c = cardFromCourtRow(p);
    const rel = (c.relationType ?? '').trim();
    const father = (c.fatherOrHusbandName ?? '').trim();
    return {
      key: p.id,
      tag,
      name: father ? (rel ? `${c.name} ${rel} ${father}` : `${c.name} (${t('nyayalay.detail.fatherPrefix')}: ${father})`) : c.name,
      phone: [c.mobile, c.altMobile].filter(Boolean).join(', '),
      address: c.fullAddress,
      extra: [c.age ? `उम्र ${c.age}` : '', c.remarks].filter(Boolean).join(' · '),
    };
  });
  const personTag = doc.doc_type === 'Death_Report' ? 'व्यक्ति' : t('nyayalay.form.accused');

  const renderDetails = () => (
    <>
      <DetailHero
        kicker={[typeWord, doc.sub_type].filter(Boolean).join(' · ')}
        accent={MODULE_COLORS.court[scheme]}
        chip={{ text: isFinished ? `✓ ${statusLabel}` : statusLabel, kind: isFinished ? 'done' : isOverdue ? 'error' : 'warn' }}
        title={heroTitle}
        day={isFinished ? null : { text: dayLabel, kind: days > 0 ? 'plain' : days === 0 ? 'warn' : 'error' }}
        facts={[
          { label: t('nyayalay.detail.vadSankhya'), value: doc.vad_sankhya },
          { label: doc.apradh_sankhya ? t('nyayalay.detail.apradhSankhya') : t('nyayalay.detail.fir'), value: doc.apradh_sankhya || firText },
        ]}
        line={{ icon: '📅', label: 'अंतिम तिथि', value: isoToDmy(doc.deadline_date) }}
      />
      {(() => {
        const rows = [
          { label: t('nyayalay.detail.courtName'), value: heroTitle === doc.court_name ? '' : doc.court_name },
          { label: t('nyayalay.detail.applicableSections'), value: doc.applicable_sections },
          { label: t('nyayalay.detail.fir'), value: doc.apradh_sankhya ? firText : '' },
          { label: t('nyayalay.detail.documentTitle'), value: heroTitle === doc.document_title ? '' : doc.document_title },
          { label: t('nyayalay.detail.writType'), value: doc.writ_type },
          { label: t('nyayalay.detail.matter'), value: doc.matter },
        ];
        return rows.some((r) => (r.value ?? '').trim())
          ? <DetailSection title="विवरण"><InfoList rows={rows} /></DetailSection>
          : null;
      })()}
      {accused.length ? (
        <DetailSection title={doc.doc_type === 'Death_Report' ? t('nyayalay.form.sectionDeathPerson') : t('nyayalay.form.accused')} count={accused.length}>
          <PersonList accent={MODULE_COLORS.court[scheme]} people={toPeople(accused, personTag)} />
        </DetailSection>
      ) : null}
      {appellants.length ? (
        <DetailSection title={t('nyayalay.form.appellants')} count={appellants.length}>
          <PersonList accent={MODULE_COLORS.court[scheme]} people={toPeople(appellants, 'अपीलकर्ता')} />
        </DetailSection>
      ) : null}
    </>
  );

  // ── Report workflow — shared by NBW and Summons ──────────────────────
  // Streamlined: Generate button FIRST, ReportCard BELOW.
  // No AutoFillKeyPanel or analytics row clutter (matches NBW's original
  // renderNBWWorkflow layout exactly).
  // Button label uses i18n keys so both types get the same translation coverage.

  // Report button lives in the bottom bar (owner, M3 चरण 4); the saved report card stays here.
  const renderReportWorkflow = () => (report ? <View className="mt-2"><ReportCard report={report} /></View> : null);
  const reportBtnLabel = (anya: boolean) => isFinished
    ? (anya ? t('nyayalay.report.viewEditReport') : t('nbw.viewEditReport'))
    : report
      ? (anya ? t('nyayalay.report.editReport') : t('nbw.editReport'))
      : (anya ? t('nyayalay.report.createReport') : t('nbw.generateReport'));

  // Keep the old name as a direct alias so the NBW call-site below is unchanged.
  const renderNBWWorkflow = renderReportWorkflow;

  // ── High Court checklist section ─────────────────────────────────────
  // Checklist is now fully active: toggles work, progress is tracked,
  // analytics update on save. Items always shown (even if empty — save button
  // will be absent so no accidental empty saves).

  const renderHCWorkflow = () => (
    <View className="mt-2">
      <ReminderPanel doc={doc} />

      {/* Checklist — only when the paper has one (HC जमानत); an empty "0/0" bar is not shown (owner) */}
      {checklistItems.length > 0 && (
        <ChecklistSection items={checklistItems} onChange={handleChecklistToggle} />
      )}

      {/* Vadi Suchna — Add from Format (only 'वादी सूचना' type) */}
      {!isFinished && (
        <AddFromFormatCard
          title={t('nyayalay.detail.addVadiSuchna')}
          onPress={() => goToSelectFormat({ formatType: 'वादी सूचना' })}
          color={MODULE_COLOR}
          className="mt-3"
        />
      )}

      {/* DCRB Report — Add from Format (only 'DCRB रिपोर्ट' type) */}
      {!isFinished && (
        <AddFromFormatCard
          title={t('nyayalay.detail.addDcrbReport')}
          onPress={() => goToSelectFormat({ formatType: 'DCRB रिपोर्ट' })}
          color={MODULE_COLOR}
          className="mt-2"
        />
      )}

      {checklistDirty && (
        <Pressable
          onPress={handleSaveChecklist}
          disabled={saving}
          className="rounded-xl py-3.5 px-5 items-center active:opacity-80 mt-3"
          style={{ backgroundColor: MODULE_COLOR, borderCurve: 'continuous' }}
        >
          <Text className="text-white font-semibold text-sm">
            {saving ? t('common.saving') : t('nyayalay.detail.saveChecklist')}
          </Text>
        </Pressable>
      )}
      {saveSuccessMsg ? (
        <Text className="text-sm text-center mt-2"
          style={{ color: saveSuccessMsg.includes('failed') ? '#DC2626' : '#065F46' }}>
          {saveSuccessMsg}
        </Text>
      ) : null}
    </View>
  );

  // ── Bail Lower Court info section ────────────────────────────────────

  const renderBailLowerCourtInfo = () => (
    <View className="mt-2">
      <ReminderPanel doc={doc} />
      <View className="bg-muted rounded-2xl p-4" style={{ borderCurve: 'continuous' }}>
        <Text className="text-xs text-muted-foreground text-center">
          {t('nyayalay.detail.bailLowerCourtNotice')}
        </Text>
      </View>
    </View>
  );

  // ── Anya workflow section ────────────────────────────────────────────

  // BUG-1 fix: same double-push fix as renderReportWorkflow above.
  const renderAnyaWorkflow = renderReportWorkflow;

  return (
    <View className="flex-1 bg-background">
      <AppHeader
        title={t('nyayalay.title')}
        subtitle={`${DOC_TYPE_LABELS[doc.doc_type] ? t(`nyayalay.docType.${doc.doc_type}`) : doc.doc_type}${doc.sub_type ? ` — ${doc.sub_type}` : ''}`}
        onBack={handleBack}
        rightActions={
          // same pencil as the प्रार्थना पत्र detail (owner): HeaderIconBtn, theme colour, like 🤖 / 🔔
          <HeaderIconBtn
            icon={Pencil}
            onPress={() => router.push(`/(app)/nyayalay/add?editId=${doc.id}` as never)}
            label="न्यायालय कागज़ संपादित करें"
          />
        }
      />

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32 }}
        showsVerticalScrollIndicator={false}
        contentInsetAdjustmentBehavior="automatic"
      >
        {/* कार्यालय से आया (चरण ग) */}
        {isFromOffice(doc) ? <View className="mt-4"><OfficeOriginBanner row={doc} /></View> : null}
        {renderDetails()}

        {/* संलग्न कागज़ (owner) */}
        <View className="mt-5">
          <AttachmentsSection module="court" parentId={doc.id} accent={MODULE_COLOR} />
        </View>

        {/* Type-dispatched workflow */}
        {doc.doc_type === 'NBW' && renderNBWWorkflow()}
        {(doc.doc_type === 'Summons' || doc.doc_type === 'Death_Report') && renderReportWorkflow()}
        {doc.doc_type === 'Bail_Lower_Court' && renderBailLowerCourtInfo()}
        {doc.doc_type === 'High_Court_Documents' && renderHCWorkflow()}
        {doc.doc_type === 'Anya' && renderAnyaWorkflow()}
      </ScrollView>

      {/* Report button fixed at the bottom (owner, M3 चरण 4) — types with a report */}
      {doc.doc_type === 'NBW' || doc.doc_type === 'Summons' || doc.doc_type === 'Death_Report' || doc.doc_type === 'Anya' ? (
        <DetailBar>
          <BarButton
            label={reportBtnLabel(doc.doc_type === 'Anya')}
            icon={<FileText size={16} color={isFinished ? P.foreground : '#fff'} />}
            color={MODULE_COLOR}
            outline={isFinished}
            onPress={goToReport}
          />
        </DetailBar>
      ) : null}

      {/* Back protection for checklist */}
      <AlertDialog open={backDialog} onOpenChange={setBackDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('nyayalay.dialog.unsavedChecklistTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('nyayalay.dialog.unsavedChecklistDesc')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onPress={() => setBackDialog(false)}>
              <Text>{t('common.cancel')}</Text>
            </AlertDialogCancel>
            <AlertDialogAction
              onPress={() => { setBackDialog(false); setChecklistDirty(false); router.back(); }}
            >
              <Text>{t('common.discard')}</Text>
            </AlertDialogAction>
            <AlertDialogAction
              onPress={async () => {
                setBackDialog(false);
                await handleSaveChecklist();
                router.back();
              }}
              className="bg-primary"
            >
              <Text className="text-primary-foreground font-semibold">{t('common.save')}</Text>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </View>
  );
}
