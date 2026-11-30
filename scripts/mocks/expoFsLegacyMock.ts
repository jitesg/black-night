/** Node stand-in for expo-file-system/legacy — scripts/test_backup_zip.ts only. */
import * as fs from 'node:fs';

const toPath = (uri: string) => uri.replace(/^file:\/\//, '');
export const EncodingType = { Base64: 'base64', UTF8: 'utf8' } as const;
/** live binding — the test points it at a temp folder ("this phone's documents folder") */
export let documentDirectory = '';
export function setDocumentDirectory(d: string) { documentDirectory = d; }

export async function readAsStringAsync(uri: string, o: { position: number; length: number }) {
  const fd = fs.openSync(toPath(uri), 'r');
  const b = Buffer.alloc(o.length);
  const r = fs.readSync(fd, b, 0, o.length, o.position);
  fs.closeSync(fd);
  return b.subarray(0, r).toString('base64');
}
export async function deleteAsync(uri: string) { fs.rmSync(toPath(uri), { force: true }); }
export async function copyAsync(o: { from: string; to: string }) { fs.copyFileSync(toPath(o.from), toPath(o.to)); }
