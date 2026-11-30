/** Stand-ins for the database module + backupRepo — scripts/test_backup_zip.ts only (records what the restore did). */
export const calls: string[] = [];
export async function checkpointDatabase() { calls.push('checkpoint'); }
export async function closeDatabaseForRestore() { calls.push('close'); }
export async function getDatabase() { calls.push('open'); return {}; }
export async function rewriteStoredFilePaths(oldPrefix: string, newPrefix: string) {
  calls.push(`rewrite ${oldPrefix} -> ${newPrefix}`);
  return 0;
}
