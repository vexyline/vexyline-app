#!/usr/bin/env node
/**
 * Native binaries the Android/iOS build needs, checked after every install —
 * locally (postinstall) and in EAS builds (eas-build-post-install, which EAS
 * runs explicitly after installing dependencies).
 *
 *  - Skia: @shopify/react-native-skia copies its prebuilt libraries from the
 *    react-native-skia-android / -apple-* packages in its OWN postinstall. In
 *    an EAS build that step was skipped and the build failed with "Skia
 *    prebuilt binaries not found". Here the copy runs whenever they are
 *    missing; if it cannot, the build stops at once with a clear message.
 *  - Rust core: only a warning (the app falls back to the JS port); the
 *    libraries are built with npm run rust:android / rust:ios.
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const skiaDir = path.join(root, 'node_modules', '@shopify', 'react-native-skia');

function ensureSkia() {
  if (!fs.existsSync(skiaDir)) return;   // not installed (yet)
  const androidLib = path.join(skiaDir, 'libs', 'android', 'arm64-v8a', 'libskia.a');
  const iosLibs = path.join(skiaDir, 'libs', 'ios');
  const haveIos = fs.existsSync(iosLibs) && fs.readdirSync(iosLibs).some(f => f.endsWith('.xcframework'));
  if (fs.existsSync(androidLib) && haveIos) { console.log('[native-libs] Skia binaries present'); return; }
  console.log('[native-libs] Skia binaries missing — copying them from the react-native-skia-* packages…');
  try {
    execFileSync(process.execPath, [path.join(skiaDir, 'scripts', 'install-libs.js')], { stdio: 'inherit', cwd: skiaDir });
  } catch (e) {
    console.error('[native-libs] Could not install the Skia binaries. Run: npx install-skia');
    process.exit(1);
  }
  if (!fs.existsSync(androidLib)) {
    console.error(`[native-libs] Skia binaries still missing at ${androidLib}. Run: npx install-skia`);
    process.exit(1);
  }
  console.log('[native-libs] Skia binaries installed');
}

function checkRust() {
  const rustLibs = path.join(root, 'modules', 'vexyline-core', 'android', 'src', 'main', 'rustLibs');
  const abis = fs.existsSync(rustLibs) ? fs.readdirSync(rustLibs).filter(a => fs.existsSync(path.join(rustLibs, a, 'libvexyline_core.a'))) : [];
  if (abis.length) console.log(`[native-libs] Rust core libraries: ${abis.join(', ')}`);
  else console.warn('[native-libs] No Rust core libraries (npm run rust:android) — the app will use the JavaScript port.');
}

ensureSkia();
checkRust();
