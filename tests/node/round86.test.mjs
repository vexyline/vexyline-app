/**
 * Round 86 — written as SPECIFICATIONS (asked for): live captions in calls, hands-free voice mode.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ok = (m) => console.log('  ✓', m);
const root = process.cwd();
const src = (p) => fs.readFileSync(`${root}/${p}`, 'utf8');

{
  // SPEC: captions are fast and cheap — nothing is sent while nobody speaks; a line grows every
  // 1.5 s while someone talks and is finished at their pause, or after 10 s at its quietest moment.
  const { captionPlan, CAPTION_EVERY_MS } = await import('../../src/services/speech/livePlan.js');
  assert.ok(CAPTION_EVERY_MS <= 1500);
  const silence = (n) => new Array(n).fill(0.01);
  const talk = (n) => new Array(n).fill(0.4);
  assert.deepEqual(captionPlan(silence(5), 0), { act: 'wait' }, 'half a second: nothing yet');
  assert.deepEqual(captionPlan(silence(20), 0), { act: 'wait' });
  assert.deepEqual(captionPlan(silence(40), 0), { act: 'drop', to: 35 }, 'silence is skipped, never sent');
  assert.deepEqual(captionPlan(talk(15), 0), { act: 'send', to: 15, final: false }, 'speaking: the line so far');
  assert.deepEqual(captionPlan(talk(18), 0, 15), { act: 'wait' }, 'too little new since the last');
  assert.deepEqual(captionPlan([...talk(20), ...silence(9)], 0, 20), { act: 'send', to: 29, final: true }, 'a pause ends the line');
  const long = talk(105); long[95] = 0.1;
  assert.deepEqual(captionPlan(long, 0), { act: 'send', to: 96, final: true }, '10 s: cut at the quietest moment');
  ok('captions: sent only while speaking, finished at pauses');
}

{
  // SPEC: a caption line grows in place (same id) and only the last lines are kept.
  const { upsertLine } = await import('../../src/services/calls/captionLines.js');
  let list = [];
  list = upsertLine(list, { key: 'a:1', text: 'Hello every', final: false });
  list = upsertLine(list, { key: 'a:1', text: 'Hello everyone', final: true });
  assert.equal(list.length, 1);
  assert.equal(list[0].text, 'Hello everyone');
  list = upsertLine(list, { key: 'a:1', translated: 'Hola a todos' });
  assert.equal(list[0].translated, 'Hola a todos', 'its translation joins it');
  for (let i = 2; i < 40; i++) list = upsertLine(list, { key: `a:${i}`, text: String(i) }, 24);
  assert.equal(list.length, 24, 'a long call keeps the last lines only');
  ok('caption lines grow, are translated, and are bounded');
}

{
  // SPEC: anyone in the call turns captions on for everyone; the call screen shows them over the call
  // and keeps this device's writer in step with captions and the microphone; on a phone (the call
  // holds the microphone) it says that its own words are captioned from the web app.
  const cs = src('src/screens/room/CallScreen.js');
  assert.match(cs, /setCallCaptions\(room\.id, !call\?\.captions\)/);
  // Round 138: in the call's own chat box (no separate box), marked by a mic.
  assert.match(cs, /chatWithCaptions\(recentMessages, call\?\.captions \? captionLines : \[\]/);
  assert.match(cs, /syncCaptionEngine\(roomId, \{ on: !!call\?\.captions && inIt, mic: !!media\.mic \}\)/);
  const cap = src('src/services/calls/captions.js');
  assert.match(cap, /export const NATIVE_WRITER = false/);
  assert.match(src('src/services/server/roomSync.js'), /e\.t === 'call\.caption'/);
  ok('captions in the call screen');
}

{
  // SPEC: hands-free voice mode — once you have spoken and then paused (1.2 s), what you said is sent
  // and it listens for the next thing; a cough is not a sentence.
  const { pauseAfterSpeech } = await import('../../src/services/speech/livePlan.js');
  const q = (n) => new Array(n).fill(0.01);
  const t = (n) => new Array(n).fill(0.5);
  assert.equal(pauseAfterSpeech([...t(10), ...q(12)]), true);
  assert.equal(pauseAfterSpeech([...t(10), ...q(6)]), false, 'still talking (a short breath)');
  assert.equal(pauseAfterSpeech([...t(2), ...q(14)]), false, 'too short to be a sentence');
  assert.equal(pauseAfterSpeech(q(30)), false, 'silence only');
  const rr = src('src/features/room/useRoomRecording.js');
  assert.match(rr, /stt\.start\(lang, \{ endAtPause: handsRef\.current \}\)/);
  // Round 138: sent while the bubble keeps its text (liveStore.sending), not after emptying it.
  assert.match(rr, /liveStore\.sending\(final\);\n\s*Promise\.resolve\(\)\.then\(\(\) => sendRef\.current\?\.\(final\)\)/);
  // Round 96: hands-free is one of the three voice inputs (it was its own switch).
  assert.match(src('src/screens/settings/GeneralSettingsScreen.js'), /setVoiceInput\(dispatch, /);
  ok('hands-free voice mode');
}
