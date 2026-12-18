/** Explicit project/workspace identity and archive path safety. */
import assert from 'node:assert/strict';
import { normalizeArchiveMember, matchingWorkspaces, selectWorkspace } from '../../src/services/workspace/archivePaths.js';
import { ensureProject, ensureWorkspace, listWorkspaces, importsForWorkspace, recordWorkspaceImport } from '../../src/db/workspaces.js';
import { parseWorkflow, planWorkflow, workflowMarkdown } from '../../src/services/workflows/workflow.js';
import { saveContinuation, getContinuation } from '../../src/db/continuation.js';

const ok = (m) => console.log('  ✓', m);

assert.deepEqual(normalizeArchiveMember('wrong-label\\nested\\safe.js'), { path: 'wrong-label/nested/safe.js' });
assert.equal(normalizeArchiveMember('../escape.js').unsafe, true);
assert.equal(normalizeArchiveMember('/absolute.js').unsafe, true);
assert.equal(normalizeArchiveMember('C:\\absolute.js').unsafe, true);
ok('archive member normalization treats the root label as a path component and rejects traversal/absolute members before writes');

await ensureProject({ id: 'project_one', displayName: 'Same name' });
await ensureProject({ id: 'project_two', displayName: 'Same name' });
await ensureWorkspace({ id: 'ws_one', projectId: 'project_one', displayName: 'Same name' });
await ensureWorkspace({ id: 'ws_two', projectId: 'project_two', displayName: 'Same name' });
await recordWorkspaceImport({ id: 'import_one', workspaceId: 'ws_one', archiveName: 'wrong-label.zip', archiveRoot: 'wrong-label', byteCount: 42, provenance: { source: 'test' } });
const rows = await listWorkspaces();
assert.deepEqual(rows.filter(x => x.displayName === 'Same name').map(x => x.id), ['ws_one', 'ws_two']);
assert.equal((await importsForWorkspace('ws_one'))[0].archiveRoot, 'wrong-label');
ok('duplicate display names retain independent project/workspace IDs and separate import provenance');

const artifacts = [
  { id: 'art_one', type: 'workspace', workspaceId: 'ws_one', projectId: 'project_one', title: 'Same name' },
  { id: 'art_two', type: 'workspace', workspaceId: 'ws_two', projectId: 'project_two', title: 'Same name' },
];
const list = artifacts.map(a => ({ id: a.workspaceId, projectId: a.projectId, name: a.title, artifactId: a.id }));
assert.equal(matchingWorkspaces(list, 'ws_one').length, 1);
assert.equal(matchingWorkspaces(list, 'Same name').length, 2);
assert.equal(selectWorkspace(list, 'Same name'), null);
ok('workflow resolution exposes exact IDs and reports duplicate names as ambiguous instead of picking one');

const workflowText = workflowMarkdown({ title: 'Build app', workspaceId: 'ws_one', steps: [{ name: 'Check', lang: 'js', command: 'console.log(1)' }] });
const parsed = parseWorkflow(workflowText);
assert.equal(parsed.workspaceId, 'ws_one');
assert.equal(parsed.workspace, null);
assert.equal(planWorkflow(parsed).steps[0].dependsOn.length, 0);
assert.equal(planWorkflow(parsed).valid, true);
ok('workflow definitions persist a stable workspace ID and remain readable without a display name');

await saveContinuation({ id: 'workflow:build', projectId: 'project_one', workspaceId: 'ws_one', objective: 'Build app', status: 'paused', currentStep: 1,
  completed: [{ seq: 0, name: 'Install', status: 'completed' }], pending: [{ seq: 1, name: 'Test', status: 'pending' }], nextAction: 'Run step 2: Test', decisions: ['Use the existing workspace'] });
const continuation = await getContinuation('workflow:build');
assert.equal(continuation.currentStep, 1);
assert.equal(continuation.workspaceId, 'ws_one');
assert.equal(continuation.nextAction, 'Run step 2: Test');
ok('continuation state survives a database round trip with current step, scope, and next action');

console.log('\nALL IDENTITY TESTS PASSED');
