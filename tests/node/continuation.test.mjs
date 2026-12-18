import assert from 'node:assert/strict';
import { configureAppState } from '../../src/services/appState.js';
import { getChatContinuation, getContinuation, listContinuations, listInvestigationFindings, listContinuationSources, saveContinuationSource } from '../../src/db/continuation.js';
import { insertMessage } from '../../src/db/messages.js';
import { assembleContext } from '../../src/services/context/contextManager.js';
import { prepareProjectContinuation, pauseProjectContinuation } from '../../src/services/context/projectContinuation.js';
import { bindProjectWorkspace } from '../../src/services/context/projectContinuation.js';
import workflows from '../../src/services/context/injectors/workflows.js';
import { readFile, writeFile } from '../../src/services/workspace/storage.js';
import { configureRegistry } from '../../src/services/llm/registry.js';
import { runTurn } from '../../src/services/context/contextManager.js';
import { buildProjectMap } from '../../src/services/map/builders/project.js';
import { saveMap } from '../../src/db/maps.js';
import { numbered } from '../../src/services/edit/textEdits.js';

const artifacts = [];
configureAppState({
  getState: () => ({ notebook: { artifacts, folders: [] }, connections: { connections: [] }, contacts: { contacts: [] } }),
  dispatch: action => { if (action.type === 'notebook/addArtifact') artifacts.unshift(action.payload); },
});

const roomId = 'room_continue_test';
const assistant = { id: 'assistant_continue_test', name: 'Builder', contextStrategy: 'session' };
const objective = 'Start a large test project in a workspace and implement its modules';
let state = await prepareProjectContinuation({ roomId, assistantId: assistant.id, text: objective, messageId: 'request_1' });
assert.equal(state.objective, objective);
const initialCtx = { assistant, roomId, turnText: objective, continuation: state, isContinue: false };
const initialTools = Object.fromEntries(workflows.tools(initialCtx).map(t => [t.name, t]));
const created = await initialTools.create_workspace.run({ name: 'Original test project' });
assert.match(created, /workspace_id=ws_/);
state = await getChatContinuation(roomId, assistant.id);
assert(state.projectId && state.workspaceId);
assert.match(await initialTools.write_file.run({ path: 'src/main.js', content: 'export const answer = 42;' }), /Wrote src\/main.js/);
assert.match(await initialTools.save_project_plan.run({ steps: ['Build parser', 'Run tests'] }), /Saved 2 pending/);
await pauseProjectContinuation(await getChatContinuation(roomId, assistant.id));

await insertMessage({
  id: 'old_forward', roomId, role: 'user', seq: 10,
  originalText: '↪ Forwarded: ComfyUI/RunPod project',
  attachments: [{ type: 'artifact', artifactId: 'old_comfy', title: 'ComfyUI/RunPod project' }],
});
const saved = await prepareProjectContinuation({ roomId, assistantId: assistant.id, text: 'Continue', messageId: 'request_2' });
assert.equal(saved.workspaceId, state.workspaceId);
assert.equal(saved.objective, objective);
assert.equal(saved.nextAction, 'Build parser');

const resumed = await assembleContext({
  assistant, roomId, turnMessages: [{ id: 'request_2', role: 'user', originalText: 'Continue' }],
  history: [
    { id: 'old_forward', role: 'user', originalText: '↪ Forwarded: ComfyUI/RunPod project' },
    { id: 'request_1', role: 'user', originalText: objective },
  ], knowledge: [], continuation: saved,
  capabilities: { contextWindow: 16384, maxOutput: 1024, supportsTools: true },
});
assert.match(resumed.system, /ACTIVE PROJECT WORK/);
assert.match(resumed.system, new RegExp(saved.workspaceId));
assert(!resumed.system.includes('ComfyUI/RunPod project'), 'old forwarded artifact is not promoted into bare continuation context');
assert(!JSON.stringify(resumed.messages).includes('ComfyUI/RunPod project'), 'old forwarding card does not displace the active project in history');
assert(resumed.tools.some(t => t.name === 'write_file'), 'workspace tools load for Continue');
assert(resumed.tools.some(t => t.name === 'map_find'), 'map tools load for Continue');
const continuedTools = Object.fromEntries(resumed.tools.map(t => [t.name, t]));
assert.match(await continuedTools.list_continuations.run({}), new RegExp(saved.workspaceId));
assert.match(await continuedTools.create_workspace.run({ name: 'ComfyUI/RunPod project' }), /cannot switch projects/);
assert.match(await continuedTools.write_file.run({ path: 'src/next.js', content: 'export const next = true;' }), /Wrote src\/next.js/);
assert.equal(await readFile(saved.workspaceId, 'src/next.js'), 'export const next = true;');
assert.equal(artifacts.filter(a => a.type === 'workspace').length, 1);
assert.equal((await getChatContinuation(roomId, assistant.id)).workspaceId, saved.workspaceId);
assert.equal(await getChatContinuation('another_room', assistant.id), null);
assert.equal(await getChatContinuation(roomId, 'another_assistant'), null);
console.log('  ✓ Continue resumes the saved room/assistant project and workspace despite an older forwarded artifact');

