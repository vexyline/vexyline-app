/**
 * Round 143 — the long run goes on (18 Dec): the web app's first screen no longer waits for CanvasKit
 * (Skia's 7.8 MB of WebAssembly). It loads beside the app; every Skia drawing waits for it in its place
 * (ui/skiaGate: withSkia / whenSkiaReady), and nothing touches Skia before — its object is made once,
 * from the CanvasKit there at that moment.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ok = (m) => console.log('  ✓', m);
const root = process.cwd();
const src = (p) => fs.readFileSync(`${root}/${p}`, 'utf8');

{
  const G = await import('../../src/ui/skiaGate.js');
  assert.equal(G.skiaReady(), true, 'phones: ready from the start (Skia is native)');
  G.__setSkiaReady(false);
  let done = false;
  const p = G.whenSkiaReady().then(() => { done = true; });
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(done, false, 'a Skia job waits');
  G.markSkiaReady();
  await p;
  assert.equal(done, true);
  assert.equal(G.skiaReady(), true);
  await G.whenSkiaReady();
  assert.equal(typeof G.withSkia(function X() { return null; }), 'function');
  ok('the web waits for Skia in one place: ready marks it, waiting jobs go on; phones are ready from the start');
}

{
  const idx = src('index.js');
  assert.match(idx, /\nregisterRootComponent\(App\);\n/, 'the app registers at once');
  assert.doesNotMatch(idx, /finally\(\(\) => registerRootComponent/, 'no longer after CanvasKit');
  const ld = src('src/platform/loadSkia.web.js');
  assert.match(ld, /\.then\(\(\) => markSkiaReady\(\)\);/, 'ready once CanvasKit and the fonts are in');
  ok('the first screen comes with the app\'s script alone; CanvasKit arrives beside it');
}

{
  // Every module that uses Skia is known and waits for it — a new one must be gated too.
  const files = [];
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.js$/.test(e.name)) files.push(p); } };
  walk(`${root}/src`);
  const users = files.filter((f) => /from '@shopify\/react-native-skia'/.test(fs.readFileSync(f, 'utf8'))).map((f) => path.relative(root, f)).sort();
  const GATED = {
    'src/components/chat/VoiceWave.js': [/export default memo\(withSkia\(VoiceWave,/],
    'src/components/audio/WaveStrip.js': [/export default memo\(withSkia\(WaveStrip,/],
    'src/components/ui/ColorPicker.js': [/export const Track = withSkia\(TrackDrawn,/, /export default withSkia\(ColorPicker,/],
    'src/components/notebook/GraphView.js': [/export const SkiaWarmup = withSkia\(SkiaWarmupDrawn\);/, /export default withSkia\(GraphView,/],
    'src/components/room/bubble/ImageDraw.js': [/export const AnnotationOverlay = memo\(withSkia\(function AnnotationOverlay/, /export default withSkia\(ImageDraw,/],
    'src/engine/CanvasApp.js': [/export default withSkia\(CanvasApp,/],
    'src/screens/room/CallScreen.js': [/const GlassEdge = withSkia\(function GlassEdge/, /<GlassEdge color=\{color\} solid=\{solid\} width=\{width\} \/>/],
    'src/services/server/qr.js': [/if \(!skiaReady\(\)\) throw new Error\(t\('common\.stillLoading'/],
    'src/services/media/mask.js': [/if \(!skiaReady\(\)\) return null;/],
    // Round 145: the picture a shared link carries — waits a moment for Skia, or goes without.
    'src/services/share/shareCard.js': [/if \(!skiaReady\(\)\) await Promise\.race\(\[whenSkiaReady\(\), new Promise\(\(r\) => setTimeout\(r, 5000\)\)\]\);\n  if \(!skiaReady\(\)\) return null;/],
    'src/services/media/maskEffect.js': [/applyMaskEffect\([^\n]*\{\n  await whenSkiaReady\(\);/, /renderMarked\([^\n]*\{\n  await whenSkiaReady\(\);/],
    // Used only from the gated ones above (and the loader, after CanvasKit is in):
    'src/engine/skiaDraw.js': [], 'src/ui/skiaFonts.js': [],
  };
  assert.deepEqual(users, Object.keys(GATED).sort(), 'a module that uses Skia: gate it (ui/skiaGate) and list it here');
  for (const [f, res] of Object.entries(GATED)) for (const re of res) assert.match(src(f), re, f);
  for (const f of ['src/engine/skiaDraw.js']) assert.deepEqual(files.filter((x) => new RegExp(`from '[./]+/${path.basename(f, '.js')}'`).test(fs.readFileSync(x, 'utf8'))).map((x) => path.relative(root, x)), ['src/engine/CanvasApp.js'], 'skiaDraw only through the gated CanvasApp');
  ok('every Skia drawing waits in its place (voice waves, audio strips, colour pickers, the Library graph, the image editor, canvas apps, the call\'s glass); jobs wait or refuse');
}
