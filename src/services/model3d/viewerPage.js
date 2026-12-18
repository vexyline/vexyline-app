/**
 * The 3D viewer (round 79): one HTML page with Three.js, run in the app's sandboxed web view
 * (an iframe on the web). The app talks to it with two messages:
 *
 *   app → page   window.__vx3d({ type: 'scene', scene, script })             build a scene from data
 *                window.__vx3d({ type: 'file', name, format, b64 })           open a model file
 *                window.__vx3d({ type: 'export', format, binary?, scale? })   write the model as a file
 *   page → app   { vx3d: 'ready' } · { vx3d: 'loaded', stats } · { vx3d: 'error', message }
 *                { vx3d: 'file', format, b64 }                                 an export, for the app to save
 *                { vx3d: 'full' }                                              the full-screen button
 *
 * Round 80: icon buttons in the viewport (fit, wireframe, turn, full screen); Blender-like moving
 * with a mouse (middle button turns, Shift+middle pans, Ctrl+middle or the wheel zooms, numpad
 * 1/3/7 front/right/top — Ctrl for the other side — 2/4/6/8 turn by 15°, . or Home fits); textures
 * on scene materials (pictures or made ones: checker, stripes, noise, wood, marble); a 3D loader.
 *
 * Three.js comes from jsDelivr at a pinned version (like the libraries apps use). The page has
 * orbit controls (drag to turn, pinch or wheel to zoom, two fingers to pan), a ground grid, a
 * studio light and buttons: fit, wireframe, turn by itself.
 */
export const THREE_VERSION = '0.170.0';

/** Is a #rrggbb colour dark? Pure. */
export function isDarkColor(hex) {
  const m = String(hex || '').match(/^#?([0-9a-f]{6})$/i);
  if (!m) return true;
  const n = parseInt(m[1], 16);
  return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) < 140;
}

