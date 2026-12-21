#!/usr/bin/env node
/**
 * Small fixes to dependencies, applied after every install (postinstall). Each is an exact text
 * replacement that is skipped when already applied, and reported when its text is not found (the
 * dependency changed: look again).
 *
 * expo-sqlite (web): when opening the database fails once — the file still held by the page that is
 * reloading, or by another tab — the worker kept a half-made SQLite (no file system) and every retry
 * then failed with "Invalid VFS state" until the page was reloaded (round 72). Now a failed start is
 * forgotten, so the next try starts clean — and the file handles it did get are given back (they
 * stayed open and blocked every later try, even in the same page).
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const PATCHES = [
  {
    file: 'node_modules/expo-sqlite/web/worker.ts',
    find: `  if (!_sqlite3) {
    const module = await WaSQLiteFactory({`,
    replace: `  if (!_sqlite3) {
    // Vexyline (scripts/patch-deps.js): a failed start is forgotten, so a retry starts clean.
    try {
    const module = await WaSQLiteFactory({`,
    find2: `    _sqlite3.vfs_register(_vfsMemory, false);
  }
  if (_vfs == null || _vfsMemory == null) {`,
    replace2: `    _sqlite3.vfs_register(_vfsMemory, false);
    } catch (e) {
      _sqlite3 = null;
      _vfs = null;
      _vfsMemory = null;
      throw e;
    }
  }
  if (_vfs == null || _vfsMemory == null) {`,
  },
  {
    file: 'node_modules/expo-sqlite/web/wa-sqlite/AccessHandlePoolVFS.js',
    find: `    // Open access handles in parallel, separating associated and unassociated.
    await Promise.all(`,
    replace: `    // Open access handles in parallel, separating associated and unassociated.
    // Vexyline (scripts/patch-deps.js): when one fails, every handle opened is closed again.
    const results = await Promise.allSettled(`,
    find2: `          this.#availableAccessHandles.add(accessHandle);
        }
      })
    );
  }`,
    replace2: `          this.#availableAccessHandles.add(accessHandle);
        }
      })
    );
    const failed = results.find((r) => r.status === 'rejected');
    if (failed) {
      this.#releaseAccessHandles();
      this.#directoryHandle = null;
      throw failed.reason;
    }
  }`,
  },
  {
    // Round 117 — the desktop app on Linux (WebKitGTK) has no synchronous access handles in its
    // browser file system ("Backend does not support this operation"): the database is kept in memory
    // and written back after each commit (scripts/vendor/PersistedMemoryVFS.js).
    file: 'node_modules/expo-sqlite/web/worker.ts',
    marker: 'Vexyline round 117',
    needs: 'node_modules/expo-sqlite/web/wa-sqlite/PersistedMemoryVFS.js',
    find: `import { MemoryVFS } from './wa-sqlite/MemoryVFS';`,
    replace: `import { MemoryVFS } from './wa-sqlite/MemoryVFS';
import { PersistedMemoryVFS } from './wa-sqlite/PersistedMemoryVFS'; // Vexyline round 117`,
    find2: `      _vfs = await AccessHandlePoolVFS.create(VFS_NAME_PERSISTENT, module);`,
    replace2: `      try {
        _vfs = await AccessHandlePoolVFS.create(VFS_NAME_PERSISTENT, module);
      } catch (e: any) {
        // Vexyline round 117: no synchronous access handles here (WebKitGTK) — in memory, written back.
        if (!/NotSupported|not support/i.test(String(e?.name) + String(e?.message))) throw e;
        _vfs = (await PersistedMemoryVFS.create(VFS_NAME_PERSISTENT, module)) as any;
      }`,
  },
  {
    // Round 120 — Arabic on the web: React Native swaps left and right in a right-to-left layout on phones;
    // react-native-web only flipped the logical names (marginStart…). Now the physical ones swap too, inside
    // a part of the app whose writing direction is rtl (App.js DirectionRoot gives the root \`dir\`).
    file: 'node_modules/react-native-web/dist/exports/StyleSheet/compiler/index.js',
    marker: 'Vexyline round 120',
    find: "      // BiDi flip properties\n      var propPolyfill = PROPERTIES_I18N[srcProp];\n      if (propPolyfill != null) {\n        var ltr = atomicCompile(srcProp, propPolyfill, value);\n        var rtl = atomicCompile(srcProp, PROPERTIES_FLIP[propPolyfill], value);\n        localizeableValue = [ltr, rtl];\n      }",
    replace: "      // BiDi flip properties\n      var propPolyfill = PROPERTIES_I18N[srcProp];\n      if (propPolyfill != null) {\n        var ltr = atomicCompile(srcProp, propPolyfill, value);\n        var rtl = atomicCompile(srcProp, PROPERTIES_FLIP[propPolyfill], value);\n        localizeableValue = [ltr, rtl];\n      } else if (PROPERTIES_FLIP[srcProp] != null) {\n        // Vexyline round 120: left and right swap in a right-to-left layout, as they do on phones\n        // (React Native's doLeftAndRightSwapInRTL) \u2014 the web app in Arabic looks like the phone app.\n        localizeableValue = [atomicCompile(srcProp, srcProp, value), atomicCompile(srcProp, PROPERTIES_FLIP[srcProp], value)];\n      }",
    find2: "    var propPolyfill = PROPERTIES_I18N[originalProp];\n    if (propPolyfill != null) {\n      prop = isRTL ? PROPERTIES_FLIP[propPolyfill] : propPolyfill;\n    }",
    replace2: "    var propPolyfill = PROPERTIES_I18N[originalProp];\n    if (propPolyfill != null) {\n      prop = isRTL ? PROPERTIES_FLIP[propPolyfill] : propPolyfill;\n    } else if (isRTL && PROPERTIES_FLIP[originalProp] != null) {\n      prop = PROPERTIES_FLIP[originalProp]; // Vexyline round 120: left/right swap in RTL, as on phones\n    }",
  },
  {
    // Round 120 — Arabic on the web: React Native swaps left and right in a right-to-left layout on phones;
    // react-native-web only flipped the logical names (marginStart…). Now the physical ones swap too, inside
    // a part of the app whose writing direction is rtl (App.js DirectionRoot gives the root \`dir\`).
    file: 'node_modules/react-native-web/dist/cjs/exports/StyleSheet/compiler/index.js',
    marker: 'Vexyline round 120',
    find: "      // BiDi flip properties\n      var propPolyfill = PROPERTIES_I18N[srcProp];\n      if (propPolyfill != null) {\n        var ltr = atomicCompile(srcProp, propPolyfill, value);\n        var rtl = atomicCompile(srcProp, PROPERTIES_FLIP[propPolyfill], value);\n        localizeableValue = [ltr, rtl];\n      }",
    replace: "      // BiDi flip properties\n      var propPolyfill = PROPERTIES_I18N[srcProp];\n      if (propPolyfill != null) {\n        var ltr = atomicCompile(srcProp, propPolyfill, value);\n        var rtl = atomicCompile(srcProp, PROPERTIES_FLIP[propPolyfill], value);\n        localizeableValue = [ltr, rtl];\n      } else if (PROPERTIES_FLIP[srcProp] != null) {\n        // Vexyline round 120: left and right swap in a right-to-left layout, as they do on phones\n        // (React Native's doLeftAndRightSwapInRTL) \u2014 the web app in Arabic looks like the phone app.\n        localizeableValue = [atomicCompile(srcProp, srcProp, value), atomicCompile(srcProp, PROPERTIES_FLIP[srcProp], value)];\n      }",
    find2: "    var propPolyfill = PROPERTIES_I18N[originalProp];\n    if (propPolyfill != null) {\n      prop = isRTL ? PROPERTIES_FLIP[propPolyfill] : propPolyfill;\n    }",
    replace2: "    var propPolyfill = PROPERTIES_I18N[originalProp];\n    if (propPolyfill != null) {\n      prop = isRTL ? PROPERTIES_FLIP[propPolyfill] : propPolyfill;\n    } else if (isRTL && PROPERTIES_FLIP[originalProp] != null) {\n      prop = PROPERTIES_FLIP[originalProp]; // Vexyline round 120: left/right swap in RTL, as on phones\n    }",
  },
  {
    // Round 133 — a browser with no origin-private file system at all ("navigator.storage.getDirectory"
    // undefined: older Safari and Firefox, GNOME Web): the access-handle pool fails with a TypeError, not
    // NotSupported — the database stopped there. PersistedMemoryVFS keeps it in IndexedDB then.
    file: 'node_modules/expo-sqlite/web/worker.ts',
    marker: 'Vexyline round 133',
    needs: 'node_modules/expo-sqlite/web/wa-sqlite/PersistedMemoryVFS.js',
    find: `        if (!/NotSupported|not support/i.test(String(e?.name) + String(e?.message))) throw e;`,
    replace: `        // Vexyline round 133: or no origin-private file system at all — kept in IndexedDB then.
        if (!/NotSupported|not support/i.test(String(e?.name) + String(e?.message)) && typeof navigator.storage?.getDirectory === 'function') throw e;`,
  },
  {
    // Round 187 — the desktop app keeps the database on the disk (desktop/src-tauri/src/vxdb.rs): the page
    // gives SQLite's worker a port to the app (scripts/vendor/nativeDbBridge.js), the worker keeps it for
    // PersistedMemoryVFS (NativeStore). Only where the browser file system has no synchronous access
    // handles (the desktop app on Linux) — elsewhere the database stays where it always was.
    file: 'node_modules/expo-sqlite/web/worker.ts',
    marker: 'Vexyline round 187',
    needs: 'node_modules/expo-sqlite/web/wa-sqlite/PersistedMemoryVFS.js',
    find: `import { PersistedMemoryVFS } from './wa-sqlite/PersistedMemoryVFS'; // Vexyline round 117`,
    replace: `import { PersistedMemoryVFS } from './wa-sqlite/PersistedMemoryVFS'; // Vexyline round 117
import { NativeStore } from './wa-sqlite/PersistedMemoryVFS'; // Vexyline round 187`,
    find2: `self.onmessage = async (event: MessageEvent<SQLiteWorkerMessage>) => {
`,
    replace2: `self.onmessage = async (event: MessageEvent<SQLiteWorkerMessage>) => {
  // Vexyline round 187: the desktop app's port to its disk (scripts/vendor/nativeDbBridge.js), first of all.
  if ((event.data as any)?.vexyNative) { NativeStore.port = (event.data as any).vexyNative; return; }
`,
  },
  {
    file: 'node_modules/expo-sqlite/web/SQLiteModule.ts',
    marker: 'Vexyline round 187',
    needs: 'node_modules/expo-sqlite/web/nativeDbBridge.js',
    find: `import { invokeWorkerAsync, invokeWorkerSync, workerMessageHandler } from './WorkerChannel';`,
    replace: `import { invokeWorkerAsync, invokeWorkerSync, workerMessageHandler } from './WorkerChannel';
import { connectNativeDb } from './nativeDbBridge'; // Vexyline round 187`,
    find2: `    worker = new Worker(new URL('./worker', window.location.href));
`,
    replace2: `    worker = new Worker(new URL('./worker', window.location.href));
    connectNativeDb(worker); // Vexyline round 187: the desktop app's disk, before the first request
`,
  },
  {
    // Round 188 — the web app printed "Animated: `useNativeDriver` is not supported because the native animated
    // module is missing … bundle exec pod install" at every start: the app's animations ask for the native
    // driver for phones, and a browser never has one. The fallback to JS animation stays; the advice
    // (meant for an iOS project that forgot a pod) is not said on the web.
    file: 'node_modules/react-native-web/dist/vendor/react-native/Animated/NativeAnimatedHelper.js',
    marker: 'Vexyline round 188',
    find: "console.warn('Animated: `useNativeDriver` is not supported because the native ' + 'animated module is missing. Falling back to JS-based animation. To ' + 'resolve this, add `RCTAnimation` module to this app, or remove ' + '`useNativeDriver`. ' + 'Make sure to run `bundle exec pod install` first. Read more about autolinking: https://github.com/react-native-community/cli/blob/master/docs/autolinking.md');",
    replace: "/* Vexyline round 188: no native animated module on the web, ever — the JS fallback below is the web's way. */",
  },
  {
    // Round 188 — the web app printed "Animated: `useNativeDriver` is not supported because the native animated
    // module is missing … bundle exec pod install" at every start: the app's animations ask for the native
    // driver for phones, and a browser never has one. The fallback to JS animation stays; the advice
    // (meant for an iOS project that forgot a pod) is not said on the web.
    file: 'node_modules/react-native-web/dist/cjs/vendor/react-native/Animated/NativeAnimatedHelper.js',
    marker: 'Vexyline round 188',
    find: "console.warn('Animated: `useNativeDriver` is not supported because the native ' + 'animated module is missing. Falling back to JS-based animation. To ' + 'resolve this, add `RCTAnimation` module to this app, or remove ' + '`useNativeDriver`. ' + 'Make sure to run `bundle exec pod install` first. Read more about autolinking: https://github.com/react-native-community/cli/blob/master/docs/autolinking.md');",
    replace: "/* Vexyline round 188: no native animated module on the web, ever — the JS fallback below is the web's way. */",
  },
];

