/**
 * add-karyvahi-checklist.tsx
 *
 * Screen allowing officers to pick from the 34 standard investigation checklist
 * items and add them in batch as Karyvahi for the current FIR.
 *
 * Route: /(app)/mukadma/[firId]/add-karyvahi-checklist
 */
import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View, Text, ScrollView, Pressable, ActivityIndicator, TextInput,
} from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useColorScheme } from 'nativewind';
import { Check, Search, X } from 'lucide-react-native';
import { AppHeader } from '@/components/ui/ds/AppHeader';
import { THEME } from '@/lib/theme';
import { MODULE_COLORS, ROLES } from '@/lib/designTokens';
import { FormSaveBar } from '@/components/common/FormParts';
import { getFIRById } from '@/lib/db/firRepo';
import { logger } from '@/lib/logger';
import {
  getKaryvahiByFIR,
  createKaryvahi,
  getNextKaryvahiSortOrder,
  COMMON_INVESTIGATION_CHECKLIST,
} from '@/lib/db/firKaryvahiRepo';
import { matchesQuery } from '@/lib/searchUtils';

export default function AddKaryvahiChecklistScreen() {
  const { firId } = useLocalSearchParams<{ firId: string }>();
  const { t } = useTranslation();
  const { colorScheme } = useColorScheme();
  const c = THEME[colorScheme ?? 'light'];
  const dark = colorScheme === 'dark';
  // M3 (design A): fir colour for ticks / selection, primaryContainer chip for already-added rows.
  const acc = dark ? MODULE_COLORS.fir.dark : MODULE_COLORS.fir.light;
  const R = dark ? ROLES.dark : ROLES.light;
  const [firNo, setFirNo] = useState('');

  const [loading, setLoading]         = useState(true);
  const [saving, setSaving]           = useState(false);
  const [error, setError]             = useState('');
  const [existingNames, setExistingNames] = useState<Set<string>>(new Set());
  const [selectedNames, setSelectedNames] = useState<Set<string>>(new Set());
  const [query, setQuery]             = useState('');

  // ── Fetch existing Karyvahi names for this FIR ──────────────────────────────
  const loadExisting = useCallback(async () => {
    if (!firId) return;
    setLoading(true);
    setError('');
    try {
      const existingList = await getKaryvahiByFIR(firId, 'AddKaryvahiChecklist');
      const names = new Set(
        existingList
          .filter((k) => !k.deleted_at)
          .map((k) => k.name.toLowerCase().trim())
      );
      setExistingNames(names);
    } catch (e) {
      logger.error('[AddKaryvahiChecklist] Failed to load existing karyvahi:', e);
      setError(t('fir.loadError', 'डेटा लोड करने में त्रुटि हुई।'));
    } finally {
      setLoading(false);
    }
  }, [firId, t]);

  useEffect(() => {
    loadExisting();
  }, [loadExisting]);

  // Header subtitle "मु0अ0सं0 …"
  useEffect(() => {
    if (!firId) return;
    getFIRById(firId).then((f) => setFirNo(f?.fir_number ?? '')).catch(() => {});
  }, [firId]);

  // ── Toggle an available item ────────────────────────────────────────────────
  const toggleItem = (name: string) => {
    setSelectedNames((prev) => {
      const next = new Set(prev);
      if (next.has(name)) {
        next.delete(name);
      } else {
        next.add(name);
      }
      return next;
    });
  };

  // ── Available items (not already in FIR) ────────────────────────────────────
  const availableItems = useMemo(() => {
    return COMMON_INVESTIGATION_CHECKLIST.filter(
      (item) => !existingNames.has(item.name.toLowerCase().trim())
    );
  }, [existingNames]);

  // ── Filtered items based on search query ───────────────────────────────────
  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return COMMON_INVESTIGATION_CHECKLIST;
    return COMMON_INVESTIGATION_CHECKLIST.filter((item) => matchesQuery(q, item.name, item.precautions));
  }, [query]);

  // ── Batch select / deselect available items ─────────────────────────────────
  const handleSelectAll = () => {
    const next = new Set<string>();
    for (const item of availableItems) {
      next.add(item.name);
    }
    setSelectedNames(next);
  };

  const handleDeselectAll = () => {
    setSelectedNames(new Set());
  };

  // ── Save action ─────────────────────────────────────────────────────────────
  const handleSave = async () => {
    if (!firId || selectedNames.size === 0 || saving) return;
    setSaving(true);
    setError('');
    try {
      let sortOrder = await getNextKaryvahiSortOrder(firId);
      const itemsToAdd = COMMON_INVESTIGATION_CHECKLIST.filter(
        (item) =>
          selectedNames.has(item.name) &&
          !existingNames.has(item.name.toLowerCase().trim())
      );

      for (const item of itemsToAdd) {
        await createKaryvahi({
          fir_id: firId,
          name: item.name.trim(),
          precautions: item.precautions.trim() || undefined,
          is_completed: 0,
          execution_count: 0,
          sort_order: sortOrder++,
          source: 'user',
        });
      }

      logger.warn(
        `[AddKaryvahiChecklist] Successfully added ${itemsToAdd.length} karyvahi items for FIR: ${firId}`
      );
      router.back();
    } catch (e) {
      logger.error('[AddKaryvahiChecklist] Failed to save karyvahi items:', e);
      setError(t('fir.saveError', 'सुरक्षित करने में त्रुटि हुई।'));
    } finally {
      setSaving(false);
    }
  };

  const selectedCount = selectedNames.size;
  const alreadyAddedCount = existingNames.size;

  return (
    <View className="flex-1 bg-background">
      <AppHeader
        title={t('fir.karyvahi.commonChecklistTitle', 'सामान्य विवेचना चेकलिस्ट')}
        subtitle={firNo ? t('fir.addKaryvahiSubtitle', { no: firNo }) : t('fir.karyvahi.commonChecklistSubtitle', 'मानक विवेचना चेकलिस्ट')}
        showBack
      />

      {/* ── Search and Quick Actions Bar ──────────────────────────────────── */}
      <View className="px-4 pt-3 pb-2 bg-background gap-2.5">
        <View className="flex-row items-center bg-card border border-border rounded-xl px-3 gap-2" style={{ height: 44 }}>
          <Search size={16} color={c.mutedForeground} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={t('fir.karyvahi.searchPlaceholder', 'कार्य नाम खोजें…')}
            placeholderTextColor={c.mutedForeground}
            className="flex-1 text-foreground py-0" style={{ fontSize: 14 }}
            returnKeyType="search"
          />
          {query.length > 0 && (
            <Pressable onPress={() => setQuery('')} hitSlop={12}>
              <X size={15} color={c.mutedForeground} />
            </Pressable>
          )}
        </View>

        <View className="flex-row items-center justify-between">
          <Text className="text-muted-foreground flex-1" style={{ fontSize: 13 }}>
            {t('fir.karyvahi.checklistMeta', { total: COMMON_INVESTIGATION_CHECKLIST.length, added: alreadyAddedCount })}
            <Text style={{ color: acc, fontWeight: '700' }}>{t('fir.karyvahi.checklistChosen', { n: selectedCount })}</Text>
          </Text>
          <View className="flex-row items-center gap-3">
            {availableItems.length > 0 && (
              selectedCount < availableItems.length ? (
                <Pressable onPress={handleSelectAll} hitSlop={12}>
                  <Text style={{ color: acc, fontSize: 13, fontWeight: '700' }}>
                    {t('fir.karyvahi.selectAll', 'सभी चुनें')}
                  </Text>
                </Pressable>
              ) : (
                <Pressable onPress={handleDeselectAll} hitSlop={12}>
                  <Text className="text-muted-foreground" style={{ fontSize: 13, fontWeight: '700' }}>
                    {t('fir.karyvahi.deselectAll', 'चयन हटाएं')}
                  </Text>
                </Pressable>
              )
            )}
          </View>
        </View>
      </View>

      {/* ── Error Banner ──────────────────────────────────────────────────── */}
      {error ? (
        <View className="mx-4 mt-3 bg-destructive/10 border border-destructive/20 rounded-xl px-4 py-2.5">
          <Text className="text-xs text-destructive font-medium">{error}</Text>
        </View>
      ) : null}

      {/* ── Main Checklist Content ────────────────────────────────────────── */}
      {loading ? (
        <View className="flex-1 items-center justify-center py-20">
          <ActivityIndicator size="large" color={acc} />
        </View>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 24 }}
          keyboardShouldPersistTaps="handled"
        >
          <View
            className="bg-card border border-border rounded-2xl overflow-hidden"
            style={{ borderCurve: 'continuous' }}
          >
            {filteredItems.map((item, index) => {
              const isAlreadyAdded = existingNames.has(item.name.toLowerCase().trim());
              const isSelected = selectedNames.has(item.name);
              const isLast = index === filteredItems.length - 1;

              const rowLine = isLast ? undefined : { borderBottomWidth: 1, borderBottomColor: c.border };
              const texts = (
                <View style={{ flex: 1, gap: 2 }}>
                  <Text className="text-foreground" style={{ fontSize: 15, fontWeight: '600' }}>{item.name}</Text>
                  {item.precautions ? (
                    <Text className="text-muted-foreground" style={{ fontSize: 13 }}>{item.precautions}</Text>
                  ) : null}
                </View>
              );

              if (isAlreadyAdded) {
                // Already in this FIR: faded row, green tick, "✓ जुड़ी" chip (not tappable)
                return (
                  <View
                    key={item.name}
                    style={[{ flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingHorizontal: 14, paddingVertical: 12, minHeight: 60 }, rowLine]}
                  >
                    <View style={{ flex: 1, flexDirection: 'row', alignItems: 'flex-start', gap: 12, opacity: 0.62 }}>
                      <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: c.primary, alignItems: 'center', justifyContent: 'center', marginTop: 1 }}>
                        <Check size={13} color={c.primary} strokeWidth={3} />
                      </View>
                      {texts}
                    </View>
                    <View style={{ backgroundColor: R.primaryContainer, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 }}>
                      <Text numberOfLines={1} textBreakStrategy="simple" style={{ color: R.onPrimaryContainer, fontSize: 12, fontWeight: '600' }}>
                        ✓ {t('fir.karyvahi.addedChip', 'जुड़ी')}
                      </Text>
                    </View>
                  </View>
                );
              }

              // Selectable row
              return (
                <Pressable
                  key={item.name}
                  onPress={() => toggleItem(item.name)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: isSelected }}
                  accessibilityLabel={item.name}
                  style={[{
                    flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingHorizontal: 14, paddingVertical: 12, minHeight: 60,
                    backgroundColor: isSelected ? `${acc}14` : 'transparent',
                  }, rowLine]}
                >
                  <View style={{
                    width: 22, height: 22, borderRadius: 6, borderWidth: 2, marginTop: 1, alignItems: 'center', justifyContent: 'center',
                    borderColor: isSelected ? acc : c.border, backgroundColor: isSelected ? acc : 'transparent',
                  }}>
                    {isSelected && <Check size={13} color={dark ? '#1C1530' : '#FFFFFF'} strokeWidth={3} />}
                  </View>
                  {texts}
                </Pressable>
              );
            })}

            {filteredItems.length === 0 && (
              <View className="items-center justify-center py-12 gap-2">
                <Text className="text-sm text-muted-foreground">
                  {t('fir.karyvahi.noTasksFilter', 'कोई कार्य फ़िल्टर से मेल नहीं खाता')}
                </Text>
              </View>
            )}
          </View>
        </ScrollView>
      )}

      {/* ── Save bar (was the small purple button in the header) ─────────── */}
      <FormSaveBar
        label={saving
          ? t('common.saving')
          : selectedCount > 0 ? t('fir.karyvahi.addN', { n: selectedCount }) : `✓ ${t('common.save')}`}
        onPress={handleSave}
        disabled={selectedCount === 0 || saving}
      />
    </View>
  );
}
