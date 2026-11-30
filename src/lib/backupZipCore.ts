/**
 * Backup .zip format (owner, audit step 2: "बैकअप में संलग्न फ़ोटो / PDF") — pure helpers, no phone APIs.
 * Tests: scripts/test_backup_zip.ts (also checked with a real unzip).
 *
 * The backup is a plain, uncompressed ("stored") ZIP so it opens on any computer:
 *   info.json            — BackupInfo (who made it, when, the phone's documents folder, counts)
 *   investsuite.db       — the SQLite database (WAL flushed first)
 *   attachments/<name>   — every file of the app's attachments folder (photos / PDF of प्रार्थना पत्र, न्यायालय,
 *                          कार्यवाही evidence, हल्का photos, ज्ञानकोष notes, कार्यालय files)
 * Each file's CRC is worked out BEFORE its header is written, so headers carry real sizes (no data descriptor, no seeking)
 * and a restore can read the file front to back. Only names this app writes are accepted on restore (no "../").
 */

/** Read / write in pieces of this size, so a big backup never sits in memory at once. */
export const BACKUP_CHUNK = 256 * 1024;
/** Plain ZIP (no ZIP64) — every file and the whole backup must stay below 4 GB. */
export const ZIP_MAX_BYTES = 0xffffffff;

export const DB_ENTRY = 'investsuite.db';
export const INFO_ENTRY = 'info.json';
export const ATTACH_PREFIX = 'attachments/';

/** First bytes of a file, as the base64 text expo-file-system reads: "PK\x03\x04" / "SQLite format 3". */
export const ZIP_B64_PREFIX = 'UEsDB';
export const SQLITE_B64_PREFIX = 'U1FMaXRlIGZvcm1hdCAz';

export interface BackupInfo {
  app: 'InvestSuite';
  format: 1;
  createdAt: string;
  /** documents folder of the phone that made it — paths saved in the data start with it */
  docDir: string;
  files: number;
  bytes: number;
}

// ── CRC-32 (the ZIP checksum) ───────────────────────────────────────────────────────────────────

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export const CRC_START = 0xffffffff;
/** Feed bytes into a running CRC (start with CRC_START, finish with crcEnd). */
export function crcUpdate(crc: number, bytes: Uint8Array): number {
  let c = crc >>> 0;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return c >>> 0;
}
export function crcEnd(crc: number): number {
  return (crc ^ 0xffffffff) >>> 0;
}

// ── names (UTF-8 by hand: no TextEncoder needed) ──────────────────────────────────────────────

export function utf8Bytes(s: string): Uint8Array {
  const out: number[] = [];
  for (const ch of s) {
    const cp = ch.codePointAt(0) ?? 0;
    if (cp < 0x80) out.push(cp);
    else if (cp < 0x800) out.push(0xc0 | (cp >> 6), 0x80 | (cp & 63));
    else if (cp < 0x10000) out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
    else { out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63)); }
  }
  return Uint8Array.from(out);
}

export function utf8Text(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length;) {
    const c = b[i];
    let cp: number;
    if (c < 0x80) { cp = c; i += 1; }
    else if (c < 0xe0) { cp = ((c & 31) << 6) | (b[i + 1] & 63); i += 2; }
    else if (c < 0xf0) { cp = ((c & 15) << 12) | ((b[i + 1] & 63) << 6) | (b[i + 2] & 63); i += 3; }
    else { cp = ((c & 7) << 18) | ((b[i + 1] & 63) << 12) | ((b[i + 2] & 63) << 6) | (b[i + 3] & 63); i += 4; }
    s += String.fromCodePoint(cp);
  }
  return s;
}

// ── ZIP records ───────────────────────────────────────────────────────────────────────────────

const FLAG_UTF8 = 0x0800;
// fixed date 1 Jan 2026 00:00 (DOS format) — the date of each entry is not used by the app
const DOS_TIME = 0;
const DOS_DATE = ((2026 - 1980) << 9) | (1 << 5) | 1;

function u16(v: DataView, at: number, n: number) { v.setUint16(at, n, true); }
function u32(v: DataView, at: number, n: number) { v.setUint32(at, n >>> 0, true); }

