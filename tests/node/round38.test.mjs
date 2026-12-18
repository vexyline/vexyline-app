/**
 * Round 38: edit_file's new text under any name (B15), the Bevy build status
 * (W3), the live job "call" lines and answers (A4), voice messages (V1).
 */
import assert from 'node:assert/strict';

const ok = (m) => console.log('  ✓', m);
const { applyEdits, newTextOf } = await import('../../packages/vexy-agent/src/textEdits.js');
const { bevyBuildStatus } = await import('../../src/services/apps/bevy.js');
const { callLine, answerPrompt } = await import('../../src/features/jobs/hostJobs.js');
const cap = await import('../../src/services/speech/voiceNoteCapture.js');

{
  const src = 'a\nb\nc';
  for (const k of ['replace', 'text', 'content', 'new_text', 'newText', 'with', 'code']) {
    const r = applyEdits(src, [{ from_line: 2, to_line: 2, [k]: 'B' }]);
    assert.deepEqual(r.rejected, [], k);
    assert.equal(r.text, 'a\nB\nc', k);
  }
  assert.equal(applyEdits(src, [{ after_line: 1, text: 'x' }]).text, 'a\nx\nb\nc');
  assert.equal(applyEdits(src, [{ find: 'b', content: 'Z' }]).text, 'a\nZ\nc');
  const none = applyEdits(src, [{ from_line: 2, to_line: 2 }]);
  assert.equal(none.text, src); assert.match(none.rejected[0].error, /no new text/);
  assert.equal(applyEdits(src, [{ from_line: 2, to_line: 2, delete: true }]).text, 'a\nc');
  assert.equal(applyEdits(src, [{ from_line: 2, to_line: 2, replace: '' }]).text, 'a\nc');
  assert.equal(newTextOf({}), undefined);
  ok('edit_file: the new text is read from replace/text/content/new_text/with/code; none → refused, never a silent delete');
}

{
  assert.equal(bevyBuildStatus(null, { game: true, wasm: true }), null);
  assert.equal(bevyBuildStatus(null, { game: false, wasm: false }).kind, 'never');
  const big = bevyBuildStatus(JSON.stringify({ ok: true, tooLarge: true, size: 60 * 1048576, maxMb: 25 }), { game: true, wasm: false });
  assert.equal(big.kind, 'tooLarge'); assert.match(big.text, /60\.0 MB/); assert.match(big.text, /25 MB/);
  assert.equal(bevyBuildStatus({ ok: true, size: 1048576 }, { game: true, wasm: false }).kind, 'syncing');
  assert.equal(bevyBuildStatus('{broken', { wasm: false }).kind, 'never');
  ok('Bevy: "never built" vs "built — too large to sync" vs "on its way"');
}

{
  assert.deepEqual(callLine({ jobId: 'j', e: { t: 'step', label: 'run cargo test' } }), { kind: 'step', text: '$ run cargo test' });
  assert.equal(callLine({ e: { t: 'file', path: 'src/a.rs', kind: 'create' } }).text, '+ src/a.rs');
  assert.equal(callLine({ e: { t: 'file', path: 'src/a.rs', kind: 'edit' } }).text, '~ src/a.rs');
  assert.equal(callLine({ e: { t: 'plan', plan: [{ step: 'one', done: true }, { step: 'two', done: false }] } }).text, 'plan 1/2 → two');
  assert.equal(callLine({ e: { t: 'text', text: '  hello ' } }).text, 'hello');
  assert.equal(callLine({ e: { t: 'step' } }), null);
  assert.match(callLine({ job: { status: 'failed', error: 'boom' } }).text, /failed — boom/);
  const p = answerPrompt({ input: { prompt: 'Make a game' }, result: { summary: 'Which engine?' } }, 'Bevy');
  assert.match(p, /Make a game/); assert.match(p, /Which engine\?/); assert.match(p, /The answer: Bevy/);
  ok('job call: one terminal line per step / file / plan / words; a blocked task continues with your answer');
}

{
  assert.equal(cap.pcmLevel(new Float32Array(100)), 0);
  assert(cap.pcmLevel(Float32Array.from({ length: 1600 }, (_, i) => Math.sin(i / 5) * 0.2)) > 0.5);
  assert.equal(cap.end(), null, 'nothing kept outside a voice message');
  cap.pushPcm(new Float32Array(10), 16000);
  cap.begin(16000);
  cap.pushPcm(new Float32Array(16000).fill(0.1), 16000);
  cap.pushPcm(new Float32Array(8000).fill(0.1), 16000);
  assert.equal(cap.elapsedMillis(), 1500);
  const a = cap.end();
  assert.equal(a.durationMillis, 1500); assert.equal(a.mime, 'audio/wav');
  assert.equal(String.fromCharCode(...a.bytes.slice(0, 4)), 'RIFF'); assert.equal(a.bytes.length, 44 + 24000 * 2);
  cap.begin(16000); cap.discard(); assert.equal(cap.end(), null);
  cap.begin(1000);
  assert.equal(cap.pushPcm(new Float32Array(cap.MAX_SECONDS * 1000), 1000), true);
  assert.equal(cap.pushPcm(new Float32Array(10), 1000), false, 'full: the recorder stops');
  cap.discard();
  ok('voice messages: sound only (round 39), kept as a WAV, capped at five minutes');
}