const hexOr = (v, d) => (/^#[0-9a-f]{6}$/i.test(String(v || '')) ? v : d);

export function viewerPage({ background, foreground, accent = '#7c5cff', labels = {}, fullButton = false } = {}) {
  const dark = isDarkColor(background || '#0d0f12');
  const clean = (v) => String(v).replace(/[<>'`\\$]/g, '');
  const L = Object.fromEntries(Object.entries({ fit: 'Fit', wire: 'Wireframe', spin: 'Turn', full: 'Full screen', loading: 'Loading…', ...labels }).map(([k, v]) => [k, clean(v)]));
  const bg = hexOr(background, dark ? '#0d0f12' : '#f4f5f7');
  const fg = hexOr(foreground, dark ? '#e8eaed' : '#1b1d21');
  accent = hexOr(accent, '#7c5cff');
  const cdn = `https://cdn.jsdelivr.net/npm/three@${THREE_VERSION}`;
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<style>
html,body{margin:0;height:100%;overflow:hidden;background:${bg};color:${fg};font:13px system-ui,-apple-system,Segoe UI,Roboto,sans-serif;touch-action:none}
canvas{display:block;width:100%;height:100%;outline:none}
#bar{position:fixed;right:10px;bottom:10px;display:flex;flex-direction:column;gap:8px}
#bar button{border:0;border-radius:12px;width:40px;height:40px;display:flex;align-items:center;justify-content:center;cursor:pointer;background:${dark ? 'rgba(20,22,26,.72)' : 'rgba(255,255,255,.82)'};color:${fg};box-shadow:0 1px 4px rgba(0,0,0,.18);backdrop-filter:blur(8px)}
#bar button svg{width:19px;height:19px;stroke:currentColor;fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
#bar button.on{background:${accent};color:#fff}
#msg{position:fixed;inset:0;display:flex;flex-direction:column;gap:18px;align-items:center;justify-content:center;text-align:center;padding:24px;pointer-events:none;opacity:.85}
.cube{width:46px;height:46px;position:relative;transform-style:preserve-3d;animation:spin 2.4s cubic-bezier(.6,.1,.4,.9) infinite}
.cube i{position:absolute;inset:0;border:2px solid ${accent};border-radius:6px;background:${accent}14}
.cube i:nth-child(1){transform:translateZ(23px)}.cube i:nth-child(2){transform:rotateY(180deg) translateZ(23px)}
.cube i:nth-child(3){transform:rotateY(90deg) translateZ(23px)}.cube i:nth-child(4){transform:rotateY(-90deg) translateZ(23px)}
.cube i:nth-child(5){transform:rotateX(90deg) translateZ(23px)}.cube i:nth-child(6){transform:rotateX(-90deg) translateZ(23px)}
@keyframes spin{0%{transform:rotateX(-24deg) rotateY(0)}100%{transform:rotateX(-24deg) rotateY(360deg)}}
#msg small{font:600 12.5px system-ui;letter-spacing:.3px;opacity:.75}
</style>
<script type="importmap">{"imports":{"three":"${cdn}/build/three.module.js","three/addons/":"${cdn}/examples/jsm/"}}</script>
</head><body tabindex="0"><div id="msg"><div class="cube"><i></i><i></i><i></i><i></i><i></i><i></i></div><small>${L.loading}</small></div>
<div id="bar"><button id="fit" title="${L.fit}" aria-label="${L.fit}"><svg viewBox="0 0 24 24"><path d="M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3"/><circle cx="12" cy="12" r="3"/></svg></button><button id="wire" title="${L.wire}" aria-label="${L.wire}"><svg viewBox="0 0 24 24"><path d="M12 2 3 7v10l9 5 9-5V7z"/><path d="M12 22V12M3 7l9 5 9-5"/></svg></button><button id="spin" title="${L.spin}" aria-label="${L.spin}"><svg viewBox="0 0 24 24"><path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/></svg></button>${fullButton ? `<button id="full" title="${L.full}" aria-label="${L.full}"><svg viewBox="0 0 24 24"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg></button>` : ''}</div>
<script type="module">
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
// Round 88 — the LOOK: a sky (or sunset, night) that lights and reflects, soft shadows that fit the
// model, a ground that catches them, bloom on what glows, fog, and when the view is still a frame
// made of several jittered samples (no jagged edges) — loaded only when a scene asks for them.
let EffectComposer, RenderPass, UnrealBloomPass, OutputPass, SSAARenderPass, Sky;
async function postFx() {
  if (EffectComposer) return;
  const P = 'three/addons/postprocessing/';
  [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }, { SSAARenderPass }] = await Promise.all([
    import(P + 'EffectComposer.js'), import(P + 'RenderPass.js'), import(P + 'UnrealBloomPass.js'), import(P + 'OutputPass.js'), import(P + 'SSAARenderPass.js')]);
}
const post = (m) => { try { window.ReactNativeWebView.postMessage(JSON.stringify(m)); } catch (_) {} };
const msg = document.getElementById('msg');
const say = (t, loading) => { msg.style.display = t ? 'flex' : 'none'; if (t) msg.innerHTML = (loading ? '<div class="cube"><i></i><i></i><i></i><i></i><i></i><i></i></div>' : '') + '<small></small>'; const sm = msg.querySelector('small'); if (sm) sm.textContent = t || ''; };
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.VSMShadowMap;   // soft (round 88)
renderer.shadowMap.autoUpdate = false;   // redrawn when the scene changes (round 85)
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color('${bg}');
const pmrem = new THREE.PMREMGenerator(renderer);
const studio = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environment = studio;
const camera = new THREE.PerspectiveCamera(45, 1, 0.01, 5000);
camera.position.set(3, 2.2, 4);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
// Like Blender with a mouse: middle turns, Shift+middle pans, Ctrl+middle zooms; left turns too and
// right pans (a laptop has no middle button).
controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.ROTATE, RIGHT: THREE.MOUSE.PAN };
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (e.button !== 1) return;
  controls.mouseButtons.MIDDLE = e.shiftKey ? THREE.MOUSE.PAN : (e.ctrlKey || e.metaKey) ? THREE.MOUSE.DOLLY : THREE.MOUSE.ROTATE;
}, true);
renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
function view(dir) {
  const d = camera.position.distanceTo(controls.target) || 5;
  camera.position.copy(controls.target).add(new THREE.Vector3(...dir).normalize().multiplyScalar(d));
  controls.update();
}
function orbit(yaw, pitch) {
  const off = camera.position.clone().sub(controls.target);
  const sph = new THREE.Spherical().setFromVector3(off);
  sph.theta += yaw; sph.phi = Math.min(Math.PI - 0.01, Math.max(0.01, sph.phi + pitch));
  camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(sph));
  controls.update();
}
addEventListener('keydown', (e) => {
  const k = e.code || e.key, other = e.ctrlKey || e.metaKey, step = Math.PI / 12;
  if (k === 'Numpad1') view(other ? [0, 0, -1] : [0, 0, 1]);
  else if (k === 'Numpad3') view(other ? [-1, 0, 0] : [1, 0, 0]);
  else if (k === 'Numpad7') view(other ? [0, -1, 0.0001] : [0, 1, 0.0001]);
  else if (k === 'Numpad4') orbit(step, 0); else if (k === 'Numpad6') orbit(-step, 0);
  else if (k === 'Numpad8') orbit(0, step); else if (k === 'Numpad2') orbit(0, -step);
  else if (k === 'NumpadDecimal' || k === 'Home' || k === 'Period') fit();
  else return;
  e.preventDefault();
});
const grid = new THREE.GridHelper(20, 40, ${dark ? '0x3a3f47, 0x23272d' : '0xb8bcc4, 0xdde0e5'});
scene.add(grid);
// The ground catches the model's shadow (round 88: models floated over the grid).
const catcher = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ opacity: ${dark ? '0.45' : '0.25'} }));
catcher.rotation.x = -Math.PI / 2; catcher.receiveShadow = true; scene.add(catcher);
let look = {}, composer = null, bloomPass = null, ssaa = null, envTex = null;
let root = new THREE.Group(); scene.add(root);
let anims = [];
let mixers = [];
const clock = new THREE.Clock();
function size() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); if (typeof composer !== 'undefined' && composer) composer.setSize(w, h); camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix(); if (window.__vxWake) window.__vxWake(50); }
addEventListener('resize', size); size();
// Paused while another view of it is on screen (round 82: the full screen's) — two WebGL views
// drawing at once made full screen lag on phones.
let paused = false;
// Drawn only when something changes (round 85: it drew 60 frames a second while nothing moved — the
// phone's GPU busy, the battery drained, the rest of the app slower): a move of the camera, its
// damping settling, an animation, turning by itself. While you move it, fewer pixels; still, sharp.
const FULL_RATIO = Math.min(2, window.devicePixelRatio || 1);
let dirtyUntil = 0, moving = false, still = null;
const wake = (ms = 0) => { dirtyUntil = Math.max(dirtyUntil, performance.now() + ms); };
window.__vxWake = wake;
controls.addEventListener('start', () => { moving = true; clearTimeout(still); if (FULL_RATIO > 1) { renderer.setPixelRatio(1); size(); } wake(); });
controls.addEventListener('change', () => wake(60));
controls.addEventListener('end', () => { moving = false; wake(600); clearTimeout(still); still = setTimeout(() => { if (FULL_RATIO > 1) { renderer.setPixelRatio(FULL_RATIO); size(); } wake(50); }, 250); });
addEventListener('resize', () => wake(100));
renderer.setAnimationLoop(() => {
  if (paused) { clock.getDelta(); return; }
  const dt = clock.getDelta(), t = clock.elapsedTime;
  const live = mixers.length > 0 || anims.length > 0 || controls.autoRotate;
  for (const x of mixers) x.update(dt);
  for (const a of anims) {
    if (a.spin) { a.obj.rotation.x += a.spin[0] * dt; a.obj.rotation.y += a.spin[1] * dt; a.obj.rotation.z += a.spin[2] * dt; }
    if (a.bob) a.obj.position.y = a.y0 + Math.sin(t * 2) * a.bob;
  }
  const changed = controls.update();
  if (!live && !moving && !changed && performance.now() > dirtyUntil) return;
  // Shadows follow only what moves: a still scene's are drawn once.
  if (live) renderer.shadowMap.needsUpdate = true;
  draw(!live && !moving && !changed);
});
// A still view with quality "high": several jittered samples averaged (SSAA); bloom when asked.
function draw(still) {
  if (!composer) { renderer.render(scene, camera); return; }
  if (ssaa) ssaa.sampleLevel = still ? 3 : 0;
  composer.render();
}
async function setLook(l) {
  look = l || {};
  renderer.toneMappingExposure = typeof look.exposure === 'number' ? Math.max(0.1, Math.min(4, look.exposure)) : 1;
  // Light and reflections: the studio, or a sky with its sun.
  const env = look.environment || 'studio';
  if (envTex && envTex !== studio) { envTex.dispose(); envTex = null; }
  if (env === 'sky' || env === 'sunset' || env === 'night') {
    if (!Sky) ({ Sky } = await import('three/addons/objects/Sky.js'));
    const sky = new Sky(); sky.scale.setScalar(1000);
    const u = sky.material.uniforms;
    const [az, el] = Array.isArray(look.sun) ? look.sun : env === 'sunset' ? [250, 4] : env === 'night' ? [200, -8] : [140, 40];
    u.turbidity.value = env === 'sunset' ? 8 : 3; u.rayleigh.value = env === 'sunset' ? 3 : env === 'night' ? 0.4 : 1.5;
    u.mieCoefficient.value = 0.005; u.mieDirectionalG.value = 0.8;
    const sun = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - el), THREE.MathUtils.degToRad(az));
    u.sunPosition.value.copy(sun);
    const sk = new THREE.Scene(); sk.add(sky);
    envTex = pmrem.fromScene(sk).texture;
    scene.environment = envTex; scene.background = envTex; scene.backgroundBlurriness = 0.02;
    // The sky shader's radiance is far brighter than the studio's: brought to the same range.
    if (env === 'night') { scene.backgroundIntensity = 0.06; scene.environmentIntensity = 0.06; } else { scene.backgroundIntensity = 0.32; scene.environmentIntensity = 0.32; }
    // The sun follows the sky: warm and low at sunset; at night a faint blue moon.
    for (const x of scene.children) if (x.isDirectionalLight) {
      x.position.copy(sun.clone().multiplyScalar(20));
      if (x.userData.i0 == null) x.userData.i0 = x.intensity;
      if (env === 'sunset') { x.color.set('#ffb070'); x.intensity = x.userData.i0 * 1.1; }
      else if (env === 'night') { x.color.set('#9db4ff'); x.intensity = x.userData.i0 * 0.12; x.position.y = Math.abs(x.position.y) + 10; }
    }
    if (look.ground == null) { grid.visible = false; catcher.visible = true; }
  } else {
    envTex = null; scene.environment = env === 'none' ? null : studio; scene.environmentIntensity = 1;
    if (scene.background && scene.background.isTexture) scene.background = new THREE.Color('${bg}');
  }
  scene.fog = look.fog ? new THREE.FogExp2(new THREE.Color(look.fog.color || '#9fb4c8'), look.fog.density ?? 0.02) : null;
  // Post: bloom and the still-view samples — only when a scene asks for them.
  const wantFx = (look.bloom || 0) > 0 || look.quality === 'high';
  if (wantFx) {
    await postFx();
    composer = new EffectComposer(renderer);
    if (look.quality === 'high') { ssaa = new SSAARenderPass(scene, camera); ssaa.unbiased = true; ssaa.sampleLevel = 0; composer.addPass(ssaa); }
    else { ssaa = null; composer.addPass(new RenderPass(scene, camera)); }
    if ((look.bloom || 0) > 0) { bloomPass = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), Math.min(2, look.bloom), 0.45, 0.95); composer.addPass(bloomPass); }
    composer.addPass(new OutputPass());
    composer.setSize(innerWidth, innerHeight);
  } else { composer = null; ssaa = null; bloomPass = null; }
  wake(200);
}

