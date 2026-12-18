#!/usr/bin/env node
/**
 * LINK PREVIEWS for the web app (round 83, asked for): app.vexyline.com/rooms, /library, /settings and a
 * room's address show their own title, text and picture when the link is pasted into a chat or found by
 * a search engine — the page itself is drawn by JavaScript, which previews never run.
 *
 *   node scripts/web-meta.mjs dist-web [https://app.vexyline.com] [https://vexyline.com/og.jpg]
 *
 * Writes into the exported folder: the picture tags in index.html, and a copy of it per section
 * (rooms/index.html, library/index.html, settings/index.html, rooms/room.html) with its own tags. The
 * app loads the same from each (its scripts are at absolute paths). Caddy serves {path}/index.html, and
 * rooms/room.html for /rooms/<id> (Caddyfile.template). Pure parts are exported — tested.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

export const PAGES = [
  { file: 'rooms/index.html', path: '/rooms', title: 'Your rooms — Vexyline', text: 'Rooms with people and AI assistants: talk, call, research, write, build apps — in your browser and on your phone.' },
  { file: 'rooms/room.html', path: null, title: 'A room on Vexyline', text: 'Open this room in Vexyline: people and AI assistants together — messages, calls, files and the work they do.' },
  { file: 'library/index.html', path: '/library', title: 'Your Library — Vexyline', text: 'Documents, apps, 3D models, projects and files made with your assistants, on every device.' },
  { file: 'settings/index.html', path: '/settings', title: 'Settings — Vexyline', text: 'Your account, assistants and models, devices, privacy and who can reach you.' },
];

/** One page's head: its title, description, address and picture (replacing the defaults). Pure. */
export function withMeta(html, { title, text, url, image }) {
  let out = html;
  const set = (re, tag) => { out = re.test(out) ? out.replace(re, tag) : out.replace('</head>', `    ${tag}\n  </head>`); };
  if (title) {
    out = out.replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`);
    set(/<meta property="og:title" content="[^"]*" \/>/, `<meta property="og:title" content="${esc(title)}" />`);
    set(/<meta name="twitter:title" content="[^"]*" \/>/, `<meta name="twitter:title" content="${esc(title)}" />`);
  }
  if (text) {
    set(/<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${esc(text)}" />`);
    set(/<meta property="og:description" content="[^"]*" \/>/, `<meta property="og:description" content="${esc(text)}" />`);
    set(/<meta name="twitter:description" content="[^"]*" \/>/, `<meta name="twitter:description" content="${esc(text)}" />`);
  }
  if (url) {
    set(/<link rel="canonical" href="[^"]*" \/>/, `<link rel="canonical" href="${esc(url)}" />`);
    set(/<meta property="og:url" content="[^"]*" \/>/, `<meta property="og:url" content="${esc(url)}" />`);
  }
  if (image) {
    set(/<meta property="og:image" content="[^"]*" \/>/, `<meta property="og:image" content="${esc(image)}" />`);
    set(/<meta name="twitter:image" content="[^"]*" \/>/, `<meta name="twitter:image" content="${esc(image)}" />`);
    set(/<meta name="twitter:card" content="[^"]*" \/>/, '<meta name="twitter:card" content="summary_large_image" />');
  }
  return out;
}

/**
 * Android App Links (round 118): app.vexyline.com/shared/…, /rooms/…, /library/… open the installed app
 * (app.json intentFilters) once this file proves the app is ours — ANDROID_CERT_SHA256: the SHA-256
 * of the app's signing certificate(s) (`eas credentials` → Android → the keystore's SHA-256), comma-
 * separated. Pure — tested.
 */
export function assetLinks(pkg, fingerprints) {
  const fp = String(fingerprints || '').split(',').map(x => x.trim().toUpperCase()).filter(x => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(x));
  if (!fp.length) return null;
  return [{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: pkg, sha256_cert_fingerprints: fp } }];
}

function main() {
  const [dir = 'dist-web', app = 'https://app.vexyline.com', image = 'https://vexyline.com/og.jpg'] = process.argv.slice(2);
  const index = path.join(dir, 'index.html');
  if (!fs.existsSync(index)) { console.error(`web-meta: no ${index}`); process.exit(1); }
  const base = withMeta(fs.readFileSync(index, 'utf8'), { image });
  fs.writeFileSync(index, base);
  for (const p of PAGES) {
    const f = path.join(dir, p.file);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    // A room's own page is not for search (its address is private): previews only.
    let html = withMeta(base, { title: p.title, text: p.text, url: p.path ? `${app.replace(/\/$/, '')}${p.path}` : null });
    if (!p.path) html = html.replace(/<meta name="robots" content="[^"]*" \/>/, '<meta name="robots" content="noindex" />');
    fs.writeFileSync(f, html);
  }
  console.log(`web-meta: previews for ${PAGES.length} pages in ${dir}`);
  const links = assetLinks('com.vexyline.app', process.env.ANDROID_CERT_SHA256);
  if (links) {
    fs.mkdirSync(path.join(dir, '.well-known'), { recursive: true });
    fs.writeFileSync(path.join(dir, '.well-known', 'assetlinks.json'), `${JSON.stringify(links, null, 2)}\n`);
    console.log('web-meta: .well-known/assetlinks.json (Android App Links)');
  }
}

if (process.argv[1] && path.basename(process.argv[1]) === 'web-meta.mjs' && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) main();
