/**
 * MAPS UPGRADE — a background job, visible in the Jobs dock, whenever the
 * mapping design changed (code index contract, Notebook builder version) or
 * a workspace has no current map. Each workspace is a step with progress;
 * the Notebook is the last step. Nothing to do → no job at all.
 *
 * It runs once after launch (useAppBoot), on its own: a failure elsewhere at
 * startup (seeding the manual, reconciling documents) cannot skip it.
 */
import { InteractionManager } from 'react-native';
import { t as tx } from '../../i18n';
import { startJob } from '../jobs/jobs';
import { listMaps } from '../../db/maps';
import { ensureProjectMap, isCurrentProjectMap, syncNotebook, notebookStaleCount } from './index';
import { workspaces as allWorkspaces } from '../workflows/engine';
import { File, Paths } from 'expo-file-system';
import { CONTRACT as INDEX_CONTRACT } from '../core/codeIndex';
import { BUILDER_VERSION } from './builders/notebook';

// The mapping design this build uses. A launch with the same design does
// nothing at all (not even a check); a new design runs the upgrade once.
const DESIGN = `${INDEX_CONTRACT}.${BUILDER_VERSION}`;
const MARK = 'maps-design.txt';
const markFile = () => new File(Paths.document, MARK);
const designDone = () => { try { const f = markFile(); return f.exists && f.textSync().trim() === DESIGN; } catch { return false; } };
const markDone = () => { try { const f = markFile(); if (!f.exists) f.create(); f.write(DESIGN); } catch { /* next launch checks again */ } };

let running = null;
// Between workspaces the JS thread is handed back (a tap, a scroll, a frame).
const breathe = () => new Promise(r => setTimeout(() => InteractionManager.runAfterInteractions(() => r()), 60));

/** `force`: remap every workspace (Diagnostics → Update maps now). */
export function runMapsUpgrade({ force = false } = {}) {
  if (running) return running;
  if (!force && designDone()) return Promise.resolve({ skipped: true });
  running = (async () => {
    const list = allWorkspaces();
    const stale = [];
    for (const ws of list) {
      const m = (await listMaps({ kind: 'project', scopeId: ws.id })).find(x => x.scopeId === ws.id);
      if (force || !isCurrentProjectMap(m)) stale.push(ws);
    }
    const entries = await notebookStaleCount().catch(() => 0);
    if (!stale.length && !entries) { markDone(); return { rebuilt: 0, notebookChanged: 0 }; }   // up to date: no job
    const job = startJob({ kind: 'maintenance', title: tx('jobs.maps.title', 'Updating maps'), persist: false });
    try {
      for (let i = 0; i < stale.length; i++) {
        if (job.signal?.aborted) break;
        const ws = stale[i];
        job.detail(tx('jobs.maps.workspace', 'Workspace {{n}} of {{total}}', { n: i + 1, total: stale.length }));
        await job.step({ kind: 'retrieve', label: tx('jobs.maps.mapping', 'Mapping {{name}}', { name: ws.name || ws.id }) },
          () => ensureProjectMap(ws, { force: true }).catch(e => console.warn('[maps] upgrade', ws.id, e?.message)));
        job.progress((i + 1) / (stale.length + 1));
        await breathe();
      }
      const share = 1 / (stale.length + 1);
      const nb = await job.step({ kind: 'retrieve', label: tx('jobs.maps.notebook', 'Updating the Library map') }, () => syncNotebook({
        onProgress: (d, t) => {
          job.detail(tx('jobs.maps.entries', 'Library entry {{n}} of {{total}}', { n: d, total: t }));
          job.progress(1 - share + share * (d / Math.max(1, t)));
        },
      }));
      job.done({ result: { rebuilt: stale.length, notebookChanged: nb?.changed || 0 } });
      markDone();
      return { rebuilt: stale.length, notebookChanged: nb?.changed || 0 };
    } catch (e) {
      job.fail(e);
      return { error: String(e?.message || e) };
    }
  })().finally(() => { running = null; });
  return running;
}
