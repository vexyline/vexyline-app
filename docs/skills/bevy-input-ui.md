# Bevy: input and UI
When: bevy input, touch, tap, swipe, joystick, bevy button, bevy ui, hud, score text, menu, game states, pause, bevy text, ui widgets
Summary: Touch, mouse and keys in Bevy 0.20; buttons (ui_widgets + observers) and a HUD with bevy_ui; menus and game phases with States.
Parent: Bevy games

## Input (touch first)
```rust
fn controls(touches: Res<Touches>, mouse: Res<ButtonInput<MouseButton>>, keys: Res<ButtonInput<KeyCode>>,
            windows: Query<&Window>, mut player: Query<&mut Transform, With<Player>>) {
    let Ok(w) = windows.single() else { return };
    let x = touches.first_pressed_position().or_else(|| mouse.pressed(MouseButton::Left).then(|| w.cursor_position()).flatten()).map(|p| p.x);
    let dir = match x { Some(x) if x < w.width() / 2.0 => -1.0, Some(_) => 1.0, None => 0.0 }
        + if keys.pressed(KeyCode::ArrowRight) { 1.0 } else { 0.0 } - if keys.pressed(KeyCode::ArrowLeft) { 1.0 } else { 0.0 };
    for mut t in &mut player { t.translation.x += dir * 6.0; }
}
```
- Taps: `touches.any_just_pressed()`, `touches.iter_just_pressed()` (`.position()`, `.id()`); swipes: `touch.start_position()` vs `touch.position()` in `iter_just_released()`.
- Screen → world (2D): `camera.viewport_to_world_2d(cam_transform, pos)` (a Result).
- Keys are for computers only — never the only way to play.

## UI (0.20)
Buttons are `bevy::ui_widgets::Button` with an OBSERVER for `Activate` (the old `Button` + `Interaction` query is deprecated). Features `picking`, `bevy_ui_widgets` (in the template).
```rust
use bevy::ui_widgets::{Activate, Button};

#[derive(Component)] struct ScoreText;
fn hud(mut commands: Commands) {
    commands.spawn(Node { width: Val::Percent(100.0), padding: UiRect::all(Val::Px(16.0)), justify_content: JustifyContent::SpaceBetween, ..default() })
        .with_children(|p| {
            p.spawn((Text::new("Score 0"), TextFont::from_font_size(24.0), TextColor(Color::WHITE), ScoreText));
            p.spawn((Button, Node { padding: UiRect::axes(Val::Px(14.0), Val::Px(8.0)), ..default() }, BackgroundColor(Color::srgb(0.1, 0.5, 1.0))))
                .with_child(Text::new("Pause"))
                .observe(|_: On<Activate>, mut next: ResMut<NextState<GameState>>| next.set(GameState::Paused));
        });
}
fn update_score(score: Res<Score>, mut q: Query<&mut Text, With<ScoreText>>) {
    if score.is_changed() { for mut t in &mut q { t.0 = format!("Score {}", score.0); } }
}
```
- Font sizes: `TextFont::from_font_size(24.0)` (or `font_size: FontSize::Px(24.0)`).
- Pressed / hovered looks: the `Pressed` and `Hovered` components on the button.
- Buttons ≥ 44 px tall; keep HUD out of the status bar (`vexy.screen.insets` — "Bevy: Vexyline bridge").

## Game phases (States)
```rust
#[derive(States, Default, Debug, Clone, PartialEq, Eq, Hash)]
enum GameState { #[default] Menu, Playing, Paused, Over }
app.init_state::<GameState>()
   .add_systems(OnEnter(GameState::Playing), spawn_level)
   .add_systems(Update, (controls, move_enemies).run_if(in_state(GameState::Playing)));
// Entities that belong to a phase go when it ends (0.20: DespawnOnExit, was StateScoped):
commands.spawn((Node::default(), DespawnOnExit(GameState::Playing)));
```

## Messages
`#[derive(Message)] struct Scored(u32);` → `app.add_message::<Scored>()`; `MessageWriter<Scored>` (`.write(..)`), `MessageReader<Scored>` (`for m in r.read()`).

Reference: `https://docs.rs/bevy/0.20.0/bevy/ui/index.html`, `…/bevy/ui_widgets/index.html`, `…/bevy/state/index.html`, examples `https://github.com/bevyengine/bevy/tree/v0.20.0/examples/ui`.
