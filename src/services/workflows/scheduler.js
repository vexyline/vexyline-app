/**
 * Routines = workflow + trigger + YOUR approval, pinned to the workflow's
 * exact text (a hash). Change any step and it stops running by itself until
 * you approve again. Only you can approve (in the app) — no assistant tool.
 *
 * While the app is open: checks every minute ("every 6h", "daily 09:00") and
 * after a successful push ("after sync"). With the app closed nothing runs —
 * that is the future server's job (docs/plans/server.md).
 */
import { AppState } from 'react-native';
import { appGetState, appDispatchAction } from '../appState';
import { patchArtifact } from '../../store/slices/notebookSlice';
import { parseWorkflow, isDue } from './workflow';
import { runWorkflow, workflowHash, closeStaleRuns } from './engine';

const running = new Set();

const routines = () => (appGetState().notebook?.artifacts || [])
  .filter(a => a.type === 'workflow' && a.routine?.enabled && a.routine?.approvedHash);

async function fire(a) {
  if (running.has(a.id)) return;
  running.add(a.id);
  try {
    appDispatchAction(patchArtifact({ id: a.id, routine: { ...a.routine, lastRunAt: new Date().toISOString() } }));
    const r = await runWorkflow(a, { trigger: 'routine' });
    appDispatchAction(patchArtifact({ id: a.id, routine: { ...a.routine, lastRunAt: new Date().toISOString(), lastStatus: r.status, lastSummary: r.summary } }));
  } finally {
    running.delete(a.id);
  }
}

export function tick(now = Date.now()) {
  for (const a of routines()) {
    const w = parseWorkflow(a.content);
    if (isDue(w.trigger, a.routine.lastRunAt, now)) fire(a);
  }
}

/** After a successful push of a workspace: its "after sync" routines. */
export function afterSync(workspaceId) {
  for (const a of routines()) {
    const w = parseWorkflow(a.content);
    if (w.trigger.kind !== 'afterSync') continue;
    const ws = (appGetState().notebook?.artifacts || []).find(x => x.type === 'workspace' && x.workspaceId === workspaceId);
    if (ws && (w.workspace === workspaceId || (w.workspace || '').toLowerCase() === (ws.title || '').toLowerCase())) fire(a);
  }
}

/** Approve (or withdraw) a routine — the USER's action, from the app. */
export function setRoutine(artifact, { enabled }) {
  appDispatchAction(patchArtifact({
    id: artifact.id,
    routine: enabled
      ? { ...(artifact.routine || {}), enabled: true, approvedHash: workflowHash(artifact.content), approvedAt: new Date().toISOString() }
      : { ...(artifact.routine || {}), enabled: false, approvedHash: null },
  }));
}

export const routineState = (artifact) => {
  const r = artifact.routine || {};
  if (!r.enabled) return 'off';
  return r.approvedHash === workflowHash(artifact.content) ? 'approved' : 'changed';
};

let timer = null;
export function startScheduler() {
  if (timer) return;
  closeStaleRuns();
  timer = setInterval(() => { if (AppState.currentState === 'active') tick(); }, 60000);
  AppState.addEventListener('change', (s) => { if (s === 'active') tick(); });
  tick();
}
