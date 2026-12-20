/**
 * Round 149 — the long run goes on (18 Dec): on a real host, Mia loses her connection, writes, and comes
 * back — her message waits (a clock on it), Ivo does not see it, then does once she is back (the saved
 * outbox, round 50 — checked for real). What the run showed: beside others' messages a grey circle,
 * while the room's people row and the server's members show that person in their colour. Now the
 * same colour everywhere: their own, or the one their account id gives.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ok = (m) => console.log('  ✓', m);
const src = (p) => fs.readFileSync(`${process.cwd()}/${p}`, 'utf8');

{
  const b = src('src/components/room/bubble/MessageBubble.js');
  assert.match(b, /const personColor = message\.avatarColor \|\| \(!isOwn && message\.userId \? colorOfId\(message\.userId\) : null\);/);
  assert.match(b, /personColor \? \[s\.avatar, \{ backgroundColor: personColor \}\] : s\.avatar/);
  assert.match(b, /<Text style=\{\[s\.senderName, personColor && \{ color: personColor \}\]\}>/);
  // The people row colours by the account id; a host message's userId is its author's account id.
  assert.match(src('src/services/server/roomSync.js'), /userId: other \? m\.authorId :/);
  assert.match(src('src/screens/room/RoomScreen.js'), /avatarColor: p\.avatarColor \|\| m\?\.color \|\| colorOfId\(p\.userId\)/);
  const { colorOfId } = await import('../../src/utils/idColor.js');
  assert.equal(colorOfId('acct_01MA51QNS1FTPD9XFW82RE9ZBH'), colorOfId('acct_01MA51QNS1FTPD9XFW82RE9ZBH'), 'one id, one colour');
  ok('a person\'s colour is the same beside their messages, in the room\'s people row and in the server\'s members');
}
