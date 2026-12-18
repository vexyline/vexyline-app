/**
 * Round 130 — asked (16 Dec, 18:38): no avatar on the Linux desktop app after signing in (and a photo
 * sent from the phone's browser not showing there); an avatar that opens in a plain viewer; desktop
 * model downloads with a bar and speed like the phones'; Back from the recovery phrase going to Settings
 * instead of the wallet; a key set switch showing the old set's scan; the goal editor's buttons out of the
 * card (phone browser); Save to gallery doing nothing in a browser, and on the desktop showing the file
 * in its folder; Models on this device below Providers; and whether goals can run workflows, run on their
 * own with no end, and use every tool with its permissions.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ok = (m) => console.log('  ✓', m);
const src = (p) => fs.readFileSync(`${process.cwd()}/${p}`, 'utf8');

{
  // The desktop app on Linux/macOS: a window (tauri://localhost) with no service worker.
  const hadWindow = 'window' in globalThis;
  if (!hadWindow) globalThis.window = globalThis;
  try {
    const FS = await import('../../src/platform/web/file-system.js');
    const f = new FS.File('/document/synced/abc.jpg');
    f.write(new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3]));
    const u = f.uri;
    assert.match(u, /^blob:.*#vxfs=%2Fdocument%2Fsynced%2Fabc\.jpg$/, u);
    assert.equal(f.liveUri(), u, 'the same address while the file is unchanged');
    const again = new FS.File(u);
    assert.equal(again.path, '/document/synced/abc.jpg', 'an address names its file');
    assert.ok(again.exists);
    assert.equal((await again.bytes()).length, 6);
    f.write(new Uint8Array([9, 9]));
    assert.notEqual(new FS.File(u).uri, u, 'a changed file gets a new address');
    const picked = new FS.File('blob:http://x/123');
    assert.ok(picked.path.startsWith('/cache/picked/'), 'a picked photo stays a picked photo');
  } finally { if (!hadWindow) delete globalThis.window; }
  const L = await import('../../src/utils/localUri.js');
  assert.ok(L.isLocalFile('blob:tauri://localhost/1#vxfs=%2Fdocument%2Fa.jpg'), 'uploaded like any file of this device');
  assert.equal(L.liveFileUri('https://example.com/a.jpg'), 'https://example.com/a.jpg');
  const li = src('src/ui/LiveImage.js');
  assert.match(li, /Platform\.OS === 'web' \? LiveImage : RNImage/, 'phones untouched');
  for (const f of ['src/components/ui/FastImage.js', 'src/components/room/ParticipantBar.js', 'src/components/room/bubble/ImageGallery.js', 'src/screens/settings/SettingsScreen.js']) assert.match(src(f), /from '[./]+ui\/LiveImage'/, f);
  assert.match(src('src/services/server/blobs.js'), /if \(f\.exists\) return f\.uri;/, 'a kept address comes back live');
  ok('the desktop app shows this device\'s pictures (avatar, room photos) — addresses kept from an earlier run made live again');
}

{
  const kit = src('src/components/sheets/EntitySheetKit.js');
  assert.match(kit, /export function PictureViewer/); assert.match(kit, /resizeMode="contain"/);
  assert.match(kit, /onPress=\{\(\) => setOpen\(true\)\}/);
  ok('a profile picture opens whole in a plain viewer (tap to close)');
}

{
  const { rateMeter } = await import('../../src/services/gguf/store.js');
  let now = 0; const r = rateMeter(() => now);
  now = 1000; assert.equal(r(10 * 1048576), 10 * 1048576);
  now = 2000; const s2 = r(30 * 1048576); assert.ok(s2 > 10 * 1048576 && s2 < 20 * 1048576, 'smoothed');
  const { rateText } = await import('../../src/services/gguf/quant.js');
  const t = (k, d, v) => d.replace('{{n}}', v?.n);
  assert.equal(rateText({ speed: 12.34 * 1048576, done: 0, total: 0 }, t), '12.3 MB/s');
  assert.equal(rateText({ speed: 10 * 1048576, done: 0, total: 1200 * 1048576 }, t), '10.0 MB/s · about 2 min left');
  assert.equal(rateText({ speed: 0 }, t), null);
  const scr = src('src/screens/settings/GgufModelsScreen.js');
  assert.match(scr, /function DownloadLine/); assert.match(scr, /accessibilityRole="progressbar"/);
  assert.match(scr, /<DownloadLine c=\{c\} t=\{t\} name=\{t\('gguf\.engineName'/, 'llama.cpp too');
  ok('desktop downloads: a bar, size, speed and time left — models and llama.cpp');
}

{
  const nav = src('src/navigation/AppStack.js');
  assert.match(nav, /<WalletStack\.Screen name="WalletEncryption"/); assert.match(nav, /<WalletStack\.Screen name="WalletAppLock"/);
  const w = src('src/screens/wallet/WalletScreen.js');
  assert.ok(!/navigate\('Settings'/.test(w), 'nothing from the wallet opens inside Settings');
  const x = src('src/services/wallet/xmr/wallet.js');
  assert.match(x, /export function keySetSwitched\(\)/);
  assert.match(x, /setProgressOf\(net, \{ state: 'syncing', height: null, top: null \}\)/);
  assert.match(x, /K\.onKeys\(look\)/);
  ok('wallet: Back from the recovery phrase returns to the wallet; a key set switch restarts the scan for the new set at once');
}

{
  const dg = src('src/features/goals/DeviceGoals.js');
  assert.match(dg, /row: \{ flexDirection: 'row', flexWrap: 'wrap'/); assert.match(dg, /flexGrow: 1, flexBasis: 0, minWidth: 92/);
  const set = src('src/screens/settings/SettingsScreen.js');
  assert.ok(set.indexOf("onPress={handlers.providers}") < set.indexOf("label={t('settings.nav.models'"), 'Models on this device right below Providers');
  assert.ok(set.indexOf("label={t('settings.nav.models'") < set.indexOf("label={t('mp.title'"));
  ok('the goal editor\'s buttons share the width and wrap; Models on this device sits below Providers');
}

{
  const S = await import('../../src/services/media/pictureName.js');
  assert.equal(S.pictureName('https://h/__vxfs/document/synced/foto 1.jpg'), 'foto 1.jpg');
  assert.equal(S.pictureName('blob:tauri://localhost/x#vxfs=%2Fdocument%2Fsynced%2Fabc.png'), 'abc.png');
  assert.equal(S.pictureName('data:image/jpeg;base64,AAAA', 0, Date.UTC(2026, 11, 16, 18, 0, 0)), 'vexyline-2026-12-16-18-00-00.jpg');
  const save = src('src/services/media/save.js');
  assert.match(save, /if \(Platform\.OS === 'web'\) return saveOnWeb\(list\);/);
  assert.match(save, /invoke\('media_save', \{ name, data: b64\(bytes\), reveal: i === list\.length - 1 \}\)/, 'desktop: saved and shown in its folder');
  assert.match(save, /await downloadInBrowser\(uri, \{ title: name \}\)/, 'a browser: downloaded');
  const m = src('desktop/src-tauri/src/media.rs');
  assert.match(m, /picture_dir\(\)/); assert.match(m, /reveal_item_in_dir/); assert.match(m, /fn names_stay_in_the_folder/);
  assert.match(src('desktop/src-tauri/src/lib.rs'), /media::media_save,/);
  ok('Save to gallery: the desktop puts it in Pictures/Vexyline and shows it in its folder; a phone\'s browser downloads it');
}

{
  const { selectGroups } = await import('../../src/services/context/intent.js');
  for (const t of ['Cada mañana ejecuta el flujo de trabajo de respaldo', 'Chaque matin lance le flux de travail', 'Jeden Morgen den Arbeitsablauf ausführen', '每天早上运行工作流', 'Каждое утро запускай воркфлоу']) {
    assert.ok(selectGroups(t).has('scripts'), t);
  }
  assert.ok(!selectGroups('Hola, ¿cómo estás?').has('scripts'));
  const dg = src('src/services/goals/deviceGoals.js');
  assert.match(dg, /sendAssistantMessage\(\{ roomId: g\.roomId, assistant, text: briefOf\(g, more\)/, 'a goal check is a turn like any other: the same tools, the same permissions');
  assert.match(dg, /holdRails\(g\.roomId, rails\)/, 'plus the goal\'s own rules, asked before every tool');
  assert.match(src('src/services/context/injectors/workflows.js'), /name: 'run_workflow'/);
  ok('goals can run workflows (asked in any language): a goal check is an ordinary turn, with its rules on top');
}
