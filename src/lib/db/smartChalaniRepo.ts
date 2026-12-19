/**
 * स्मार्ट चालानी — data the screen needs besides the text: the तहसील of a गाँव (हल्का: ग्राम पंचायत or one of its मजरे) and the
 * तहसील used last time (this phone only, expo-sqlite localStorage).
 */
import 'expo-sqlite/localStorage/install';
import { getDatabase } from './database';
import { searchNormalize } from '@/lib/searchUtils';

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
