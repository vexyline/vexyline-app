/**
 * A SHARED LINK'S PICTURE (round 145). A link pasted into X, Telegram, Slack… shows a picture (the
 * host's card, round 144) — a photo shows itself, but an app, a document or a 3D model only had the
 * site's picture. Now the device draws one when the link is made: the entry's title, a line of it and
 * what it is, in Vexyline's colours, 1200 × 630 (what X shows whole). Uploaded with the link
 * (shareExtra → extra.card) and named by the host's card page.
 *
 * Drawn with Skia off screen. On phones (round 146) the words are set as paragraphs with the system's
 * fonts — shaped, any script, right-to-left titles set from the right, emoji kept. On the web the only
 * font is Inter, so there a title in a script it lacks gets no picture (the site's is used) rather
 * than a wrong one. The words on the picture besides the title are English, like the site's own card.
 */
import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';
import { Skia, ImageFormat, TileMode, TextDirection, TextAlign } from '@shopify/react-native-skia';
import { whenSkiaReady, skiaReady } from '../../ui/skiaGate';
import { skiaFont } from '../../ui/skiaFonts';
import { uploadFile } from '../server/blobs';
import { entryText, textInFile } from '../../utils/entryText';

export const CARD_W = 1200;
export const CARD_H = 630;

const KIND = { app: 'APP', document: 'DOCUMENT', note: 'NOTE', markdown: 'DOCUMENT', workspace: 'PROJECT', model3d: '3D MODEL', audio: 'RECORDING', video: 'VIDEO', workflow: 'WORKFLOW', canvas: 'CANVAS', game: 'GAME' };
/** What the picture says the entry is. Pure — tested. */
export const kindLabel = (type) => KIND[type] || 'SHARED';

const PICTOGRAPHS = /[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu;
/** Text the picture can draw: Latin, Cyrillic, Greek, digits and punctuation (emoji left out). Pure — tested. */
export function drawable(text) {
  const s = String(text || '').replace(PICTOGRAPHS, '').replace(/\s+/g, ' ').trim();
  return s && /^[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}\p{Script=Common}\p{Script=Inherited}]+$/u.test(s) ? s : null;
}

/** Joins a text's pieces: a piece that ends without punctuation gets " · " after it. Pure. */
const joinPieces = (parts) => parts.reduce((acc, p) => (!acc ? p : /[.!?:;,…]$/.test(acc) ? `${acc} ${p}` : `${acc} · ${p}`), '');

/** One line of a Markdown text, for under the title. Pure — tested. */
export function plainLine(md, n = 150) {
  let fence = false;
  const out = [];
  for (const raw of String(md || '').split('\n')) {
    const l = raw.trim();
    if (/^(```|~~~)/.test(l)) { fence = !fence; continue; }
    if (fence || !l || l.startsWith('|') || /^[-=*_#> ]+$/.test(l)) continue;
    const piece = l.replace(/^[#> ]+/, '').replace(/^([-*+]|\d{1,3}\.)\s+/, '').replace(/\]\([^)]*\)/g, ']').replace(/[*_`~[\]]/g, '').replace(/\s+/g, ' ').trim();
    if (piece) out.push(piece);
    if (joinPieces(out).length > n) break;
  }
  const s = joinPieces(out);
  return s.length <= n ? s : `${s.slice(0, n - 1).trimEnd()}…`;
}

/** Words into at most `max` lines of `width`; the last ends with … when something is left out. Pure — tested. */
export function wrap(text, width, measure, max = 2) {
  const words = String(text).split(' ').filter(Boolean);
  const lines = [];
  let cur = '';
  let cut = false;
  for (let i = 0; i < words.length && !cut; i++) {
    const next = cur ? `${cur} ${words[i]}` : words[i];
    if (measure(next) <= width) { cur = next; continue; }
    if (cur) { lines.push(cur); cur = ''; }
    if (lines.length === max) { cut = true; break; }
    let piece = words[i];   // one word wider than the line: as much of it as fits
    while (piece.length > 1 && measure(piece) > width) piece = piece.slice(0, -1);
    cur = piece;
    if (piece !== words[i]) cut = true;
  }
  if (cur) { if (lines.length < max) lines.push(cur); else cut = true; }
  if (cut && lines.length) {
    let last = lines[lines.length - 1];
    // Whole words go first; letters only when one word is all there is.
    while (last && measure(`${last}…`) > width) last = last.includes(' ') ? last.slice(0, last.lastIndexOf(' ')).trimEnd() : last.slice(0, -1);
    lines[lines.length - 1] = `${last.replace(/[\s,;:·—–-]+$/, '')}…`;
  }
  return lines;
}

/** Phones set text with the system's fonts (any script); the web has Inter alone. */
export const SHAPED = Platform.OS !== 'web';

const RTL = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/;
/** Is the text written from the right (Hebrew, Arabic, Persian…)? By its first strong letter. Pure — tested. */
export function isRtl(text) {
  const m = /[\p{L}]/u.exec(String(text || ''));
  return !!m && RTL.test(m[0]);
}

/** Any text, tidied for one line of a picture (set by a shaper). Pure — tested. */
const anyText = (text) => String(text || '').replace(/\s+/g, ' ').trim() || null;

/** What goes on an entry's picture, or null when it should have none (a photo, a script the web can't set).
 *  `shaped`: set with a shaper and fonts for every script (phones). Pure — tested. */
export function cardText(a, { shaped = SHAPED } = {}) {
  if (!a || a.type === 'image') return null;
  const fit = shaped ? anyText : drawable;
  const title = fit(a.title);
  if (!title) return null;
  const line = a.type === 'app' ? 'An app — open it in your browser, no account needed.'
    : a.type === 'model3d' ? 'A 3D model — turn it around in your browser.'
      : fit(plainLine(a.content || a.text || '')) || 'Open it in your browser — no account needed.';
  return { kind: kindLabel(a.type), title, line };
}