const missing = await assembleContext({
  assistant, roomId: 'room_without_project',
  turnMessages: [{ id: 'request_3', role: 'user', originalText: 'Continue' }],
  history: [], knowledge: [], continuation: null,
  capabilities: { contextWindow: 16384, maxOutput: 1024, supportsTools: true },
});
assert.match(missing.system, /no saved active task/);
const missingCreate = missing.tools.find(t => t.name === 'create_workspace');
assert.match(await missingCreate.run({ name: 'Unrelated forwarded project' }), /do not create one/);
console.log('  ✓ Continue without saved state requests clarification instead of making a workspace');

const legacyRoom = 'room_legacy_continue';
const legacyAssistant = 'assistant_legacy_continue';
const legacyWorkspace = 'ws_legacy_original';
artifacts.push({ id: 'art_legacy', type: 'workspace', title: 'Legacy test project', workspaceId: legacyWorkspace,
  projectId: 'project_legacy', roomId: legacyRoom, assistantId: legacyAssistant });
await insertMessage({ id: 'legacy_request', roomId: legacyRoom, role: 'user', seq: 1,
  originalText: 'Start a test project in a workspace with modules and checks' });
await insertMessage({ id: 'legacy_forward', roomId: legacyRoom, role: 'user', seq: 2,
  originalText: '↪ Forwarded: ComfyUI/RunPod project', attachments: [{ type: 'artifact', artifactId: 'old_comfy' }] });
const recovered = await prepareProjectContinuation({ roomId: legacyRoom, assistantId: legacyAssistant, text: 'Continue' });
assert.equal(recovered.workspaceId, legacyWorkspace);
assert.match(recovered.objective, /test project/);
artifacts.push({ id: 'art_legacy_second', type: 'workspace', title: 'Another workspace', workspaceId: 'ws_ambiguous',
  projectId: 'project_other', roomId: 'room_ambiguous', assistantId: legacyAssistant });
artifacts.push({ id: 'art_legacy_third', type: 'workspace', title: 'Third workspace', workspaceId: 'ws_ambiguous_2',
  projectId: 'project_other', roomId: 'room_ambiguous', assistantId: legacyAssistant });
await insertMessage({ id: 'ambiguous_request', roomId: 'room_ambiguous', role: 'user', seq: 1,
  originalText: 'Start a test project in a workspace' });
assert.equal(await prepareProjectContinuation({ roomId: 'room_ambiguous', assistantId: legacyAssistant, text: 'Continue' }), null);
console.log('  ✓ pre-fix work is recovered only from an unambiguous same-room, same-assistant workspace');

globalThis.__localAvailable = true;
configureRegistry({ getState: () => ({ connections: { connections: [], roles: {} } }), dispatch: () => {} });
const lifecycleRoom = 'room_lifecycle_continue';
const lifecycleAssistant = { id: 'assistant_lifecycle', name: 'Builder', contextStrategy: 'none' };
await runTurn({ assistant: lifecycleAssistant, roomId: lifecycleRoom, messageId: 'reply_start',
  turnMessages: [{ id: 'request_start', role: 'user', originalText: 'Start a test project in a workspace' }], history: [] });
