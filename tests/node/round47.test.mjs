/**
 * Round 47: file parts go through XMLHttpRequest (Expo's fetch refuses them),
 * the ringtone starts and stops, the call's chat names you "You".
 */
import assert from 'node:assert/strict';

const ok = (m) => console.log('  ✓', m);

{
  const sent = [];
  globalThis.FormData = class { constructor() { this.parts = []; } append(k, v) { this.parts.push([k, v]); } };
  globalThis.XMLHttpRequest = class {
    open(m, u) { this.m = m; this.u = u; this.h = {}; }
    setRequestHeader(k, v) { this.h[k] = v; }
    send(body) { sent.push({ m: this.m, u: this.u, h: this.h, body }); this.status = 200; this.responseText = '{"data":[{"b64_json":"QQ=="}]}'; this.onload(); }
  };
  const { postForm } = await import('../../src/services/llm/postForm.js');
  const r = await postForm('https://api.example/v1/images/edits', { headers: { Authorization: 'Bearer k', 'Content-Type': 'x' }, parts: [['prompt', 'night'], ['image[]', { uri: 'file:///a.png', name: 'a.png', type: 'image/png' }]] });
  assert.equal(r.ok, true);
  assert.equal((await r.json()).data[0].b64_json, 'QQ==');
  assert.equal(sent[0].h.Authorization, 'Bearer k');
  assert.ok(!('Content-Type' in sent[0].h), 'the multipart boundary is set by the request itself');
  assert.deepEqual(sent[0].body.parts[1][1], { uri: 'file:///a.png', name: 'a.png', type: 'image/png' }, 'a file part, streamed from disk');
  ok('reference pictures and recordings go up as file parts (no "Unsupported FormDataPart")');
}

{
  const { startRinging, stopRinging, ringingRoom } = await import('../../src/services/calls/ringtone.js');
  startRinging('r1');
  assert.equal(ringingRoom(), 'r1');
  stopRinging('r2');
  assert.equal(ringingRoom(), 'r1', 'another room does not stop it');
  stopRinging('r1');
  assert.equal(ringingRoom(), null);
  ok('an incoming call rings until it is answered, declined or stops');
}
