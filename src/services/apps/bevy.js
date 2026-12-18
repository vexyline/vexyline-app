/**
 * BEVY APPS (round 35 G1) — games and 3D made with the Bevy engine (Rust),
 * compiled to WebAssembly and run in the app's web view (WebGL2). Nothing is
 * added to the APK: each game brings its own engine in its project, loaded
 * only when it is opened.
 *
 *   app.json   { "engine": "bevy", "game": "game/game.js", "wasm": "game/game_bg.wasm",
 *                "crate": "my_game", "bevy": "0.20" }
 *   Cargo.toml, src/main.rs     the game (Bevy pinned to one version)
 *   game/                       what `wasm-bindgen --target web` wrote (built on a
 *                               computer or the host — never on the phone)
 *
 * The page is written into the project (.vexyline/bevy.html) and opened from
 * there (file://), so the .wasm is read straight from the project — no 20 MB
 * string through the bridge. It reads game.js and the .wasm with XHR (works on
 * file:// where fetch does not), imports game.js from a blob URL and starts it
 * with the bytes. The game draws into <canvas id="bevy"> (WindowPlugin
 * `canvas: Some("#bevy")`, `fit_canvas_to_parent: true`). window.vexy (the
 * bridge) is there as for any app.
 *
 * Building: server/agent-worker/bevy-build.mjs (cargo + wasm-bindgen
 * [+ wasm-opt]) — run by a host task, a connected computer, or by hand.
 */

/** The Bevy version Vexyline's skills, scaffold and checks follow. */
export const BEVY_VERSION = '0.20';

export const BEVY_DEFAULTS = { game: 'game/game.js', wasm: 'game/game_bg.wasm' };

/** The manifest's paths, cleaned (never leaving the project). */
export function bevyPaths(manifest = {}) {
  const clean = (p, d) => {
    const s = String(p || d).replace(/^\.?\//, '');
    return s.split('/').some(x => x === '..' || x === '') ? d : s;
  };
  return { game: clean(manifest.game, BEVY_DEFAULTS.game), wasm: clean(manifest.wasm, BEVY_DEFAULTS.wasm) };
}

const esc = (s) => String(s).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));

/**
 * The page (lives in <project>/.vexyline/, so paths go one folder up).
 * Pure — the tests run it.
 */
const TEXTS = { loading: 'Loading the game…', starting: 'Starting…', noWebgl: 'This device\'s web view has no WebGL2 — Bevy needs it.', notBuilt: 'build the game first: game/ is made by bevy-build' };

