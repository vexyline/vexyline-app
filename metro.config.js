/**
 * Metro config. Default Expo config plus one job: keep the manual Vexy answers
 * from (docs/vexy/*.md) compiled into src/generated/vexyDocs.js. This file is
 * evaluated by `expo start`, `expo run:*` and EAS builds alike, so the
 * generated module can't go stale whichever way the app is started.
 */
const { getDefaultConfig } = require('expo/metro-config');
const { buildVexyDocs, watchVexyDocs } = require('./scripts/build-vexy-docs');
const { buildWebLocales } = require('./scripts/build-web-locales');

buildVexyDocs();
// Round 140: the web app's languages as files beside it (public/locales), fetched when shown.
try { buildWebLocales({ quiet: true }); } catch (e) { console.warn('[web-locales]', e.message); }
if (process.env.NODE_ENV !== 'production' && !process.env.CI) watchVexyDocs();

const config = getDefaultConfig(__dirname);

// Inline requires: a module is evaluated when it is first USED, not all at
// startup (React Native's own template default). Big startup win; the app
// does its setup explicitly (configureAppState, initAppLock…), not through
// import side effects, so nothing depends on eager evaluation order.
config.transformer.getTransformOptions = async () => ({
  transform: { experimentalImportSupport: false, inlineRequires: true },
});

// THE WEB BUILD (round 64): packages that only exist on phones are answered by web stand-ins
// (src/platform/web/*) — the browser's own WebRTC, an iframe for app pages, storage in the browser —
// or by `unavailable.js` for what a browser cannot do at all (on-device models, ML Kit). What the
// app OFFERS on the web is decided in one place: src/platform/capabilities.js.
const path = require('path');
const WEB_SHIMS = require('./src/platform/web/shims.json');
const upstream = config.resolver.resolveRequest;
const FEATHER_DIR = path.join(__dirname, 'src/components/ui/FeatherDir.js');
// Round 178: react-native-executorch's structured-output helpers pull in zod 4, jsonschema and jsonrepair
// (~1 MB of JavaScript); the app never calls them, so on phones those imports, from that package only,
// get a small stand-in that says so if it is ever reached (src/platform/native/llmStructuredStub.js).
const LLM_STRUCTURED = new Set(['zod/v4', 'zod/v4/core', 'jsonschema', 'jsonrepair']);
const LLM_STRUCTURED_STUB = path.join(__dirname, 'src/platform/native/llmStructuredStub.js');
const fromExecutorch = (context) => /[\\/]node_modules[\\/]react-native-executorch[\\/]/.test(context.originModulePath || '');
config.resolver.resolveRequest = (context, moduleName, platform) => {
  // Round 120: Feather icons that point along the line turn around in Arabic (src/components/ui/FeatherDir.js).
  if (moduleName === '@expo/vector-icons/Feather') return { type: 'sourceFile', filePath: FEATHER_DIR };
  if (platform !== 'web' && LLM_STRUCTURED.has(moduleName) && fromExecutorch(context)) return { type: 'sourceFile', filePath: LLM_STRUCTURED_STUB };
  if (platform === 'web') {
    const hit = WEB_SHIMS[moduleName] || Object.entries(WEB_SHIMS).find(([k]) => k.endsWith('/*') && moduleName.startsWith(k.slice(0, -1)))?.[1];
    if (hit) return { type: 'sourceFile', filePath: path.join(__dirname, 'src/platform/web', hit) };
  }
  return upstream ? upstream(context, moduleName, platform) : context.resolveRequest(context, moduleName, platform);
};
// expo-sqlite on the web runs SQLite as WebAssembly.
if (!config.resolver.assetExts.includes('wasm')) config.resolver.assetExts.push('wasm');

module.exports = config;
