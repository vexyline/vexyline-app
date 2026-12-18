/**
 * Round 88 — written as SPECIFICATIONS: assistants SEE the 3D models they make (rendered views,
 * compared with a reference), and a scene's LOOK (sky, sunset, night, bloom, fog, soft fitted
 * shadows, a ground that catches them, smooth edges when still).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ok = (m) => console.log('  ✓', m);
const root = process.cwd();
const src = (p) => fs.readFileSync(`${root}/${p}`, 'utf8');

{
  // SPEC: at most four views, numbers kept in range, sensible ones when none are given.
  const { cleanViews, DEFAULT_VIEWS, MAX_VIEWS } = await import('../../src/services/model3d/snapshots.js');
  assert.equal(MAX_VIEWS, 4);
  assert.deepEqual(cleanViews(), DEFAULT_VIEWS.map(v => ({ ...v, zoom: 1 })));
  const v = cleanViews([{ yaw: 999, pitch: -200, zoom: 100 }, {}, {}, {}, {}]);
  assert.equal(v.length, 4);
  assert.deepEqual(v[0], { yaw: 360, pitch: -89, zoom: 6 });
  assert.deepEqual(v[1], { yaw: 35, pitch: 22, zoom: 1 });
  // Views assistants can name and map: presets, a part, the scene's own, an exact camera.
  const w = cleanViews(['TOP', 'focus:legs', 'hero', { position: [1, 2, 3], target: [0, 0, 0], fov: 200 }]);
  assert.deepEqual(w[0], { preset: 'top' });
  assert.deepEqual(w[1], { focus: 'legs', yaw: 35, pitch: 22, zoom: 1 });
  assert.deepEqual(w[2], { view: 'hero' });
  assert.deepEqual(w[3], { position: [1, 2, 3], target: [0, 0, 0], fov: 100 });
  assert.deepEqual(cleanViews([{ position: [1, 2] }])[0], { yaw: 35, pitch: 22, zoom: 1 }, 'a broken camera falls back');
  assert.deepEqual(cleanViews('front'), [{ preset: 'front' }]);
  ok('views: at most four, in range — presets, parts, named views, exact cameras');
}

{
  // SPEC: the viewer answers a picture request with a JPEG of that view; the hidden host saves each
  // as a file for the vision model and gives up after a while; the tool compares with a reference.
  const page = src('src/services/model3d/viewerPage.js');
  assert.match(page, /m\.type === 'snap'/);
  assert.match(page, /toDataURL\('image\/jpeg'/);
  const host = src('src/components/model3d/SnapshotHost.js');
  assert.match(host, /finish\(job, got\.current\)/);
  assert.match(src('src/services/model3d/snapshots.js'), /TIMEOUT_MS/);
  assert.match(src('src/navigation/RootNavigator.js'), /<SnapshotHost \/>/);
  const files = src('src/services/context/injectors/files.js');
  assert.match(files, /name: 'look_at_3d_model'/);
  assert.match(files, /compare_with/);
  assert.match(files, /name: 'inspect_3d_model'/);
  assert.match(page, /m\.type === 'inspect'/);
  assert.match(page, /function aim\(v\)/);
  const { stepScene } = await import('../../src/services/model3d/scene.js');
  const sc = stepScene({ objects: [], views: { a: { position: [1, 1, 1] } } }, { views: { hero: { position: [3, 2, 4], target: [0, 1, 0] } }, look: { environment: 'sky' } });
  assert.deepEqual(Object.keys(sc.views), ['a', 'hero']);
  assert.equal(sc.look.environment, 'sky');
  const { GROUPS } = await import('../../src/services/context/intent.js');
  assert.ok(GROUPS.model3d.line.includes('look_at_3d_model') && GROUPS.model3d.line.includes('inspect_3d_model'));
  ok('assistants see their 3D models (and compare with a reference)');
}

{
  // SPEC: the look — sky / sunset / night light AND reflect; bloom, fog, exposure; soft shadows
  // fitted to the model with a ground that catches them; several samples when the view is still.
  const page = src('src/services/model3d/viewerPage.js');
  for (const w of ["'sky'", "'sunset'", "'night'", 'UnrealBloomPass', 'FogExp2', 'toneMappingExposure', 'VSMShadowMap', 'ShadowMaterial', 'SSAARenderPass', 'shadow.camera']) assert.ok(page.includes(w), w);
  const { viewerPage } = await import('../../src/services/model3d/viewerPage.js');
  const html = viewerPage({});
  assert.match(html, /async function setLook/);
  assert.doesNotMatch(html, /\$\{/, 'no template left unfilled');
  assert.match(src('docs/skills/3d-models.md'), /"look"/);
  ok('the look: sky, sunset, night, bloom, fog, soft fitted shadows');
}

{
  // SPEC: Share always does something. An entry whose only way is "Share a link" (an app, a 3D scene)
  // opens it as a choice (it had no run — Share did nothing); the link comes first when there are more.
  const { resolveArtifactActions } = await import('../../src/features/notebook/artifactActions.js');
  const { store } = await import('../../src/store/index.js');
  const { upsertInstance: addInstance } = await import('../../src/store/slices/instancesSlice.js');
  const st = store.getState();
  if (!(st.instances?.list || []).length && addInstance) store.dispatch(addInstance({ id: 'inst_1', name: 'Cloud', url: 'https://c.example', mode: 'hosted' }));
  const hasHost = (store.getState().instances?.list || []).length > 0;
  const ctx = (artifact) => ({ artifact, t: (k, d) => d, plainText: '', ui: { shareAs: () => {}, share: () => {}, close: () => {} } });
  const acts = resolveArtifactActions(ctx({ id: 'e1', type: 'model3d', title: 'Knot', content: '{"scene":{"objects":[]}}' }));
  const share = acts.find(a => a.id === 'share');
  if (hasHost) {
    assert.ok(share, 'Share is there');
    assert.ok(share.children?.length >= 1 && share.children[0].id === 'shareLink', 'the link is a choice, first');
    assert.equal(typeof share.children[0].panel, 'function');
  }
  ok(`Share always does something${hasHost ? '' : ' (no host in this store: checked the source)'}`);
  assert.match(src('src/features/notebook/artifactActions.js'), /w\.length > 1 \|\| w\[0\]\?\.panel \? w : null/);
}

{
  // SPEC: the web app's own files (https://<site>/__vxfs/…) are THIS device's files: uploaded when
  // sent or synced (another device showed them black), and fetched again when this browser lost
  // them. Other web addresses stay links.
  const { isLocalFile } = await import('../../src/utils/localUri.js');
  const root = 'https://app.example.com/__vxfs/';
  assert.equal(isLocalFile('https://app.example.com/__vxfs/document/a.jpg', root), true);
  assert.equal(isLocalFile('file:///data/a.jpg', root), true);
  assert.equal(isLocalFile('/data/a.jpg', root), true);
  assert.equal(isLocalFile('https://other.example.com/__vxfs/document/a.jpg', root), false, 'another site’s address is a link');
  assert.equal(isLocalFile('https://cdn.example.com/a.jpg', root), false);
  assert.equal(isLocalFile('', root), false);
  const rs = src('src/services/server/roomSync.js');
  assert.match(rs, /\/\^https\?:\/i\.test\(a\.uri\) && !isLocalFile\(a\.uri\)/, 'sent: the web’s own files are uploaded');
  assert.match(rs, /export function fileThere\(uri\) \{ return localFileThere\(uri\); \}/, 'missing web files are fetched again');
  assert.match(src('src/services/server/notebookSync.js'), /a\.uri && isLocalFile\(a\.uri\)\) b\.blob/, 'Library files from the web are uploaded');
  ok('the web app’s own files are files: uploaded, and fetched again when lost');
}

{
  // SPEC: the media viewer goes to the next / previous one without a finger swipe on the list — arrows,
  // ← → keys and a horizontal swipe on the web.
  const g = src('src/components/room/bubble/ImageGallery.js');
  for (const w of ["e.key === 'ArrowRight'", "e.key === 'ArrowLeft'", 'scrollToIndex', 'chevron-right', 'chevron-left', 'sideSwipe']) assert.ok(g.includes(w), w);
  ok('media viewer: arrows, keys and swipes on the web');
}

{
  // SPEC: a built Bevy game opens on the web — its page runs like any app's (from a blob, with the
  // bridge) and reads game.js and the .wasm by the project's own addresses; a phone keeps ../ paths.
  const { bevyShell } = await import('../../src/services/apps/bevy.js');
  const web = bevyShell({ base: 'https://app.example.com/__vxfs/document/workspaces/ws_1/' });
  assert.match(web, /"game":"https:\/\/app\.example\.com\/__vxfs\/document\/workspaces\/ws_1\/game\/game\.js"/);
  assert.match(web, /"wasm":"https:\/\/app\.example\.com\/__vxfs\/document\/workspaces\/ws_1\/game\/game_bg\.wasm"/);
  assert.match(bevyShell({}), /"game":"\.\.\/game\/game\.js"/);
  assert.match(src('src/components/notebook/AppView.js'), /engine === 'bevy' && Platform\.OS !== 'web'/);
  const sw = src('public/vxfs-sw.js');
  assert.match(sw, /'Cross-Origin-Embedder-Policy': 'credentialless'/);
  assert.match(sw, /wasm: 'application\/wasm'/);
  ok('Bevy games on the web: a page with the bridge, files by their addresses');
}

{
  // SPEC: Back on a shared entry opened from a link goes to the Library (a visitor's as a guest);
  // opened from inside the app it goes back as usual. (Checked in Chromium: /shared/… → Back → /library.)
  const s = src('src/screens/notebook/SharedScreen.js');
  assert.match(s, /if \(navigation\.canGoBack\?\.\(\)\) \{ navigation\.goBack\(\); return; \}/);
  assert.match(s, /name: 'Tabs', params: \{ screen: 'Notebook'/);
  assert.match(s, /canGoBack: \(\) => true, goBack: toLibrary/);
  ok('Back from a shared entry: the Library');
}

{
  // SPEC: math in documents reads like math (the person's screenshots of a report): no "top", "odot",
  // "qquad", "mid", "softmax!" left as words, no "_(" around a letter in a display formula (drawn
  // small instead), single variables ($l$) are math too.
  const { latexToRuns, latexToUnicode } = await import('../../src/utils/markdown/latex.js');
  const B = String.fromCharCode(92);
  const tex = (x) => x.replaceAll('#', B);
  const bp = latexToUnicode(tex("#delta^{(l)} = (W^{(l+1)#top}#delta^{(l+1)}) #odot #sigma'(z^{(l)}), #qquad #frac{#partial L}{#partial W^{(l)}} = #delta^{(l)} a^{(l-1)#top}"));
  for (const bad of ['top', 'odot', 'qquad', '^(', '_(']) assert.ok(!bp.includes(bad), `${bad} in ${bp}`);
  assert.match(bp, /δ⁽ˡ⁾ = \(W⁽ˡ⁺¹⁾ᵀδ⁽ˡ⁺¹⁾\) ⊙ σ′\(z⁽ˡ⁾\)/);
  assert.match(bp, /\(∂L\)⁄\(∂W⁽ˡ⁾\)/);
  const att = latexToUnicode(tex('#text{Attention}(Q,K,V) = #mathrm{softmax}#!#left(#frac{QK^#top}{#sqrt{d_k}}#right)V'));
  assert.equal(att, 'Attention(Q,K,V) = softmax((QKᵀ)⁄(√(dₖ)))V');
  const elbo = latexToUnicode(tex('#log p_#theta(x) #ge #mathbb{E}_{q_#phi(z#mid x)}[#log p_#theta(x#mid z)]'));
  assert.ok(!/mid|phi|theta/.test(elbo), elbo);
  assert.match(elbo, /^log p_θ\(x\) ≥ 𝔼/);
  // Display math: a script with no Unicode letters is a SMALL run, not "_(…)".
  const ff = latexToRuns(tex('f_#theta(x) = W_L #sigma(W_{L-1} x + b_{L-1}) + b_L'));
  assert.deepEqual(ff.filter(r => r.kind === 'sub').map(r => r.text), ['θ', 'L', 'L-1', 'L-1', 'L']);
  assert.ok(ff.every(r => !r.text.includes('_(')));
  const mc = src('src/components/room/bubble/MessageContent.js');
  assert.match(mc, /latexToRuns\(b\.text\)/);
  assert.match(mc, /\/\^\\s\*\[A-Za-z\]\\s\*\$\/\.test\(expr\)/, 'a lone variable is math');
  ok('math reads like math: symbols, spaces, small scripts, lone variables');
}
