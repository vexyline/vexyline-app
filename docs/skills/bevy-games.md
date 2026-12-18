# Bevy games
When: bevy, rust game, 3d game, 3d, physics, ecs, entity component system, wasm game, webassembly game, complex game, many entities, shooter, platformer 3d, racing, voxel, bevy 0.20
Summary: 3D / big games in Bevy 0.20 (Rust → WebAssembly) inside Vexyline: when, the project, the rules.

## When Bevy, when canvas
| The game is… | Use |
|---|---|
| 2D, a few dozen things on screen, quick to change by talking | **canvas** (`create_app_project(engine: "canvas")`) — runs at once, no build |
| 3D, physics, hundreds of entities, a real engine (meshes, lights, shaders, ECS) | **Bevy** — `create_app_project(title, template: "bevy")` |
Bevy needs a BUILD on a computer or a host (Rust → wasm); the phone never compiles it. Say so before choosing it.

## The project (template "bevy")
```
app.json        { "engine": "bevy", "crate": "cube_hop", "bevy": "0.20", "game": "game/game.js", "wasm": "game/game_bg.wasm" }
Cargo.toml      bevy "0.20", edition 2024, default-features = false + feature COLLECTIONS a web game needs
src/main.rs     ONLY wiring: DefaultPlugins (canvas "#bevy") + one line per feature plugin
src/constants.rs  every tuning number (speeds, sizes, colours)
src/scene.rs · player.rs · hud.rs   one PLUGIN per feature, each in its own file
src/vexy.rs     Vexyline from Rust: storage, notices, the player (vexy.user), playing together (vexy.net)
game/           written by the build (game.js + game_bg.wasm) — never by hand
```

## Rules
1. **Bevy 0.20, one version.** These skills, the template and `check_app` follow 0.20. Bevy changes its API every release; snippets from blogs, older answers or memory are often 0.13–0.16 and do not compile. `check_app` names the old names it sees (EventWriter, SceneRoot, StateScoped, shadows_enabled, font_size: 24.0, Interaction…).
2. **The API reference is docs.rs — read it, do not guess.** For any type or method not shown in these skills, read the page with `read_page`: `https://docs.rs/bevy/0.20.0/bevy/` (modules), e.g. `https://docs.rs/bevy/0.20.0/bevy/prelude/index.html`, `…/bevy/ui/index.html`, `…/bevy/ecs/message/index.html`. Search there with `https://docs.rs/bevy/0.20.0/bevy/?search=<Name>`. Examples matching 0.20: `https://github.com/bevyengine/bevy/tree/v0.20.0/examples`. Moving from older code: `https://bevy.org/learn/migration-guides/`.
3. **The canvas.** `Window { canvas: Some("#bevy".into()), fit_canvas_to_parent: true, prevent_default_event_handling: true, .. }` — Vexyline's page has that canvas.
4. **The browser, not a PC.** No `std::fs`, `std::thread`, `std::net`, no blocking sleeps; single-threaded. Talk to the world through Vexyline (`src/vexy.rs`).
5. **Assets are embedded** (`embedded_asset!` — "Bevy: 2D") or made in code: the game opens from the phone's files, where loose files cannot be fetched.
6. **Small .wasm.** Only the collections you use; `opt-level = "z"`, `lto`; the build always runs wasm-opt (shipped with the host worker). What syncs to phones has a limit set by the host (its plan — `plan.get`, often 50–200 MB); the build says when the game is over it.
7. **Touch first.** Every action works with taps ("Bevy: input and UI").
8. **Scalable from the first file.** main.rs never holds game logic. A new feature = a new file with `pub struct XPlugin` (its components, resources, messages and systems together) + one `.add_plugins(x::XPlugin)` line. Shared types (components several plugins use) go in `src/components.rs`; numbers in `constants.rs`. Before editing, look the code up through the project's map (`map_*` tools: who uses this type / function) and read every place that touches it at once — then change all of them in one go.
9. **Systems small, data in components.** One system per behaviour; state in components and resources; phases as States; events between systems are Messages.
10. **Players are Vexyline people.** No sign-up screens, no own servers: the player's name comes from `vexy.user`, and two phones play together through `vexy.net` ("Bevy: networking").

## Build and open
**Build with `build_game`** (where: a host or a machine; release by default) — it syncs the project, builds (cargo → wasm-bindgen → wasm-opt), and brings `game/` back, the .wasm included at any size. Never build with run_command and then sync by hand. A host build runs in the background (the person is notified); a machine build reports the size. The person can do the same: the project's ⋯ → **Build**. `check_app` checks the Rust project statically and that `game/` is there; it cannot run Rust — say "built, open it to play" only after a real build.

## Parts
Bevy: setup and build · Bevy: 2D · Bevy: 3D · Bevy: input and UI · Bevy: audio · Bevy: Vexyline bridge · Bevy: networking (two players).

Note: "bevy-react" (React driving bevy_ui through an embedded V8) is desktop-only and not used here — in Vexyline, Rust talks to the app through window.vexy.
