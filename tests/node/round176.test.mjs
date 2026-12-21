/**
 * Round 176 — "why it is the same build for desktop..... like there are no changes completely": the build was
 * new (dist-web 00:17, the binary 00:19), but /usr/bin/vexyline belonged to an older installed package
 * (vexyline-bin 0.9.0-1), and the launcher and `vexyline` opened that. desktop/scripts/install-arch.sh
 * installs the build just made in its place; the README says how to run and check what you built.
 * (Checked on the way: Tauri's build script already rebuilds the binary when only the screens change —
 * tried with a release-mode `cargo check` here — so nothing changed there.)
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ok = (m) => console.log('  ✓', m);
const root = process.cwd();
const src = (p) => fs.readFileSync(`${root}/${p}`, 'utf8');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vx176-'));
try {
  // A desktop/ of its own: the script finds the .deb beside itself (src-tauri/target/release/bundle/deb).
  const desk = path.join(tmp, 'desktop');
  fs.mkdirSync(path.join(desk, 'scripts'), { recursive: true });
  fs.copyFileSync(path.join(root, 'desktop/scripts/install-arch.sh'), path.join(desk, 'scripts/install-arch.sh'));
  const script = path.join(desk, 'scripts/install-arch.sh');
  assert.ok(fs.statSync(path.join(root, 'desktop/scripts/install-arch.sh')).mode & 0o100, 'executable');
  let r = spawnSync('bash', [script, '--print']);
  assert.equal(r.status, 1);
  assert.match(String(r.stderr), /no \.deb built yet — run `npm run build` in desktop\/ first/);
  const debs = path.join(desk, 'src-tauri/target/release/bundle/deb');
  fs.mkdirSync(debs, { recursive: true });
  const deb = path.join(debs, 'Vexyline_0.9.0_amd64.deb');
  fs.writeFileSync(deb, 'deb');
  const when = new Date('2026-12-21T00:19:00');
  fs.utimesSync(deb, when, when);
  r = spawnSync('bash', [script, '--print']);
  assert.equal(r.status, 0, String(r.stderr));
  const pkg = String(r.stdout);
  assert.match(pkg, /^pkgname=vexyline-desktop-local$/m);
  assert.match(pkg, /^pkgver=0\.9\.0$/m, 'the version of the .deb');
  assert.match(pkg, /^pkgrel=202612210019$/m, 'each build newer than the last (its time)');
  assert.match(pkg, /^conflicts=\('vexyline-desktop' 'vexyline-bin' 'vexyline-desktop-bin'\)$/m, 'it replaces an installed copy');
  assert.match(pkg, /^provides=\('vexyline-desktop'\)$/m);
  assert.match(pkg, /bsdtar -xf data\.tar\.\* -C "\$\{pkgdir\}"/, 'the .deb\'s files, as the AUR package installs them');
  const aur = src('desktop/aur/update.mjs');
  const deps = /depends=\(([^)]*)\)/.exec(aur)[1];
  assert.ok(pkg.includes(`depends=(${deps})`), 'the same dependencies as the AUR package');
  ok('install-arch.sh: your build as a pacman package that replaces vexyline-bin / vexyline-desktop-bin');
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }

{
  const readme = src('desktop/README.md');
  assert.match(readme, /\*\*Run what you built\.\*\* `\.\/src-tauri\/target\/release\/vexyline` starts it as it is\./);
  assert.match(readme, /On Arch, `scripts\/install-arch\.sh` installs your build in its place/);
  assert.match(readme, /Settings → About shows the commit and build date of the one\nrunning/);
  ok('the desktop README: run your build, check it in About, install it in place of an older copy');
}
