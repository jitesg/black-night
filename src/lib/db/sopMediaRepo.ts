/**
 * SOP extras kept in SQLite (audit step 6 — moved out of the screens, same SQL as before):
 * photos in `sop_images` (table may not exist yet — callers keep their own try / fallback) and the
 * समझें tab's "याद" counter in app_settings (`sop_qa_known:<sopId>`).
 */
import { getDatabase } from './database';

/** Which of these photo ids are stored. Throws when the table is not there (caller falls back). */
export async function getStoredSopImageIds(ids: string[]): Promise<string[]> {
  if (ids.length === 0) return [];
  const db = await getDatabase();
  const marks = ids.map(() => '?').join(',');
  const rows = await db.getAllAsync<{ id: string }>(`SELECT id FROM sop_images WHERE id IN (${marks})`, ids);
  return rows.map((r) => r.id);
}

/** One photo (base64 data + mime) or null. Throws when the table is not there. */
export async function getSopImage(id: string): Promise<{ data: string; mime?: string } | null> {
  const db = await getDatabase();
  return db.getFirstAsync<{ data: string; mime?: string }>('SELECT data, mime FROM sop_images WHERE id = ? LIMIT 1', [id]);
}

/** Question numbers the officer marked "याद" for this SOP. */
export async function getSopQaKnown(sopId: string): Promise<number[]> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM app_settings WHERE key = ?', [`sop_qa_known:${sopId}`]);
  return row?.value ? (JSON.parse(row.value) as number[]) : [];
}

export async function setSopQaKnown(sopId: string, known: number[]): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    [`sop_qa_known:${sopId}`, JSON.stringify(known), Math.floor(Date.now() / 1000)],
  );
}
