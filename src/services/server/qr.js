/**
 * QR codes for linking (round 31 L5 / L8): the matrix (qrcode-generator, pure
 * JS), a PNG of it to share as an image (Skia, off screen), and reading a
 * scanned code back into a pairing or invite link.
 */
import qrcode from 'qrcode-generator';
import { File, Paths } from 'expo-file-system';
import { Skia, ImageFormat } from '@shopify/react-native-skia';
import { parsePairLink, parseInviteLink, extractLink } from './pairLink';
import { skiaReady } from '../../ui/skiaGate';
import { t } from '../../i18n';

/** text → boolean[][] (true = dark), error correction M (H when a mark covers the middle — round 98). */
export function qrMatrix(text, level = 'M') {
  const q = qrcode(0, level);
  q.addData(String(text || ''));
  q.make();
  const n = q.getModuleCount();
  return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => q.isDark(r, c)));
}

/** The dark modules as one SVG path (rows of runs) — for react-native-svg. */
export function qrPath(matrix) {
  let d = '';
  matrix.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      if (!row[x]) { x++; continue; }
      const start = x;
      while (x < row.length && row[x]) x++;
      d += `M${start} ${y}h${x - start}v1h${start - x}z`;
    }
  });
  return d;
}

/** A PNG file of the code (white margin, black modules) → file uri. */
export function qrPngFile(text, { px = 768, name = 'vexyline-link' } = {}) {
  // Round 143: on the web, Skia may not have arrived yet (ui/skiaGate) — touching it now would break it.
  if (!skiaReady()) throw new Error(t('common.stillLoading', 'Still loading — try again in a moment.'));
  const m = qrMatrix(text);
  const quiet = 4;
  const cells = m.length + quiet * 2;
  const cell = Math.max(2, Math.floor(px / cells));
  const size = cell * cells;
  const surface = Skia.Surface.Make(size, size);
  if (!surface) throw new Error('could not draw the QR code');
  const cv = surface.getCanvas();
  const white = Skia.Paint(); white.setColor(Skia.Color('#ffffff'));
  const black = Skia.Paint(); black.setColor(Skia.Color('#000000'));
  cv.drawRect(Skia.XYWHRect(0, 0, size, size), white);
  m.forEach((row, y) => row.forEach((dark, x) => {
    if (dark) cv.drawRect(Skia.XYWHRect((x + quiet) * cell, (y + quiet) * cell, cell, cell), black);
  }));
  const b64 = surface.makeImageSnapshot().encodeToBase64(ImageFormat.PNG, 100);
  const f = new File(Paths.cache, `${name}.png`);
  if (f.exists) f.delete();
  f.create();
  f.write(b64, { encoding: 'base64' });
  return f.uri;
}

/** What a scanned code is: { kind: 'pair' | 'invite', text } or null. */
export function readScanned(data) {
  const text = extractLink(data);
  if (parseInviteLink(text)) return { kind: 'invite', text };
  const p = parsePairLink(text);
  if (p?.code) return { kind: 'pair', text };
  return null;
}