const started = await getChatContinuation(lifecycleRoom, lifecycleAssistant.id);
assert.equal(started.status, 'paused', 'the chat turn leaves a durable resumable record');
assert.match(started.objective, /test project/);
assert.equal(started.sourceMessageId, 'request_start');
const continuedTurn = await runTurn({ assistant: lifecycleAssistant, roomId: lifecycleRoom, messageId: 'reply_resume',
  turnMessages: [{ id: 'request_resume', role: 'user', originalText: 'Continue' }], history: [] });
assert.match(continuedTurn.snapshot.systemPrompt, /ACTIVE PROJECT WORK/);
assert.equal((await getChatContinuation(lifecycleRoom, lifecycleAssistant.id)).objective, started.objective);
globalThis.__localAvailable = false;
console.log('  ✓ real chat turns persist the objective and load it again for Continue');

const multiRoom = 'room_multiple_projects';
const multiAssistant = 'assistant_multiple_projects';
const firstProject = await prepareProjectContinuation({ roomId: multiRoom, assistantId: multiAssistant,
  text: 'Start a project in a workspace for a test runner', messageId: 'first_project_request' });
const secondProject = await prepareProjectContinuation({ roomId: multiRoom, assistantId: multiAssistant,
  text: 'Start a project in a workspace for a compiler', messageId: 'second_project_request' });
assert.notEqual(firstProject.id, secondProject.id);
assert.match((await getContinuation(firstProject.id)).objective, /test runner/);
assert.equal((await prepareProjectContinuation({ roomId: multiRoom, assistantId: multiAssistant, text: 'Continue' })).id, secondProject.id);
assert.equal((await listContinuations({ roomId: multiRoom, assistantId: multiAssistant })).length, 2);
console.log('  ✓ a newer project becomes active without overwriting the older project record');

const noWorkspaceCtx = { assistant: { id: multiAssistant }, roomId: multiRoom,
  continuation: secondProject, isContinue: true, turnText: 'Continue' };
const noWorkspaceTools = Object.fromEntries(workflows.tools(noWorkspaceCtx).map(t => [t.name, t]));
assert.match(await noWorkspaceTools.create_workspace.run({ name: 'ComfyUI/RunPod project' }), /no workspace is selected yet/);
assert.match(await noWorkspaceTools.select_workspace.run({ workspace_id: saved.workspaceId }), /Ask the user which workspace/);
console.log('  ✓ an objective without a selected workspace cannot adopt a forwarded workspace on Continue');

const researchRoom = 'room_long_book';
const researcher = { id: 'assistant_long_book', name: 'Researcher', contextStrategy: 'session' };
const longLine = `Chapter 1: ${'a long passage with evidence and interpretation. '.repeat(1300)}`;
artifacts.push({ id: 'book_source', type: 'report', title: 'Long book', content: longLine,
  createdAt: '2026-10-03T10:00:00Z', roomId: researchRoom, assistantId: researcher.id });
let investigation = await prepareProjectContinuation({ roomId: researchRoom, assistantId: researcher.id,
  text: 'Investigate this long book and corpus of text', messageId: 'book_request' });
assert.equal(investigation.kind, 'investigation');
const researchContext = await assembleContext({ assistant: researcher, roomId: researchRoom,
  turnMessages: [{ id: 'book_request', role: 'user', originalText: 'Investigate this long book and corpus of text' }],
  history: [], knowledge: [], continuation: investigation,
  capabilities: { contextWindow: 16384, maxOutput: 1024, supportsTools: true } });
const researchTools = Object.fromEntries(researchContext.tools.map(t => [t.name, t]));
const firstBookPage = await researchTools.read_artifact.run({ id: 'book_source' });
assert.match(firstBookPage, /continues: read_artifact from_line=1 from_char=/);
assert(firstBookPage.length <= researchContext.resultChars);
const firstBookCursor = researchContext.ctx.continuation.facts.find(f => f.artifactId === 'book_source');
assert(firstBookCursor.nextChar > 0);
assert.match(await researchTools.read_artifact.run({ id: 'book_source', from_line: 1 }),
  new RegExp(`from_line=1 from_char=${firstBookCursor.nextChar}`));
