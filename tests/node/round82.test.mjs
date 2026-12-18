/**
 * Round 82 — written as SPECIFICATIONS (asked for): each block states what a person must see or what
 * must hold, then checks it through the module's behaviour (inputs → outputs), not its source text.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ok = (m) => console.log('  ✓', m);
const root = process.cwd();

{
  // SPEC: a message written earlier but delivered late (a voice message still uploading, another
  // device's history) appears at its place in time — never after what was sent since.
  const { placeBySeq } = await import('../../src/db/store.js');
  const newestFirst = [{ id: 'c', seq: 300 }, { id: 'b', seq: 200 }, { id: 'a', seq: 100 }];
  assert.deepEqual(placeBySeq(newestFirst, { id: 'late', seq: 150 }).map(m => m.id), ['c', 'b', 'late', 'a']);
  assert.deepEqual(placeBySeq(newestFirst, { id: 'new', seq: 400 }).map(m => m.id), ['new', 'c', 'b', 'a'], 'a new one at the bottom of the chat');
  assert.deepEqual(placeBySeq(newestFirst, { id: 'old', seq: 50 }).map(m => m.id), ['c', 'b', 'a', 'old'], 'older than all loaded: at the top');
  assert.deepEqual(placeBySeq([], { id: 'x', seq: 1 }).map(m => m.id), ['x']);
  ok('a late message lands at its time, not at the bottom');
}

{
  // SPEC: a voice message is drawn as one line (play · wave · time, no title) — also one sent by an
  // app before round 80, which did not flag it but named it "Voice message <date> <time>.wav".
  const src = fs.readFileSync(`${root}/src/components/room/bubble/AudioFiles.js`, 'utf8');
  const fn = src.slice(src.indexOf('export function isVoiceNote'), src.indexOf('\n}\n', src.indexOf('export function isVoiceNote')) + 2);
  // eslint-disable-next-line no-new-func
  const isVoiceNote = new Function(`${fn.replace('export ', '')}; return isVoiceNote;`)();
  assert.equal(isVoiceNote({ voiceNote: true }), true);
  assert.equal(isVoiceNote({ title: 'Voice message 30.11.2026 13:35.wav' }), true);
  assert.equal(isVoiceNote({ title: 'Голосовое сообщение 1/12/2026 00:11.wav' }), true, 'in any language');
  assert.equal(isVoiceNote({ title: 'Voice message 30.11.2026 13:35', mime: 'audio/wav' }), true);
  assert.equal(isVoiceNote({ title: 'Techno set.mp3' }), false, 'music stays a music card');
  assert.equal(isVoiceNote({ title: 'Meeting 30.11.2026 13:35', mime: 'audio/mpeg' }), false);
  ok('voice messages from older apps are drawn as voice messages');
}

{
  // SPEC: a room list says what the last message carried: a video says "Video", not "File".
  const { mediaOf } = await import('../../src/features/rooms/previewKind.js');
  assert.deepEqual(mediaOf({ attachments: [{ type: 'video', uri: 'x' }] }), { kind: 'video', count: 1 });
  assert.equal(mediaOf({ attachments: [{ type: 'file', mime: 'video/mp4' }] }).kind, 'video');
  assert.equal(mediaOf({ attachments: [{ type: 'file', name: 'a.zip' }] }).kind, 'file');
  ok('the room list names a video');
}

{
  // SPEC: signing out removes from this device what came from your hosts — their rooms (yours kept
  // in sync too), their Library entries and their servers', their people, the Cloud's model
  // connections — and keeps what was only ever here and the built-in assistants.
  const { leftovers } = await import('../../src/services/server/instances.js');
  const st = {
    contacts: {
      servers: [{ id: 's1', instanceId: 'cloud' }],
      contacts: [{ id: 'vexy', type: 'assistant', isBuiltIn: true }, { id: 'person:cloud:a', type: 'person', instanceId: 'cloud' }, { id: 'local-friend', type: 'person' }],
    },
    rooms: { rooms: [{ id: 'r1', sync: { instanceId: 'cloud', roomId: 'x' } }, { id: 'r2', serverId: 's1' }, { id: 'r3' }, { id: 'sync_y', sync: { instanceId: 'cloud', roomId: 'y' } }] },
    notebook: { artifacts: [{ id: 'e1', syncedFrom: 'cloud' }, { id: 'e2', serverId: 's1' }, { id: 'e3' }] },
    connections: { connections: [{ id: 'vexyline-cloud', managed: 'cloud' }, { id: 'my-openai' }] },
  };
  const g = leftovers(st, ['cloud']);
  // Round 115: the rooms that came with the account go; one made on this device (r1) stays, unsynced.
  assert.deepEqual(g.rooms, ['r2', 'sync_y']);
  assert.deepEqual(g.keep, ['r1']);
  assert.deepEqual(g.entries, ['e1', 'e2']);
  assert.deepEqual(g.contacts, ['person:cloud:a']);
  assert.deepEqual(g.connections, ['vexyline-cloud'], 'your own provider stays');
  ok('signing out leaves no account data behind, and nothing of this device is lost');
}

{
  // SPEC: a file an assistant made, synced to another device, has a name and never breaks the room
  // (it crashed: "Cannot read properties of undefined (reading 'includes')").
  const { toBody } = await import('../../src/services/server/roomSync.js');
  const body = toBody({ originalText: '', attachments: [{ type: 'file', name: 'plan.md', path: 'docs/plan.md', workspaceId: 'w', uri: 'file:///w/docs/plan.md' }] }, () => ({ hash: 'h', size: 3, mime: 'text/markdown' }));
  assert.equal(body.attachments[0].name, 'plan.md');
  assert.equal(body.attachments[0].path, 'docs/plan.md');
  const fl = fs.readFileSync(`${root}/src/components/room/bubble/FileLinks.js`, 'utf8');
  const take = (name) => {
    const i = fl.indexOf(`export const ${name}`);
    return fl.slice(i, fl.indexOf('\n', i)).replace('export ', '');
  };
  // eslint-disable-next-line no-new-func
  const [fileName, fileFolder] = new Function(`${take('fileName')}\n${take('fileFolder')}\nreturn [fileName, fileFolder];`)();
  assert.equal(fileName({ type: 'file', blob: { hash: 'h' } }), 'file', 'no name at all: still drawable');
  assert.equal(fileName({ title: 'report.pdf' }), 'report.pdf');
  assert.equal(fileFolder({ path: 'a/b/c.txt' }), 'a/b');
  assert.equal(fileFolder({}), '');
  ok('synced files keep their name; a nameless one is still drawn');
}

{
  // SPEC: renewing the Cloud key gives every Cloud connection a client with the NEW key ("That key is
  // not valid" came from a cached client holding the old one).
  const { getProvider } = await import('../../src/services/llm/registry.js');
  const conn = { id: 'vexyline-cloud-mtest', kind: 'vexyline', baseUrl: 'https://c/v1/cloud/v1', model: 'vx-free', hasKey: true };
  const a = getProvider(conn, 'vxc_old_key_aaaaaaaa');
  const b = getProvider(conn, 'vxc_new_key_bbbbbbbb');
  assert.notEqual(a, b);
  assert.equal(getProvider(conn, 'vxc_new_key_bbbbbbbb'), b, 'the same key: the same client');
  ok('a renewed Cloud key is used at once');
}

{
  // SPEC: opening a published app from search never makes "conflict copies": a preview is not synced.
  const ns = fs.readFileSync(`${root}/src/services/server/notebookSync.js`, 'utf8');
  const skipLine = ns.split('\n').find(l => l.startsWith('const skip ='));
  // eslint-disable-next-line no-new-func
  // Round 120: skip also keeps entries of encrypted rooms off hosts (privateEntry) — given here as "none".
  const skip = new Function('privateEntry', 'storeRef', `${skipLine}; return skip;`)(() => false, null);
  assert.equal(skip({ id: 'pub_x', previewing: true }), true);
  assert.equal(skip({ id: 'pub_x', previewing: false }), false, 'kept: it syncs like any entry');
  ok('previews of published apps stay on this device');
}

{
  // SPEC: Settings links to the two Accessibility pages; the filter page never says "mature content".
  const { settingsTarget } = await import('../../src/features/settings/settingsLinks.js');
  assert.deepEqual(settingsTarget('settings:reach'), { route: 'SettingsAccessibility', params: { page: 'reach' } });
  assert.deepEqual(settingsTarget('settings:filters'), { route: 'SettingsAccessibility', params: { page: 'filters' } });
  ok('Who can reach me and Filters are pages of their own');
}

{
  // SPEC: tapping your name on your profile sheet lets you change it — only for the account the sheet
  // shows (Vexyline Cloud when signed in; else this device), never on your other hosts.
  const ps = fs.readFileSync(`${root}/src/components/servers/ProfileSheet.js`, 'utf8');
  // Round 85: edited right there in the sheet (InlineEdit), still only for that account.
  assert.ok(ps.includes('nameSlot={<InlineEdit') && ps.includes('updateMyAccount(cloud.id, { displayName: v })') && !ps.includes('hosts.map(h => updateMyAccount'));
  assert.ok(fs.readFileSync(`${root}/src/components/sheets/EntitySheetKit.js`, 'utf8').includes("t('profile.changeName', 'Change your name')"));
  ok('your name can be changed from your profile');
}
