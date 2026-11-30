/**
 * Backup with photos / PDF (owner, audit step 2). Run: node --experimental-strip-types --test scripts/test_backup_zip.ts
 * Runs the REAL createBackupZip / restoreBackup on temp folders (expo-file-system + database replaced by node stand-ins in
 * scripts/mocks/), checks the .zip with Python's zipfile (a standard unzip), damaged / foreign files, the old .db backup and
 * the path switch for a backup from another phone.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const here = path.dirname(new URL(import.meta.url).pathname);
const map: Record<string, string> = {
  'expo-file-system': pathToFileURL(path.join(here, 'mocks/expoFsMock.ts')).href,
  'expo-file-system/legacy': pathToFileURL(path.join(here, 'mocks/expoFsLegacyMock.ts')).href,
  '@/lib/db/database': pathToFileURL(path.join(here, 'mocks/backupDbMock.ts')).href,
  '@/lib/db/backupRepo': pathToFileURL(path.join(here, 'mocks/backupDbMock.ts')).href,
  sqliteDb: pathToFileURL(path.join(here, 'mocks/sqliteDbMock.ts')).href,
};
register('data:text/javascript,' + encodeURIComponent(
  `const MAP = ${JSON.stringify(map)};
   export async function resolve(s, c, next) {
     if (s === './database' && (c.parentURL || '').endsWith('/backupRepo.ts')) return { url: MAP.sqliteDb, shortCircuit: true };
     if (MAP[s]) return { url: MAP[s], shortCircuit: true };
     try { return await next(s, c); } catch (e) { if (s.startsWith('.') && !/\\.[a-z]+$/.test(s)) return next(s + '.ts', c); throw e; }
   }`,
));

const core = await import('../src/lib/backupZipCore.ts');
const fsMock = await import('./mocks/expoFsMock.ts');
const legacy = await import('./mocks/expoFsLegacyMock.ts');
const dbMock = await import('./mocks/backupDbMock.ts');
const { createBackupZip, restoreBackup, attachmentStats, BackupError } = await import('../src/lib/backupZip.ts');

const SQLITE = Buffer.concat([Buffer.from('SQLite format 3\0'), Buffer.alloc(4096, 7)]);

/** a fresh "phone": documents folder with a database + attachments, and a cache folder */
function phone(files: Record<string, Buffer>, dbBytes = SQLITE) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'isbk-'));
  const doc = `${base}/doc/`, cache = `${base}/cache/`;
  fs.mkdirSync(`${doc}SQLite`, { recursive: true });
  fs.mkdirSync(`${doc}attachments`, { recursive: true });
  fs.mkdirSync(cache, { recursive: true });
  fs.writeFileSync(`${doc}SQLite/investsuite.db`, dbBytes);
  for (const [n, b] of Object.entries(files)) fs.writeFileSync(`${doc}attachments/${n}`, b);
  legacy.setDocumentDirectory(`file://${doc}`);
  fsMock.ROOT.cache = `file://${cache}`;
  fsMock.ROOT.free = 1e12;
  dbMock.calls.length = 0;
  return { doc, cache };
}

function pyZip(zipPath: string, code: string): string {
  return execFileSync('python3', ['-I', '-c', `import zipfile,sys,json\nz=zipfile.ZipFile(sys.argv[1])\n${code}`, zipPath], { encoding: 'utf8' }).trim();
}

const big = Buffer.alloc(700 * 1024 + 13); // more than two pieces (BACKUP_CHUNK = 256 KB)
for (let i = 0; i < big.length; i++) big[i] = (i * 31 + 7) & 255;
const files = { '1764500000000_photo.jpg': big, '1764500000001_aadesh.pdf': Buffer.from('%PDF-1.4 hello'), 'empty.txt': Buffer.alloc(0) };

test('crc32 matches the standard value', () => {
  assert.equal(core.crcEnd(core.crcUpdate(core.CRC_START, core.utf8Bytes('123456789'))), 0xcbf43926);
  assert.equal(core.utf8Text(core.utf8Bytes('मु0अ0सं0 ✓ 😀')), 'मु0अ0सं0 ✓ 😀');
});

