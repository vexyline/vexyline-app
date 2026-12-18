# Bevy: setup and build
When: bevy build, cargo, wasm-bindgen, wasm-opt, wasm32, compile bevy, bevy error, getrandom, build failed, cargo.toml, bevy features, feature collections, bevy profiles
Summary: Building a Bevy 0.20 game for Vexyline — tools, the build script, Cargo feature collections, the errors that come up and their fixes.
Parent: Bevy games

## Tools (on the computer or host that builds)
```
rustup update                          # Bevy 0.20 needs a recent Rust (1.97+)
rustup target add wasm32-unknown-unknown
cargo install wasm-bindgen-cli --version <the wasm-bindgen version in Cargo.lock>
# optional, a third smaller: binaryen (wasm-opt)
```

## Build
`node server/agent-worker/bevy-build.mjs --dir <project> [--debug] [--no-opt]`:
1. `cargo build --release --target wasm32-unknown-unknown`
2. `wasm-bindgen --target web --no-typescript --out-dir game --out-name game target/wasm32-unknown-unknown/release/<crate>.wasm`
3. `wasm-opt -Oz` when installed.
First build: several minutes (Bevy is big); later ones are quick.

## Cargo features (0.20: collections)
Bevy 0.20 groups features into COLLECTIONS. The template turns the defaults off and lists:
`std, default_app, 3d_bevy_render, ui_bevy_render, bevy_winit, default_font, webgl2, web, png, picking, bevy_ui_widgets`.
Add only what you use:
| Need | Add |
|---|---|
| sprites, 2D | `2d_bevy_render` |
| sound (OGG) | `audio` |
| glTF models | `scene` |
| tap on 3D meshes | `mesh_picking` |
| debug lines | `bevy_gizmos` |
| jpeg images | `jpeg` |
Never: `multi_threaded`, `x11`, `wayland`, `bevy_gilrs`, `dynamic_linking`, the big profiles (`default`, `2d`, `3d`, `ui` pull in desktop backends). The full list: read `https://docs.rs/crate/bevy/0.20.0/features`.

## Errors and fixes
| Error | Fix |
|---|---|
| "requires rustc 1.97" / edition 2024 | `rustup update` |
| wasm-bindgen "schema version" / version mismatch | install wasm-bindgen-cli at the EXACT version in Cargo.lock |
| `getrandom` … "wasm32-unknown-unknown target is not supported" | getrandom 0.3: `getrandom = { version = "0.3", features = ["wasm_js"] }` and `RUSTFLAGS='--cfg getrandom_backend="wasm_js"'`; 0.2: `features = ["js"]` |
| cannot find `EventWriter`, `SceneRoot`, `StateScoped`, `Button` deprecated… | an older Bevy name: the 0.20 name is in "Bevy games" rule 1 and in each part; or read docs.rs/bevy/0.20.0 |
| pink / magenta 3D screen | tonemapping LUTs missing: set `Tonemapping::None` on the camera, or add `tonemapping_luts` |
| blank page, "WebGL2" message | the device's web view lacks WebGL2: nothing to do in code |
| "unreachable" / panic in the console | open the app's Console (Settings → Developer); add `console_error_panic_hook` for readable panics |

## Checking without a build
`check_app` reads Cargo.toml and src/main.rs: one pinned version, the same in app.json, webgl2, the "#bevy" canvas, no std::fs / threads / net, and old (pre-0.20) names.
