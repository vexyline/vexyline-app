#!/usr/bin/env node
/**
 * The AUR package (round 117 — "for Linux I would also like to post it to aur"): vexyline-desktop-bin,
 * made from the published release's .deb (the same files as Debian/Ubuntu get). Writes PKGBUILD and
 * .SRCINFO here for a version; the Desktop workflow (or you, by hand) pushes them to
 * ssh://aur@aur.archlinux.org/vexyline-desktop-bin.git.
 *
 *   node desktop/aur/update.mjs --version 0.9.0 [--repo vexyline/vexyline-app] [--sha256 …]
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname);
const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };

/** The .deb's address on the release. Pure — tested. */
export const debUrl = (repo, version) => `https://github.com/${repo}/releases/download/desktop-v${version}/Vexyline_${version}_amd64.deb`;

/** PKGBUILD for a version. Pure — tested. */
export function pkgbuild({ version, repo, sha256, rel = 1 }) {
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`not a version: ${version}`);
  if (!/^[0-9a-f]{64}$/.test(sha256)) throw new Error('the .deb\'s SHA-256 is needed');
  return `# Maintainer: Vexyline <dev@vexyline.com>
# Made by desktop/aur/update.mjs from the release's .deb — edit that script, not this file.
pkgname=vexyline-desktop-bin
pkgver=${version}
pkgrel=${rel}
pkgdesc="Vexyline: rooms with people and assistants, your Library, servers, calls — and GGUF models on your computer with llama.cpp"
arch=('x86_64')
url="https://vexyline.com"
license=('AGPL-3.0-only')
depends=('webkit2gtk-4.1' 'gtk3' 'libsoup3' 'glib2' 'gcc-libs' 'glibc' 'hicolor-icon-theme' 'vulkan-icd-loader' 'alsa-lib' 'gst-plugins-good')
optdepends=('gst-libav: videos in H.264 and other formats inside the app'
            'xdg-utils: open links in your browser'
            'libayatana-appindicator: the tray icon'
            'vulkan-driver: local models on your GPU (vulkan-radeon, vulkan-intel or nvidia-utils)'
            'llama.cpp: a llama.cpp of your own (a CUDA build) — set VEXYLINE_LLAMA_SERVER to its llama-server')
provides=('vexyline-desktop')
conflicts=('vexyline-desktop')
options=('!strip' '!debug')
source_x86_64=("vexyline-\${pkgver}.deb::${debUrl(repo, '${pkgver}')}")
sha256sums_x86_64=('${sha256}')

package() {
  bsdtar -xf data.tar.* -C "\${pkgdir}"
  # The app's licence, where Arch keeps them.
  install -dm755 "\${pkgdir}/usr/share/licenses/\${pkgname}"
  printf 'AGPL-3.0-only — https://github.com/${repo}\\n' > "\${pkgdir}/usr/share/licenses/\${pkgname}/LICENSE"
}
`;
}

/** .SRCINFO (what makepkg --printsrcinfo writes) for the same. Pure — tested. */
export function srcinfo({ version, repo, sha256, rel = 1 }) {
  const t = '\t';
  return [
    'pkgbase = vexyline-desktop-bin',
    `${t}pkgdesc = Vexyline: rooms with people and assistants, your Library, servers, calls — and GGUF models on your computer with llama.cpp`,
    `${t}pkgver = ${version}`, `${t}pkgrel = ${rel}`, `${t}url = https://vexyline.com`, `${t}arch = x86_64`, `${t}license = AGPL-3.0-only`,
    ...['webkit2gtk-4.1', 'gtk3', 'libsoup3', 'glib2', 'gcc-libs', 'glibc', 'hicolor-icon-theme', 'vulkan-icd-loader', 'alsa-lib', 'gst-plugins-good'].map(d => `${t}depends = ${d}`),
    `${t}optdepends = gst-libav: videos in H.264 and other formats inside the app`,
    `${t}optdepends = xdg-utils: open links in your browser`,
    `${t}optdepends = libayatana-appindicator: the tray icon`,
    `${t}optdepends = vulkan-driver: local models on your GPU (vulkan-radeon, vulkan-intel or nvidia-utils)`,
    `${t}optdepends = llama.cpp: a llama.cpp of your own (a CUDA build) — set VEXYLINE_LLAMA_SERVER to its llama-server`,
    `${t}provides = vexyline-desktop`, `${t}conflicts = vexyline-desktop`, `${t}options = !strip`, `${t}options = !debug`,
    `${t}source_x86_64 = vexyline-${version}.deb::${debUrl(repo, version)}`,
    `${t}sha256sums_x86_64 = ${sha256}`,
    '', 'pkgname = vexyline-desktop-bin', '',
  ].join('\n');
}

async function main() {
  const version = opt('--version');
  const repo = opt('--repo') || 'vexyline/vexyline-app';
  let sha256 = opt('--sha256');
  if (!sha256) {
    const url = debUrl(repo, version);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status} — is the release published?`);
    sha256 = crypto.createHash('sha256').update(Buffer.from(await res.arrayBuffer())).digest('hex');
  }
  fs.writeFileSync(path.join(here, 'PKGBUILD'), pkgbuild({ version, repo, sha256 }));
  fs.writeFileSync(path.join(here, '.SRCINFO'), srcinfo({ version, repo, sha256 }));
  console.log(`✓ PKGBUILD and .SRCINFO for ${version} (${sha256.slice(0, 12)}…)`);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e.message || e); process.exit(1); });
