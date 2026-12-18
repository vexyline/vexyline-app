/**
 * Running a game build (round 39 G1–G3) — on a linked host or a connected
 * machine. The choices and the recipe are in features/apps/build.js.
 */
import { appGetState } from '../appState';
import { loadKey } from '../llm/secrets';
import { runnerRun } from '../runner/client';
import { syncBoth, pull, remoteName } from '../workspace/sync';
import { readFile, writeFile } from '../workspace/storage';
import { bevyPaths } from './bevy';
import { buildTargets, bevyRecipe, readRecipeOutput, buildRecord, crateOf, whyText } from '../../features/apps/build';
import { startHostBuild, limitsOf } from '../server/hostRuns';
import { pushWorkspace } from '../server/notebookSync';
import { t as tx } from '../../i18n';

const runners = () => (appGetState().connections?.connections || []).filter(c => c.kind === 'runner');
const hosts = () => appGetState().instances?.list || [];

/** Where this phone can build right now (with why not, for hosts that will not). */
export function currentBuildTargets() {
  const hs = hosts();
  return buildTargets({ hosts: hs, limits: Object.fromEntries(hs.map(h => [h.id, limitsOf(h.id)])), runners: runners() });
}

/** The largest game that syncs to phones from the hosts this project syncs with (MB), or null. */
function syncLimitMb() {
  const ls = hosts().filter(h => h.notebookSync).map(h => limitsOf(h.id)?.maxAppMb).filter(Boolean);
  return ls.length ? Math.min(...ls) : null;
}

async function projectFiles(workspaceId) {
  const f = {};
  for (const p of ['app.json', 'Cargo.toml']) f[p] = await readFile(workspaceId, p);
  return f;
}

/**
 * Build `workspace` ({ id, name }) on `target` (from currentBuildTargets).
 * Host → { started: true, job } (Jobs follows it; game/ comes back by sync).
 * Machine → { done: true, size, optimized, record, files } once game/ is back here.
 */
export async function buildOn(target, workspace, { profile = 'release', signal, onStep = () => {} } = {}) {
  if (!target?.ok) throw new Error(whyText(target?.why, tx) || tx('build.noTarget', 'Nowhere to build'));
  if (target.kind === 'host') {
    onStep(tx('build.step.sending', 'Sending the project to {{name}}', { name: target.name }));
    await pushWorkspace(target.instanceId, workspace.id);
    const job = await startHostBuild(target.instanceId, workspace.id, { debug: profile === 'debug' });
    return { started: true, job, where: target.name };
  }
  const r = runners().find(x => x.id === target.runnerId);
  if (!r) throw new Error(tx('build.noMachine', 'That machine is not connected'));
  const token = r.hasKey ? await loadKey(r.id) : null;
  const files = await projectFiles(workspace.id);
  let manifest = {};
  try { manifest = JSON.parse(files['app.json'] || '{}'); } catch { manifest = {}; }
  const paths = bevyPaths(manifest);
  onStep(tx('build.step.syncing', 'Syncing with {{name}}', { name: r.label || 'the machine' }));
  await syncBoth(workspace, r, { token, signal, actor: 'build' });
  onStep(tx('build.step.building', 'Building on {{name}} (cargo, wasm-bindgen, wasm-opt)', { name: r.label || 'the machine' }));
  const res = await runnerRun({ baseUrl: r.baseUrl, token, command: bevyRecipe({ crate: crateOf(files), profile, paths }), ws: remoteName(workspace), timeout: 1800, signal });
  const out = readRecipeOutput(`${res.stdout || ''}\n${res.stderr || ''}`);
  if (res.exit !== 0 || !out.size) {
    const tail = `${res.stderr || ''}\n${res.stdout || ''}`.trim().split('\n').slice(-25).join('\n');
    const e = new Error(out.missing ? tx('build.missingTool', 'The machine is missing {{tool}}', { tool: out.missing }) : tx('build.failed', 'The build failed (exit {{code}})', { code: res.exit }));
    e.detail = tail;
    throw e;
  }
  onStep(tx('build.step.bringing', 'Bringing the game back ({{mb}} MB)', { mb: (out.size / 1048576).toFixed(1) }));
  const back = await pull(workspace, r, [paths.game, paths.wasm], { token, signal, actor: 'build' });
  if (back.missing.length) throw new Error(tx('build.notBack', 'Built, but these did not come back: {{files}}', { files: back.missing.join(', ') }));
  const record = buildRecord({ size: out.size, maxMb: syncLimitMb(), optimized: out.optimized, profile: out.profile, where: r.label || 'machine' });
  writeFile(workspace.id, `${paths.wasm.split('/').slice(0, -1).join('/') || 'game'}/BUILD.json`, JSON.stringify(record, null, 2));
  return { done: true, size: out.size, optimized: out.optimized, record, files: back.changed, where: r.label || 'machine' };
}
