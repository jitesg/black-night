/**
 * स्मार्ट चालानी — data the screen needs besides the text: the तहसील of a गाँव (हल्का: ग्राम पंचायत or one of its मजरे) and the
 * तहसील used last time (this phone only, expo-sqlite localStorage), and the masked विवाद-विवरण samples of saved चालानियाँ.
 */
import 'expo-sqlite/localStorage/install';
import { getDatabase } from './database';
import { searchNormalize } from '@/lib/searchUtils';
import { CHALANI_SOURCES, maskVivran, type VivranSample } from '@/lib/smartChalani';

declare const localStorage: { getItem(k: string): string | null; setItem(k: string, v: string): void } | undefined;

const LAST_TEHSIL_KEY = 'investsuite:smart_chalani_tehsil';

const bare = (s: string) => searchNormalize(s.replace(/^(ग्राम|गाँव|गांव|मजरा|मौजा)\s+/, ''));

/** तहसील of the गाँव from हल्का (ग्राम पंचायत name, else a मजरा of it); '' when not found. */
export async function tehsilOfVillage(village: string): Promise<string> {
  const v = bare(village);
  if (!v) return '';
  try {
    const db = await getDatabase();
    const gps = await db.getAllAsync<{ id: string; name: string; tehsil: string }>(
      'SELECT id, name, tehsil FROM gram_panchayats WHERE deleted_at IS NULL',
    );
    const gp = gps.find((g) => bare(g.name) === v && g.tehsil?.trim());
    if (gp) return gp.tehsil.trim();
    const hamlets = await db.getAllAsync<{ gp_id: string; name: string }>('SELECT gp_id, name FROM hamlets WHERE deleted_at IS NULL');
    const h = hamlets.find((x) => bare(x.name) === v);
    const owner = h ? gps.find((g) => g.id === h.gp_id) : undefined;
    return owner?.tehsil?.trim() ?? '';
  } catch {
    return '';
  }
}

export function lastTehsil(): string {
  try { return (typeof localStorage !== 'undefined' && localStorage?.getItem(LAST_TEHSIL_KEY)) || ''; } catch { return ''; }
}

export function rememberTehsil(tehsil: string): void {
  const t = tehsil.trim();
  if (!t || t === '………') return;
  try { if (typeof localStorage !== 'undefined') localStorage.setItem(LAST_TEHSIL_KEY, t); } catch { /* not kept */ }
}

/**
 * The विवाद-विवरण (Matter) of the officer's last saved 126/135 चालानियाँ, as samples for the AI (owner: style of his own चालानी).
 * Each one's own names / fathers / गाँव are masked (`maskVivran`), so no person goes to the AI. [] on any problem.
 */
export async function getVivranSamples(limit = 30): Promise<VivranSample[]> {
  try {
    const db = await getDatabase();
    const rows = await db.getAllAsync<{ format_id: string; values_json: string | null; village_name: string | null }>(
      `SELECT format_id, values_json, village_name FROM nirodhatmak_karyvahi
       WHERE deleted_at IS NULL AND format_id LIKE 'sys-fmt-bnss126-%' AND values_json IS NOT NULL
       ORDER BY created_at DESC LIMIT ?`,
      [limit],
    );
    const out: VivranSample[] = [];
    for (const r of rows) {
      try {
        const v = JSON.parse(r.values_json || '{}') as Record<string, unknown>;
        const matter = typeof v.Matter === 'string' ? v.Matter : '';
        const names: string[] = [r.village_name ?? '', typeof v.village === 'string' ? v.village : ''];
        for (const key of ['firstpartyDetails', 'secondpartyDetail']) {
          try {
            const cards = JSON.parse(typeof v[key] === 'string' ? (v[key] as string) : '[]') as { name?: string; fatherOrHusbandName?: string }[];
            for (const c of Array.isArray(cards) ? cards : []) names.push(c?.name ?? '', c?.fatherOrHusbandName ?? '');
          } catch { /* no cards */ }
        }
        const text = maskVivran(matter, names);
        const source = CHALANI_SOURCES.find((s) => s.formatId === r.format_id)?.id;
        if (text) out.push({ text, source });
      } catch { /* bad row */ }
    }
    return out;
  } catch {
    return [];
  }
}
