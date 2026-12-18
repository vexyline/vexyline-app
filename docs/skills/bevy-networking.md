# Bevy: networking
When: bevy multiplayer, bevy networking, online bevy, two players, play together, play with friends, netcode, lobby, matchmaking, vexy.net rust, rollback
Summary: How two (or more) people play the same Bevy game together INSIDE Vexyline — vexy.net through a host conversation, who the players are, sending state, and building the game for it.
Parent: Bevy games

## How Vexyline connects players
No game server, no accounts, no IP addresses. Vexyline already connects people: a HOST (the person's own backend, or a community server on it) and its CONVERSATIONS. A game plays together through one of them:
1. Each player opens the SAME game (same title — or pass `{ app: "<id>" }` to `vexy.net.join` in JS) on their phone.
2. The game calls `vexy::net_join("", &slots)`. Vexyline uses the game's own conversation if it is on a host; otherwise the person picks one of their host conversations once (a server room with friends, say). Vexyline asks once: "play with people in one of your host conversations (they see your name)".
3. Everyone in that conversation who joined the same game + channel is a PEER. Messages go through the host's WebSocket — relayed, never stored, ≤ 16 KB each.
Who may join: whoever can see the conversation (in a server: the "use apps" permission). A player is their host account: `Person { id, device, name, handle }`.

## The code (src/vexy.rs in the template)
```rust
use crate::vexy::{self, NetIn, NetSlots, Me};
#[derive(Component)] struct Remote(String);          // a peer's piece, by their device

fn net_setup(slots: Res<NetSlots>) { vexy::ask_me(&slots); vexy::net_join("", &slots); }

// Send our state ~10× a second (not every frame).
fn send_pos(time: Res<Time>, mut acc: Local<f32>, q: Query<&Transform, With<Player>>) {
    *acc += time.delta_secs(); if *acc < 0.1 { return; } *acc = 0.0;
    let Ok(t) = q.single() else { return };
    vexy::net_send(&format!(r#"{{"x":{},"y":{}}}"#, t.translation.x, t.translation.y), None);
}

// What arrived (VexyPlugin drains it each frame into Bevy messages).
fn read_net(mut commands: Commands, mut inbox: MessageReader<NetIn>, mut remotes: Query<(Entity, &Remote, &mut Transform)>) {
    for ev in inbox.read() {
        match ev {
            NetIn::Joined { peers, .. } => for p in peers { commands.spawn((Sprite::from_color(Color::srgb(1.0, 0.4, 0.3), Vec2::splat(48.0)), Transform::default(), Remote(p.device.clone()))); },
            NetIn::Peer { peer, joined: true } => { commands.spawn((Sprite::from_color(Color::srgb(1.0, 0.4, 0.3), Vec2::splat(48.0)), Transform::default(), Remote(peer.device.clone()))); }
            NetIn::Peer { peer, joined: false } => for (e, r, _) in &remotes { if r.0 == peer.device { commands.entity(e).despawn(); } },
            NetIn::Data { from, json } => { /* parse json (serde_json), update the Remote whose .0 == from.device */ }
            NetIn::Failed(why) => vexy::notify(why),
        }
    }
}
// app.add_systems(Startup, net_setup).add_systems(Update, (send_pos, read_net));
```
- `net_send(json, Some(person_id))` sends to one person only (a private hand, a turn prompt).
- Parse with serde_json (`serde = { version = "1", features = ["derive"] }`, `serde_json = "1"`) — `#[derive(Serialize, Deserialize)] enum Msg { Pos { x: f32, y: f32 }, Fire, … }`.
- Channels separate rooms of play inside one conversation: `net_join("table-2", ..)`.

## Build the game for it
1. **Actions, not frames.** Send what a player DID (`Move`, `Fire`, `PlaceCard`) or a compact state ~10/s; never per frame. Interpolate others between updates.
2. **Fixed steps** in `FixedUpdate` (`Time::<Fixed>::from_hz(30.0)`); deterministic logic (a seeded RNG resource; no wall clock in logic).
3. **Who decides.** Turn games: each phone validates moves the same way (out-of-turn refused everywhere). Real-time: the player who joined first (smallest `id` among peers + me) is the referee for scores and spawns; others follow its word. If it leaves (`NetIn::Peer { joined: false }`), the next one takes over.
4. **Alone works too.** Before anyone joins, play against an AI or wait in a lobby showing `me.name` and who is there.
5. **Small messages** (≤ 16 KB, aim < 1 KB). Nothing is stored by the host: a late joiner asks (`{"hello":1}`) and the referee answers with the state.

## Limits (say them honestly)
- Players need a host link (their own host, or a server they joined) and the same game on each phone.
- Relayed through the host: fine for turns, cards, party games, ~10 Hz action games; not for twitch shooters at 60 Hz.
- WebRTC/lightyear-style netcode would need servers Vexyline does not run — do not add them.
