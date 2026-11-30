/** Dev options → Performance: real measured numbers (perfLog + DB facts). Read-only. */
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { perfSnapshot } from '@/lib/perfLog';
import { getDbSizeAndKnowledgeTypes } from '@/lib/db/devDiagnosticsRepo';

export function RealPerfCard() {
  const [db, setDb] = useState<{ sizeKb: number; byType: { t: string; n: number }[] } | null>(null);
  const snap = perfSnapshot();
  useEffect(() => {
    (async () => {
      try {
        setDb(await getDbSizeAndKnowledgeTypes());
      } catch { setDb({ sizeKb: 0, byType: [] }); }
    })();
  }, []);
  const line = (k: string, v: string) => (
    <View key={k} className="flex-row justify-between py-1">
      <Text className="text-xs text-muted-foreground">{k}</Text>
      <Text className="text-xs font-semibold text-foreground">{v}</Text>
    </View>
  );
  const ms = (n?: number) => (n == null ? '—' : `${n} ms`);
  return (
    <View className="bg-card border border-border rounded-2xl p-4" style={{ borderCurve: 'continuous' }}>
      <Text className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-2">Measured (real)</Text>
      {line('Cold start → first screen', ms(snap.firstScreenMs))}
      {line('Seed load', ms(snap.seedMs))}
      {line('Last search', ms(snap.lastSearchMs))}
      {line('Home data load (last)', ms(snap.homeLoadMs))}
      {line('🔔 count (last)', ms(snap.noticeCountMs))}
      {line('DB size', db ? `${db.sizeKb} KB` : '…')}
      {(db?.byType ?? []).map((r) => line(`rows · ${r.t}`, String(r.n)))}
    </View>
  );
}