assert.equal((await listContinuationSources(investigation.id)).sources[0].nextChar, firstBookCursor.nextChar);
assert.match(await researchTools.save_investigation_finding.run({ text: 'The first chapter presents a recurring theme.', artifact_id: 'book_source' }), /Saved finding/);
await pauseProjectContinuation(await getChatContinuation(researchRoom, researcher.id));
investigation = await prepareProjectContinuation({ roomId: researchRoom, assistantId: researcher.id, text: 'Continue' });
const resumedResearch = await assembleContext({ assistant: researcher, roomId: researchRoom,
  turnMessages: [{ id: 'book_continue', role: 'user', originalText: 'Continue' }],
  history: [], knowledge: [], continuation: investigation,
  capabilities: { contextWindow: 16384, maxOutput: 1024, supportsTools: true } });
assert.match(resumedResearch.system, /ACTIVE INVESTIGATION/);
assert.match(resumedResearch.system, /recurring theme/);
assert(resumedResearch.tools.some(t => t.name === 'read_artifact'));
const secondBookPage = await resumedResearch.tools.find(t => t.name === 'read_artifact').run({ id: 'book_source' });
assert(secondBookPage.includes(`1| ${longLine.slice(firstBookCursor.nextChar, firstBookCursor.nextChar + 40)}`));
assert(JSON.stringify((await getChatContinuation(researchRoom, researcher.id)).facts).length < 3000,
  'continuation keeps cursors and findings, not a copy of the book');
const findingTool = resumedResearch.tools.find(t => t.name === 'save_investigation_finding');
for (let i = 0; i < 35; i++) await findingTool.run({ text: `Finding ${i}`, artifact_id: 'book_source' });
const compactedResearch = await getChatContinuation(researchRoom, researcher.id);
assert.equal(compactedResearch.facts.filter(f => f.type === 'finding').length, 30);
assert(compactedResearch.facts.some(f => f.type === 'source_cursor' && f.artifactId === 'book_source'),
  'bounded findings never evict the source cursor');
const notesPage = await resumedResearch.tools.find(t => t.name === 'read_investigation_notes').run({ from: 0, limit: 10 });
assert.match(notesPage, /36 saved findings/);
assert.match(notesPage, /The first chapter presents a recurring theme/);
assert.match(notesPage, /Finding 0/);
assert.match(notesPage, /next: from=10/);
assert.equal((await listInvestigationFindings(investigation.id, { from: 30, limit: 10 })).findings.length, 6);
await resumedResearch.tools.find(t => t.name === 'note_finding').run(
  { text: 'A related external source supports the theme.', source: 'https://example.org/source' },
  { roomId: researchRoom, assistantId: researcher.id });
assert.equal((await listInvestigationFindings(investigation.id)).total, 37,
  'existing research findings also enter the durable investigation record');
const book = artifacts.find(a => a.id === 'book_source');
book.content = `Z${book.content.slice(1)}`;
assert.match(await resumedResearch.tools.find(t => t.name === 'read_artifact').run({ id: 'book_source' }), /stale/);
console.log('  ✓ long-book investigation retains findings and resumes inside a single oversized line');

const codeRoom = 'room_large_code';
const coder = { id: 'assistant_large_code', name: 'Coder', contextStrategy: 'session' };
const workspaceId = 'ws_large_code';
const mapId = `map_${workspaceId}`;
const code = `export const generated = '${'x'.repeat(12000)}';`;
writeFile(workspaceId, 'src/giant.js', code);
await saveMap(buildProjectMap({ mapId, workspaceId, projectId: 'project_large_code', name: 'Large code',
  files: [{ path: 'src/giant.js', text: code }] }));
let codeTask = await prepareProjectContinuation({ roomId: codeRoom, assistantId: coder.id,
  text: 'Build a project in a workspace and inspect the large code file', messageId: 'code_request' });
codeTask = await bindProjectWorkspace(codeTask, { id: workspaceId, projectId: 'project_large_code' });
const codeContext = await assembleContext({ assistant: coder, roomId: codeRoom,
  turnMessages: [{ id: 'code_continue', role: 'user', originalText: 'Continue' }],
  history: [], knowledge: [], continuation: codeTask,
  capabilities: { contextWindow: 16384, maxOutput: 1024, supportsTools: true } });
