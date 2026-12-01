import { getDatabase, generateUUID, nowTimestamp } from './database';
import { isTypoTolerant, smartMatch, sqlWordFilter } from '@/lib/searchUtils';
import { openRawangis, type OpenRawangi, type RawangiGdRow } from '@/lib/rawangiAlert';

// ─── Types ────────────────────────────────────────────────────────────────
export type GdType = 'रवानगी' | 'वापसी' | 'तस्करा' | 'अन्य';

export const GD_TYPES: GdType[] = ['रवानगी', 'वापसी', 'तस्करा', 'अन्य'];

export interface GdEntry {
  id: string;
  preparation_date: string; // 'YYYY-MM-DD'
  ta_da_flag: number;        // 0 | 1
  gd_type: GdType;
  vivran_content: string;
  format_id?: string;
  is_favorite: number;       // 0 | 1
  created_at: number;
  updated_at: number;
  deleted_at?: number;
  /** रवानगी बाहर (1) / क्षेत्र (0) — reminder every 24 / 8 hours (rawangiAlert.ts); null = guessed from the text */
  rawangi_out?: number | null;
  /** रोजनामचा आम रपट नं0 (owner, optional) */
  rapat_no?: string | null;
  version: number;
  sync_status: string;
}

// ─── Helpers ──────────────────────────────────────────────────────────────
function todayString(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function startOfDay(dateStr: string): number {
  return Math.floor(new Date(dateStr + 'T00:00:00').getTime() / 1000);
}

function endOfDay(dateStr: string): number {
  return Math.floor(new Date(dateStr + 'T23:59:59').getTime() / 1000);
}

// ─── Create ───────────────────────────────────────────────────────────────
export async function createGdEntry(
  data: Pick<GdEntry, 'preparation_date' | 'ta_da_flag' | 'gd_type' | 'vivran_content' | 'format_id' | 'rawangi_out' | 'rapat_no'>
): Promise<string> {
  const db = await getDatabase();
  const id = generateUUID();
  const now = nowTimestamp();
  await db.runAsync(
    `INSERT INTO gd_entries
      (id, preparation_date, ta_da_flag, gd_type, vivran_content, format_id,
       is_favorite, created_at, updated_at, version, sync_status, rawangi_out, rapat_no)
     VALUES (?,?,?,?,?,?,0,?,?,1,'pending',?,?)`,
    [id, data.preparation_date, data.ta_da_flag, data.gd_type,
     data.vivran_content, data.format_id ?? null, now, now, data.rawangi_out ?? null, data.rapat_no?.trim() || null]
  );
  resyncRawangiSoon();
  return id;
}

// ─── Update ───────────────────────────────────────────────────────────────
export async function updateGdEntry(
  id: string,
  data: Pick<GdEntry, 'preparation_date' | 'ta_da_flag' | 'gd_type' | 'vivran_content' | 'format_id' | 'rawangi_out' | 'rapat_no'>
): Promise<void> {
  const db = await getDatabase();
  const now = nowTimestamp();
  await db.runAsync(
    `UPDATE gd_entries
       SET preparation_date=?, ta_da_flag=?, gd_type=?,
           vivran_content=?, format_id=?, rawangi_out=?, rapat_no=?,
           updated_at=?, version=version+1, sync_status='pending'
     WHERE id=? AND deleted_at IS NULL`,
    [data.preparation_date, data.ta_da_flag, data.gd_type,
     data.vivran_content, data.format_id ?? null, data.rawangi_out ?? null, data.rapat_no?.trim() || null, now, id]
  );
  resyncRawangiSoon();
}

// ─── Soft Delete ──────────────────────────────────────────────────────────
export async function deleteGdEntry(id: string): Promise<void> {
  const db = await getDatabase();
  const now = nowTimestamp();
  await db.runAsync(
    `UPDATE gd_entries SET deleted_at=?, updated_at=? WHERE id=?`,
    [now, now, id]
  );
  resyncRawangiSoon();
}

// ─── रवानगी → वापसी अलर्ट (owner) ─────────────────────────────────────────
/** रवानगी / वापसी GDs of the last 60 days (enough to find the open रवानगी — rules in rawangiAlert.ts). */
export async function getRawangiRows(): Promise<RawangiGdRow[]> {
  const db = await getDatabase();
  const since = nowTimestamp() - 60 * 86400;
  return db.getAllAsync<RawangiGdRow>(
    `SELECT id, gd_type, vivran_content, created_at, rawangi_out, preparation_date, rapat_no FROM gd_entries
     WHERE deleted_at IS NULL AND gd_type IN ('रवानगी','वापसी') AND (created_at >= ? OR created_at >= ? * 1000)
     ORDER BY created_at`,
    [since, since],
  );
}

/** The रवानगी still waiting for a वापसी, newest first. */
export async function getOpenRawangis(): Promise<OpenRawangi[]> {
  return openRawangis(await getRawangiRows());
}

/** Phone alert follows every GD change (lazy import: no notification code in the repo's import graph). */
function resyncRawangiSoon(): void {
  import('@/lib/rawangiAlertService').then((m) => m.resyncRawangiAlertSoon()).catch(() => {});
}

// ─── Get By ID ────────────────────────────────────────────────────────────
export async function getGdById(id: string): Promise<GdEntry | null> {
  const db = await getDatabase();
  return db.getFirstAsync<GdEntry>(
    `SELECT * FROM gd_entries WHERE id=? AND deleted_at IS NULL`,
    [id]
  );
}

// ─── Get All ──────────────────────────────────────────────────────────────
export async function getAllGdEntries(): Promise<GdEntry[]> {
  const db = await getDatabase();
  return db.getAllAsync<GdEntry>(
    `SELECT * FROM gd_entries WHERE deleted_at IS NULL ORDER BY preparation_date DESC, created_at DESC`
  );
}

// ─── Toggle Favorite ──────────────────────────────────────────────────────
export async function toggleGdFavorite(id: string, current: number): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `UPDATE gd_entries SET is_favorite=?, updated_at=? WHERE id=?`,
    [current ? 0 : 1, nowTimestamp(), id]
  );
}