function clear() {
  scene.remove(root);
  root.traverse((o) => { o.geometry?.dispose?.(); const m = o.userData?.vxMat || o.material; (Array.isArray(m) ? m : m ? [m] : []).forEach(x => { if (x !== wireMat) x.dispose?.(); }); });
  root = new THREE.Group(); scene.add(root); anims = []; mixers = []; animCount = 0;
  for (const l of scene.children.filter(c => c.isLight)) scene.remove(l);
}
function fit() {
  if (window.__vxWake) window.__vxWake(700);
  const box = new THREE.Box3().setFromObject(root);
  if (box.isEmpty()) return;
  const s = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const r = Math.max(s.x, s.y, s.z) || 1;
  const d = r / (2 * Math.tan((camera.fov * Math.PI) / 360)) * 1.15;
  camera.position.copy(c).add(new THREE.Vector3(d * 0.7, d * 0.5, d));
  camera.near = r / 500; camera.far = r * 100; camera.updateProjectionMatrix();
  controls.target.copy(c); controls.update();
  grid.position.y = box.min.y; grid.scale.setScalar(Math.max(1, r / 8));
  catcher.position.set(c.x, box.min.y + r * 0.0005, c.z); catcher.scale.setScalar(r * 6);
  // Shadows sharp where the model is: each sun's shadow box fitted to it (round 88: the default box
  // cut big models' shadows and blurred small ones).
  for (const l of scene.children) {
    if (!l.isDirectionalLight || !l.castShadow) continue;
    const dir = l.position.clone().sub(l.target.position).normalize();
    l.target.position.copy(c); l.position.copy(c).add(dir.multiplyScalar(r * 2)); scene.add(l.target);
    const sc = l.shadow.camera; sc.left = sc.bottom = -r; sc.right = sc.top = r; sc.near = r * 0.1; sc.far = r * 5; sc.updateProjectionMatrix();
    l.shadow.mapSize.set(2048, 2048); l.shadow.radius = 6; l.shadow.blurSamples = 16; l.shadow.bias = -0.0005; l.shadow.normalBias = r * 0.002;
    l.shadow.map?.dispose(); l.shadow.map = null;
  }
  renderer.shadowMap.needsUpdate = true;
}
let animCount = 0;
function stats() {
  let meshes = 0, tris = 0;
  const maps = new Set();
  root.traverse((o) => {
    if (!o.isMesh) return;
    meshes++; const g = o.geometry; tris += g.index ? g.index.count / 3 : (g.attributes.position?.count || 0) / 3;
    (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { if (m?.map) maps.add(m.map.uuid); });
  });
  const box = new THREE.Box3().setFromObject(root);
  const size = box.isEmpty() ? null : box.getSize(new THREE.Vector3()).toArray().map(v => Math.round(v * 1000) / 1000);
  return { meshes, triangles: Math.round(tris), size, textures: maps.size, animations: animCount };
}
const rad = (v) => (v || [0, 0, 0]).map(x => (x * Math.PI) / 180);
const v2 = (pts) => pts.map(p => new THREE.Vector2(p[0], p[1]));
const texCache = new Map();
/** A texture: a picture (url / data:) or one made here — checker, stripes, noise, wood, marble. */
function texture(t, data = false) {
  if (!t) return null;
  const spec = typeof t === 'string' ? (/^(data:|https:)/.test(t) ? { url: t } : { kind: t }) : t;
  const key = JSON.stringify(spec) + (data ? '|data' : '');
  if (texCache.has(key)) return texCache.get(key);
  let tex;
  if (spec.url) { tex = new THREE.TextureLoader().load(spec.url); }
  else {
    const N = 256, c = document.createElement('canvas'); c.width = c.height = N;
    const g = c.getContext('2d'), a = spec.color || '#ffffff', b = spec.color2 || '#222222';
    const rnd = (() => { let x = 1234567; return () => ((x = (x * 16807) % 2147483647) / 2147483647); })();
    g.fillStyle = a; g.fillRect(0, 0, N, N);
    if (spec.kind === 'checker') { g.fillStyle = b; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if ((x + y) % 2) g.fillRect(x * 32, y * 32, 32, 32); }
    else if (spec.kind === 'stripes') { g.fillStyle = b; for (let x = 0; x < N; x += 32) g.fillRect(x, 0, 16, N); }
    else if (spec.kind === 'noise') { const im = g.getImageData(0, 0, N, N); for (let i = 0; i < im.data.length; i += 4) { const v = rnd() * 70 - 35; im.data[i] += v; im.data[i + 1] += v; im.data[i + 2] += v; } g.putImageData(im, 0, 0); }
    else if (spec.kind === 'wood') { g.strokeStyle = b; for (let i = 0; i < 40; i++) { g.globalAlpha = 0.15 + rnd() * 0.35; g.lineWidth = 1 + rnd() * 3; g.beginPath(); const y = rnd() * N; g.moveTo(0, y); for (let x = 0; x <= N; x += 16) g.lineTo(x, y + Math.sin(x / 40 + i) * 6); g.stroke(); } g.globalAlpha = 1; }
    else if (spec.kind === 'marble') { g.strokeStyle = b; for (let i = 0; i < 18; i++) { g.globalAlpha = 0.12 + rnd() * 0.3; g.lineWidth = 0.5 + rnd() * 2.5; g.beginPath(); let x = rnd() * N, y = 0; g.moveTo(x, y); while (y < N) { x += (rnd() - 0.5) * 30; y += 12; g.lineTo(x, y); } g.stroke(); } g.globalAlpha = 1; }
    tex = new THREE.CanvasTexture(c);
  }
  // Colour pictures are sRGB; normal / roughness / metalness / AO / height maps are DATA (round 87).
  tex.colorSpace = data ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  const r = spec.repeat; if (r) tex.repeat.set(Array.isArray(r) ? r[0] : r, Array.isArray(r) ? r[1] : r);
  texCache.set(key, tex);
  return tex;
}
function material(spec, mats, color) {
  const m = typeof spec === 'string' ? mats[spec] || {} : spec || {};
  const opts = { color: new THREE.Color(m.color || color || '#c8ccd4'), metalness: m.metalness ?? 0.1, roughness: m.roughness ?? 0.6, flatShading: !!m.flat, wireframe: !!m.wireframe };
  const map = texture(m.texture || m.map);
  if (map) { opts.map = map; if (!m.color) opts.color = new THREE.Color('#ffffff'); }
  // PBR maps (round 87 — realistic materials): normal, roughness, metalness, ambient occlusion,
  // bump / height (displacement), emissive. Each a picture (url / data / image entry) or a made one.
  for (const [k, data] of [['normalMap', true], ['roughnessMap', true], ['metalnessMap', true], ['aoMap', true], ['bumpMap', true], ['displacementMap', true], ['emissiveMap', false]]) {
    const tx = texture(m[k], data);
    if (tx) opts[k] = tx;
  }
  if (m.normalScale != null) opts.normalScale = new THREE.Vector2(...(Array.isArray(m.normalScale) ? m.normalScale : [m.normalScale, m.normalScale]));
  if (m.bumpScale != null) opts.bumpScale = m.bumpScale;
  if (m.displacementScale != null) opts.displacementScale = m.displacementScale;
  if (m.aoMapIntensity != null) opts.aoMapIntensity = m.aoMapIntensity;
  if (m.envMapIntensity != null) opts.envMapIntensity = m.envMapIntensity;
  // Glass, varnish, cloth (MeshPhysicalMaterial): clearcoat, transmission, sheen, ior.
  if (m.clearcoat != null || m.transmission != null || m.sheen != null || m.ior != null) {
    return new THREE.MeshPhysicalMaterial({ ...opts, clearcoat: m.clearcoat ?? 0, clearcoatRoughness: m.clearcoatRoughness ?? 0.1, transmission: m.transmission ?? 0, thickness: m.thickness ?? 0, ior: m.ior ?? 1.5, sheen: m.sheen ?? 0, sheenColor: new THREE.Color(m.sheenColor || '#ffffff') });
  }
  if (m.emissive) { opts.emissive = new THREE.Color(m.emissive); opts.emissiveIntensity = m.emissiveIntensity ?? 1; }
  if (m.opacity != null && m.opacity < 1) { opts.transparent = true; opts.opacity = m.opacity; }
  return new THREE.MeshStandardMaterial(opts);
}
function geometry(o) {
  const n = (v, d) => (typeof v === 'number' ? v : d);
  switch (o.type) {
    case 'box': { const s = Array.isArray(o.size) ? o.size : [n(o.size, 1), n(o.size, 1), n(o.size, 1)]; return new THREE.BoxGeometry(s[0], s[1], s[2]); }
    case 'sphere': return new THREE.SphereGeometry(n(o.radius, 0.5), 48, 32);
    case 'cylinder': return new THREE.CylinderGeometry(n(o.radiusTop, n(o.radius, 0.5)), n(o.radiusBottom, n(o.radius, 0.5)), n(o.height, 1), 48);
    case 'cone': return new THREE.ConeGeometry(n(o.radius, 0.5), n(o.height, 1), 48);
    case 'torus': return new THREE.TorusGeometry(n(o.radius, 0.5), n(o.tube, 0.15), 24, 96);
    case 'torusKnot': return new THREE.TorusKnotGeometry(n(o.radius, 0.5), n(o.tube, 0.15), 160, 20, n(o.p, 2), n(o.q, 3));
    case 'plane': { const s = Array.isArray(o.size) ? o.size : [n(o.size, 1), n(o.size, 1)]; return new THREE.PlaneGeometry(s[0], s[1]); }
    case 'capsule': return new THREE.CapsuleGeometry(n(o.radius, 0.3), n(o.length, 1), 8, 24);
    case 'ring': return new THREE.RingGeometry(n(o.innerRadius, 0.3), n(o.outerRadius, 0.5), 64);
    case 'circle': return new THREE.CircleGeometry(n(o.radius, 0.5), 64);
    case 'icosahedron': return new THREE.IcosahedronGeometry(n(o.radius, 0.5), n(o.detail, 0));
    case 'dodecahedron': return new THREE.DodecahedronGeometry(n(o.radius, 0.5));
    case 'octahedron': return new THREE.OctahedronGeometry(n(o.radius, 0.5));
    case 'tetrahedron': return new THREE.TetrahedronGeometry(n(o.radius, 0.5));
    case 'lathe': return new THREE.LatheGeometry(v2(o.points), 64);
    case 'extrude': return new THREE.ExtrudeGeometry(new THREE.Shape(v2(o.shape)), { depth: n(o.depth, 0.2), bevelEnabled: !!o.bevel, bevelSize: n(o.bevel, 0.02), bevelThickness: n(o.bevel, 0.02) });
    case 'tube': return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(o.path.map(p => new THREE.Vector3(p[0], p[1], p[2]))), 128, n(o.radius, 0.05), 12);
    default: return null;
  }
}
function build(list, parent, mats, names) {
  for (const o of list || []) {
    let obj;
    if (o.type === 'group') obj = new THREE.Group();
    else if (o.type === 'embed') { if (!o._obj) continue; obj = o._obj; }
    else { const g = geometry(o); if (!g) continue; obj = new THREE.Mesh(g, material(o.material, mats, o.color)); obj.castShadow = obj.receiveShadow = true; }
    if (o.name) { obj.name = o.name; names[o.name] = obj; }
    if (o.position) obj.position.fromArray(o.position);
    if (o.rotation) obj.rotation.fromArray(rad(o.rotation));
    if (o.scale != null) typeof o.scale === 'number' ? obj.scale.setScalar(o.scale) : obj.scale.fromArray(o.scale);
    parent.add(obj);
    if (o.children) build(o.children, obj, mats, names);
  }
}
function lights(list) {
  const ls = list && list.length ? list : [{ type: 'hemisphere', intensity: 0.6 }, { type: 'directional', position: [4, 8, 5], intensity: 1.6 }];
  for (const l of ls) {
    const c = new THREE.Color(l.color || '#ffffff'), i = l.intensity ?? 1;
    let x;
    if (l.type === 'ambient') x = new THREE.AmbientLight(c, i);
    else if (l.type === 'hemisphere') x = new THREE.HemisphereLight(c, new THREE.Color(l.ground || '#444444'), i);
    else if (l.type === 'point') x = new THREE.PointLight(c, i * 10);
    else if (l.type === 'spot') x = new THREE.SpotLight(c, i * 10);
    else { x = new THREE.DirectionalLight(c, i); x.castShadow = true; }
    if (l.position && x.position) x.position.fromArray(l.position);
    scene.add(x);
  }
}
async function fromScene(spec, script) {
  clear();
  if (spec.background) scene.background = new THREE.Color(spec.background);
  scene.environment = spec.environment === 'none' ? null : studio;
  grid.visible = spec.ground !== false && spec.look?.ground !== 'shadow' && spec.look?.ground !== 'none';
  catcher.visible = spec.ground !== false && spec.look?.ground !== 'none';
  const names = {};
  await loadEmbeds(spec.objects);
  build(spec.objects, root, spec.materials || {}, names);
  lights(spec.lights);
  sceneViews = spec.views && typeof spec.views === 'object' ? spec.views : {};
  await setLook({ ...(spec.look || {}), ...(spec.environment && !spec.look?.environment ? { environment: spec.environment } : {}) });
  for (const a of spec.animate || []) { const obj = names[a.target]; if (obj) anims.push({ obj, spin: a.spin && rad(a.spin), bob: a.bob, y0: obj.position.y }); }
  if (script) {
    try { await new Function('THREE', 'scene', 'root', 'find', script)(THREE, scene, root, (n) => names[n] || root.getObjectByName(n)); }
    catch (e) { post({ vx3d: 'error', message: 'script: ' + (e && e.message || e) }); }
  }
  fit();
  if (spec.camera?.position) { camera.position.fromArray(spec.camera.position); if (spec.camera.target) controls.target.fromArray(spec.camera.target); controls.update(); }
}
const bytesOf = (b64) => { const s = atob(b64); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u.buffer; };
const textOf = (buf) => new TextDecoder().decode(buf);
async function fromFile(name, format, b64) {
  clear(); lights([]); grid.visible = true; catcher.visible = true; await setLook({});
  const obj = await loadFile(format, b64);
  obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  root.add(obj);
  fit();
}
/** A model file → its object (round 87: also for models placed in a scene). */
async function loadFile(format, b64) {
  const buf = bytesOf(b64);
  const A = 'three/addons/loaders/';
  let obj;
  if (format === 'glb' || format === 'gltf') {
    const { GLTFLoader } = await import(A + 'GLTFLoader.js');
    const { DRACOLoader } = await import(A + 'DRACOLoader.js');
    const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
    const l = new GLTFLoader(); const d = new DRACOLoader(); d.setDecoderPath('${cdn}/examples/jsm/libs/draco/gltf/'); l.setDRACOLoader(d); l.setMeshoptDecoder(MeshoptDecoder);
    const g = await l.parseAsync(format === 'gltf' ? textOf(buf) : buf, '');
    obj = g.scene;
    if (g.animations?.length) { const mixer = new THREE.AnimationMixer(obj); g.animations.forEach(c => mixer.clipAction(c).play()); mixers.push(mixer); animCount = g.animations.length; }
  } else if (format === 'obj') { const { OBJLoader } = await import(A + 'OBJLoader.js'); obj = new OBJLoader().parse(textOf(buf)); }
  else if (format === 'stl') { const { STLLoader } = await import(A + 'STLLoader.js'); const g = new STLLoader().parse(buf); g.computeVertexNormals(); obj = new THREE.Mesh(g, material({ color: g.hasColors ? '#ffffff' : '#c8ccd4', metalness: 0.2, roughness: 0.5 })); }
  else if (format === 'ply') { const { PLYLoader } = await import(A + 'PLYLoader.js'); const g = new PLYLoader().parse(buf); g.computeVertexNormals(); const m = material({}); if (g.attributes.color) m.vertexColors = true; obj = g.index || g.attributes.normal ? new THREE.Mesh(g, m) : new THREE.Points(g, new THREE.PointsMaterial({ size: 0.01, vertexColors: !!g.attributes.color })); }
  else if (format === 'fbx') { const { FBXLoader } = await import(A + 'FBXLoader.js'); obj = new FBXLoader().parse(buf, ''); if (obj.animations?.length) { const mixer = new THREE.AnimationMixer(obj); obj.animations.forEach(c => mixer.clipAction(c).play()); mixers.push(mixer); animCount = obj.animations.length; } }
  else if (format === 'dae') { const { ColladaLoader } = await import(A + 'ColladaLoader.js'); obj = new ColladaLoader().parse(textOf(buf), '').scene; }
  else if (format === '3mf') { const { ThreeMFLoader } = await import(A + '3MFLoader.js'); obj = new ThreeMFLoader().parse(buf); }
  else throw new Error('This file type does not open here: ' + format);
  obj.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
  return obj;
}
/** Model files placed in a scene, loaded first (build is synchronous). */
async function loadEmbeds(list) {
  for (const o of list || []) {
    if (o && o.type === 'embed' && o.b64 && !o._obj) { try { o._obj = await loadFile(o.format, o.b64); } catch (e) { post({ vx3d: 'error', message: (o.name || 'model') + ': ' + (e && e.message || e) }); } }
    if (o && o.children) await loadEmbeds(o.children);
  }
}
const b64Of = (buf) => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
async function exportAs(format, opts = {}) {
  const E = 'three/addons/exporters/';
  let out;
  // A scale for the file (1000: metres → millimetres for a 3D printer) on a copy, never the model shown.
  const scale = Number(opts.scale) > 0 ? Number(opts.scale) : 1;
  let target = root;
  if (scale !== 1) { target = new THREE.Group(); const copy = root.clone(true); target.add(copy); copy.scale.multiplyScalar(scale); target.updateMatrixWorld(true); }
  const binary = opts.binary !== false;
  if (format === 'glb' || format === 'gltf') { const { GLTFExporter } = await import(E + 'GLTFExporter.js'); const r = await new GLTFExporter().parseAsync(target, { binary: format === 'glb', animations: [] }); out = format === 'glb' ? r : new TextEncoder().encode(JSON.stringify(r)).buffer; }
  else if (format === 'obj') { const { OBJExporter } = await import(E + 'OBJExporter.js'); out = new TextEncoder().encode(new OBJExporter().parse(target)).buffer; }
  else if (format === 'stl') { const { STLExporter } = await import(E + 'STLExporter.js'); const r = new STLExporter().parse(target, { binary }); out = binary ? r.buffer : new TextEncoder().encode(r).buffer; }
  else if (format === 'ply') { const { PLYExporter } = await import(E + 'PLYExporter.js'); out = await new Promise((res) => new PLYExporter().parse(target, (r) => res(typeof r === 'string' ? new TextEncoder().encode(r).buffer : r), { binary })); }
  else if (format === 'usdz') { const { USDZExporter } = await import(E + 'USDZExporter.js'); out = (await new USDZExporter().parseAsync(target)).buffer; }
  else throw new Error('Cannot write ' + format);
  post({ vx3d: 'file', format, b64: b64Of(out) });
}
/** Where to look from (round 88 — views assistants can name and map):
 *  { preset: front|back|left|right|top|bottom|iso }, { yaw, pitch, zoom } around the target,
 *  { focus: "<part name>" } (that part fills the view; with yaw/pitch/zoom too),
 *  { position: [x,y,z], target: [x,y,z], fov }, or { view: "<name>" } from the scene's own views. */
