# Bevy: audio
When: bevy audio, bevy sound, bevy music, ogg, sound effect bevy, playback
Summary: Sound in a Bevy 0.20 web game — the feature, embedded .ogg files, one-shot effects, looping music, volume, and the browser's rule that sound starts after a tap.
Parent: Bevy games

## Setup
Add the feature collection `audio` (OGG included). Embed the files (src/assets/…, `embedded_asset!` — "Bevy: 2D").

## Play
```rust
#[derive(Resource)] struct Sounds { coin: Handle<AudioSource>, music: Handle<AudioSource> }

fn load(mut commands: Commands, assets: Res<AssetServer>) {
    commands.insert_resource(Sounds { coin: assets.load("embedded://my_game/assets/coin.ogg"), music: assets.load("embedded://my_game/assets/theme.ogg") });
}
fn on_coin(mut commands: Commands, sounds: Res<Sounds>) {
    commands.spawn((AudioPlayer::new(sounds.coin.clone()), PlaybackSettings::DESPAWN));   // gone when it ends
}
fn start_music(mut commands: Commands, sounds: Res<Sounds>) {
    commands.spawn((AudioPlayer::new(sounds.music.clone()), PlaybackSettings::LOOP.with_volume(bevy::audio::Volume::Linear(0.3))));
}
```
A playing sound: its `AudioSink` (`sink.pause()`, `sink.set_volume(..)`); master volume: `GlobalVolume`.

## Rules
- The browser blocks sound until a tap: start music from the first tap ("Tap to start"), never at load.
- Effects short and quiet; a mute toggle in the pause menu, saved with vexy storage.
- OGG, mono, 22–44 kHz, short: every byte is in the .wasm download.

Reference: `https://docs.rs/bevy/0.20.0/bevy/audio/index.html`.
