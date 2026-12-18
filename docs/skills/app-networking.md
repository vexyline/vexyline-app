# App networking
When: online, multiplayer, network, networking, play together, play with friends, sync between players, lobby, turn based online, realtime
Summary: How to build an app so it can be played or shared ONLINE with other people later — state as actions, turns, what works today.
Parent: Building apps

## What works today: vexy.net
Vexyline connects people already — through a HOST and its conversations — so an
app plays together with `vexy.net` (no server of your own, no accounts):
```js
const me = await vexy.user.me();                  // { id, handle, name, host } — asks once
const { peers } = await vexy.net.join('');        // a host conversation (asked once which)
vexy.net.on('message', ({ from, data }) => apply(data));
vexy.net.on('peer', ({ peer, joined }) => showLobby());
vexy.net.send({ type: 'move', from: 'e2', to: 'e4' });      // everyone (or a 2nd arg: a person's id)
// game loops: for (const ev of vexy.net.drain()) …   // { type: 'message'|'peer', … }
```
Same game on each phone (same title, or `join('', { app: 'chess-v1' })`); messages ≤ 16 KB, relayed by the host, never stored. Outside Vexyline (`!window.vexy`) fall back to one phone.

## Build it network-ready
1. **State as actions.** Every change is a plain action `{ type: 'move', from: 'e2', to: 'e4', by: 'p1' }` applied by ONE pure function `apply(state, action) → state` in `src/lib/game.js`. The UI never edits state directly.
2. **Deterministic.** `apply` uses no `Math.random()` and no clock: pass a seed in the action (`{ type: 'deal', seed: 1234 }`) and use a seeded generator from `src/lib/rand.js`. The same actions in the same order give the same game on every phone.
3. **Players by id.** `state.players = [{ id: 'p1', name }]`, `state.turn = 'p1'`; `validate(state, action)` in the same module refuses moves out of turn — the other side runs it too.
4. **Small messages.** An action is a few hundred bytes of JSON; never send the whole state, except a snapshot (`{ type: 'sync', state }`) to someone joining.
5. **The log is the save.** Keep `actions[]` in `vexy.storage` (`'game'`): replaying it restores the game; it is also what an online match will exchange.
6. **One transport module.** `src/lib/net.js` exports `send(action)` and `onAction(fn)`: vexy.net inside Vexyline, a local loop (pass-and-play) outside it.

```js
// src/lib/net.js
const fns = [];
const online = () => window.vexy && window.vexy.net;
export async function join(channel = '') { return online() ? window.vexy.net.join(channel) : { peers: [] }; }
export function send(action) {
  if (online()) { window.vexy.net.send(action); fns.forEach(f => f(action, null)); }   // apply our own too
  else setTimeout(() => fns.forEach(f => f(action, null)), 0);
}
export function onAction(fn) { fns.push(fn); }
if (window.vexy && window.vexy.net) window.vexy.net.on('message', ({ from, data }) => fns.forEach(f => f(data, from)));
```
7. **Who decides.** Each phone runs `validate`; for shared random events (deals, spawns) the first player in the sorted ids makes them and sends the seed.
8. **Safe turns.** Check every received action against the SENDER the host gives (`from`), never an id inside the message; number actions (`ply` = how many came before) and carry a hash of the state they were made from; refuse anything out of order and ask for a sync (`{ type: 'sync?' }`), accepting only a log that extends yours, replayed through `validate`. Part **Board games** shows it step by step.

## Limits
Players need a host (their own or a community server) and the same app; messages are relayed (≤ 16 KB, ~10/s is fine), never stored — a late joiner asks for a snapshot. Say so plainly.