// Files added to a dependency (round 117): copied when missing or different.
const COPIES = [
  ['scripts/vendor/PersistedMemoryVFS.js', 'node_modules/expo-sqlite/web/wa-sqlite/PersistedMemoryVFS.js'],
  ['scripts/vendor/nativeDbBridge.js', 'node_modules/expo-sqlite/web/nativeDbBridge.js'],   // round 187
];
const missing = new Set();
for (const [from, to] of COPIES) {
  const a = path.join(ROOT, from); const b = path.join(ROOT, to);
  if (!fs.existsSync(path.dirname(b))) continue;
  // Round 127: a copy without its file (an incomplete checkout) is said and skipped — it used to stop
  // the whole install (ENOENT), so none of the patches below were applied either.
  if (!fs.existsSync(a)) { console.warn(`[patch-deps] ${from} is missing — skipped (and the patch that needs it)`); missing.add(to); continue; }
  if (!fs.existsSync(b) || fs.readFileSync(a, 'utf8') !== fs.readFileSync(b, 'utf8')) { fs.copyFileSync(a, b); console.log(`[patch-deps] ${to}: copied`); }
}

let failed = 0;
for (const p of PATCHES) {
  const file = path.join(ROOT, p.file);
  if (!fs.existsSync(file)) continue;
  let s = fs.readFileSync(file, 'utf8');
  if (s.includes(p.marker || 'Vexyline (scripts/patch-deps.js)')) continue;
  if (p.needs && missing.has(p.needs)) { failed++; continue; }
  // Round 187: a patch with one replacement only (round 133's) no longer looks for the text "undefined".
  if (!s.includes(p.find) || (p.find2 != null && !s.includes(p.find2))) { console.warn(`[patch-deps] ${p.file}: text not found — the dependency changed, look again`); failed++; continue; }
  s = s.replace(p.find, p.replace);
  if (p.find2 != null) s = s.replace(p.find2, p.replace2);
  fs.writeFileSync(file, s);
  console.log(`[patch-deps] ${p.file}: patched`);
}

// The web app's Skia (round 73): CanvasKit's WebAssembly is served next to the app, from public/
// (Expo copies public/ into every web export). index.js loads it before the app mounts.
const CK = path.join(ROOT, 'node_modules/canvaskit-wasm/bin/full/canvaskit.wasm');
const CK_OUT = path.join(ROOT, 'public/canvaskit.wasm');
if (fs.existsSync(CK) && (!fs.existsSync(CK_OUT) || fs.statSync(CK_OUT).size !== fs.statSync(CK).size)) {
  fs.mkdirSync(path.dirname(CK_OUT), { recursive: true });
  fs.copyFileSync(CK, CK_OUT);
  console.log('[patch-deps] public/canvaskit.wasm: copied');
}
process.exitCode = 0;
if (failed) console.warn(`[patch-deps] ${failed} patch(es) not applied`);