export function bevyShell({ title = 'Game', game = BEVY_DEFAULTS.game, wasm = BEVY_DEFAULTS.wasm, color = '#000000', texts = {}, base = null, fromParent = false } = {}) {
  const tx = { ...TEXTS, ...texts };
  const js = (v) => JSON.stringify(String(v)).replace(/</g, '\\u003c');
  // Round 88: on the web the page runs from a blob (with the app bridge, like any app) and reads the
  // game's files from the project's own addresses (`base`); on a phone it sits in .vexyline/ (../).
  const at = (p) => (base ? `${String(base).replace(/\/+$/, '')}/${p}` : `../${p}`);
  // Round 89 (the web: "game.js — not found"): the page runs in a sandbox with no origin, which
  // cannot read the project's addresses at all — the app hands it the two files (`fromParent`).
  const cfg = JSON.stringify({ game: at(game), wasm: at(wasm), parent: !!fromParent }).replace(/</g, '\\u003c');
  return `<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<title>${esc(title)}</title>
<style>
html,body{margin:0;height:100%;background:${/^#[0-9a-f]{6}$/i.test(color) ? color : '#000000'};overflow:hidden;touch-action:none}
canvas#bevy{display:block;width:100vw;height:100vh;outline:none}
#vx-load{position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;color:#ddd;font:14px system-ui,sans-serif}
#vx-bar{width:180px;height:4px;border-radius:2px;background:#ffffff22;overflow:hidden}
#vx-bar>i{display:block;height:100%;width:0;background:#ffffffcc;transition:width .2s}
#vx-err{position:fixed;inset:0;padding:16px;white-space:pre-wrap;color:#e5484d;font:12px monospace;overflow:auto;display:none;background:#000c}
</style></head><body>
<canvas id="bevy" tabindex="0"></canvas>
<div id="vx-load"><div>${esc(title)}</div><div id="vx-bar"><i></i></div><div id="vx-what">${esc(tx.loading)}</div></div>
<pre id="vx-err"></pre>
<script>
(function(){
  var CFG=${cfg};
  function err(m){var e=document.getElementById('vx-err');e.style.display='block';e.textContent=String(m&&m.stack||m);try{window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(JSON.stringify({vexyLog:1,level:'error',text:String(m&&m.message||m)}));}catch(_){}}
  window.addEventListener('error',function(e){err(e.error||e.message);});
  window.addEventListener('unhandledrejection',function(e){var r=e.reason;if(r&&String(r).indexOf('Using exceptions for control flow')>=0)return;err(r);});
  function get(url,type,onp){return new Promise(function(ok,no){var x=new XMLHttpRequest();x.open('GET',url,true);x.responseType=type;
    x.onprogress=function(ev){if(onp&&ev.lengthComputable)onp(ev.loaded/ev.total);};
    x.onload=function(){(x.status===200||x.status===0)&&x.response?ok(x.response):no(new Error(url+' — '+${js(tx.notBuilt)}));};
    x.onerror=function(){no(new Error(url+' — '+${js(tx.notBuilt)}));};x.send();});}
  var bar=document.querySelector('#vx-bar>i'),what=document.getElementById('vx-what');
  if(!('WebGL2RenderingContext' in window)){err(${js(tx.noWebgl)});return;}
  function fromApp(){return new Promise(function(ok,no){
    var t=setTimeout(function(){no(new Error(CFG.game+' — '+${js(tx.notBuilt)}));},30000);
    window.addEventListener('message',function on(e){var f=e.data&&e.data.vexyBevyFiles;if(e.source!==parent||!f)return;window.removeEventListener('message',on);clearTimeout(t);
      if(!f.game||!f.wasm){no(new Error((f.missing||CFG.game)+' — '+${js(tx.notBuilt)}));return;}
      bar.style.width='100%';ok([typeof f.game==='string'?f.game:new TextDecoder().decode(f.game),f.wasm]);});
    try{window.ReactNativeWebView.postMessage(JSON.stringify({vexyBevyWant:1}));}catch(e){no(e);}
  });}
  (CFG.parent?fromApp():Promise.all([get(CFG.game,'text'),get(CFG.wasm,'arraybuffer',function(p){bar.style.width=Math.round(p*100)+'%';})])).then(function(r){
    what.textContent=${js(tx.starting)};
    var url=URL.createObjectURL(new Blob([r[0]],{type:'text/javascript'}));
    return import(url).then(function(mod){
      var start=mod.default||mod.init;
      // wasm-bindgen ≥0.2.93 takes { module_or_path }, older ones the bytes.
      var p;try{p=start({module_or_path:r[1]});}catch(e){p=start(r[1]);}
      return Promise.resolve(p).catch(function(e){if(String(e).indexOf('Using exceptions for control flow')>=0)return;throw e;});
    });
  }).then(function(){var l=document.getElementById('vx-load');l&&l.remove();document.getElementById('bevy').focus();},function(e){var l=document.getElementById('vx-load');l&&l.remove();err(e);});
  // The game takes the canvas as soon as it starts: hide the loader then too.
  var mo=new MutationObserver(function(){var c=document.getElementById('bevy');if(c&&c.width>300){var l=document.getElementById('vx-load');l&&l.remove();mo.disconnect();}});
  mo.observe(document.getElementById('bevy'),{attributes:true});
})();
</script></body></html>`;
}

