#!/usr/bin/env bash
# Install the desktop app you just built, on Arch Linux — in place of an installed copy (vexyline-bin,
# vexyline-desktop-bin), so the launcher and the `vexyline` command open THIS build.
#
#   cd desktop && npm run build && scripts/install-arch.sh
#   scripts/install-arch.sh --print        # only show the PKGBUILD it would use
#
# Round 176 — "why it is the same build for desktop..... like there are no changes completely": the build was
# new, but /usr/bin/vexyline belonged to an older installed package, and that is what every launch opened.
# This packs the .deb of your build (the same files the AUR package takes from a release) as
# vexyline-desktop-local; pacman asks to remove the copy it replaces.
set -euo pipefail

here="$(cd "$(dirname "$0")/.." && pwd)"
deb="$(ls -t "$here"/src-tauri/target/release/bundle/deb/*.deb 2>/dev/null | head -1 || true)"
[ -n "$deb" ] || { echo "✗ no .deb built yet — run \`npm run build\` in desktop/ first" >&2; exit 1; }
ver="$(basename "$deb" | sed -n 's/^Vexyline_\([0-9][0-9.]*\)_amd64\.deb$/\1/p')"
[ -n "$ver" ] || { echo "✗ not a Vexyline .deb: $deb" >&2; exit 1; }
# Each build its own release number, so pacman always takes it as newer than the one installed.
rel="$(date -r "$deb" +%Y%m%d%H%M)"

pkgbuild() {
  cat <<EOF
# Made by desktop/scripts/install-arch.sh from your own build ($(basename "$deb")).
pkgname=vexyline-desktop-local
pkgver=${ver}
pkgrel=${rel}
pkgdesc="Vexyline — the desktop app, as built in your checkout"
arch=('x86_64')
url="https://vexyline.com"
license=('AGPL-3.0-only')
depends=('webkit2gtk-4.1' 'gtk3' 'libsoup3' 'glib2' 'gcc-libs' 'glibc' 'hicolor-icon-theme' 'vulkan-icd-loader' 'alsa-lib' 'gst-plugins-good')
provides=('vexyline-desktop')
conflicts=('vexyline-desktop' 'vexyline-bin' 'vexyline-desktop-bin')
options=('!strip' '!debug')
source=('vexyline.deb')
sha256sums=('SKIP')

package() {
  bsdtar -xf data.tar.* -C "\${pkgdir}"
}
EOF
}

if [ "${1:-}" = "--print" ]; then pkgbuild; exit 0; fi
command -v makepkg >/dev/null 2>&1 || { echo "✗ makepkg not found — this is for Arch Linux (elsewhere: run the AppImage in src-tauri/target/release/bundle/appimage/)" >&2; exit 1; }

work="$(mktemp -d)"
trap 'rm -rf -- "$work"' EXIT
cp "$deb" "$work/vexyline.deb"
pkgbuild > "$work/PKGBUILD"
echo "· packing $(basename "$deb") (built $(date -r "$deb" '+%F %T')) as vexyline-desktop-local ${ver}-${rel}"
installed="$(pacman -Qq vexyline-bin vexyline-desktop-bin 2>/dev/null | tr '\n' ' ' || true)"
[ -z "$installed" ] || echo "· it replaces ${installed}— answer y when pacman asks to remove it"
(cd "$work" && makepkg -si)
echo "✓ installed: $(command -v vexyline) — Settings → About shows this build's commit and date"
