/**
 * BUILD A GAME (round 39 G1–G3): one place that knows where a Bevy project
 * can be built and how — used by the **Build** sheet and by assistants'
 * `build_game` tool.
 *
 * Where:
 *   - a linked HOST (`build.start` → a `build` job there; game/ comes back with
 *     the project's sync). A host says why it will not: "plan" (premium on a
 *     hosted service such as the Vexyline cloud), "noWorker", "off".
 *   - a connected MACHINE (a Command runner): the project is synced there, the
 *     recipe below runs, and game/ (the .wasm streamed, any size) comes back.
 *
 * Pure parts (tested): buildTargets, bevyRecipe, readRecipeOutput, buildRecord.
 */
import { bevyPaths } from '../../services/apps/bevy';

const MB = 1048576;

/**
 * Every place this project could be built, best first.
 * hosts: [{ id, name, notebookSync }]; limits: id → host limits (hello);
 * runners: [{ id, label, baseUrl }] (Command runners).
 */
export function buildTargets({ hosts = [], limits = {}, runners = [] }) {
  const out = [];
  for (const h of hosts) {
    const l = limits[h.id] || null;
    const why = !h.notebookSync ? 'noSync' : !l ? 'offline' : l.builds ? null : (l.buildsWhy || (l.hosted ? 'plan' : 'off'));
    out.push({
      id: `host:${h.id}`, kind: 'host', instanceId: h.id, name: h.name || 'Host',
      ok: !why, why, premium: why === 'plan', maxAppMb: l?.maxAppMb || null, plan: l?.plan || null,
    });
  }
  for (const r of runners) out.push({ id: `machine:${r.id}`, kind: 'machine', runnerId: r.id, name: r.label || r.baseUrl || 'Machine', ok: true, why: null });
  return out.sort((a, b) => Number(b.ok) - Number(a.ok));
}

/** The crate's name, as cargo writes its .wasm (dashes → underscores). */
export function crateOf(files = {}) {
  let m = {};
  try { m = JSON.parse(files['app.json'] || '{}'); } catch { m = {}; }
  const fromToml = (/^\s*name\s*=\s*"([^"]+)"/m.exec(files['Cargo.toml'] || '') || [])[1];
  return String(m.crate || fromToml || 'game').replace(/-/g, '_');
}

/**
 * The build as one shell command for a machine (bash): cargo → wasm-bindgen →
 * wasm-opt (the machine's, or npx binaryen) → a size line the app reads.
 */
export function bevyRecipe({ crate, profile = 'release', paths = bevyPaths({}) }) {
  const release = profile !== 'debug';
  const outDir = String(paths.wasm || 'game/game_bg.wasm').split('/').slice(0, -1).join('/') || 'game';
  const wasm = paths.wasm || 'game/game_bg.wasm';
  const opt = '-Oz --enable-bulk-memory --enable-nontrapping-float-to-int --enable-sign-ext --enable-mutable-globals';
  return [
    'set -e',
    'command -v cargo >/dev/null || { echo "[vexy-build] missing: cargo (https://rustup.rs)"; exit 2; }',
    'command -v wasm-bindgen >/dev/null || { echo "[vexy-build] missing: wasm-bindgen (cargo install wasm-bindgen-cli — the version in Cargo.lock)"; exit 2; }',
    `cargo build ${release ? '--release ' : ''}--target wasm32-unknown-unknown`,
    `mkdir -p ${outDir}`,
    `wasm-bindgen --target web --no-typescript --out-dir ${outDir} --out-name game target/wasm32-unknown-unknown/${release ? 'release' : 'debug'}/${crate}.wasm`,
    'OPT=0',
    release ? `if command -v wasm-opt >/dev/null; then wasm-opt ${opt} -o ${wasm} ${wasm} && OPT=1; elif command -v npx >/dev/null; then npx -y -p binaryen@132 wasm-opt ${opt} -o ${wasm} ${wasm} && OPT=1 || true; fi` : 'true',
    `echo "[vexy-build] size=$(wc -c < ${wasm} | tr -d ' ') optimized=$OPT profile=${release ? 'release' : 'debug'}"`,
  ].join('\n');
}

/** What the recipe printed → { size, optimized, profile, missing } */
export function readRecipeOutput(stdout = '') {
  const m = /\[vexy-build\] size=(\d+) optimized=(\d) profile=(\w+)/.exec(stdout);
  const missing = (/\[vexy-build\] missing: ([^\n]+)/.exec(stdout) || [])[1] || null;
  return m ? { size: Number(m[1]), optimized: m[2] === '1', profile: m[3], missing } : { size: null, optimized: false, profile: null, missing };
}

/** game/BUILD.json — what the game page reads to tell "never built" from "too large". */
export function buildRecord({ size, maxMb, optimized, profile, where, now = new Date() }) {
  const tooLarge = !!(size && maxMb && size > maxMb * MB);
  return { ok: !!size && !tooLarge, tooLarge, size, maxMb, optimized: !!optimized, profile, where, builtAt: now.toISOString() };
}

/** A sentence for a host that will not build (the sheet and the tool say the same). */
export function whyText(why, t) {
  switch (why) {
    case 'plan': return t('build.why.plan', 'Premium — builds are in the Plus and Pro plans of this service');
    case 'noWorker': return t('build.why.noWorker', 'Builds are off: start the host with --agent-worker server/agent-worker/serve.mjs');
    case 'off': return t('build.why.off', 'Builds are switched off on this host (--no-builds)');
    case 'noSync': return t('build.why.noSync', 'Turn on Library sync with this host first');
    case 'offline': return t('build.why.offline', 'Not connected right now');
    default: return '';
  }
}
