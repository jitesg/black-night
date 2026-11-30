/**
 * Backup with photos / PDF (owner, audit step 2) — makes and restores the .zip described in backupZipCore.ts.
 *
 *  • createBackupZip: WAL flushed, then info.json + investsuite.db + every file of the attachments folder are written into
 *    one stored .zip in the cache folder, piece by piece (BACKUP_CHUNK), so even many photos never sit in memory at once.
 *    Free space is checked first. The screen then shares the file.
 *  • restoreBackup: an old ".db" backup is restored as before (data only). A ".zip" is first unpacked into a cache folder
 *    and every file's CRC is checked — nothing of the live data is touched until the whole backup reads cleanly. Then the
 *    database is swapped (WAL files dropped), the photos / PDF are copied back into the attachments folder, and stored file
 *    paths are switched to this phone's folder when the backup came from another phone (backupRepo.ts).
 */
import { Directory, File, Paths } from 'expo-file-system';
import * as Legacy from 'expo-file-system/legacy';
import { checkpointDatabase, closeDatabaseForRestore, getDatabase } from '@/lib/db/database';
import { rewriteStoredFilePaths } from '@/lib/db/backupRepo';
import {
  ATTACH_PREFIX, BACKUP_CHUNK, CRC_START, DB_ENTRY, INFO_ENTRY, SQLITE_B64_PREFIX, ZIP_B64_PREFIX, ZIP_MAX_BYTES,
  backupFileName, centralDirectory, crcEnd, crcUpdate, entryKind, localHeader, neededSpace, parseBackupInfo,
  readLocalHead, utf8Bytes, utf8Text, type BackupInfo, type ZipEntry,
} from './backupZipCore';

export type BackupErrorCode = 'no-db' | 'no-space' | 'too-big' | 'not-backup' | 'damaged';
export class BackupError extends Error {
  code: BackupErrorCode;
  /** bytes needed / free (only for 'no-space') */
  need: number;
  free: number;
  constructor(code: BackupErrorCode, need = 0, free = 0) {
    super(code);
    this.code = code;
    this.need = need;
    this.free = free;
  }
}

export type Progress = (done: number, total: number) => void;

const docDir = () => Legacy.documentDirectory ?? '';
const attachDirUri = () => `${docDir()}attachments/`;
const dbUri = () => `${docDir()}SQLite/investsuite.db`;
/** lets the progress text draw between files */
const tick = () => new Promise<void>((r) => setTimeout(r, 0));

/** The files of the attachments folder (photos / PDF of every module). */
function attachmentFiles(): File[] {
  const dir = new Directory(attachDirUri());
  if (!dir.exists) return [];
  return dir.list().filter((x): x is File => x instanceof File);
}

/** How many photos / PDF the app holds and their size — shown on the backup screen. */
export function attachmentStats(): { files: number; bytes: number } {
  try {
    const list = attachmentFiles();
    return { files: list.length, bytes: list.reduce((s, f) => s + (f.size || 0), 0) };
  } catch {
    return { files: 0, bytes: 0 };
  }
}

/** Reads `size` bytes of an open file in pieces. */
function* chunks(h: { readBytes(n: number): Uint8Array }, size: number): Generator<Uint8Array> {
  let left = size;
  while (left > 0) {
    const b = h.readBytes(Math.min(BACKUP_CHUNK, left));
    if (!b.length) throw new BackupError('damaged');
    left -= b.length;
    yield b;
  }
}

/** Old backups left in the cache folder by earlier runs. */
function clearOldBackups() {
  try {
    for (const x of Paths.cache.list()) {
      if (x instanceof File && /^investsuite-backup-/i.test(x.name)) { try { x.delete(); } catch { /* in use */ } }
    }
  } catch { /* nothing to clear */ }
}

export async function createBackupZip(onProgress?: Progress): Promise<{ uri: string; files: number; bytes: number }> {
  await checkpointDatabase();
  const dbFile = new File(dbUri());
  if (!dbFile.exists) throw new BackupError('no-db');
  const atts = attachmentFiles();
  const attBytes = atts.reduce((s, f) => s + (f.size || 0), 0);
  const total = dbFile.size + attBytes;
  if (total + (atts.length + 3) * 200 >= ZIP_MAX_BYTES) throw new BackupError('too-big');
  const need = neededSpace(total, atts.length);
  const free = Paths.availableDiskSpace;
  if (free > 0 && free < need) throw new BackupError('no-space', need, free);

  clearOldBackups();
  const out = new File(Paths.cache, backupFileName(new Date()));
  if (out.exists) out.delete();
  out.create();
  const h = out.open();
  const entries: ZipEntry[] = [];
  let offset = 0;
  const put = (b: Uint8Array) => { h.writeBytes(b); offset += b.length; };
  const addBytes = (name: string, data: Uint8Array) => {
    const nm = utf8Bytes(name);
    const crc = crcEnd(crcUpdate(CRC_START, data));
    entries.push({ name: nm, crc, size: data.length, offset });
    put(localHeader(nm, crc, data.length));
    put(data);
  };
  const addFile = (name: string, f: File) => {
    const size = f.size;
    let crc = CRC_START;
    const r1 = f.open();
    try { for (const b of chunks(r1, size)) crc = crcUpdate(crc, b); } finally { r1.close(); }
    const nm = utf8Bytes(name);
    entries.push({ name: nm, crc: crcEnd(crc), size, offset });
    put(localHeader(nm, crcEnd(crc), size));
    const r2 = f.open();
    try { for (const b of chunks(r2, size)) put(b); } finally { r2.close(); }
  };

  try {
    const info: BackupInfo = {
      app: 'InvestSuite', format: 1, createdAt: new Date().toISOString(), docDir: docDir(), files: atts.length, bytes: total,
    };
    addBytes(INFO_ENTRY, utf8Bytes(JSON.stringify(info)));
    addFile(DB_ENTRY, dbFile);
    onProgress?.(0, atts.length);
    for (let i = 0; i < atts.length; i++) {
      await tick();
      addFile(ATTACH_PREFIX + atts[i].name, atts[i]);
      onProgress?.(i + 1, atts.length);
    }
    put(centralDirectory(entries, offset));
    h.close();
  } catch (e) {
    try { h.close(); } catch { /* already closed */ }
    try { out.delete(); } catch { /* nothing written */ }
    throw e;
  }
  return { uri: out.uri, files: atts.length, bytes: total };
}

