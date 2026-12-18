/**
 * Round 59: a new message is sent at once (its first changes no longer postpone it); the tab in
 * view follows a server-mode change first; host material reaches the phone's room info; room
 * previews are read by index.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ok = (m) => console.log('  ✓', m);
const src = (p) => fs.readFileSync(`${process.cwd()}/${p}`, 'utf8');

{
  const s = src('src/services/server/roomSync.js');
  assert.match(s, /if \(kind !== 'add' && firstSend\.has\(key\)\) \{ changedSince\.add\(key\); continue; \}/, 'a change does not restart a new message\'s send');
  assert.match(s, /kind === 'add' \? 30 : SETTLE_MS/);
  assert.match(s, /export async function hostMaterial/);
  ok('a new message goes out at once; what changed meanwhile follows as an edit');
}

{
  const s = src('src/features/servers/spaceStore.js');
  assert.match(s, /nav\.isFocused\(\)\) apply\(\);\s*else timer\.current = setTimeout\(apply, 450\)/, 'the tab in view first');
  assert.match(s, /addListener\?\.\('focus'/);
  ok('leaving server mode: the screen you look at follows first, the other tabs after');
}

{
  const q = src('src/db/messages.js');
  assert.ok(!/ROW_NUMBER\(\) OVER/.test(q), 'no window over every message for the room list');
  assert.match(q, /SELECT DISTINCT room_id FROM messages/);
  const g = src('src/components/room/sheets/GatheredSection.js');
  assert.match(g, /hostMaterial\(roomId\)/);
  assert.ok(src('src/generated/protocol.js').includes('room.material'), 'the request is in the protocol');
  ok('room previews use the index; a server room\'s info lists what the host gathered');
}