/** window.vexy from Rust — storage, notices, vexy.user, vexy.net (compiled against Bevy 0.20 in round 36). */
export const VEXY_RS = `//! window.vexy from Rust: the Vexyline bridge for a Bevy game (Bevy 0.20).
//!
//! - storage / notify: save a number, show a notice.
//! - vexy.user: who is playing (their account on their host).
//! - vexy.net: play together with the people of a host conversation. Join a
//!   channel, send JSON text, and read what arrives as Bevy messages
//!   ('MessageReader<NetIn>') — drained from the page once per frame.
//!
//! Every bridge call that answers later returns a JS Promise: we await it off
//! the frame and hand the answer to Bevy through a shared slot a system polls.
//! Outside Vexyline (no window.vexy) every call does nothing.
use std::sync::{Arc, Mutex};

use bevy::prelude::*;
use js_sys::{Array, Function, Promise, Reflect, JSON};
use wasm_bindgen::{JsCast, JsValue};
use wasm_bindgen_futures::{spawn_local, JsFuture};

/// window.vexy.<path> as a function (with its "this"), if the game runs inside Vexyline.
fn vexy_fn(path: &[&str]) -> Option<(JsValue, Function)> {
    let mut this: JsValue = web_sys::window()?.into();
    this = Reflect::get(&this, &JsValue::from_str("vexy")).ok()?;
    if this.is_undefined() { return None; }
    for (i, key) in path.iter().enumerate() {
        let next = Reflect::get(&this, &JsValue::from_str(key)).ok()?;
        if i + 1 == path.len() { return next.dyn_into::<Function>().ok().map(|f| (this, f)); }
        this = next;
    }
    None
}

/// Await a bridge Promise off the frame; 'done' gets the answer (or None).
fn later(p: JsValue, done: impl FnOnce(Option<JsValue>) + 'static) {
    let Ok(p) = p.dyn_into::<Promise>() else { return done(None) };
    spawn_local(async move { done(JsFuture::from(p).await.ok()); });
}

fn text(v: &JsValue, key: &str) -> String {
    Reflect::get(v, &JsValue::from_str(key)).ok().and_then(|x| x.as_string()).unwrap_or_default()
}

/// Show a notice pill in Vexyline.
#[allow(dead_code)]
pub fn notify(text: &str) {
    if let Some((this, f)) = vexy_fn(&["notify"]) { let _ = f.call1(&this, &JsValue::from_str(text)); }
}

/// Save a number in this app's own store (vexy.storage).
#[allow(dead_code)]
pub fn save_number(key: &str, value: f64) {
    if let Some((this, f)) = vexy_fn(&["storage", "set"]) { let _ = f.call2(&this, &JsValue::from_str(key), &JsValue::from_f64(value)); }
}

/// The best score, read once at start (save it with save_number("best", ..)).
#[derive(Resource, Default)]
pub struct Best(pub f64);

/// A person: their account on the host ('id'), this phone ('device'), name, @handle.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Person { pub id: String, pub device: String, pub name: String, pub handle: String }

fn person(v: &JsValue) -> Person {
    Person { id: text(v, "id"), device: text(v, "device"), name: text(v, "name"), handle: text(v, "handle") }
}

/// Who is playing on this phone (filled once the person allows it; None outside Vexyline / no host).
#[derive(Resource, Default)]
pub struct Me(pub Option<Person>);

/// What arrives from the channel, once per frame.
#[derive(Message, Clone, Debug)]
pub enum NetIn {
    /// Someone's message: their JSON as text (parse it with serde_json).
    Data { from: Person, json: String },
    /// Someone joined (true) or left (false).
    Peer { peer: Person, joined: bool },
    /// We are in: who we are there, who is already playing.
    Joined { me: Person, peers: Vec<Person> },
    /// Joining failed (no host room, the person said no…).
    Failed(String),
}

#[derive(Resource, Clone, Default)]
struct Slots {
    best: Arc<Mutex<Option<f64>>>,
    me: Arc<Mutex<Option<Person>>>,
    joined: Arc<Mutex<Vec<NetIn>>>,
}

/// Join a channel ("" is the main one) in the conversation Vexyline picks.
/// The answer comes as 'NetIn::Joined' (or 'Failed').
pub fn net_join(channel: &str, slots: &NetSlots) {
    let Some((this, f)) = vexy_fn(&["net", "join"]) else { return };
    let out = slots.0.joined.clone();
    match f.call1(&this, &JsValue::from_str(channel)) {
        Ok(p) => later(p, move |v| {
            let ev = match v {
                Some(v) if v.is_object() => {
                    let peers = Reflect::get(&v, &JsValue::from_str("peers")).ok().map(|a| Array::from(&a).iter().map(|p| person(&p)).collect()).unwrap_or_default();
                    NetIn::Joined { me: person(&Reflect::get(&v, &JsValue::from_str("me")).unwrap_or(JsValue::NULL)), peers }
                }
                _ => NetIn::Failed("could not join".into()),
            };
            out.lock().unwrap().push(ev);
        }),
        Err(e) => out.lock().unwrap().push(NetIn::Failed(format!("{e:?}"))),
    }
}

/// Send JSON text to everyone in the channel (or to one person's id). ≤ 16 KB.
pub fn net_send(json: &str, to: Option<&str>) {
    let Some((this, f)) = vexy_fn(&["net", "send"]) else { return };
    let Ok(data) = JSON::parse(json) else { return };
    let to = to.map(JsValue::from_str).unwrap_or(JsValue::NULL);
    let _ = f.call2(&this, &data, &to);
}

/// Leave the channel.
#[allow(dead_code)]
pub fn net_leave() {
    if let Some((this, f)) = vexy_fn(&["net", "leave"]) { let _ = f.call0(&this); }
}

/// Handed to systems that join ('Res<NetSlots>').
#[derive(Resource, Clone, Default)]
pub struct NetSlots(Slots);

/// Everything that arrived since the last frame → Bevy messages.
fn drain(slots: Res<NetSlots>, mut out: MessageWriter<NetIn>, mut best: ResMut<Best>, mut me: ResMut<Me>) {
    if let Some(v) = slots.0.best.lock().unwrap().take() { best.0 = v; }
    if let Some(p) = slots.0.me.lock().unwrap().take() { me.0 = Some(p); }
    for ev in slots.0.joined.lock().unwrap().drain(..) { out.write(ev); }
    let Some((this, f)) = vexy_fn(&["net", "drain"]) else { return };
    let Ok(list) = f.call0(&this) else { return };
    for ev in Array::from(&list).iter() {
        match text(&ev, "type").as_str() {
            "message" => {
                let from = person(&Reflect::get(&ev, &JsValue::from_str("from")).unwrap_or(JsValue::NULL));
                let data = Reflect::get(&ev, &JsValue::from_str("data")).unwrap_or(JsValue::NULL);
                let json = JSON::stringify(&data).ok().and_then(|s| s.as_string()).unwrap_or_else(|| "null".into());
                out.write(NetIn::Data { from, json });
            }
            "peer" => {
                let peer = person(&Reflect::get(&ev, &JsValue::from_str("peer")).unwrap_or(JsValue::NULL));
                let joined = Reflect::get(&ev, &JsValue::from_str("joined")).ok().and_then(|j| j.as_bool()).unwrap_or(false);
                out.write(NetIn::Peer { peer, joined });
            }
            _ => {}
        }
    }
}

fn start(slots: Res<NetSlots>) {
    let s = slots.0.clone();
    if let Some((this, f)) = vexy_fn(&["storage", "get"]) {
        if let Ok(p) = f.call1(&this, &JsValue::from_str("best")) {
            let slot = s.best.clone();
            later(p, move |v| { *slot.lock().unwrap() = v.and_then(|v| v.as_f64()); });
        }
    }
}

/// Ask who is playing (Vexyline asks the person once). The answer lands in 'Res<Me>'.
pub fn ask_me(slots: &NetSlots) {
    let Some((this, f)) = vexy_fn(&["user", "me"]) else { return };
    let slot = slots.0.me.clone();
    if let Ok(p) = f.call0(&this) {
        later(p, move |v| { if let Some(v) = v.filter(|v| v.is_object()) { *slot.lock().unwrap() = Some(person(&v)); } });
    }
}

pub struct VexyPlugin;
impl Plugin for VexyPlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<Best>().init_resource::<Me>().init_resource::<NetSlots>()
            .add_message::<NetIn>()
            .add_systems(Startup, start)
            .add_systems(PreUpdate, drain);
    }
}
`;