export type RestoreResult = { kind: 'zip'; files: number } | { kind: 'db' };

/** Replaces the live database file with `fromUri` (connection closed, old WAL dropped — or it would be replayed). */
async function swapDatabase(fromUri: string) {
  const live = dbUri();
  await closeDatabaseForRestore();
  await Legacy.deleteAsync(`${live}-wal`, { idempotent: true });
  await Legacy.deleteAsync(`${live}-shm`, { idempotent: true });
  await Legacy.copyAsync({ from: fromUri, to: live });
}

export async function restoreBackup(srcUri: string, onProgress?: Progress): Promise<RestoreResult> {
  const head = await Legacy.readAsStringAsync(srcUri, { encoding: Legacy.EncodingType.Base64, position: 0, length: 15 });

  // old backup = the bare database file (data only), restored exactly as before
  if (head.startsWith(SQLITE_B64_PREFIX)) {
    await swapDatabase(srcUri);
    await getDatabase(); // reopen + run migrations on the restored data
    return { kind: 'db' };
  }
  if (!head.startsWith(ZIP_B64_PREFIX)) throw new BackupError('not-backup');

  // 1. unpack into the cache folder and check every file — the live data is not touched yet
  const tmp = new Directory(Paths.cache, 'investsuite-restore');
  if (tmp.exists) tmp.delete();
  tmp.create({ intermediates: true });
  const tmpAtt = new Directory(tmp, 'attachments');
  tmpAtt.create({ intermediates: true });
  const tmpDb = new File(tmp, DB_ENTRY);
  let info: BackupInfo | null = null;
  let files = 0;

  const src = new File(srcUri);
  const size = src.size;
  const h = src.open();
  try {
    let pos = 0;
    while (pos + 30 <= size) {
      const fixed = h.readBytes(30);
      let lh: ReturnType<typeof readLocalHead>;
      try { lh = readLocalHead(fixed); } catch { throw new BackupError('not-backup'); }
      if (!lh) break; // central directory reached
      const name = utf8Text(h.readBytes(lh.nameLength));
      if (lh.extraLength) h.readBytes(lh.extraLength);
      pos += 30 + lh.nameLength + lh.extraLength + lh.size;
      if (pos > size) throw new BackupError('damaged');
      const kind = entryKind(name);
      let crc = CRC_START;
      if (kind?.kind === 'info') {
        const parts: Uint8Array[] = [];
        for (const b of chunks(h, lh.size)) { crc = crcUpdate(crc, b); parts.push(b); }
        const all = new Uint8Array(lh.size);
        let at = 0;
        for (const p of parts) { all.set(p, at); at += p.length; }
        info = parseBackupInfo(utf8Text(all));
      } else if (kind) {
        const dest = kind.kind === 'attachment' ? new File(tmpAtt, kind.file) : tmpDb;
        if (dest.exists) dest.delete();
        dest.create();
        const w = dest.open();
        try { for (const b of chunks(h, lh.size)) { crc = crcUpdate(crc, b); w.writeBytes(b); } } finally { w.close(); }
        if (kind.kind === 'attachment') {
          files += 1;
          onProgress?.(files, info?.files ?? files);
          await tick();
        }
      } else {
        for (const b of chunks(h, lh.size)) crc = crcUpdate(crc, b); // a name this app never writes: skipped
      }
      if (crcEnd(crc) !== lh.crc) throw new BackupError('damaged');
    }
  } catch (e) {
    try { tmp.delete(); } catch { /* best effort */ }
    throw e instanceof BackupError ? e : new BackupError('damaged');
  } finally {
    try { h.close(); } catch { /* closed */ }
  }
  if (!info || !tmpDb.exists) {
    try { tmp.delete(); } catch { /* best effort */ }
    throw new BackupError('not-backup');
  }
  const dbHead = await Legacy.readAsStringAsync(tmpDb.uri, { encoding: Legacy.EncodingType.Base64, position: 0, length: 15 });
  if (!dbHead.startsWith(SQLITE_B64_PREFIX)) {
    try { tmp.delete(); } catch { /* best effort */ }
    throw new BackupError('not-backup');
  }

  // 2. swap the data, put the photos / PDF back, reopen, fix stored paths from another phone
  await swapDatabase(tmpDb.uri);
  const attDir = new Directory(attachDirUri());
  if (!attDir.exists) attDir.create({ intermediates: true });
  for (const f of tmpAtt.list()) {
    if (!(f instanceof File)) continue;
    const dest = new File(attDir, f.name);
    if (dest.exists) dest.delete();
    f.copy(dest);
  }
  await getDatabase();
  await rewriteStoredFilePaths(info.docDir, docDir());
  try { tmp.delete(); } catch { /* cache — the system clears it anyway */ }
  return { kind: 'zip', files };
}