const PRESETS = { front: [0, 8], back: [180, 8], left: [-90, 8], right: [90, 8], top: [0, 89], bottom: [0, -89], iso: [35, 30] };
let sceneViews = {};
function aim(v) {
  fit();
  if (v.view && sceneViews[v.view]) v = { ...sceneViews[v.view], ...v, view: undefined };
  if (Array.isArray(v.position)) {
    camera.position.fromArray(v.position);
    if (Array.isArray(v.target)) controls.target.fromArray(v.target);
  } else {
    let center = controls.target.clone(), radius = camera.position.distanceTo(controls.target);
    if (v.focus) {
      const part = root.getObjectByName(String(v.focus));
      if (part) {
        const b = new THREE.Box3().setFromObject(part);
        if (!b.isEmpty()) { center = b.getCenter(new THREE.Vector3()); const r = b.getSize(new THREE.Vector3()).length() / 2 || 0.1; radius = r / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2)) * 1.1; }
      }
    }
    const pre = PRESETS[v.preset] || null;
    const yaw = typeof v.yaw === 'number' ? v.yaw : pre ? pre[0] : 35;
    const pitch = typeof v.pitch === 'number' ? v.pitch : pre ? pre[1] : 22;
    const zoom = typeof v.zoom === 'number' && v.zoom > 0 ? v.zoom : 1;
    const sph = new THREE.Spherical(radius / zoom, THREE.MathUtils.degToRad(90 - Math.max(-89, Math.min(89, pitch))), THREE.MathUtils.degToRad(yaw));
    controls.target.copy(center);
    camera.position.copy(center).add(new THREE.Vector3().setFromSpherical(sph));
  }
  if (typeof v.fov === 'number') { camera.fov = Math.max(10, Math.min(100, v.fov)); }
  camera.updateProjectionMatrix(); camera.lookAt(controls.target); controls.update();
}
/** A picture of the model from a view (round 88 — assistants look at what they made). → 'snap' with a JPEG. */
async function snap(m) {
  aim(m.view || {});
  renderer.shadowMap.needsUpdate = true;
  draw(true);
  post({ vx3d: 'snap', id: m.id, image: renderer.domElement.toDataURL('image/jpeg', 0.88) });
  camera.fov = 45;
}
/** THE MAP of the scene (round 88): every named part (and unnamed meshes) with its world box, size,
 *  material and triangles; the lights; the whole model's box; the named views — what an assistant
 *  needs to aim a camera or place a thing, including parts its script made. */
