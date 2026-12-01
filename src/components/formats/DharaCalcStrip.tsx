/**
 * DharaCalcStrip — field_type "dhara_calc" (owner, धारा घटोत्तरी / बढ़ोत्तरी): shows the अग्रिम विवेचना धारा worked out as you type
 * (पूर्व − घटी + बढ़ी, dharaMath.dharaChange). Display only — nothing is stored. Key options:
 *   {"from": "<पूर्व धारा key>", "minus": "<घटी key>", "plus": "<बढ़ी key>", "minusIf"?: "<tick>", "plusIf"?: "<tick>", "override"?: "<typed अग्रिम key>"}
 * Green "✓ अपने-आप — अग्रिम विवेचना धारा: …"; red when nothing is filled or the removed धारा is not in the पूर्व धारा. THEME colours.
 */
import { memo } from 'react';
import { Text, View } from 'react-native';
import { useColorScheme } from 'nativewind';
import { THEME } from '@/lib/theme';
import { dharaChange, minusDhara } from '@/lib/dharaMath';
import { isTicked } from '@/lib/templateEngine';

interface Opts { from?: string; minus?: string; plus?: string; minusIf?: string; plusIf?: string; override?: string }

function optsOf(raw: string | null | undefined): Opts {
  try { const v = JSON.parse(String(raw ?? '')) as Opts; return v && typeof v === 'object' ? v : {}; } catch { return {}; }
}

export const DharaCalcStrip = memo(function DharaCalcStrip({ options, allValues }: { options?: string | null; allValues?: Record<string, string> }) {
  const { colorScheme } = useColorScheme();
  const dark = colorScheme === 'dark';
  const C = THEME[dark ? 'dark' : 'light'];
  const o = optsOf(options);
  const v = allValues ?? {};
  const get = (k?: string, gate?: string) => (!k || (gate && !isTicked(v[gate])) ? '' : String(v[k] ?? '').trim());
  const pre = get(o.from);
  const mi = get(o.minus, o.minusIf);
  const pl = get(o.plus, o.plusIf);
  const typed = get(o.override);

  let ok = true;
  let text: string;
  if (!mi && !pl) { ok = false; text = '⚠️ घटाई या बढ़ाई गई धारा में से कम से कम एक भरें'; }
  else if (!pre) { ok = false; text = '⚠️ पूर्व की धारा भरें — तभी अग्रिम विवेचना धारा बनेगी'; }
  else if (mi && !minusDhara(pre, mi)) { ok = false; text = '⚠️ घटाई गई धारा पूर्व धारा में नहीं मिली — अग्रिम विवेचना वाला वाक्य नहीं छपेगा'; }
  else text = `✓ अपने-आप — अग्रिम विवेचना धारा: ${dharaChange(pre, mi, pl)}`;
  if (ok && typed) text = `✓ आपकी लिखी अग्रिम धारा छपेगी: ${typed}`;

  const fg = ok ? C.primary : C.destructive;
  return (
    <View style={{ borderWidth: 1, borderColor: fg, backgroundColor: ok ? (dark ? '#4ADE8014' : '#16A34A12') : (dark ? '#F8717118' : '#DC262610'), borderRadius: 10, paddingHorizontal: 11, paddingVertical: 8 }}>
      <Text style={{ fontSize: 13, fontWeight: '600', color: fg }}>{text}</Text>
    </View>
  );
});
