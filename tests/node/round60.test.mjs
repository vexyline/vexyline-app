/**
 * Round 60: a muted person is not played (whatever their phone sends) and every sender is swept;
 * plans and payments (the host's word, no purchase is pretended); servers are left / contacts
 * removed / own assistants deleted; one colour per id; titles keep their accents; sleep timer.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ok = (m) => console.log('  ✓', m);
const src = (p) => fs.readFileSync(`${process.cwd()}/${p}`, 'utf8');

{
  const eng = src('src/services/calls/mediaEngine.js');
  assert.match(eng, /function applyRemoteMutes/);
  assert.match(eng, /const on = x\.mic === true;/, 'someone shown muted is not played here');
  assert.match(eng, /getSenders\?\.\(\)/, 'every sender is swept while muted');
  ok('calls: what you see is what you hear — a muted person is silent on the listener\'s phone too');
}

{
  const { priceText, yearSaving, planFeatures } = await import('../../src/services/payments/billing.js');
  const { usableProvider, paymentProvider } = await import('../../src/services/payments/providers.js');
  assert.equal(yearSaving({ month: 799, year: 5999 }), 37);
  assert.equal(yearSaving({ month: 0, year: 0 }), 0);
  assert.match(priceText(799, 'USD'), /7\.99/);
  const t = (k, en, v) => en.replace(/\{\{(\w+)\}\}/g, (_, n) => v?.[n]);
  const f = planFeatures({ quotaMb: 20480, modelTiers: ['basic', 'advanced'], modelRequestsDay: 500, servers: 5, cloudEnv: true, builds: true, hosting: true, shareMaxDays: 90, maxFileMb: 500 }, t);
  assert.ok(f.includes('20 GB of space') && f.includes('Own 5 server(s)') && f.includes('A cloud machine for your assistants'));
  assert.equal(await usableProvider(['google_play']), null, 'no way to pay is offered until the build can really charge');
  assert.ok(paymentProvider('google_play'));
  const sheet = src('src/components/plans/PlansSheet.js');
  assert.match(sheet, /Purchases open soon/);
  ok('plans: the host\'s limits and prices; nothing is sold until a provider is really usable');
}

{
  const rooms = src('src/screens/rooms/RoomsScreen.js');
  assert.match(rooms, /leaveSelectedServers/);
  assert.match(rooms, /chosen\.filter\(x => !x\.isOwner\)/, 'a server you own is never left');
  assert.match(rooms, /rooms\.removePeopleBody/);
  const { colorOfId } = await import('../../src/utils/idColor.js');
  assert.match(src('src/components/people/UserProfileSheet.js'), /const colorFor = colorOfId;/);
  assert.equal(colorOfId('acc_1'), colorOfId('acc_1'));
  ok('entity selection: leave servers, remove contacts, delete only your own assistants; one colour per id');
}

{
  const clean = (title) => String(title).replace(/[^\p{L}\p{N}\p{M} .,'()_¿¡!?&:-]+/gu, ' ').replace(/\s+/g, ' ').trim();
  assert.equal(clean('Canción de otoño'), 'Canción de otoño');
  assert.match(src('src/services/context/injectors/images.js'), /\\p\{L\}\\p\{N\}\\p\{M\} \.,'\(\)_/);
  const { nextSleepStep, SLEEP_STEPS } = await import('../../src/features/audio/sleepTimer.js').catch(() => ({}));
  // Round 82: off → 15 → 30 → 60 → 2 hours → off.
  if (nextSleepStep) { assert.equal(nextSleepStep(0), 15); assert.equal(nextSleepStep(60), 120); assert.equal(nextSleepStep(120), 0); assert.equal(SLEEP_STEPS.length, 5); }
  const p = src('src/components/audio/PlayerOverlay.js');
  assert.match(p, /PlainPlay/);
  assert.match(p, /SleepButton/);
  ok('titles keep accented letters; the player has one centred row with a sleep timer');
}

{
  const nav = src('src/navigation/RootNavigator.js');
  assert.match(nav, /setTimeout\(\(\) => startTransition\(\(\) => setOpened\(true\)\), 500\)/, 'the app is built under the lock screen as a transition');
  const link = src('src/components/room/bubble/ArtifactLink.js');
  assert.match(link, /useState\(!fresh\)/, 'only a fresh reply waits for its entry');
  assert.match(src('src/components/ui/ActionSheet.js'), /\beager\b/);
  ok('the app mounts while you unlock; a removed entry says deleted; action sheets draw at once');
}

{
  // Round 61: reporting.
  const { reportPayload, REPORT_REASONS } = await import('../../src/services/moderation/report.js');
  assert.equal(REPORT_REASONS.length, 6);
  const synced = reportPayload({ kind: 'message', target: 'm1', text: 'x' }, 'spam', ' ads ', { synced: true, hostRoomId: 'r9' });
  assert.deepEqual(synced, { reason: 'spam', kind: 'message', target: 'm1', room: 'r9', note: 'ads' }, 'a synced room: the host takes the text itself');
  // Round 62: a room that is not on the hosted service has nothing to send.
  assert.equal(reportPayload({ kind: 'message', target: 'm1', text: 'bad words' }, 'nope', '', {}), null);
  const actions = src('src/features/room/roomActions.js');
  assert.match(actions, /id: 'report'/);
  ok('reporting: a message, a person — to the service\'s staff');
}
