/**
 * Round 150 — the long run goes on (18 Dec): a photo between two people on a real host (Ivo attaches,
 * sends; Mia has it — 800 × 500, drawn in the room). What the run showed: the tray under the photo said
 * "…Ask what you want to know about it." in a room of people with no assistant, and ran off the edge.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ok = (m) => console.log('  ✓', m);
const src = (p) => fs.readFileSync(`${process.cwd()}/${p}`, 'utf8');

{
  const tray = src('src/components/room/AttachmentTray.js');
  assert.match(tray, /function AttachmentTray\(\{ roomId, theme, t, ask = true \}\)/);
  assert.match(tray, /ask \? t\('room\.attach\.hint', 'Goes with your next message\. Ask what you want to know about it\.'\) : t\('room\.attach\.hintPeople', 'Goes with your next message\.'\)/);
  assert.match(tray, /hint: \{ width: 150, fontSize: 12 \}/);
  assert.match(src('src/screens/room/RoomScreen.js'), /<AttachmentTray roomId=\{roomId\} theme=\{theme\} t=\{t\} ask=\{isAssistantRoom \|\| !!activeRoom\?\.assistantIds\?\.length\} \/>/);
  for (const l of ['es', 'ru', 'ja', 'he']) assert.ok(JSON.parse(src(`src/i18n/locales/${l}/room.json`)).attach?.hintPeople, l);
  ok('between people the tray says only that the photo goes with the next message — "ask about it" where an assistant can answer');
}