test('backup = standard .zip with info + database + every attachment; a normal unzip reads it', async () => {
  const p = phone(files);
  assert.deepEqual(attachmentStats(), { files: 3, bytes: big.length + 14 });
  const steps: string[] = [];
  const r = await createBackupZip((d, t) => steps.push(`${d}/${t}`));
  assert.equal(r.files, 3);
  assert.deepEqual(steps, ['0/3', '1/3', '2/3', '3/3']);
  assert.ok(dbMock.calls.includes('checkpoint'));
  const zp = r.uri.replace('file://', '');
  assert.match(path.basename(zp), /^InvestSuite-backup-\d{4}-\d{2}-\d{2}-\d{4}\.zip$/);
  assert.equal(pyZip(zp, 'print(z.testzip())'), 'None');
  const names = pyZip(zp, 'print(json.dumps(sorted(z.namelist())))');
  assert.deepEqual(JSON.parse(names), ['attachments/1764500000000_photo.jpg', 'attachments/1764500000001_aadesh.pdf', 'attachments/empty.txt', 'info.json', 'investsuite.db']);
  assert.equal(pyZip(zp, "import hashlib\nprint(hashlib.md5(z.read('attachments/1764500000000_photo.jpg')).hexdigest())"),
    execFileSync('python3', ['-I', '-c', 'import hashlib,sys;print(hashlib.md5(open(sys.argv[1],"rb").read()).hexdigest())', `${p.doc}attachments/1764500000000_photo.jpg`], { encoding: 'utf8' }).trim());
  const info = JSON.parse(pyZip(zp, "print(z.read('info.json').decode())"));
  assert.equal(info.app, 'InvestSuite');
  assert.equal(info.files, 3);
  assert.equal(info.docDir, `file://${p.doc}`);
});

test('restore on another phone: data + files back, stored paths switched to the new folder', async () => {
  const a = phone(files, Buffer.concat([SQLITE, Buffer.from('OLD-PHONE-DATA')]));
  const { uri } = await createBackupZip();
  const zipCopy = path.join(os.tmpdir(), `isbk-${Date.now()}.zip`);
  fs.copyFileSync(uri.replace('file://', ''), zipCopy);

  const b = phone({ 'keep_me.jpg': Buffer.from('already here') });
  const steps: string[] = [];
  const res = await restoreBackup(`file://${zipCopy}`, (d, t) => steps.push(`${d}/${t}`));
  assert.deepEqual(res, { kind: 'zip', files: 3 });
  assert.equal(steps.at(-1), '3/3');
  assert.ok(fs.readFileSync(`${b.doc}SQLite/investsuite.db`).includes(Buffer.from('OLD-PHONE-DATA')));
  assert.ok(fs.readFileSync(`${b.doc}attachments/1764500000000_photo.jpg`).equals(big));
  assert.equal(fs.readFileSync(`${b.doc}attachments/keep_me.jpg`, 'utf8'), 'already here'); // nothing of this phone deleted
  assert.deepEqual(dbMock.calls, ['close', 'open', `rewrite file://${a.doc} -> file://${b.doc}`]);
  assert.ok(!fs.existsSync(`${b.cache}investsuite-restore`)); // temp folder cleaned
});

test('old .db backup still restores (data only)', async () => {
  const p = phone({});
  const old = path.join(os.tmpdir(), `isbk-old-${Date.now()}.db`);
  fs.writeFileSync(old, Buffer.concat([SQLITE, Buffer.from('OLD-DB-BACKUP')]));
  fs.writeFileSync(`${p.doc}SQLite/investsuite.db-wal`, 'stale');
  assert.deepEqual(await restoreBackup(`file://${old}`), { kind: 'db' });
  assert.ok(fs.readFileSync(`${p.doc}SQLite/investsuite.db`).includes(Buffer.from('OLD-DB-BACKUP')));
  assert.ok(!fs.existsSync(`${p.doc}SQLite/investsuite.db-wal`));
});

