/**
 * "ⓘ प्रारूप की जानकारी" bottom sheet (owner): the format's info note (src/lib/formatInfo.ts) in the docx's blue design —
 * INFO NOTE head, blue "मुख्य बात" box, numbered headings, bullet / number lists, yellow "ध्यान दें" box, comparison table,
 * question-answer table — and "प्रारूप भरें →" at the bottom. Dark theme uses darker shades of the same colours.
 */
import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Search } from 'lucide-react-native';
import { useColorScheme } from 'nativewind';
import { THEME } from '@/lib/theme';
import { AppSheet } from '@/components/common/AppSheet';
import { getFormatInfo } from '@/lib/formatInfo';
import { InfoBlocksView, INFO_DARK, INFO_LIGHT } from '@/components/common/InfoBlocksView';
import { infoCopyAllowed } from '@/lib/infoCopy';
import { InfoSearchBox, useInfoSearch } from '@/components/common/InfoSearch';

export function FormatInfoSheet({ formatId, visible, onClose, onFill, onUseSample }: {
  formatId: string; visible: boolean; onClose: () => void; onFill?: () => void;
  /** GD notes (owner): "✍️ ये भरें" on each sample — the sheet closes first */
  onUseSample?: (text: string, title: string) => void;
}) {
  const { colorScheme } = useColorScheme();
  const dark = colorScheme === 'dark';
  const th = THEME[dark ? 'dark' : 'light'];
  const C = dark ? INFO_DARK : INFO_LIGHT;
  const info = visible ? getFormatInfo(formatId) : null;
  const search = useInfoSearch(info?.blocks);
  if (!visible) return null;
  const txt = { fontSize: 15, lineHeight: 25, color: th.foreground };

  return (
    <AppSheet
      visible
      onClose={onClose}
      // 🔍 open → fixed height (owner's bug: the sheet shrank and jumped with every letter, and collapsed when nothing matched)
      {...(search.open ? { height: 0.9 } : { maxHeightRatio: 0.9 })}
      scroll={false}
      contentStyle={{ paddingHorizontal: 0, paddingTop: 0, paddingBottom: 0 }}
      title="ⓘ प्रारूप की जानकारी"
      // 🔍 on EVERY format info note (owner, option ख — before: only notes of 8000+ letters, so तस्करा / 179 / 35(3) had none)
      headerRight={info ? (
        <Pressable onPress={search.toggle} hitSlop={12} accessibilityLabel="इस पन्ने में खोजें"
          style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: search.open ? C.infoBg : th.muted }}>
          <Search size={18} color={search.open ? C.navyText : th.mutedForeground} />
        </Pressable>
      ) : null}
      footer={onFill ? (
            <Pressable
              onPress={() => { onClose(); onFill(); }}
              accessibilityRole="button"
              style={{ backgroundColor: C.navy, borderRadius: 12, paddingVertical: 12, alignItems: 'center' }}
            >
              <Text style={{ color: C.headText, fontSize: 15, fontWeight: '700' }}>प्रारूप भरें →</Text>
            </Pressable>
      ) : undefined}
    >
          {search.open ? (
            <View style={{ paddingHorizontal: 16, paddingTop: 10 }}>
              <InfoSearchBox q={search.q} setQ={search.setQ} count={search.count} active={search.active} onClose={search.close} autoFocus />
            </View>
          ) : null}
          <ScrollView style={search.open ? { flex: 1 } : { flexShrink: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 }}>
            {info && search.active && !search.count ? (
              // nothing matched: say so where the text was + one tap back to the whole note
              <View style={{ alignItems: 'center', paddingTop: 28, paddingBottom: 12, gap: 10 }}>
                <Search size={34} color={th.mutedForeground} />
                <Text style={{ fontSize: 15, color: th.foreground, textAlign: 'center' }}>{`"${search.q.trim()}" — इस जानकारी में कुछ नहीं मिला`}</Text>
                <Pressable
                  onPress={() => search.setQ('')}
                  accessibilityRole="button"
                  style={{ marginTop: 4, borderWidth: 1.5, borderColor: C.navyText, borderRadius: 12, paddingHorizontal: 20, paddingVertical: 10 }}
                >
                  <Text style={{ fontSize: 14.5, fontWeight: '700', color: C.navyText }}>खोज हटाएँ</Text>
                </Pressable>
              </View>
            ) : info ? <InfoBlocksView blocks={search.shown} highlight={search.active ? search.q : ''} copySamples={infoCopyAllowed(formatId)}
              onUseSample={onUseSample ? (text, title) => { onClose(); onUseSample(text, title); } : undefined} /> : (
              <Text style={{ ...txt, color: th.mutedForeground }}>इस प्रारूप की जानकारी अभी उपलब्ध नहीं है।</Text>
            )}
          </ScrollView>
    </AppSheet>
  );
}
