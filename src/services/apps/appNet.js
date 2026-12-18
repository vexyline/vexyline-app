/**
 * PLAYING TOGETHER (round 36 G3) — vexy.net and vexy.user for apps and games.
 *
 * Vexyline gives every app the people around it: a game joins a CHANNEL tied
 * to a conversation that lives on a host (a server room, or a room synced to
 * your host). Everyone in that room who opens the same game and joins the same
 * channel is a peer; messages go through the host (WebSocket, never stored,
 * ≤ 16 KB each — host: app.join / app.send / app.leave, events app.msg and
 * app.presence). No game server to run, no accounts to make: a player IS the
 * person's account on that host (name, @handle).
 *
 *   vexy.user.me()                    → { id, handle, name, host } | null   (asks once)
 *   vexy.net.join(channel?, { app? }) → { me, peers, room: { title } }      (asks once)
 *   vexy.board.result({ game, opponent, outcome }) / vexy.board.top({ limit })  (round 123: leaderboards)
 *   vexy.net.send(data, to?)          JSON data to everyone, or to one peer's id
 *   vexy.net.on('message', fn)        fn({ from: { id, device, handle, name }, data })
 *   vexy.net.on('peer', fn)           fn({ peer, joined })
 *   vexy.net.peers()                  → [peer]   (the others, now)
 *   vexy.net.drain()                  → [event]  synchronous: everything since the last
 *                                     drain — for game loops (Bevy reads it each frame)
 *   vexy.net.leave()
 *
 * Which room: the app's own conversation when it is on a host; otherwise the
 * person picks one of their host rooms once (kept in the app's settings).
 * Which game: the same `app` name on both phones (default: the app's title as
 * a slug — or app.json "id", passed by the page as { app }).
 *
 * Pure (no React Native): the screen injects the connection, the events, the
 * picker and how to push an event into the page. Tested in tests/node.
 */

export const NET_MAX = 16 * 1024;

/** A stable name for a game, the same on every phone. */
export function appSlug(s) {
  return String(s || 'app').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'app';
}

/** The script that hands an event to the page (values JSON-encoded, never spliced as code). */
export const eventScript = (type, detail) => `window.__vexyEvent && window.__vexyEvent(${JSON.stringify(String(type))}, ${JSON.stringify(detail === undefined ? null : detail).replace(/</g, '\\u003c')});true;`;

/** The person's rooms that live on a host (the only ones others can join). */
export function hostRooms(rooms = []) {
  return rooms.filter(r => r?.sync?.instanceId && r.sync.roomId)
    .map(r => ({ id: r.id, title: r.title || 'Room', instanceId: r.sync.instanceId, roomId: r.sync.roomId, serverId: r.serverId || null }));
}

/**
 * deps = {
 *   app() → the artifact,  rooms() → local rooms,  connection(instanceId) → { request },
 *   account(instanceId) → { accountId, handle, displayName, url } | null,
 *   onEvent(listener(instanceId, envelope)) → off,
 *   emit(script)            push into the page,
 *   pickRoom(choices) → Promise<localRoomId | null>,
 *   remember(localRoomId)   keep the choice (the app's settings),
 * }
 */
