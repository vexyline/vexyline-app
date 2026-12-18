import {
  chatContinuationId, getChatContinuation, patchContinuation, saveContinuation,
  saveInvestigationFinding,
  saveContinuationSource,
} from '../../db/continuation';
import { recentTurns } from '../../db/messages';
import { appGetState } from '../appState';
import { history as workspaceHistory } from '../workspace/journal';
import { prepareTask, isProjectWorkRequest } from './taskContinuity';

// Recognisers live with the general task model (taskContinuity.js).
export { isContinueRequest, isProjectWorkRequest, isInvestigationRequest } from './taskContinuity';
const boundedFacts = (facts) => [
  ...facts.filter(f => f.type === 'finding').slice(-30),
  ...facts.filter(f => f.type === 'source_cursor').slice(-10),
];

async function recoverEarlierWork(roomId, assistantId) {
  const candidates = (appGetState().notebook?.artifacts || [])
    .filter(a => a.type === 'workspace' && a.workspaceId && a.roomId === roomId && a.assistantId === assistantId);
  const ids = [...new Set(candidates.map(a => a.workspaceId))];
  if (ids.length !== 1) return null;
  const requests = await recentTurns(roomId, { limit: 40 }).catch(() => []);
  const request = requests.find(m => m.role === 'user' && isProjectWorkRequest(m.originalText)
    && !/^\s*↪\s*Forwarded/i.test(m.originalText));
  if (!request) return null;
  const workspace = candidates.find(a => a.workspaceId === ids[0]);
  const changes = await workspaceHistory(ids[0], { limit: 8 }).catch(() => []);
  const id = chatContinuationId(roomId, assistantId, request.id);
  await saveContinuation({
    id, roomId, assistantId, sourceMessageId: request.id,
    projectId: workspace.projectId || null, workspaceId: ids[0],
    objective: request.originalText.slice(0, 600), status: 'paused',
    currentStep: changes.length,
    completed: changes.map(c => ({ tool: 'workspace_change', detail: c.label || 'change', paths: c.files.slice(0, 4) })).reverse(),
    pending: [], nextAction: `Review saved progress in workspace ${ids[0]} and continue the original request.`,
  });
  return getChatContinuation(roomId, assistantId);
}

/**
 * The record for this turn (see taskContinuity.prepareTask): a new project or
 * investigation request starts a new thread; a follow-up joins the current
 * one; a bare Continue resumes the latest unfinished thread and never
 * changes its objective. Work from before records existed is recovered only
 * from unambiguous evidence.
 */
export async function prepareProjectContinuation({ roomId, assistantId, text, messageId }) {
  return prepareTask({ roomId, assistantId, text, messageId, recover: () => recoverEarlierWork(roomId, assistantId) });
}

export async function bindProjectWorkspace(continuation, workspace) {
  if (!continuation?.id || !workspace?.id) return continuation;
  return patchContinuation(continuation.id, {
    projectId: workspace.projectId || null, workspaceId: workspace.id,
    ...(continuation.kind === 'task' ? { kind: 'project' } : {}),
    status: 'running', nextAction: `Continue the current objective in workspace ${workspace.id}.`,
  });
}

export async function recordProjectAction(continuation, { tool, path = null, detail = null }) {
  if (!continuation?.id) return continuation;
  const step = { tool, ...(path ? { path } : {}), ...(detail ? { detail: String(detail).slice(0, 160) } : {}) };
  const completed = [...(continuation.completed || []), step].slice(-30);
  return patchContinuation(continuation.id, {
    completed, currentStep: (continuation.currentStep || 0) + 1, status: 'running',
    nextAction: continuation.pending?.[0]?.name || `Continue ${continuation.objective || 'the current project'} in workspace ${continuation.workspaceId || 'the selected workspace'}; review the last recorded action before making changes.`,
  });
}

/** Keep source identity and a next-line cursor; never copy a whole book or file. */
export async function recordSourceRead(continuation, { sourceKind, artifactId = null, workspaceId = null, path = null,
  title, fromLine, toLine, nextLine, nextChar = 0, totalLines, revision }) {
  if (!continuation?.id) return continuation;
  const sourceId = sourceKind === 'file' ? `${workspaceId}:${path}` : artifactId;
  await saveContinuationSource(continuation.id, { sourceId, sourceKind, artifactId,
    workspaceId, path, title, nextLine, nextChar, totalLines, revision });
  const facts = (continuation.facts || []).filter(f => !(f.type === 'source_cursor' && f.sourceId === sourceId));
  facts.push({ type: 'source_cursor', sourceKind, sourceId, artifactId, workspaceId, path,
    title: String(title || sourceId).slice(0, 120), nextLine, nextChar, totalLines, revision });
  const completed = [...(continuation.completed || []), { tool: sourceKind === 'file' ? 'read_file' : 'read_artifact',
    sourceId, fromLine, toLine }].slice(-30);
  return patchContinuation(continuation.id, {
    facts: boundedFacts(facts), completed, currentStep: (continuation.currentStep || 0) + 1, status: 'running',
    nextAction: nextLine <= totalLines
      ? `Continue reading ${sourceKind === 'file' ? `file ${path} in workspace ${workspaceId}` : `artifact ${artifactId}`} from line ${nextLine}${nextChar ? `, character ${nextChar}` : ''}.`
      : `Finished reading ${sourceKind === 'file' ? `file ${path}` : `artifact ${artifactId}`}; review findings and choose the next source or synthesis step.`,
  });
}

export async function recordInvestigationFinding(continuation, { text, artifactId = null, source = null }) {
  if (!continuation?.id || continuation.kind !== 'investigation') return continuation;
  const note = String(text || '').trim().slice(0, 400);
  if (!note) return continuation;
  await saveInvestigationFinding({ continuationId: continuation.id, text: note, artifactId, source });
  const facts = boundedFacts([...(continuation.facts || []), { type: 'finding', text: note,
    ...(artifactId ? { artifactId } : {}), ...(source ? { source: String(source).slice(0, 300) } : {}) }]);
  const completed = [...(continuation.completed || []), { tool: 'save_investigation_finding', artifactId }].slice(-30);
  return patchContinuation(continuation.id, { facts, completed,
    currentStep: (continuation.currentStep || 0) + 1, status: 'running' });
}

export async function pauseProjectContinuation(continuation, { error = null } = {}) {
  if (!continuation?.id) return;
  await patchContinuation(continuation.id, {
    status: 'paused', lastError: error ? String(error).slice(0, 240) : null,
    nextAction: continuation.nextAction || 'Review saved progress and resume the current objective.',
  });
}
