# App sound
When: sound, sounds, music, audio, sfx, beep, melody, soundtrack, chiptune, jingle, game sound
Summary: Sound effects and looping music in apps — canvas (ui.sound / ui.music, synthesised, no files) and web (Web Audio).
Parent: Building apps

## Canvas apps (engine: "canvas")
No files needed — the engine synthesises sounds on the device.
| Call | What it does |
|---|---|
| `ui.sound('coin')` | a preset: `tap` `click` `pop` `coin` `jump` `hit` `laser` `win` `lose` |
| `ui.sound({ freq: 440, to: 880, ms: 150, wave: 'square', vol: 0.3 })` | your own: a tone that slides from `freq` to `to`; `wave` sine · square · triangle · sawtooth; `noise: true` for a hit / explosion |
| `ui.sound('sfx/boom.mp3')` | a file in the app's project |
| `ui.music('C4 E4 G4 E4 F4:2 - D4', { bpm: 140 })` | a looping tune: notes (`C4`, `F#3`, `Bb4`), `-` a rest, `:n` = n beats |
| `ui.music({ tracks: [melody, bass] }, { bpm: 120, waves: ['square', 'triangle'], vol: 0.12 })` | several voices together (each a string like above) |
| `ui.music(false)` | stop the music |
| `ui.volume(0.6)` · `ui.mute(true)` | master volume / mute (keep a mute toggle in settings) |

```js
// A game with sound: music while playing, effects on events.
const THEME = 'E4 G4 A4 - A4 B4 C5 - C5 D5 B4 - A4 G4 A4:2 -';
const BASS  = 'A2:2 - E2:2 - F2:2 - E2:2 -';
function start() { ui.music({ tracks: [THEME, BASS] }, { bpm: 150, waves: ['square', 'triangle'], vol: 0.1 }); }
function onCatch() { score += 1; ui.sound('coin'); }
function onMiss() { ui.sound('hit'); }
function gameOver() { ui.music(false); ui.sound('lose'); }
```
Rules:
- Start music from a tap (a Start button) — never at load.
- Effects short (≤ 300 ms) and quieter than you think (vol 0.2–0.4); music under effects (0.08–0.15).
- One effect per event; don't fire one every frame inside `ui.loop`.
- Keep the person's choice: save `muted` in `vexy.storage` and call `ui.mute(muted)` at start.
- Tunes go in `src/data/music.js` (`export const THEME = '…'`), effects stay presets or small specs in `src/lib/sfx.js`.

## Web apps
Use the Web Audio API (`new AudioContext()`; resume it in the first tap handler) — an `OscillatorNode` + `GainNode` envelope per effect, the same shapes as above. `<audio>` / `new Audio('file.mp3')` for recorded files in the project. The `synth` template (create_app_project template: "synth") is a working keyboard to start from.