function inspect(m) {
  const r3 = (v) => v.toArray().map(x => Math.round(x * 1000) / 1000);
  const parts = [];
  root.traverse((o) => {
    if (o === root || (!o.name && !o.isMesh)) return;
    const b = new THREE.Box3().setFromObject(o);
    if (b.isEmpty()) return;
    let tris = 0, mats = new Set();
    o.traverse((x) => { if (x.isMesh) { const g = x.geometry; tris += g.index ? g.index.count / 3 : (g.attributes.position?.count || 0) / 3; (Array.isArray(x.material) ? x.material : [x.material]).forEach(mm => mm && mats.add(mm.name || (mm.color ? '#' + mm.color.getHexString() : mm.type))); } });
    let depth = 0; for (let p = o.parent; p && p !== root; p = p.parent) depth++;
    parts.push({ name: o.name || null, kind: o.isMesh ? (o.geometry?.type || 'mesh').replace(/Geometry$/, '') : o.isGroup ? 'group' : o.type, depth,
      center: r3(b.getCenter(new THREE.Vector3())), size: r3(b.getSize(new THREE.Vector3())), min: r3(b.min), max: r3(b.max),
      triangles: Math.round(tris), materials: [...mats].slice(0, 4) });
  });
  const all = box3Of(root);
  const lightsOut = scene.children.filter(l => l.isLight).map(l => ({ type: l.type.replace(/Light$/, '').toLowerCase(), position: r3(l.position), intensity: Math.round(l.intensity * 100) / 100 }));
  post({ vx3d: 'inspect', id: m.id, map: { box: all, parts: parts.slice(0, 400), partsTotal: parts.length, lights: lightsOut, views: Object.keys(sceneViews), presets: Object.keys(PRESETS), look: look, stats: stats() } });
}
function box3Of(o) { const b = new THREE.Box3().setFromObject(o); if (b.isEmpty()) return null; const r = (v) => v.toArray().map(x => Math.round(x * 1000) / 1000); return { min: r(b.min), max: r(b.max), size: r(b.getSize(new THREE.Vector3())), center: r(b.getCenter(new THREE.Vector3())) }; }
window.__vx3d = async (m) => {
  try {
    if (m.type === 'scene') { say(''); await fromScene(m.scene || {}, m.script || ''); loaded(); post({ vx3d: 'loaded', stats: stats() }); }
    else if (m.type === 'file') { say('${L.loading}', true); await fromFile(m.name, m.format, m.b64); say(''); loaded(); post({ vx3d: 'loaded', stats: stats() }); }
    else if (m.type === 'export') await exportAs(m.format, m);
    else if (m.type === 'snap') await snap(m);
    else if (m.type === 'inspect') inspect(m);
    else if (m.type === 'view') { aim(m.view || {}); wake(300); }
    else if (m.type === 'pause') paused = true;
    else if (m.type === 'resume') { paused = false; wake(100); }
  } catch (e) { say(String(e && e.message || e)); post({ vx3d: 'error', message: String(e && e.message || e) }); }
};
let wire = false, spin = false;
// A new model: its shadows drawn once, a few frames for pictures still coming in, wireframe kept.
function loaded() { if (wire) setWire(true); renderer.shadowMap.needsUpdate = true; wake(1500); }
document.getElementById('fit').onclick = fit;
// Wireframe (round 85: it lagged far more than the shaded view): ONE unlit line material for every
// mesh — no lighting, no environment, no shadows — the real materials kept aside and put back.
const wireMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('${accent}'), wireframe: true });
function setWire(on) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    if (on && o.material !== wireMat) { o.userData.vxMat = o.material; o.material = wireMat; }
    else if (!on && o.userData.vxMat) { o.material = o.userData.vxMat; delete o.userData.vxMat; }
  });
  renderer.shadowMap.enabled = !on;
  scene.environment = on ? null : (envTex || studio);
  renderer.shadowMap.needsUpdate = true;
  wake(50);
}
document.getElementById('wire').onclick = (e) => { wire = !wire; e.currentTarget.classList.toggle('on', wire); setWire(wire); };
document.getElementById('spin').onclick = (e) => { spin = !spin; e.currentTarget.classList.toggle('on', spin); controls.autoRotate = spin; wake(100); };
const fullBtn = document.getElementById('full');
if (fullBtn) fullBtn.onclick = () => post({ vx3d: 'full' });
renderer.domElement.tabIndex = 0;
post({ vx3d: 'ready' });
</script></body></html>`;
}
