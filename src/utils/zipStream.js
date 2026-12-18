/**
 * A ZIP written AS IT GOES (round 55): each file is read and written in 192 KB pieces
 * (stored, not compressed — pictures are compressed already), its CRC computed on the way,
 * sizes in a data descriptor after it. A dataset of hundreds of photos never sits in memory.
 *
 *   const z = new ZipWriter(sink);          // sink.write(Uint8Array)
 *   await z.addStream('a.jpg', reader);     // reader(): Uint8Array | null (next piece, null at the end)
 *   z.addBytes('a.txt', bytes);
 *   z.finish();                             // the central directory
 *
 * Pure (a sink and readers come in) — tested on Node against a real unzip.
 */
const TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(bytes, crc = 0) {
  let c = (crc ^ 0xFFFFFFFF) >>> 0;
  for (let i = 0; i < bytes.length; i++) c = TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

const utf8 = (s) => (typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(s) : Uint8Array.from(unescape(encodeURIComponent(s)), ch => ch.charCodeAt(0)));

function dosTime(d = new Date()) {
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2);
  const date = ((Math.max(1980, d.getFullYear()) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  return { time, date };
}

class Buf {
  constructor(n) { this.b = new Uint8Array(n); this.v = new DataView(this.b.buffer); this.o = 0; }
  u16(x) { this.v.setUint16(this.o, x, true); this.o += 2; return this; }
  u32(x) { this.v.setUint32(this.o, x >>> 0, true); this.o += 4; return this; }
  bytes(x) { this.b.set(x, this.o); this.o += x.length; return this; }
}

export class ZipWriter {
  constructor(sink) { this.sink = sink; this.offset = 0; this.entries = []; this.names = new Set(); this.when = dosTime(); }

  _out(b) { this.sink.write(b); this.offset += b.length; }

  /** A name not used yet in this zip ("a.jpg" → "a-2.jpg"). */
  unique(name) {
    let n = String(name).replace(/^\/+/, '').replace(/\\/g, '/');
    if (!this.names.has(n)) { this.names.add(n); return n; }
    const dot = n.lastIndexOf('.');
    const [stem, ext] = dot > n.lastIndexOf('/') ? [n.slice(0, dot), n.slice(dot)] : [n, ''];
    for (let i = 2; ; i++) { const c = `${stem}-${i}${ext}`; if (!this.names.has(c)) { this.names.add(c); return c; } }
  }

  _header(nameBytes) {
    const h = new Buf(30 + nameBytes.length);
    h.u32(0x04034b50).u16(20).u16(0x0808).u16(0).u16(this.when.time).u16(this.when.date)
      .u32(0).u32(0).u32(0).u16(nameBytes.length).u16(0).bytes(nameBytes);
    return h.b;
  }

  /** A file from pieces: reader() → the next Uint8Array, or null when done. Names are taken as given (use unique()). */
  async addStream(name, reader) {
    const nameBytes = utf8(name);
    const start = this.offset;
    this._out(this._header(nameBytes));
    let crc = 0, size = 0;
    for (;;) {
      const piece = await reader();
      if (!piece || !piece.length) break;
      crc = crc32(piece, crc);
      size += piece.length;
      this._out(piece);
    }
    const d = new Buf(16).u32(0x08074b50).u32(crc).u32(size).u32(size);
    this._out(d.b);
    this.entries.push({ nameBytes, crc, size, start });
    return { name, size, crc };
  }

  addBytes(name, bytes) {
    let done = false;
    return this.addStream(name, async () => { if (done) return null; done = true; return bytes; });
  }

  addText(name, text) { return this.addBytes(name, utf8(String(text ?? ''))); }

  finish() {
    const cdStart = this.offset;
    for (const e of this.entries) {
      const c = new Buf(46 + e.nameBytes.length);
      c.u32(0x02014b50).u16(20).u16(20).u16(0x0808).u16(0).u16(this.when.time).u16(this.when.date)
        .u32(e.crc).u32(e.size).u32(e.size).u16(e.nameBytes.length).u16(0).u16(0).u16(0).u16(0).u32(0).u32(e.start).bytes(e.nameBytes);
      this._out(c.b);
    }
    const cdSize = this.offset - cdStart;
    const end = new Buf(22).u32(0x06054b50).u16(0).u16(0).u16(this.entries.length).u16(this.entries.length).u32(cdSize).u32(cdStart).u16(0);
    this._out(end.b);
    return { files: this.entries.length, bytes: this.offset };
  }
}

/** A reader over a file handle (expo-file-system FileHandle) in pieces. */
export function handleReader(handle, size, piece = 192 * 1024) {
  let left = size;
  return async () => {
    if (left <= 0) return null;
    const b = handle.readBytes(Math.min(piece, left));
    left -= b.length;
    if (!b.length) left = 0;
    return b;
  };
}