// ─── Duplicate ────────────────────────────────────────────────────────────
export async function duplicateGdEntry(id: string): Promise<string> {
  const db = await getDatabase();
  const original = await getGdById(id);
  if (!original) throw new Error('GD entry not found');
  const newId = generateUUID();
  const now = nowTimestamp();
  await db.runAsync(
    `INSERT INTO gd_entries
      (id, preparation_date, ta_da_flag, gd_type, vivran_content, format_id,
       is_favorite, created_at, updated_at, version, sync_status, rawangi_out)
     VALUES (?,?,?,?,?,?,0,?,?,1,'pending',?)`,
    [newId, todayString(), original.ta_da_flag, original.gd_type,
     original.vivran_content, original.format_id ?? null, now, now, original.rawangi_out ?? null]
  );
  resyncRawangiSoon();
  return newId;
}

// ─── Search & Filter ──────────────────────────────────────────────────────

export interface GdSearchOpts {
  typoTolerance?: boolean;
}

export async function searchGdEntries(
  query: string,
  filter: string,
  opts?: GdSearchOpts,
): Promise<GdEntry[]> {
  const db = await getDatabase();
  const conditions: string[] = ['deleted_at IS NULL'];
  const params: (string | number)[] = [];
  const trimmed = query.trim();

  // Text search: word-by-word, Hindi-aware (searchUtils). With typo tolerance
  // the SQL pre-filter is skipped and the JS filter below decides.
  const typo = opts?.typoTolerance ?? isTypoTolerant();
  if (trimmed && !typo) {
    const words = sqlWordFilter(['gd_type', 'vivran_content', 'preparation_date'], trimmed);
    conditions.push(words.sql);
    params.push(...words.params);
  }

  // Type filter
  const TYPE_FILTERS: GdType[] = GD_TYPES;
  if (TYPE_FILTERS.includes(filter as GdType)) {
    conditions.push('gd_type=?');
    params.push(filter);
  }

  // Date filters
  const today = todayString();
  if (filter === 'Today') {
    conditions.push('preparation_date=?');
    params.push(today);
  } else if (filter === 'This Week') {
    const d = new Date();
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    const monday = new Date(d.setDate(diff));
    const monStr = `${monday.getFullYear()}-${String(monday.getMonth()+1).padStart(2,'0')}-${String(monday.getDate()).padStart(2,'0')}`;
    conditions.push('preparation_date >= ?');
    params.push(monStr);
  } else if (filter === 'This Month') {
    const m = today.slice(0, 7); // 'YYYY-MM'
    conditions.push("preparation_date LIKE ?");
    params.push(`${m}%`);
  } else if (filter === 'Favorites') {
    conditions.push('is_favorite=1');
  } else if (filter === 'Recently Added') {
    // no extra condition, just order by created_at
  }

  const where = conditions.join(' AND ');
  const order = filter === 'Recently Added'
    ? 'created_at DESC'
    : 'preparation_date DESC, created_at DESC';

  const rows = await db.getAllAsync<GdEntry>(
    `SELECT * FROM gd_entries WHERE ${where} ORDER BY ${order}`,
    params
  );

  if (!trimmed) return rows;
  return rows.filter((r) => smartMatch(trimmed, [r.gd_type, r.vivran_content, r.preparation_date], typo));
}
