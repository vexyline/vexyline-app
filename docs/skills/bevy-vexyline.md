# Bevy: Vexyline bridge
When: bevy vexy, bevy save, high score bevy, bevy storage, bevy notify, window.vexy rust, wasm_bindgen js, bevy player name, bevy user account
Summary: How a Bevy game lives inside Vexyline — src/vexy.rs (storage, notices, the player's account, playing together), saving scores, the screen insets.
Parent: Bevy games

## How it fits
The game runs in Vexyline's web view; `window.vexy` is Vexyline's app interface. `src/vexy.rs` (in the template) reaches it with `js_sys::Reflect`, awaits its Promises with `wasm_bindgen_futures`, and hands answers to Bevy as resources and messages. Outside Vexyline every call does nothing — the game still runs.

## What it gives (add `vexy::VexyPlugin`)
| Rust | What |
|---|---|
| `vexy::notify("New best!")` | a notice pill in Vexyline |
| `vexy::save_number("best", 42.0)`, `Res<vexy::Best>` | the app's own store; "best" is read at start |
| `vexy::ask_me(&slots)` → `Res<vexy::Me>` | the PLAYER: `Person { id, device, name, handle }` — their account on their host (Vexyline asks them once) |
| `vexy::net_join / net_send / net_leave`, `MessageReader<vexy::NetIn>` | playing together — "Bevy: networking" |
`slots` is `Res<vexy::NetSlots>`. Never make your own sign-up or login: the player IS the Vexyline person; show `me.name` / `@handle`.

## Other bridge calls (same pattern: Reflect + Promise)
| JS | What |
|---|---|
| `vexy.storage.get/set/remove/keys` | JSON values, ≤ 1 MB in all |
| `vexy.storage.share(key)` | lets assistants read that key (scores, progress) |
| `vexy.storage.accept(key)` | lets assistants write requests into that key (send_to_app); poll it (`storage.get`) and apply — see examples/interior-studio |
| `vexy.screen.insets` | `{ top, bottom, left, right }` — keep the HUD out of the status bar |
| `vexy.app.info()` | `{ id, title, engine: "bevy" }` |
Add web-sys features only for what you call (the template has "Window").

## Rules
- Save on events (a level done, a new best), never every frame. Small values only.
- Share with assistants only what they should see (`vexy.storage.share`).
