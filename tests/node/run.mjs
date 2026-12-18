/**
 * Runs the data-layer and provider tests on Node, against real SQLite
 * (node:sqlite, FTS5 included) and a fake streaming XMLHttpRequest.
 *
 *   npm run test:node
 *
 * The app modules are bundled with esbuild; native packages are replaced by
 * the stubs in ./stubs (expo-sqlite → node:sqlite with the same async API).
 * Requires Node 22+.
 *
 * db.test.mjs includes a small RETRIEVAL QUESTION SET over docs/vexy. When you
 * edit the manual or the chunker, keep it passing — and add a question for
 * every page you write. It is the cheapest evaluation you will ever have.
 */
import * as esbuild from 'esbuild';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';

const here = path.dirname(fileURLToPath(import.meta.url));
const S = path.join(here, 'stubs');
const out = path.join(here, '.out');
const map = {
  'expo-document-picker': `${S}/document-picker.js`,
  '@shopify/react-native-skia': `${S}/skia.js`,
  'expo-sqlite': `${S}/expo-sqlite.js`, 'react-native': `${S}/rn.js`, 'expo-secure-store': `${S}/secure.js`,
  'expo-file-system': `${S}/expo-file-system.js`,
  'expo-image': `${S}/expo-image.js`,
  'react-native-webview': `${S}/expo-media.js`,
  'expo-navigation-bar': `${S}/expo-media.js`,
  'expo-screen-orientation': `${S}/expo-media.js`,
  'expo-video': `${S}/expo-media.js`,
  'expo-status-bar': `${S}/expo-media.js`,
  'expo-file-system/legacy': `${S}/fs-legacy.js`,
  'expo-sharing': `${S}/expo-media.js`,
  'expo-constants': `${S}/expo-constants.js`,
  'expo-crypto': `${S}/expo-crypto.js`,
  'expo-video-thumbnails': `${S}/expo-media.js`,
  'expo-audio': `${S}/expo-audio.js`,
  'expo-audio/build/index': `${S}/expo-audio.js`,   // round 137: the web shim wraps the real one
  'react-native-executorch': `${S}/executorch-native.js`,
  '@expo/vector-icons': `${S}/ui.js`,
  // Round 118: one family per import (the barrel shipped all 19 icon fonts).
  '@expo/vector-icons/Feather': `${S}/icon.js`,
  '@expo/vector-icons/Ionicons': `${S}/icon.js`,
  'react-native-gesture-handler': `${S}/ui.js`,
  'react-native-reanimated': `${S}/ui.js`,
  'expo-clipboard': `${S}/ui.js`,
  'react-redux': `${S}/ui.js`,
  'i18n-js': `${S}/i18n.js`,
  'expo-localization': `${S}/i18n.js`,
  'react-native-safe-area-context': `${S}/ui.js`,
  'expo-speech': `${S}/expo-speech.js`,
  'expo-local-authentication': `${S}/expo-media.js`,
  'expo-haptics': `${S}/expo-media.js`,
  'expo-image-manipulator': `${S}/expo-media.js`,
  'expo-image-picker': `${S}/expo-media.js`,
  'expo-modules-core': `${S}/expo-modules-core.js`,
  'react-native-webrtc': `${S}/expo-media.js`,
  '@react-navigation/native': `${S}/ui.js`,
  '@react-native-async-storage/async-storage': `${S}/async-storage.js`,
};

const testNames = process.env.VEXY_TEST
  ? [process.env.VEXY_TEST]
  : ['db.test.mjs', 'llm.test.mjs', 'documents.test.mjs', 'jobs.test.mjs', 'tools.test.mjs', 'audio.test.mjs', 'network.test.mjs', 'smart.test.mjs', 'vision.test.mjs', 'fixes.test.mjs', 'context.test.mjs', 'maps.test.mjs', 'identity.test.mjs', 'continuation.test.mjs', 'agent.test.mjs', 'codeIndex.test.mjs', 'tasks.test.mjs', 'routing.test.mjs', 'images.test.mjs', 'files.test.mjs', 'core.test.mjs', 'mcp.test.mjs'];
// A test file missing from the list above still runs (it was easy to forget one).
if (!process.env.VEXY_TEST) {
  for (const f of fs.readdirSync(here).filter(n => n.endsWith('.test.mjs')).sort()) if (!testNames.includes(f)) testNames.push(f);
}
// (The public app repository carries only the tests that need nothing private — round 104.)
for (let i = testNames.length - 1; i >= 0; i--) if (!fs.existsSync(path.join(here, testNames[i]))) testNames.splice(i, 1);
for (const name of testNames) {
  const outfile = path.join(out, name);
  await esbuild.build({
    entryPoints: [path.join(here, name)], bundle: true, platform: 'node', format: 'esm', outfile,
    loader: { '.js': 'jsx', '.mp3': 'empty', '.wav': 'empty', '.png': 'empty', '.wasm': 'empty' }, logLevel: 'error', define: { __DEV__: 'false' },
    plugins: [{ name: 'stubs', setup(b) {
      b.onResolve({ filter: /.*/ }, (a) => {
        if (map[a.path]) return { path: map[a.path] };
        if (/executorchService$/.test(a.path)) return { path: `${S}/et.js` };
        if (a.importer.endsWith('translationService.js') && a.path === '../store') return { path: `${S}/app-store.js` };
        if (/mlkitTranslationService$/.test(a.path)) return { path: `${S}/mlkit.js` };
        if (/(^|\/)i18n(\/(index|useT))?$/.test(a.path)) return { path: `${S}/i18n.js` };
        if (/features\/notebook\/(renderers|artifactKind)$/.test(a.path)) return { path: `${S}/notebook.js` };
        return undefined;
      });
    } }],
  });
  console.log(`\n── ${name}`);
  execFileSync(process.execPath, ['--no-warnings', outfile], { stdio: 'inherit' });
}
