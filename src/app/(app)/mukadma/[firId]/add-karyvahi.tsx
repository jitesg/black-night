/**
 * add-karyvahi.tsx — Create-only form for adding a custom Karyvahi to a FIR.
 *
 * v250: Edit mode has been removed. Karyvahi cards are now read-only in karyvahi.tsx
 * and editable only via their detail page (karyvahi-detail.tsx). This screen is
 * purely for adding NEW user-defined karyvahi items.
 *
 * Route: /(app)/mukadma/[firId]/add-karyvahi
 *
 * M3 (owner, design B): header subtitle मु0अ0सं0, one info line, ONE card (नाम + संक्षिप्त विवरण,
 * FormLabel labels), header save → FormSaveBar at the bottom. Save logic unchanged.
 */
import { useEffect, useState } from 'react';
import { logger } from '@/lib/logger';
import { View, Text, ScrollView, KeyboardAvoidingView } from 'react-native';
import { DocumentEditor } from '@/components/common/DocumentEditor';
import { FardCheckButton } from '@/components/fard/FardCheckButton';
import { useLocalSearchParams, router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { createKaryvahi, getNextKaryvahiSortOrder } from '@/lib/db/firKaryvahiRepo';
import { AppHeader } from '@/components/ui/ds/AppHeader';
import { Input } from '@/components/ui/input';
import { FormLabel, FormSaveBar } from '@/components/common/FormParts';
import { getFIRById } from '@/lib/db/firRepo';

export default function AddKaryvahiScreen() {
  const { firId } = useLocalSearchParams<{ firId: string }>();
  const { t } = useTranslation();

  const [name, setName]             = useState('');
  const [precautions, setPrecautions] = useState('');
  const [saving, setSaving]         = useState(false);
  const [error, setError]           = useState('');
  const [firNo, setFirNo]           = useState('');

  // Header subtitle मु0अ0सं0 — display only; a failure just leaves it out.
  useEffect(() => {
    if (!firId) return;
    getFIRById(firId).then((f) => setFirNo(f?.fir_number ?? '')).catch(() => {});
  }, [firId]);

  const handleSave = async () => {
    if (!name.trim()) { setError(t('fir.karyvahiNameRequired')); return; }
    if (!firId) { setError(t('fir.firIdMissing')); return; }
    setError('');
    setSaving(true);
    try {
      const sortOrder = await getNextKaryvahiSortOrder(firId);
      await createKaryvahi({
        fir_id:       firId,
        name:         name.trim(),
        precautions:  precautions.trim() || undefined,
        is_completed: 0,
        execution_count: 0,
        sort_order:   sortOrder,
        source:       'user',
      });
      logger.warn(`[AddKaryvahi] created name="${name.trim()}" firId="${firId}"`);
      router.back();
    } catch (e) {
      logger.error('[AddKaryvahi] save error:', e);
      setError(t('fir.saveError'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={process.env.EXPO_OS === 'ios' ? 'padding' : process.env.EXPO_OS === 'web' ? undefined : 'height'}
      className="flex-1 bg-background"
    >
      <AppHeader
        title={t('fir.addKaryvahi')}
        subtitle={firNo ? t('fir.addKaryvahiSubtitle', { no: firNo }) : undefined}
        showBack
      />

      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 32 }}
        keyboardShouldPersistTaps="handled"
      >
        <Text className="text-sm text-muted-foreground" style={{ lineHeight: 21 }}>
          {t('fir.addKaryvahiInfo')}
        </Text>

        {error ? (
          <View className="bg-red-50 dark:bg-red-500/15 border border-red-200 dark:border-red-500/40 rounded-xl px-4 py-3">
            <Text className="text-sm text-destructive">{error}</Text>
          </View>
        ) : null}

        <View className="bg-card border border-border rounded-2xl" style={{ padding: 14, gap: 16 }}>
          <View>
            <FormLabel label={t('fir.karyvahiName')} required />
            <Input
              value={name}
              onChangeText={setName}
              placeholder={t('fir.karyvahiNamePlaceholder')}
              returnKeyType="next"
            />
          </View>

          <View>
            <FormLabel label={t('fir.briefDescription')} />
            <DocumentEditor
              value={precautions}
              onChangeText={setPrecautions}
              title={t('fir.briefDescription')}
              placeholder={t('fir.briefDescriptionPlaceholder')}
              minHeight={120}
              accessibilityLabel={t('fir.karyvahiBriefDescAccessibility')}
            />
            <FardCheckButton text={precautions} title={name} className="mt-2" />
          </View>
        </View>
      </ScrollView>

      <FormSaveBar
        label={saving ? t('common.saving') : `✓ ${t('common.save')}`}
        onPress={handleSave}
        disabled={saving}
      />
    </KeyboardAvoidingView>
  );
}