/** Local file header (30 bytes + name) for a stored file whose CRC and size are already known. */
export function localHeader(name: Uint8Array, crc: number, size: number): Uint8Array {
  const b = new Uint8Array(30 + name.length);
  const v = new DataView(b.buffer);
  u32(v, 0, 0x04034b50); u16(v, 4, 20); u16(v, 6, FLAG_UTF8); u16(v, 8, 0);
  u16(v, 10, DOS_TIME); u16(v, 12, DOS_DATE); u32(v, 14, crc); u32(v, 18, size); u32(v, 22, size);
  u16(v, 26, name.length); u16(v, 28, 0);
  b.set(name, 30);
  return b;
}

export interface ZipEntry { name: Uint8Array; crc: number; size: number; offset: number }

/** Central directory (one record per entry) + end record — written after the last file. */
export function centralDirectory(entries: ZipEntry[], cdOffset: number): Uint8Array {
  const parts: Uint8Array[] = [];
  let cdSize = 0;
  for (const e of entries) {
    const b = new Uint8Array(46 + e.name.length);
    const v = new DataView(b.buffer);
    u32(v, 0, 0x02014b50); u16(v, 4, 20); u16(v, 6, 20); u16(v, 8, FLAG_UTF8); u16(v, 10, 0);
    u16(v, 12, DOS_TIME); u16(v, 14, DOS_DATE); u32(v, 16, e.crc); u32(v, 20, e.size); u32(v, 24, e.size);
    u16(v, 28, e.name.length); u16(v, 30, 0); u16(v, 32, 0); u16(v, 34, 0); u16(v, 36, 0); u32(v, 38, 0);
    u32(v, 42, e.offset);
    b.set(e.name, 46);
    parts.push(b);
    cdSize += b.length;
  }
  const end = new Uint8Array(22);
  const v = new DataView(end.buffer);
  u32(v, 0, 0x06054b50); u16(v, 4, 0); u16(v, 6, 0); u16(v, 8, entries.length); u16(v, 10, entries.length);
  u32(v, 12, cdSize); u32(v, 16, cdOffset); u16(v, 20, 0);
  parts.push(end);
  const out = new Uint8Array(cdSize + 22);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

/** Reads a local header from its first 30 bytes (+ name bytes when given). null = no more files (central directory reached). */
export function readLocalHead(fixed: Uint8Array): { size: number; crc: number; nameLength: number; extraLength: number } | null {
  if (fixed.length < 30) return null;
  const v = new DataView(fixed.buffer, fixed.byteOffset, fixed.byteLength);
  const sig = v.getUint32(0, true);
  if (sig !== 0x04034b50) return null;
  const flags = v.getUint16(6, true);
  const method = v.getUint16(8, true);
  if (method !== 0 || flags & 0x0008) throw new Error('not-our-zip');
  return { crc: v.getUint32(14, true), size: v.getUint32(18, true), nameLength: v.getUint16(26, true), extraLength: v.getUint16(28, true) };
}

/** Where an entry of the backup goes; null = not a name this app writes (ignored — never written outside the app). */
export function entryKind(name: string): { kind: 'db' | 'info' } | { kind: 'attachment'; file: string } | null {
  if (name === DB_ENTRY) return { kind: 'db' };
  if (name === INFO_ENTRY) return { kind: 'info' };
  if (name.startsWith(ATTACH_PREFIX)) {
    const file = name.slice(ATTACH_PREFIX.length);
    if (file && !file.includes('/') && !file.includes('\\') && file !== '.' && file !== '..') return { kind: 'attachment', file };
  }
  return null;
}

export function parseBackupInfo(text: string): BackupInfo | null {
  try {
    const o = JSON.parse(text) as Partial<BackupInfo>;
    return o && o.app === 'InvestSuite' && typeof o.docDir === 'string' ? (o as BackupInfo) : null;
  } catch {
    return null;
  }
}

/** "InvestSuite-backup-2026-11-30-1615.zip" (plain letters — every share target accepts it). */
export function backupFileName(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `InvestSuite-backup-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.zip`;
}

/** 86 MB / 740 KB / 12 B */
export function sizeText(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${Math.round((bytes / (1024 * 1024)) * 10) / 10} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

/** Free space the backup needs: the files themselves + headers + a 10 % margin. */
export function neededSpace(totalBytes: number, files: number): number {
  return Math.ceil((totalBytes + (files + 2) * 200) * 1.1) + 1024 * 1024;
}
