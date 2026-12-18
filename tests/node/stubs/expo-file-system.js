// expo-file-system's File/Directory/Paths API over node:fs, for tests.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'vx-fs-'));
const toPath = (uri) => String(uri).replace(/^file:\/\//, '');
const join = (parts) => path.join(...parts.map(p => toPath(p && p.uri ? p.uri : p)));

export const Paths = { document: { uri: `file://${ROOT}/documents` }, cache: { uri: `file://${ROOT}/cache` } };
// The app's documents and cache folders always exist on a device.
fs.mkdirSync(`${ROOT}/documents`, { recursive: true });
fs.mkdirSync(`${ROOT}/cache`, { recursive: true });

export class File {
  constructor(...parts) { this.path = join(parts); this.uri = `file://${this.path}`; }
  get exists() { return fs.existsSync(this.path) && fs.statSync(this.path).isFile(); }
  get size() { return this.exists ? fs.statSync(this.path).size : null; }
  get modificationTime() { return this.exists ? fs.statSync(this.path).mtimeMs : null; }
  // Like the DEVICE: no parent folder → "No such file or directory" (this stub
  // used to create parents silently, which hid that bug on phones).
  create() {
    if (!fs.existsSync(path.dirname(this.path))) throw new Error('java.io.IOException: No such file or directory');
    fs.writeFileSync(this.path, '');
  }
  write(content, opts) { fs.writeFileSync(this.path, typeof content === 'string' ? (opts?.encoding === 'base64' ? Buffer.from(content, 'base64') : content) : Buffer.from(content)); }
  async base64() { return fs.readFileSync(this.path).toString('base64'); }
  delete() { fs.rmSync(this.path, { force: true }); }
  copy(dest) { const target = dest instanceof Directory ? path.join(dest.path, path.basename(this.path)) : dest.path; fs.copyFileSync(this.path, target); }
  async bytes() { return new Uint8Array(fs.readFileSync(this.path)); }
  async text() { return fs.readFileSync(this.path, 'utf8'); }
  textSync() { return fs.readFileSync(this.path, 'utf8'); }
}

export class Directory {
  constructor(...parts) { this.path = join(parts); this.uri = `file://${this.path}`; }
  get exists() { return fs.existsSync(this.path) && fs.statSync(this.path).isDirectory(); }
  // One level, like the device (options such as `intermediates` not relied on).
  create() {
    if (!fs.existsSync(path.dirname(this.path))) throw new Error('java.io.IOException: No such file or directory');
    if (!fs.existsSync(this.path)) fs.mkdirSync(this.path);
  }
  delete() { fs.rmSync(this.path, { recursive: true, force: true }); }
  list() {
    return fs.readdirSync(this.path).map((n) => {
      const p = path.join(this.path, n);
      return fs.statSync(p).isDirectory() ? new Directory(p) : new File(p);
    });
  }
}

export const __root = ROOT;
