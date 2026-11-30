/** getDatabase() over node:sqlite (in memory) — scripts/test_backup_zip.ts only, for backupRepo.rewriteStoredFilePaths. */
import { DatabaseSync } from 'node:sqlite';
export const mem = new DatabaseSync(':memory:');
export async function getDatabase() {
  return {
    getAllAsync: async (sql: string, args: unknown[] = []) => mem.prepare(sql).all(...(args as never[])),
    runAsync: async (sql: string, args: unknown[] = []) => ({ changes: Number(mem.prepare(sql).run(...(args as never[])).changes) }),
  };
}
