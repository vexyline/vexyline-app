/**
 * Round 54: one capability contract for assistants and workflows; review states that an
 * assistant cannot turn into approvals; reference roles; edit shapes understood; pictures
 * written in pieces; a dataset manifest from approvals only.
 */
import assert from 'node:assert/strict';

const ok = (m) => console.log('  ✓', m);

{
  const { invoke, registerCapability, recordLine, codeOf, CapabilityError } = await import('../../src/services/capabilities/registry.js');
  registerCapability({ id: 'echo-test', title: 'Echo', run: async (i) => ({ model: 'm1', outputs: [{ id: 'out1', type: 'image', folderPath: 'A / B' }], inputs: i }) });
  registerCapability({ id: 'fail-test', title: 'Fail', run: async () => { throw new CapabilityError('FOLDER_UNRESOLVED', 'No Library folder "x".'); } });
  registerCapability({ id: 'oom-test', title: 'OOM', run: async () => { throw new Error('java.lang.OutOfMemoryError: Failed to allocate a 2347448 byte allocation'); } });
  const good = await invoke('echo-test', { prompt: 'p' });
  assert.ok(good.ok && good.requestId.startsWith('req_') && good.review === 'candidate' && good.outputs[0].id === 'out1');
  assert.match(recordLine(good), /review: candidate \(not approved\)/);
  const bad = await invoke('fail-test', {});
  assert.deepEqual([bad.ok, bad.error.code, bad.outputs.length], [false, 'FOLDER_UNRESOLVED', 0]);
  assert.match(recordLine(bad), /^CAPABILITY_FAILED fail-test \[req_.*\] FOLDER_UNRESOLVED: .*Nothing was created\.$/);
  const oom = await invoke('oom-test', {});
  assert.equal(oom.error.code, 'DEVICE_OUT_OF_MEMORY');
  assert.match(oom.error.retry, /fewer references/);
  assert.equal((await invoke('nope', {})).error.code, 'UNKNOWN_CAPABILITY');
  assert.equal(codeOf(new Error('HTTP 429 rate limit')), 'PROVIDER_BUSY');
  const none = await invoke('image-generation', { prompt: 'x' });
  assert.equal(none.error.code, 'NO_PROVIDER', 'no image model routed: a stable code, not "cannot read property model of null"');
  ok('one contract: request id, review: candidate, stable failure codes, nothing created on failure');
}

{
  const { setReview, reviewOf, ASSISTANT_MAY } = await import('../../src/features/notebook/review.js');
  const a = { id: 'p1', generation: { prompt: 'x' } };
  assert.equal(reviewOf(a), 'candidate');
  assert.match(setReview(a, 'approved-for-dataset', 'assistant').error, /Only the person/);
  assert.match(setReview(a, 'identity-approved', 'workflow').error, /Only the person/);
  assert.equal(setReview(a, 'reference-selected', 'assistant').review.state, 'reference-selected');
  const mine = setReview(a, 'approved-for-dataset', 'person').review;
  assert.deepEqual([mine.state, mine.by, mine.history.length], ['approved-for-dataset', 'person', 1]);
  assert.ok(!ASSISTANT_MAY.has('human-reviewed'));
  ok('approvals only by the person; "reference-selected" is not an approval');
}

{
  const { normalizeReferences, rolesPreamble, datasetManifest } = await import('../../src/services/context/injectors/images.js');
  const refs = normalizeReferences(['img_1:identity', { id: 'img_2', role: 'environment' }, 'img_3', 'img_4:whatever']);
  assert.deepEqual(refs, [{ id: 'img_1', role: 'identity' }, { id: 'img_2', role: 'environment' }, { id: 'img_3', role: null }, { id: 'img_4', role: null }]);
  assert.match(rolesPreamble(refs), /^Reference images, in order: 1 \(identity — keep this person's appearance\); 2 \(environment — keep this place and its layout\); 3 \(reference\)/);
  assert.equal(rolesPreamble([{ id: 'x', role: null }]), '');
  const m = datasetManifest([
    { id: 'a', review: { state: 'approved-for-dataset' }, generation: { prompt: 'p', model: 'm', references: ['r'] } },
    { id: 'b', generation: { prompt: 'q' } },
    { id: 'c', review: { state: 'identity-approved' } },
  ], 'Saya / Dataset');
  assert.deepEqual([m.included.map(x => x.id), m.excluded.map(x => `${x.id}:${x.review}`)], [['a'], ['b:candidate', 'c:identity-approved']]);
  ok('reference roles reach the prompt; the manifest holds only approved-for-dataset pictures');
}

{
  const { applyEdits } = await import('../../packages/vexy-agent/src/textEdits.js');
  const r = applyEdits('a\nb\nc', [{ start_line: 2, end_line: 2, replace: 'B' }]);
  assert.equal(r.text, 'a\nB\nc');
  assert.equal(applyEdits('one two', [{ old_text: 'two', new_string: '2' }]).text, 'one 2');
  assert.match(applyEdits('x', [{ foo: 1 }]).rejected[0].error, /got keys: foo/);
  ok('start_line / end_line and old_text edits are understood; a wrong shape says what it got');
}

{
  const { writeBase64, decodePiece } = await import('../../src/utils/writeBase64.js');
  const chunks = [];
  const file = { exists: false, create() { this.exists = true; }, delete() { this.exists = false; }, open: () => ({ writeBytes: (b) => chunks.push(b), close() {} }) };
  const bytes = new Uint8Array(700000).map((_, i) => i % 251);
  const b64 = Buffer.from(bytes).toString('base64');
  writeBase64(file, b64);
  assert.ok(chunks.length >= 3 && chunks.every(c => c.length <= 196608), 'written in pieces of at most 192 KB');
  const joined = Buffer.concat(chunks.map(c => Buffer.from(c)));
  assert.ok(joined.equals(Buffer.from(bytes)));
  assert.deepEqual([...decodePiece('AAEC')], [0, 1, 2]);
  ok('a picture is written in 192 KB pieces — no multi-megabyte allocation in Java');
}

{
  const { parseWorkflow, workflowMarkdown } = await import('../../src/services/workflows/workflow.js');
  const { runCapabilityStep } = await import('../../src/services/workflows/engine.js');
  const wf = parseWorkflow('# Pilot\n\n## 1. Make one\n> capability: image-generation\n```json\n{ "prompt": "{{inputs.p}}", "references": ["a:identity"] }\n```\n');
  assert.deepEqual([wf.steps[0].kind, wf.steps[0].capability], ['capability', 'image-generation']);
  assert.match(workflowMarkdown({ title: 'X', steps: [{ name: 's', capability: 'image-generation', inputs: { prompt: 'p' } }] }), /> capability: image-generation\n```json\n\{\n {2}"prompt": "p"\n\}\n```/);
  const r = await runCapabilityStep(wf.steps[0], [], { p: 'a "quoted" prompt' });
  const rec = JSON.parse(r.stdout);
  assert.deepEqual([r.exit, rec.capability, rec.inputs.prompt, rec.error.code], [1, 'image-generation', 'a "quoted" prompt', 'NO_PROVIDER']);
  ok('a workflow step invokes the same capability (inputs filled safely) and keeps the whole record');
}
