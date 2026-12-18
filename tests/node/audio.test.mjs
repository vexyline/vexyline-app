/**
 * Listening while audio is still being made: streaming synthesis emits
 * segments early; the player plays them on one timeline, buffers when it
 * catches up, resumes on the next segment, seeks across segments, and
 * swaps to the merged file at the end.
 */
import assert from 'node:assert/strict';
import ttsFileService from '../../src/services/ttsFileService.js';
import audioService from '../../src/services/audioService.js';
import { players } from './stubs/expo-audio.js';
import fs from 'node:fs';

// audioService refuses files that don't exist, so the test segments are real files.
const DIR = fs.mkdtempSync('/tmp/vx-audio-');
const f = (name) => { fs.writeFileSync(`${DIR}/${name}`, 'x'); return `file://${DIR}/${name}`; };

const ok = (m) => console.log('  ✓', m);
const flush = () => new Promise(r => setTimeout(r, 0));

// ── Synthesis: first segment early, the rest ~20 s, then the full file ─────
{
  const sentence = 'This sentence is exactly fifty characters long ok. ';
  const text = sentence.repeat(60);   // stub: 20 samples/char at 1 kHz → ~1 s per sentence
  const segs = [];
  const full = await ttsFileService.synthesizeStreaming(text, 'en', { onSegment: s => segs.push(s) });
  assert(segs.length >= 3, `segments: ${segs.length}`);
  assert(segs[0].durationMillis >= 6000 && segs[0].durationMillis < 9000, `first ${segs[0].durationMillis}`);
  assert(segs[1].durationMillis >= 20000 && segs[1].durationMillis < 23000, `second ${segs[1].durationMillis}`);
  for (let i = 1; i < segs.length; i++) {
    assert.equal(segs[i].startMillis, segs[i - 1].startMillis + segs[i - 1].durationMillis, 'one continuous timeline');
  }
  const last = segs.at(-1);
  assert.equal(last.startMillis + last.durationMillis, full.durationMillis, 'segments add up to the full file');
  assert.equal(last.progress, 1);
  assert.equal(full.cues.length, 60);
  ok(`streaming synthesis: first segment after ${segs[0].durationMillis / 1000}s of speech, ${segs.length} segments on one timeline, full file = sum`);
}

// ── Player: play partial, buffer, resume, seek, swap ───────────────────────
{
  const events = [];
  audioService.subscribe(e => events.push(e));
  const lastStatus = () => events.filter(e => e.type === 'status').at(-1);
  const seg = (i, start, dur, progress) => ({ uri: f(`seg${i}.wav`), startMillis: start, durationMillis: dur, progress });

  await audioService.play({ id: 'm1', uri: f('seg0.wav'), title: 'T', partial: true, segment: seg(0, 0, 6000, 0.1) });
  let p = players.at(-1);
  p.duration = 6; p.__tick(2);
  assert.equal(lastStatus().positionMillis, 2000);
  assert.equal(lastStatus().bufferedMillis, 6000);
  assert.equal(lastStatus().streaming, true);
  assert.equal(lastStatus().durationMillis, 60000, 'total estimated from progress');

  audioService.enqueue('m1', seg(1, 6000, 20000, 0.4));
  p.__finish();                                   // segment 0 ends → segment 1 opens and plays
  p = players.at(-1);
  assert.equal(p.uri, f('seg1.wav')); assert(p.playing);
  p.duration = 20; p.__tick(5);
  assert.equal(lastStatus().positionMillis, 11000, 'absolute position = 6 s + 5 s');
  ok('segment 0 → segment 1 back to back; positions absolute; buffered and estimated total reported');

  p.__finish();                                   // caught up with synthesis
  assert.equal(lastStatus().status, 'loading', 'buffering while waiting');
  assert(!events.some(e => e.type === 'finished'), 'not finished while more is coming');
  audioService.enqueue('m1', seg(2, 26000, 20000, 0.8));
  p = players.at(-1);
  assert.equal(p.uri, f('seg2.wav')); assert(p.playing);
  ok('caught up → buffering; next segment arrives → resumes by itself');

  await audioService.seek(3000);                  // back into segment 0
  p = players.at(-1);
  assert.equal(p.uri, f('seg0.wav')); assert.equal(p.currentTime, 3);
  await audioService.seek(999999);                // clamped to what is ready
  p = players.at(-1);
  assert.equal(p.uri, f('seg2.wav'));
  assert(p.currentTime > 19 && p.currentTime < 20);
  ok('seek across segments, clamped to the ready part');

  p.__tick(10);
  const before = audioService.position();
  await audioService.swap({ id: 'm1', uri: f('full.wav'), durationMillis: 50000 });
  p = players.at(-1);
  assert.equal(p.uri, f('full.wav')); assert.equal(p.currentTime * 1000, before);
  assert.equal(audioService.getTrack().partial, false);
  p.__tick(40); assert.equal(lastStatus().streaming, undefined);
  ok(`swap to the merged file at the same position (${before / 1000}s), then a plain track`);

  // endStream while waiting → finished, no endless buffering
  await audioService.play({ id: 'm2', uri: f('b0.wav'), partial: true, segment: seg(0, 0, 6000, 0.5) });
  players.at(-1).__finish();
  assert.equal(lastStatus().status, 'loading');
  audioService.endStream('m2');
  assert(events.at(-1).type === 'finished');
  ok('synthesis ends while buffering → finished (never stuck buffering)');
}
console.log('\nALL AUDIO TESTS PASSED');