/** A new Bevy game's files (Bevy pinned; WebGL2; the canvas Vexyline opens). */
export function scaffoldBevyFiles(title = 'Game', { bevy = BEVY_VERSION } = {}) {
  const crate = String(title).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'game';
  const t = String(title).replace(/["\\]/g, '');
  return {
    'app.json': JSON.stringify({ engine: 'bevy', crate, bevy, game: BEVY_DEFAULTS.game, wasm: BEVY_DEFAULTS.wasm, screen: 'edge' }, null, 2),
    'Cargo.toml': `[package]
name = "${crate}"
version = "0.1.0"
edition = "2024"

[dependencies]
# ONE Bevy version, pinned — its API changes between versions (docs.rs/bevy/${bevy}).
# Feature COLLECTIONS, without the defaults: only what a web game needs (no
# audio backend, gamepads or threads) → a smaller .wasm. Add "2d_bevy_render"
# for sprites, "audio" for sound, "scene" for glTF models, "mesh_picking" to tap 3D objects.
bevy = { version = "${bevy}", default-features = false, features = [
  "std", "default_app", "3d_bevy_render", "ui_bevy_render", "bevy_winit", "default_font",
  "webgl2", "web", "png", "picking", "bevy_ui_widgets",
] }
# window.vexy (the Vexyline bridge) from Rust — src/vexy.rs.
wasm-bindgen = "0.2"
wasm-bindgen-futures = "0.4"
js-sys = "0.3"
web-sys = { version = "0.3", features = ["Window"] }

[profile.release]
opt-level = "z"      # small .wasm: it is downloaded with the game
lto = true
codegen-units = 1
strip = true

[profile.dev.package."*"]
opt-level = 2
`,
    // MODULAR FROM THE START (round 38 W5): main.rs only wires plugins;
    // each feature is a plugin in its own file; numbers live in constants.rs.
    // Growing the game = adding a file and one line here, never a 1000-line main.rs.
    'src/main.rs': `//! ${t} — a Bevy game for Vexyline (runs in the app's web view, WebGL2).
//! main.rs only WIRES the game: each feature is a plugin in its own file
//! (scene.rs, player.rs, hud.rs, …), numbers in constants.rs, Vexyline in vexy.rs.
use bevy::prelude::*;

mod constants;
mod hud;
mod player;
mod scene;
mod vexy;

fn main() {
    App::new()
        .add_plugins(DefaultPlugins.set(WindowPlugin {
            primary_window: Some(Window {
                title: "${t}".into(),
                // Vexyline's page has <canvas id="bevy">; fill it.
                canvas: Some("#bevy".into()),
                fit_canvas_to_parent: true,
                prevent_default_event_handling: true,
                ..default()
            }),
            ..default()
        }))
        .insert_resource(ClearColor(constants::BACKGROUND))
        .add_plugins((vexy::VexyPlugin, scene::ScenePlugin, player::PlayerPlugin, hud::HudPlugin))
        .run();
}
`,
    'src/constants.rs': `//! Every tuning number in one place — change the feel here, not inside systems.
use bevy::prelude::*;

pub const BACKGROUND: Color = Color::srgb(0.05, 0.05, 0.07);
pub const CUBE_SIZE: f32 = 1.5;
pub const CUBE_COLOR: Color = Color::srgb(0.04, 0.52, 1.0);
pub const SPIN_Y: f32 = 0.8;
pub const SPIN_X: f32 = 0.3;
pub const JUMP_HEIGHT: f32 = 1.5;
pub const FALL_SPEED: f32 = 3.0;
`,
    'src/scene.rs': `//! The world: camera and light.
use bevy::prelude::*;

pub struct ScenePlugin;
impl Plugin for ScenePlugin {
    fn build(&self, app: &mut App) {
        app.add_systems(Startup, setup);
    }
}

fn setup(mut commands: Commands) {
    commands.spawn((Camera3d::default(), Transform::from_xyz(0.0, 2.5, 6.0).looking_at(Vec3::ZERO, Vec3::Y)));
    commands.spawn((DirectionalLight { illuminance: 8000.0, shadow_maps_enabled: false, ..default() }, Transform::from_xyz(3.0, 6.0, 4.0).looking_at(Vec3::ZERO, Vec3::Y)));
}
`,
    'src/player.rs': `//! The player: the spinning cube, and tap to jump.
use bevy::prelude::*;
use crate::constants::*;

#[derive(Component)]
pub struct Player;

pub struct PlayerPlugin;
impl Plugin for PlayerPlugin {
    fn build(&self, app: &mut App) {
        app.add_systems(Startup, spawn).add_systems(Update, (spin, tap_to_jump));
    }
}

fn spawn(mut commands: Commands, mut meshes: ResMut<Assets<Mesh>>, mut materials: ResMut<Assets<StandardMaterial>>) {
    commands.spawn((
        Mesh3d(meshes.add(Cuboid::new(CUBE_SIZE, CUBE_SIZE, CUBE_SIZE))),
        MeshMaterial3d(materials.add(CUBE_COLOR)),
        Transform::default(),
        Player,
    ));
}

fn spin(time: Res<Time>, mut q: Query<&mut Transform, With<Player>>) {
    for mut t in &mut q {
        t.rotate_y(time.delta_secs() * SPIN_Y);
        t.rotate_x(time.delta_secs() * SPIN_X);
        t.translation.y = (t.translation.y - time.delta_secs() * FALL_SPEED).max(0.0);
    }
}

fn tap_to_jump(touches: Res<Touches>, mouse: Res<ButtonInput<MouseButton>>, mut q: Query<&mut Transform, With<Player>>) {
    if touches.any_just_pressed() || mouse.just_pressed(MouseButton::Left) {
        for mut t in &mut q { t.translation.y = JUMP_HEIGHT; }
    }
}
`,
    'src/hud.rs': `//! What is drawn over the game (text, buttons).
use bevy::prelude::*;

pub struct HudPlugin;
impl Plugin for HudPlugin {
    fn build(&self, app: &mut App) {
        app.add_systems(Startup, setup);
    }
}

fn setup(mut commands: Commands) {
    commands.spawn((Text::new("Tap to jump"), Node { position_type: PositionType::Absolute, top: Val::Px(48.0), left: Val::Px(16.0), ..default() }));
}
`,
    'src/vexy.rs': VEXY_RS,
    'README.md': `# ${t}

A Bevy ${bevy} game for Vexyline. It runs in the app's web view (WebGL2); the phone never compiles it.

Build (on a computer, or a host task):

    node server/agent-worker/bevy-build.mjs --dir <this project>

which runs \`cargo build --release --target wasm32-unknown-unknown\`, then
\`wasm-bindgen --target web --out-dir game --out-name game\` (and \`wasm-opt -Oz\` when installed).
Sync the project to the phone (or let the host task write game/ back) and open the app.
`,
    '.gitignore': 'target/\n',
  };
}

/** Names from older Bevy that 0.20 renamed or removed — with what to write instead. */
export const OLD_API = [
  [/\bshadows_enabled\b/, 'shadows_enabled is shadow_maps_enabled in Bevy 0.20.'],
  [/\b(EventWriter|EventReader)\b|\.add_event::/, 'events between systems are MESSAGES in Bevy 0.20: #[derive(Message)], app.add_message::<T>(), MessageWriter / MessageReader.'],
  [/\bSceneRoot\b/, 'SceneRoot is WorldAssetRoot in Bevy 0.20: WorldAssetRoot(asset_server.load(GltfAssetLabel::Scene(0).from_asset("model.glb"))).'],
  [/\bStateScoped\b|enable_state_scoped_entities/, 'StateScoped is DespawnOnExit(State::X) in Bevy 0.20 (nothing to enable).'],
  [/insert_resource\(\s*AmbientLight\b/, 'the scene-wide light is GlobalAmbientLight in Bevy 0.20 (AmbientLight is per camera now).'],
  [/font_size\s*:\s*\d/, 'TextFont sizes are FontSize in Bevy 0.20: TextFont::from_font_size(24.0), or font_size: FontSize::Px(24.0).'],
  [/Query<[^>]*&Interaction\b/, 'Interaction is deprecated in Bevy 0.20: spawn bevy::ui_widgets::Button and .observe(|_: On<Activate>, ..| ..) (features "picking", "bevy_ui_widgets").'],
];

/**
 * Static checks of a Bevy project (the phone cannot compile Rust): the files,
 * ONE pinned Bevy version that app.json names too, the web features, and the
 * canvas Vexyline's page has. → [problem]
 */
export function checkBevy(files, manifest = {}) {
  const problems = [];
  const cargo = files['Cargo.toml'];
  const main = files['src/main.rs'] ?? files['src/lib.rs'];
  if (cargo == null) problems.push('Cargo.toml is missing (a Bevy game is a Rust crate).');
  if (main == null) problems.push('src/main.rs is missing.');
  if (cargo != null) {
    const dep = /^\s*bevy\s*=\s*(?:"([^"]+)"|\{[^}]*?version\s*=\s*"([^"]+)")/m.exec(cargo);
    const ver = dep ? (dep[1] || dep[2]) : null;
    if (!ver) problems.push('Cargo.toml: no bevy dependency with a version.');
    else {
      if (!/^=?\d+\.\d+/.test(ver) || /[*^~><]/.test(ver.replace(/^=/, ''))) problems.push(`Cargo.toml: bevy "${ver}" — pin ONE version (e.g. "0.20"); its API changes between versions.`);
      if (manifest.bevy && !ver.replace(/^=/, '').startsWith(String(manifest.bevy))) problems.push(`app.json says bevy ${manifest.bevy} but Cargo.toml has ${ver} — keep them the same (skills and docs follow app.json).`);
      if (/default-features\s*=\s*false/.test(cargo) && !/"webgl2"/.test(cargo) && !/"webgpu"/.test(cargo)) problems.push('Cargo.toml: with default-features = false add the "webgl2" feature (the web view draws with WebGL2).');
    }
    if (!/\[package\]/.test(cargo)) problems.push('Cargo.toml: no [package] section.');
    const name = (/^\s*name\s*=\s*"([^"]+)"/m.exec(cargo) || [])[1];
    if (name && manifest.crate && name !== manifest.crate) problems.push(`app.json "crate" is ${manifest.crate} but Cargo.toml names ${name}.`);
  }
  if (main != null) {
    if (!/DefaultPlugins/.test(main)) problems.push('src/main.rs: no DefaultPlugins — the game needs a window and a renderer.');
    if (!/canvas\s*:\s*Some\(\s*"#bevy"/.test(main)) problems.push('src/main.rs: set the window\'s canvas to "#bevy" (WindowPlugin → Window { canvas: Some("#bevy".into()), fit_canvas_to_parent: true, .. }) — Vexyline\'s page draws there.');
    for (const [re, fix] of OLD_API) if (re.test(main)) problems.push(`src/main.rs: ${fix}`);
    if (/std::fs::|std::thread::spawn|std::net::/.test(main)) problems.push('src/main.rs: std::fs / threads / std::net do not exist in the browser (wasm32) — use assets, Bevy tasks, and the vexy bridge or WebSockets.');
  }
  return problems;
}

/**
 * Why a Bevy game cannot open yet (round 38 W3) — "never built" is not "built
 * but too large to sync", nor "built, still syncing". `build`: game/BUILD.json
 * (written by bevy-build), `has`: whether game.js / the .wasm are on the phone.
 * → null (ready) | { kind: 'never' | 'tooLarge' | 'syncing', text }. Pure.
 */
export function bevyBuildStatus(build, { game = true, wasm = true } = {}) {
  if (game && wasm) return null;
  let b = null;
  try { b = typeof build === 'string' ? JSON.parse(build) : build; } catch { b = null; }
  const mb = (n) => `${(Number(n || 0) / 1048576).toFixed(1)} MB`;
  if (!b) return { kind: 'never', text: 'Not built yet — ⋯ → Build (on a linked host or a connected computer), or ask the assistant to build it.' };
  if (b.tooLarge) return { kind: 'tooLarge', text: `Built (${mb(b.size)}), but over the ${b.maxMb} MB that syncs to phones — trim Bevy features in Cargo.toml (Bevy: setup and build) and build again.` };
  return { kind: 'syncing', text: `Built (${mb(b.size)}) — the game files are still on their way to this phone.` };
}