test('damaged or foreign file → error and the live data is NOT touched', async () => {
  phone(files);
  const { uri } = await createBackupZip();
  const zp = uri.replace('file://', '');
  const bad = Buffer.from(fs.readFileSync(zp));
  bad[bad.indexOf(Buffer.from('%PDF')) + 2] ^= 0xff; // one byte of the PDF changed
  const badPath = path.join(os.tmpdir(), `isbk-bad-${Date.now()}.zip`);
  fs.writeFileSync(badPath, bad);
  const p = phone({}, Buffer.concat([SQLITE, Buffer.from('LIVE')]));
  await assert.rejects(restoreBackup(`file://${badPath}`), (e: unknown) => e instanceof BackupError && e.code === 'damaged');
  assert.ok(fs.readFileSync(`${p.doc}SQLite/investsuite.db`).includes(Buffer.from('LIVE')));
  assert.deepEqual(dbMock.calls, []);

  const txt = path.join(os.tmpdir(), `isbk-txt-${Date.now()}.txt`);
  fs.writeFileSync(txt, 'hello world, not a backup');
  await assert.rejects(restoreBackup(`file://${txt}`), (e: unknown) => e instanceof BackupError && e.code === 'not-backup');
});

test('a name outside the app folders in a zip is never written (no "../")', () => {
  assert.equal(core.entryKind('attachments/../../evil.sh'), null);
  assert.equal(core.entryKind('../investsuite.db'), null);
  assert.equal(core.entryKind('attachments/'), null);
  assert.deepEqual(core.entryKind('attachments/a.jpg'), { kind: 'attachment', file: 'a.jpg' });
});

test('not enough free space → clear error before anything is written', async () => {
  const p = phone(files);
  fsMock.ROOT.free = 1000;
  await assert.rejects(createBackupZip(), (e: unknown) => e instanceof BackupError && e.code === 'no-space' && e.need > 1000);
  assert.deepEqual(fs.readdirSync(p.cache), []);
});

test('sizes and file name', () => {
  assert.equal(core.sizeText(86 * 1024 * 1024), '86 MB');
  assert.equal(core.sizeText(740 * 1024), '740 KB');
  assert.equal(core.backupFileName(new Date(2026, 10, 30, 16, 5)), 'InvestSuite-backup-2026-11-30-1605.zip');
});

test('path switch (real SQL on SQLite): only paths starting with the old folder, in every text column', async () => {
  const { mem } = await import('./mocks/sqliteDbMock.ts');
  const { rewriteStoredFilePaths } = await import('../src/lib/db/backupRepo.ts');
  const OLD = 'file:///data/user/0/app/files/', NEW = 'file:///data/user/10/app/files/';
  mem.exec(`CREATE TABLE module_attachments (id TEXT, uri TEXT, size INTEGER);
    CREATE TABLE knowledge_notes (id TEXT, attachment_uris TEXT, body TEXT);
    INSERT INTO module_attachments VALUES ('a', '${OLD}attachments/1_a.jpg', 5), ('b', 'content://other/x.pdf', 6);
    INSERT INTO knowledge_notes VALUES ('n', '["${OLD}attachments/2.pdf","${OLD}attachments/3.jpg"]', 'no path here');`);
  assert.equal(await rewriteStoredFilePaths(OLD, NEW), 2);
  assert.deepEqual(mem.prepare('SELECT uri FROM module_attachments ORDER BY id').all().map((r) => r.uri), [`${NEW}attachments/1_a.jpg`, 'content://other/x.pdf']);
  assert.equal(mem.prepare('SELECT attachment_uris FROM knowledge_notes').get()?.attachment_uris, `["${NEW}attachments/2.pdf","${NEW}attachments/3.jpg"]`);
  assert.equal(await rewriteStoredFilePaths(NEW, NEW), 0); // same phone → nothing
});