export function createAppNet(deps) {
  let session = null;   // { instanceId, key, me, peers: Map(device → peer), room, off }

  const roomFor = async () => {
    const app = deps.app() || {};
    const choices = hostRooms(deps.rooms());
    const own = choices.find(r => r.id === app.roomId) || choices.find(r => r.id === app.appSettings?.netRoom);
    if (own) return own;
    if (!choices.length) throw new Error('Playing together needs a conversation on a host: link a host or join a server first.');
    const id = await deps.pickRoom(choices);
    const r = choices.find(x => x.id === id);
    if (!r) throw new Error('No room was picked.');
    deps.remember?.(r.id);
    return r;
  };

  const push = (type, detail) => { try { deps.emit(eventScript(type, detail)); } catch { /* page gone */ } };

  const listen = (s) => deps.onEvent((instanceId, e) => {
    if (instanceId !== s.instanceId || e?.op !== 'event' || e.d?.key !== s.key) return;
    if (e.t === 'app.msg') {
      push('net.message', { from: e.d.from || null, data: e.d.data ?? null, to: e.d.to || null });
    } else if (e.t === 'app.presence') {
      const p = e.d.peer || {};
      if (!p.device || p.device === s.me?.device) return;
      if (e.d.joined) s.peers.set(p.device, p); else s.peers.delete(p.device);
      push('net.peer', { peer: p, joined: !!e.d.joined });
    }
  });

  const api = {
    get session() { return session; },

    async user() {
      const app = deps.app() || {};
      const r = hostRooms(deps.rooms()).find(x => x.id === app.roomId || x.id === app.appSettings?.netRoom);
      const instanceId = session?.instanceId || r?.instanceId || deps.firstInstance?.() || null;
      const a = instanceId ? deps.account(instanceId) : null;
      if (!a) return null;
      let host = null;
      try { host = a.url ? new URL(a.url).host : null; } catch { host = null; }
      return { id: a.accountId, handle: a.handle || null, name: a.displayName || a.handle || null, host };
    },

    async join(channel = '', opts = {}) {
      const ch = String(channel || '').slice(0, 64);
      const appName = appSlug(opts.app || deps.app()?.title);
      if (session && session.channel === ch && session.appName === appName) return api.state();
      if (session) await api.leave();
      const room = await roomFor();
      const c = deps.connection(room.instanceId);
      if (!c) throw new Error('The host of that room is not connected right now.');
      const r = await c.request('app.join', { room: room.roomId, app: appName, channel: ch });
      session = { instanceId: room.instanceId, key: r.key, me: r.me, channel: ch, appName, room, peers: new Map(), off: null };
      for (const p of r.peers || []) if (p.device !== r.me?.device) session.peers.set(p.device, p);
      session.off = listen(session);
      return api.state();
    },

    state() {
      if (!session) return null;
      return { me: session.me, peers: [...session.peers.values()], room: { title: session.room.title }, channel: session.channel };
    },

    peers() { return session ? [...session.peers.values()] : []; },

    async send(data, to = null) {
      if (!session) throw new Error('Join first: vexy.net.join().');
      const size = JSON.stringify(data ?? null).length;
      if (size > NET_MAX) throw new Error(`That message is ${Math.round(size / 1024)} KB; up to ${NET_MAX / 1024} KB.`);
      await deps.connection(session.instanceId)?.request('app.send', { key: session.key, data: data ?? null, ...(to ? { to: String(to) } : {}) });
      return true;
    },

    async leave() {
      const s = session; session = null;
      if (!s) return true;
      try { s.off?.(); } catch { /* */ }
      try { await deps.connection(s.instanceId)?.request('app.leave', { key: s.key }); } catch { /* the socket went */ }
      return true;
    },

    // Round 123: the app's LEADERBOARD on the host — the server's (or the room's) table. A game counts
    // when both players report it and agree (boards.rs).
    async boardResult({ game, opponent, outcome } = {}) {
      const room = session?.room || await roomFor();
      const c = deps.connection(room.instanceId);
      if (!c) throw new Error('The host of that room is not connected right now.');
      return c.request('app.board.result', { room: room.roomId, app: session?.appName || appSlug(deps.app()?.title), game: String(game || ''), opponent: String(opponent || ''), outcome: String(outcome || '') });
    },
    async boardTop({ limit = 20 } = {}) {
      const room = session?.room || await roomFor();
      const c = deps.connection(room.instanceId);
      if (!c) throw new Error('The host of that room is not connected right now.');
      const r = await c.request('app.board.top', { room: room.roomId, app: session?.appName || appSlug(deps.app()?.title), limit: Math.max(1, Math.min(100, Number(limit) || 20)) });
      return { ...r, place: room.title };
    },

    /** The page is gone: leave without waiting. */
    close() { api.leave().catch(() => {}); },
  };
  return api;
}
