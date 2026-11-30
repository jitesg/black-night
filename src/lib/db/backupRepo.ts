/**
 * Backup restore — database side (owner, audit step 2). Pure file / zip work is in src/lib/backupZip.ts.
 *
 * Photos / PDF are saved in the data as full paths ("file:///data/user/0/<app>/files/attachments/…"). A backup made on
 * another phone may carry another documents folder; after the files are put back, every stored path that starts with the
 * OLD folder is switched to this phone's folder, so the photos open again. Only runs on a restore, only when the two differ.
 */
import { getDatabase } from './database';
import { sqlIdent } from './sqlIdent';

/** Swaps oldPrefix → newPrefix in every text column of every table. Returns how many rows changed. */
export async function rewriteStoredFilePaths(oldPrefix: string, newPrefix: string): Promise<number> {
  if (!oldPrefix || !newPrefix || oldPrefix === newPrefix) return 0;
  const db = await getDatabase();
  const tables = await db.getAllAsync<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
  );
  let changed = 0;
  for (const { name } of tables) {
    let table: string;
    try { table = sqlIdent(name); } catch { continue; }
    const cols = await db.getAllAsync<{ name: string; type: string }>(`PRAGMA table_info(${table})`);
    for (const c of cols) {
      if (!/TEXT|CHAR|CLOB/i.test(c.type || '')) continue;
      let col: string;
      try { col = sqlIdent(c.name); } catch { continue; }
      const r = await db.runAsync(
        `UPDATE ${table} SET ${col} = REPLACE(${col}, ?, ?) WHERE instr(${col}, ?) > 0`,
        [oldPrefix, newPrefix, oldPrefix],
      );
      changed += r.changes ?? 0;
    }
  }
  return changed;
}