/** The picture as PNG base64 (Skia, off screen). `fonts` (a typeface provider) sets the words as
 *  shaped paragraphs from those fonts — what the tests use; phones use the system's own. */
export async function drawCard({ kind, title, line }, { fonts = null, families = [] } = {}) {
  // On the web Skia may still be arriving (or never come): a link never waits long for its picture.
  if (!skiaReady()) await Promise.race([whenSkiaReady(), new Promise((r) => setTimeout(r, 5000))]);
  if (!skiaReady()) return null;
  const surface = Skia.Surface.Make(CARD_W, CARD_H);
  if (!surface) return null;
  const cv = surface.getCanvas();
  const paint = (hex) => { const p = Skia.Paint(); p.setAntiAlias(true); p.setColor(Skia.Color(hex)); return p; };
  cv.drawRect(Skia.XYWHRect(0, 0, CARD_W, CARD_H), paint('#0c0c0f'));
  // Two soft lights in the brand's colours.
  const glow = (x, y, r, hex) => {
    const p = Skia.Paint(); p.setAntiAlias(true);
    p.setShader(Skia.Shader.MakeRadialGradient(Skia.Point(x, y), r, [Skia.Color(hex), Skia.Color('#0c0c0f00')], null, TileMode.Clamp));
    cv.drawRect(Skia.XYWHRect(0, 0, CARD_W, CARD_H), p);
  };
  glow(1080, 60, 560, '#00E5A048');
  glow(90, 690, 520, '#7B6EF640');
  const PAD = 84;
  const kindFont = skiaFont(28, '600');
  const titleFont = skiaFont(74, '600');
  const lineFont = skiaFont(34, '400');
  const footFont = skiaFont(30, '600');
  const small = skiaFont(26, '400');
  cv.drawText(kind, PAD, PAD + 26, paint('#00E5A0'), kindFont);
  if (SHAPED || fonts) {
    // Paragraphs: shaped, any script, a right-to-left title set from the right, … where it is cut.
    const para = (text, size, weight, color, maxLines) => {
      const rtl = isRtl(text);
      const b = Skia.ParagraphBuilder.Make({ maxLines, ellipsis: '…', textDirection: rtl ? TextDirection.RTL : TextDirection.LTR, textAlign: rtl ? TextAlign.Right : TextAlign.Left }, fonts || undefined);
      b.pushStyle({ color: Skia.Color(color), fontSize: size, fontStyle: { weight }, heightMultiplier: 1.12, ...(families.length ? { fontFamilies: families } : {}) });
      b.addText(text);
      const p = b.build();
      p.layout(CARD_W - PAD * 2);
      return p;
    };
    const tp = para(title, 74, 600, '#F2F3F5', 2);
    let y = PAD + 26 + 34;
    tp.paint(cv, PAD, y);
    y += tp.getHeight() + 30;
    const lp = para(line, 34, 400, '#A3A9B4', tp.getLineMetrics().length > 1 ? 1 : 2);
    lp.paint(cv, PAD, y);
  } else {
    const tl = wrap(title, CARD_W - PAD * 2, (s) => titleFont.getTextWidth(s), 2);
    let y = PAD + 26 + 40 + 74;
    for (const l of tl) { cv.drawText(l, PAD, y, paint('#F2F3F5'), titleFont); y += 88; }
    const ll = wrap(line, CARD_W - PAD * 2, (s) => lineFont.getTextWidth(s), tl.length > 1 ? 1 : 2);
    y += 10;
    for (const l of ll) { cv.drawText(l, PAD, y, paint('#A3A9B4'), lineFont); y += 46; }
  }
  // The foot: where it is from (text, not a logo).
  const fy = CARD_H - PAD + 10;
  cv.drawCircle(PAD + 9, fy - 10, 9, paint('#00E5A0'));
  cv.drawText('vexyline.com', PAD + 30, fy, paint('#E6E8EB'), footFont);
  const made = 'Made with Vexyline';
  cv.drawText(made, CARD_W - PAD - small.getTextWidth(made), fy, paint('#8A8F99'), small);
  surface.flush?.();
  return surface.makeImageSnapshot().encodeToBase64(ImageFormat.PNG, 100);
}

// Round 147: the last picture drawn for an entry (this session) — the share panel shows it.
const drawn = new Map();
/** The local file of the picture last drawn for this entry, or null. */
export const cardPreview = (id) => drawn.get(id) || null;

const hashOf = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h.toString(36); };

/** The entry's picture uploaded to the host → { hash, mime } or null (never in the way of the link). */
export async function shareCard(host, a) {
  try {
    // An imported document's words are in its own file (round 147).
    const text = cardText(textInFile(a) ? { ...a, content: ((await entryText(a)) || '').slice(0, 4000) } : a);
    if (!text) return null;
    const b64 = await drawCard(text);
    if (!b64) return null;
    const stamp = hashOf(`${text.kind}|${text.title}|${text.line}`);
    const f = new File(Paths.cache, `share-card-${String(a.id).replace(/[^\w-]/g, '').slice(0, 40)}-${stamp}.png`);
    if (f.exists) f.delete();
    f.create();
    f.write(b64, { encoding: 'base64' });
    const blob = await uploadFile(host, f.uri, 'image/png', { stamp });
    if (blob?.hash) drawn.set(a.id, f.uri);
    return blob?.hash ? { hash: blob.hash, mime: 'image/png' } : null;
  } catch (e) {
    console.warn('[share] no picture for the link', e?.message);
    return null;
  }
}