const readCode = codeContext.tools.find(t => t.name === 'read_file');
const firstCodePage = await readCode.run({ path: 'src/giant.js' });
assert.match(firstCodePage, /more: read_file from_line=1 from_char=/);
const firstCodeCursor = codeContext.ctx.continuation.facts.find(f => f.sourceKind === 'file');
assert.match(await codeContext.tools.find(t => t.name === 'list_inspected_sources').run({}), /src\/giant\.js/);
await pauseProjectContinuation(await getChatContinuation(codeRoom, coder.id));
const resumedCodeTask = await prepareProjectContinuation({ roomId: codeRoom, assistantId: coder.id, text: 'Continue' });
const resumedCode = await assembleContext({ assistant: coder, roomId: codeRoom,
  turnMessages: [{ id: 'code_continue_2', role: 'user', originalText: 'Continue' }],
  history: [], knowledge: [], continuation: resumedCodeTask,
  capabilities: { contextWindow: 16384, maxOutput: 1024, supportsTools: true } });
assert.match(resumedCode.system, /src\/giant\.js next line 1 character/);
const secondCodePage = await resumedCode.tools.find(t => t.name === 'read_file').run({});
assert(secondCodePage.includes(`1| ${code.slice(firstCodeCursor.nextChar, firstCodeCursor.nextChar + 40)}`));
writeFile(workspaceId, 'src/giant.js', `${code} // changed`);
assert.match(await resumedCode.tools.find(t => t.name === 'read_file').run({}), /stale/);
console.log('  ✓ large code inspection resumes the same file at its saved character cursor');

const inspectRoom = 'room_inspect_codebase';
const inspectAssistant = { id: 'assistant_inspect_codebase', name: 'Analyst', contextStrategy: 'session' };
writeFile(workspaceId, 'src/giant.js', code);
let inspection = await prepareProjectContinuation({ roomId: inspectRoom, assistantId: inspectAssistant.id,
  text: 'Investigate this large codebase and build project context', messageId: 'inspect_request' });
assert.equal(inspection.kind, 'investigation');
const inspectCtx = await assembleContext({ assistant: inspectAssistant, roomId: inspectRoom,
  turnMessages: [{ role: 'user', originalText: 'Investigate this large codebase and build project context' }],
  history: [], knowledge: [], continuation: inspection,
  capabilities: { contextWindow: 16384, maxOutput: 1024, supportsTools: true } });
assert.match(await inspectCtx.tools.find(t => t.name === 'read_file').run({ map: mapId, path: 'src/giant.js', from_line: 1 }), /src\/giant\.js/);
inspection = await getChatContinuation(inspectRoom, inspectAssistant.id);
assert.equal(inspection.workspaceId, workspaceId);
assert.equal((await prepareProjectContinuation({ roomId: inspectRoom, assistantId: inspectAssistant.id,
  text: 'Continue' })).workspaceId, workspaceId);
for (let i = 0; i < 23; i++) await saveContinuationSource(inspection.id, {
  sourceId: `${workspaceId}:src/module_${i}.js`, sourceKind: 'file', workspaceId,
  path: `src/module_${i}.js`, title: `src/module_${i}.js`, nextLine: i + 2,
  totalLines: 100, revision: 'source-revision',
});
const inspectedFirst = await listContinuationSources(inspection.id, { limit: 10 });
const inspectedLast = await listContinuationSources(inspection.id, { from: 20, limit: 10 });
assert.equal(inspectedFirst.total, 24);
assert.equal(inspectedFirst.next, 10);
assert.equal(inspectedLast.sources.length, 4);
console.log('  ✓ codebase investigation binds its first inspected file to the workspace for later continuation');

const unicodeLine = `${'a'.repeat(95)}😀 after`;
const unicodeFirst = numbered(unicodeLine, { maxChars: 100 });
const unicodeNext = numbered(unicodeLine, { from: unicodeFirst.nextLine, fromChar: unicodeFirst.nextChar, maxChars: 100 });
assert(!unicodeFirst.text.includes('\uD83D'), 'a page never ends with half of an emoji');
assert.match(unicodeNext.text, /😀 after/);
console.log('  ✓ page cursors preserve Unicode characters at chunk boundaries');
