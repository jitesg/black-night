/** Node stand-in for expo-file-system (new File / Directory / Paths API) — used by scripts/test_backup_zip.ts only. */
import * as fs from 'node:fs';
import * as path from 'node:path';

export const ROOT = { doc: '', cache: '', free: 1e12 };
const toPath = (uri: string) => uri.replace(/^file:\/\//, '');
const join = (parts: (string | File | Directory)[]) => {
  const s = parts.map((p) => (typeof p === 'string' ? p : p.uri));
  let out = s[0];
  for (const x of s.slice(1)) out = out.replace(/\/?$/, '/') + x.replace(/^\//, '');
  return out;
};

class Handle {
  private fd: number; offset = 0;
  constructor(p: string) { this.fd = fs.openSync(p, 'r+'); }
  readBytes(n: number) { const b = Buffer.alloc(n); const r = fs.readSync(this.fd, b, 0, n, this.offset); this.offset += r; return new Uint8Array(b.subarray(0, r)); }
  writeBytes(b: Uint8Array) { fs.writeSync(this.fd, b, 0, b.length, this.offset); this.offset += b.length; }
  close() { fs.closeSync(this.fd); }
  get size() { return fs.fstatSync(this.fd).size; }
}

export class File {
  uri: string;
  constructor(...parts: (string | File | Directory)[]) { this.uri = join(parts); }
  get name() { return path.basename(toPath(this.uri)); }
  get exists() { return fs.existsSync(toPath(this.uri)) && fs.statSync(toPath(this.uri)).isFile(); }
  get size() { return fs.statSync(toPath(this.uri)).size; }
  create() { fs.mkdirSync(path.dirname(toPath(this.uri)), { recursive: true }); fs.writeFileSync(toPath(this.uri), ''); }
  delete() { fs.rmSync(toPath(this.uri)); }
  open() { return new Handle(toPath(this.uri)); }
  copy(d: File) { fs.copyFileSync(toPath(this.uri), toPath(d.uri)); }
}
export class Directory {
  uri: string;
  constructor(...parts: (string | File | Directory)[]) { this.uri = join(parts).replace(/\/?$/, '/'); }
  get exists() { return fs.existsSync(toPath(this.uri)); }
  create() { fs.mkdirSync(toPath(this.uri), { recursive: true }); }
  delete() { fs.rmSync(toPath(this.uri), { recursive: true, force: true }); }
  list() {
    return fs.readdirSync(toPath(this.uri)).map((n) => {
      const full = this.uri + n;
      return fs.statSync(toPath(full)).isDirectory() ? new Directory(full) : new File(full);
    });
  }
}
export const Paths = {
  get cache() { return new Directory(ROOT.cache); },
  get availableDiskSpace() { return ROOT.free; },
};
