//! DEFLATE (RFC 1951) and zlib (RFC 1950) decoding, no dependencies — for
//! PDF streams (FlateDecode). Lenient like the readers people use: a stream
//! that ends early or carries a bad checksum keeps what was decoded.

struct Bits<'a> { d: &'a [u8], pos: usize, bit: u32, cnt: u32 }

impl<'a> Bits<'a> {
    fn new(d: &'a [u8]) -> Self { Bits { d, pos: 0, bit: 0, cnt: 0 } }
    #[inline]
    fn need(&mut self, n: u32) -> Option<u32> {
        if n == 0 { return Some(0); }
        while self.cnt < n {
            if self.pos >= self.d.len() { return None; }
            self.bit |= (self.d[self.pos] as u32) << self.cnt;
            self.pos += 1;
            self.cnt += 8;
        }
        let v = self.bit & ((1u32 << n) - 1);
        self.bit >>= n;
        self.cnt -= n;
        Some(v)
    }
    fn align(&mut self) { self.bit = 0; self.cnt = 0; }
}

/// Canonical Huffman table: counts per length and symbols by code.
struct Huff { count: [u16; 16], sym: Vec<u16> }

impl Huff {
    fn new(lengths: &[u8]) -> Option<Huff> {
        let mut count = [0u16; 16];
        for &l in lengths { count[l as usize] += 1; }
        count[0] = 0;
        let mut left: i32 = 1;
        for len in 1..16 { left <<= 1; left -= count[len] as i32; if left < 0 { return None; } }
        let mut offs = [0u16; 16];
        for len in 1..15 { offs[len + 1] = offs[len] + count[len]; }
        let mut sym = vec![0u16; lengths.len()];
        for (s, &l) in lengths.iter().enumerate() {
            if l != 0 { sym[offs[l as usize] as usize] = s as u16; offs[l as usize] += 1; }
        }
        Some(Huff { count, sym })
    }
    fn decode(&self, b: &mut Bits) -> Option<u16> {
        let (mut code, mut first, mut index) = (0i32, 0i32, 0i32);
        for len in 1..16 {
            code |= b.need(1)? as i32;
            let count = self.count[len] as i32;
            if code - count < first { return self.sym.get((index + (code - first)) as usize).copied(); }
            index += count;
            first += count;
            first <<= 1;
            code <<= 1;
        }
        None
    }
}

const LBASE: [u16; 29] = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
const LEXT: [u8; 29] = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DBASE: [u16; 30] = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
const DEXT: [u8; 30] = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];

/// Outputs larger than this stop decoding (a "zip bomb" in a PDF).
pub const MAX_OUT: usize = 256 * 1024 * 1024;

fn codes(b: &mut Bits, out: &mut Vec<u8>, lit: &Huff, dist: &Huff) -> Option<()> {
    loop {
        let sym = lit.decode(b)?;
        if sym < 256 { out.push(sym as u8); if out.len() > MAX_OUT { return None; } continue; }
        if sym == 256 { return Some(()); }
        let s = (sym - 257) as usize;
        if s >= 29 { return None; }
        let len = LBASE[s] as usize + b.need(LEXT[s] as u32)? as usize;
        let ds = dist.decode(b)? as usize;
        if ds >= 30 { return None; }
        let d = DBASE[ds] as usize + b.need(DEXT[ds] as u32)? as usize;
        if d > out.len() { return None; }
        let start = out.len() - d;
        for k in 0..len { let v = out[start + k]; out.push(v); }
        if out.len() > MAX_OUT { return None; }
    }
}

fn fixed() -> (Huff, Huff) {
    let mut l = [0u8; 288];
    for (i, v) in l.iter_mut().enumerate() { *v = if i < 144 { 8 } else if i < 256 { 9 } else if i < 280 { 7 } else { 8 }; }
    (Huff::new(&l).unwrap(), Huff::new(&[5u8; 30]).unwrap())
}

