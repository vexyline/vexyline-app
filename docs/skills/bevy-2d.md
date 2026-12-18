# Bevy: 2D
When: bevy 2d, bevy sprite, sprite sheet, bevy camera2d, 2d bevy game, tilemap bevy, embedded asset, bevy image
Summary: 2D in Bevy 0.20 — camera, sprites (colour and image), embedded images, movement with time, collisions, spawning and despawning, messages between systems.
Parent: Bevy games

Feature: add `2d_bevy_render` to Cargo.toml.

## Basics (0.20)
```rust
use bevy::prelude::*;

#[derive(Component)] struct Player { speed: f32 }
#[derive(Component)] struct Enemy;
#[derive(Message)] struct Scored(u32);       // 0.20: messages, not events, between systems

fn setup(mut commands: Commands, assets: Res<AssetServer>) {
    commands.spawn(Camera2d);
    commands.spawn((Sprite::from_color(Color::srgb(0.2, 0.6, 1.0), Vec2::new(48.0, 48.0)), Transform::from_xyz(0.0, -200.0, 0.0), Player { speed: 320.0 }));
    commands.spawn((Sprite::from_image(assets.load("embedded://my_game/assets/enemy.png")), Transform::from_xyz(0.0, 200.0, 0.0), Enemy));
}

fn move_enemies(time: Res<Time>, mut q: Query<&mut Transform, With<Enemy>>) {
    for mut t in &mut q { t.translation.y -= 120.0 * time.delta_secs(); }
}

fn hits(mut commands: Commands, player: Query<&Transform, With<Player>>,
        enemies: Query<(Entity, &Transform), With<Enemy>>, mut scored: MessageWriter<Scored>) {
    let Ok(p) = player.single() else { return };
    for (e, t) in &enemies {
        if p.translation.truncate().distance(t.translation.truncate()) < 40.0 { commands.entity(e).despawn(); scored.write(Scored(1)); }
    }
}
fn count(mut r: MessageReader<Scored>, mut score: ResMut<Score>) { for s in r.read() { score.0 += s.0; } }
// app.add_message::<Scored>()
```
- (0,0) is the centre, y goes UP; units are logical pixels.
- Move with `time.delta_secs()`; fixed-rate logic in `FixedUpdate` (`Time::<Fixed>::from_hz(30.0)`).
- `query.single()` is a Result: `let Ok(x) = q.single() else { return };`. Despawn removes children too.
- Messages (MessageWriter/Reader) are read next frame by systems; for "something happened TO this entity" use observers (`commands.entity(e).observe(|ev: On<..>| ..)`).

## Images: embed them
```rust
use bevy::asset::embedded_asset;
let mut app = App::new();
app.add_plugins(DefaultPlugins.set(/* window */));
embedded_asset!(app, "assets/enemy.png");          // relative to src/
// load: "embedded://<crate name>/assets/enemy.png"
app.run();
```
Pixel art: `DefaultPlugins.set(ImagePlugin::default_nearest())`.

## Sprite sheets
`TextureAtlasLayout::from_grid(UVec2::splat(32), columns, rows, None, None)` → `Sprite { image, texture_atlas: Some(TextureAtlas { layout, index }), .. }`; animate `index` on a Timer.

## Screen size
`Query<&Window>` → `w.width()/height()`; keep play inside it; react to `MessageReader<WindowResized>`.

Reference: `https://docs.rs/bevy/0.20.0/bevy/sprite/index.html`, examples `https://github.com/bevyengine/bevy/tree/v0.20.0/examples/2d`.
