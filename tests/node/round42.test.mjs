/**
 * Round 42: assistants on hosts from "Answers with" (A1/A6), finding
 * assistants (R1), where an entry lives (Y2),
 * profile pictures' sizes (H1/U2/U3).
 */
import assert from 'node:assert/strict';

const ok = (m) => console.log('  ✓', m);
const { hostSpecOf } = await import('../../src/features/assistants/hostConfig.js');
const { rankAssistants, scoreAssistant } = await import('../../src/features/assistants/searchRank.js');
const { assistantHandle } = await import('../../src/features/people/handles.js');
const { syncFacts } = await import('../../src/features/notebook/syncFacts.js');
const { sizeFor } = await import('../../src/services/media/prepareImage.js');

{
  const conns = [{ id: 'c1', kind: 'groq', label: 'Groq', model: 'llama', hasKey: true }, { id: 'c2', kind: 'openai', label: 'OpenAI', hasKey: true }];
  const s = hostSpecOf({ models: [{ connectionId: 'c1', model: 'llama-3.3' }] }, conns);
  assert.deepEqual({ ...s }, { provider: 'openai', baseUrl: 'https://api.groq.com/openai/v1', model: 'llama-3.3', connectionId: 'c1', label: 'Groq', keyName: 'GROQ_KEY', needsKey: true });
  assert.equal(hostSpecOf({ connectionId: 'c2', model: 'gpt-4.1' }, conns).baseUrl, null, 'OpenAI: the host knows its address');
  assert.equal(hostSpecOf({ models: [{ connectionId: 'local', model: 'x' }] }, conns), null, 'an on-device model cannot run on a host');
  assert.equal(hostSpecOf({ models: [{ connectionId: 'c2' }] }, conns), null, 'no model chosen: nothing to send');
  ok('the host answers with the provider and model of "Answers with" (no second form)');
}

{
  const list = [{ id: 1, name: 'Spanish Tutor', description: 'grammar and talk' }, { id: 2, name: 'Vexy', handle: 'vexy' }, { id: 3, name: 'Grammar Bot' }, { id: 4, name: 'Other', description: 'Spanish news' }];
  assert.deepEqual(rankAssistants(list, 'spanish', assistantHandle).map(a => a.id), [1, 4], 'handle/name before description');
  assert.deepEqual(rankAssistants(list, '@vexy', assistantHandle).map(a => a.id), [2]);
  assert.deepEqual(rankAssistants(list, 'gram', assistantHandle).map(a => a.id), [3, 1]);
  assert.ok(scoreAssistant({ name: 'Spanish Tutor' }, 'spanish-tutor', assistantHandle) > scoreAssistant({ name: 'Spanish Tutor' }, 'tutor', assistantHandle));
  ok('assistants are found by @handle first, then name, then what they do');
}

// (Round 114: the landing's groove — NoiseClouds — is no longer in the app; its check went with it.)

{
  const t = (k, d, p) => String(d).replace(/\{\{(\w+)\}\}/g, (_, x) => p?.[x] ?? '');
  const servers = [{ id: 's1', name: 'Club', instanceId: 'h1' }];
  const instances = [{ id: 'h1', name: 'Cloud', notebookSync: true, syncScope: null }];
  const inScope = (scope, a) => !a.serverId;
  assert.match(syncFacts({ serverId: 's1' }, { servers, instances, inScope, t })[0].title, /Club's Library/);
  assert.match(syncFacts({ id: 'x' }, { servers, instances, inScope, t })[0].title, /synced with Cloud/);
  assert.match(syncFacts({ id: 'x' }, { servers, instances: [], inScope, t })[0].title, /Only on this phone/);
  const app = syncFacts({ serverId: 's1', workspaceId: 'w' }, { servers, instances, inScope, fileCount: 7, t });
  assert.match(app[1].title, /7 project file/); assert.match(app[1].subtitle, /travel/);
  ok('an entry\'s Info says where it lives and how it syncs');
}

{
  assert.deepEqual(sizeFor('header', 4000, 1333), { width: 1200, height: 400 });
  assert.deepEqual(sizeFor('avatar', 3000, 3000), { width: 512, height: 512 });
  assert.equal(sizeFor('avatar', 400, 400), null, 'small pictures are not enlarged');
  ok('headers and avatars are made small before they are kept or sent');
}

console.log('round42 ok');