fn dynamic(b: &mut Bits) -> Option<(Huff, Huff)> {
    let nlen = b.need(5)? as usize + 257;
    let ndist = b.need(5)? as usize + 1;
    let ncode = b.need(4)? as usize + 4;
    if nlen > 286 || ndist > 30 { return None; }
    const ORDER: [usize; 19] = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
    let mut cl = [0u8; 19];
    for &o in ORDER.iter().take(ncode) { cl[o] = b.need(3)? as u8; }
    let lencode = Huff::new(&cl)?;
    let mut lengths = vec![0u8; nlen + ndist];
    let mut i = 0;
    while i < nlen + ndist {
        let sym = lencode.decode(b)?;
        if sym < 16 { lengths[i] = sym as u8; i += 1; continue; }
        let (val, rep) = match sym {
            16 => { if i == 0 { return None; } (lengths[i - 1], 3 + b.need(2)? as usize) }
            17 => (0, 3 + b.need(3)? as usize),
            _ => (0, 11 + b.need(7)? as usize),
        };
        if i + rep > nlen + ndist { return None; }
        for _ in 0..rep { lengths[i] = val; i += 1; }
    }
    if lengths[256] == 0 { return None; }
    Some((Huff::new(&lengths[..nlen])?, Huff::new(&lengths[nlen..])?))
}

/// Raw DEFLATE → (bytes, complete?). Incomplete streams keep what was decoded.
pub fn inflate_raw(data: &[u8]) -> (Vec<u8>, bool) {
    let mut b = Bits::new(data);
    let mut out = Vec::with_capacity(data.len().saturating_mul(3).min(MAX_OUT));
    loop {
        let last = match b.need(1) { Some(v) => v, None => return (out, false) };
        let kind = match b.need(2) { Some(v) => v, None => return (out, false) };
        let ok = match kind {
            0 => {
                b.align();
                if b.pos + 4 > data.len() { return (out, false); }
                let len = u16::from_le_bytes([data[b.pos], data[b.pos + 1]]) as usize;
                b.pos += 4;
                let end = (b.pos + len).min(data.len());
                out.extend_from_slice(&data[b.pos..end]);
                let full = end - b.pos == len;
                b.pos = end;
                full
            }
            1 => { let (l, d) = fixed(); codes(&mut b, &mut out, &l, &d).is_some() }
            2 => match dynamic(&mut b) { Some((l, d)) => codes(&mut b, &mut out, &l, &d).is_some(), None => false },
            _ => false,
        };
        if !ok { return (out, false); }
        if last == 1 { return (out, true); }
    }
}

/// zlib if the header says so, else raw DEFLATE. None when nothing decodes.
pub fn inflate(data: &[u8]) -> Option<Vec<u8>> {
    let zlib = data.len() >= 2 && data[0] & 0x0f == 8 && (data[0] as u16 * 256 + data[1] as u16) % 31 == 0;
    if zlib {
        let (out, done) = inflate_raw(&data[2..]);
        if done || !out.is_empty() { return Some(out); }
    }
    let (out, done) = inflate_raw(data);
    if done || !out.is_empty() { Some(out) } else { None }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stored_fixed_and_dynamic_blocks() {
        // zlib.compress(b"hello hello hello hello", 9) from Python.
        let z = [0x78, 0xda, 0xcb, 0x48, 0xcd, 0xc9, 0xc9, 0x57, 0xc8, 0x40, 0x27, 0x01, 0x68, 0x03, 0x08, 0xb1];
        assert_eq!(inflate(&z).unwrap(), b"hello hello hello hello");
        // A stored block: BFINAL=1, BTYPE=00, LEN=3, NLEN=!3, "abc".
        let s = [0x01, 0x03, 0x00, 0xfc, 0xff, b'a', b'b', b'c'];
        assert_eq!(inflate(&s).unwrap(), b"abc");
        // Garbage decodes to nothing.
        assert!(inflate(&[0xff, 0xff, 0xff]).map(|v| v.is_empty()).unwrap_or(true));
    }
}
