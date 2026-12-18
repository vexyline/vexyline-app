/**
 * One live connection to a Vexyline server (protocol v1, server/…/ws.rs).
 *
 *   const c = new ServerConnection({ url, getToken, onEvent, onStatus, store });
 *   c.start();  await c.request('room.list');  c.send(room, clientMessageId, body);
 *
 * - CONNECTS with the access token (getToken() refreshes it when needed),
 *   waits for `hello`, then RESUBSCRIBES every room it follows from the last
 *   seq it saw — the gaps arrive as events, so nothing is missed offline.
 * - RECONNECTS with backoff (1 s … 30 s, jittered); a revoked session stops it.
 * - OUTBOX: send() queues a message (client id = idempotency key) and drains
 *   when connected; a retry after a lost response is harmless (the server
 *   replays the stored message). The queue survives restarts through `store`.
 * - EVENTS are de-duplicated by seq per room (seq ≤ last seen → dropped).
 *
 * `WebSocketImpl`, timers and `store` are injectable (tests run it in Node).
 */
import { PROTOCOL_VERSION, ServerError, parseFrame, req } from './protocol';
import { t as tx } from '../../i18n';

const BACKOFF = [1000, 2000, 5000, 10000, 20000, 30000];
const REQUEST_TIMEOUT = 15000;
const HEARTBEAT_MS = 20000;
const PING_TIMEOUT = 8000;

export const STATUS = { idle: 'idle', connecting: 'connecting', online: 'online', offline: 'offline', stopped: 'stopped', signedOut: 'signedOut' };

/** In-memory store (the app passes one backed by its database). */
export function memoryStore() {
  let state = { seqs: {}, outbox: [], entries: null };
  return { load: async () => state, save: async (s) => { state = JSON.parse(JSON.stringify(s)); } };
}

export class ServerConnection {
  constructor({ url, getToken, onEvent = () => {}, onStatus = () => {}, store = memoryStore(), WebSocketImpl = globalThis.WebSocket, setTimeoutImpl = setTimeout, clearTimeoutImpl = clearTimeout }) {
    this.url = String(url).replace(/\/+$/, '');
    this.getToken = getToken;
    this.onEvent = onEvent;
    this.onStatus = onStatus;
    this.store = store;
    this.WS = WebSocketImpl;
    // Called as plain functions: a browser's setTimeout called as this object's method throws
    // "Illegal invocation" (round 64, the web build — the heartbeat never started).
    this.setT = (fn, ms) => setTimeoutImpl(fn, ms);
    this.clearT = (t) => clearTimeoutImpl(t);
    this.status = STATUS.idle;
    this.ws = null;
    this.seq = 0;
    this.pending = new Map();      // id → { resolve, reject, timer }
    this.state = { seqs: {}, outbox: [], entries: null };   // entries: the Notebook's last seq when followed
    this.attempt = 0;
    this.retryTimer = null;
    this.beatTimer = null;
    this.stopped = false;
    this.hello = null;
    this.loaded = null;
  }

  setStatus(s, detail = null, reason = null) {
    if (this.status === s) return;
    this.status = s;
    try { this.onStatus(s, detail, reason); } catch { /* a listener's problem */ }
  }

  async start() {
    this.stopped = false;
    if (!this.loaded) this.loaded = this.store.load().then((s) => { this.state = { seqs: { ...(s?.seqs || {}) }, outbox: [...(s?.outbox || [])], entries: s?.entries ?? null }; });
    await this.loaded;
    this.open();
  }

  stop() {
    this.stopped = true;
    this.clearT(this.retryTimer);
    this.clearT(this.beatTimer);
    try { this.ws?.close(); } catch { /* closed */ }
    this.ws = null;
    this.failPending(new ServerError('network', tx('servers.err.disconnected', 'Disconnected.')));
    this.setStatus(STATUS.stopped);
  }

  async open() {
    if (this.stopped) return;
    // Retrying after a drop stays "offline" until it is back (round 46 N1): the
    // red dot does not blink on every attempt.
    if (this.status !== STATUS.offline) this.setStatus(STATUS.connecting);
    let token;
    try { token = await this.getToken(); } catch (e) {
      if (e?.code === 'unauthorized') { this.setStatus(STATUS.signedOut, e.message); return; }
      this.scheduleRetry(); return;
    }
    if (!token) { this.setStatus(STATUS.signedOut); return; }
    const wsUrl = `${this.url.replace(/^http/i, 'ws')}/v1/ws?token=${encodeURIComponent(token)}`;
    let ws;
    try { ws = new this.WS(wsUrl); } catch { this.scheduleRetry(); return; }
    this.ws = ws;
    ws.onmessage = (m) => this.onFrame(typeof m.data === 'string' ? m.data : String(m.data));
    ws.onclose = () => this.lost(ws);
    ws.onerror = () => { /* onclose follows */ };
  }

  /** The connection is gone (closed, or found dead by the heartbeat): offline at once, then retry. */
  lost(ws) {
    if (this.ws !== ws) return;
    this.ws = null;
    this.hello = null;
    this.clearT(this.beatTimer);
    try { ws.onclose = null; ws.close(); } catch { /* closed */ }
    this.failPending(new ServerError('network', tx('servers.err.closed', 'The connection closed.')));
    if (this.status === STATUS.signedOut || this.stopped) return;
    this.setStatus(STATUS.offline);
    this.scheduleRetry();
  }

  /**
   * A heartbeat (round 46 N1): a socket can die without closing (a network
   * switch, a sleeping radio) — a ping every 20 s that gets no answer in 8 s
   * means it is gone, and the status says so.
   */
  beat() {
    this.clearT(this.beatTimer);
    this.beatTimer = this.setT(() => this.checkNow().finally(() => { if (this.hello) this.beat(); }), HEARTBEAT_MS);
  }

  /** Is the connection really alive? (also on coming back to the foreground) */
  async checkNow() {
    const ws = this.ws;
    if (!ws || !this.hello) { this.retryNow(); return false; }
    try { await this.request('ping', {}, { timeoutMs: PING_TIMEOUT }); return true; } catch { this.lost(ws); return false; }
  }

  scheduleRetry() {
    if (this.stopped) return;
    const base = BACKOFF[Math.min(this.attempt, BACKOFF.length - 1)];
    this.attempt += 1;
    const wait = Math.round(base * (0.8 + Math.random() * 0.4));
    this.clearT(this.retryTimer);
    this.retryTimer = this.setT(() => this.open(), wait);
  }

  /** Try now (the app came to the foreground, the network came back). */
  retryNow() {
    if (this.stopped || this.ws) return;
    this.clearT(this.retryTimer);
    this.attempt = 0;
    this.open();
  }

  failPending(err) {
    for (const [, p] of this.pending) { this.clearT(p.timer); p.reject(err); }
    this.pending.clear();
  }

  async onFrame(text) {
    const e = parseFrame(text);
    if (e.error) {
      // Too big to read: the request it answers fails now (it used to wait out its time).
      const p = e.id ? this.pending.get(e.id) : null;
      if (p) { this.pending.delete(e.id); this.clearT(p.timer); p.reject(new ServerError('too_large', e.error)); }
      return;
    }
    if (e.op === 'res') {
      const p = this.pending.get(e.id);
      if (!p) return;
      this.pending.delete(e.id);
      this.clearT(p.timer);
      if (e.ok) p.resolve(e.d); else p.reject(ServerError.from(e.d));
      return;
    }
    if (e.op !== 'event') return;
    if (e.t === 'hello') { this.onHello(e.d); return; }
    if (e.t === 'session.revoked') {
      // Round 115: `revoked` — signed out from another device: what came from this host leaves this one.
      this.setStatus(STATUS.signedOut, tx('servers.err.revoked', 'This device was signed out.'), 'revoked');
      this.stopped = true;
      try { this.ws?.close(); } catch { /* closed */ }
    }
    if (e.t === 'error' && e.d?.code === 'resync') { this.resubscribe().catch(() => {}); return; }
    if (/^message\./.test(e.t) && e.room && e.seq != null) {
      const last = this.state.seqs[e.room] || 0;
      if (e.seq <= last) return;            // seen already (a resubscribe overlap)
      this.state.seqs[e.room] = e.seq;
      this.persist();
    }
    if (e.t === 'entry.changed' && e.seq != null) {
      if (e.seq <= (this.state.entries || 0)) return;
      this.state.entries = e.seq;
      this.persist();
    }
    try { this.onEvent(e); } catch { /* a listener's problem */ }
  }

  async onHello(d) {
    if (d?.protocol !== PROTOCOL_VERSION) {
      this.setStatus(STATUS.offline, tx('servers.err.protocol', 'The server speaks protocol v{{server}}; this app v{{app}}.', { server: d?.protocol, app: PROTOCOL_VERSION }));
      return;
    }
    this.hello = d;
    this.attempt = 0;
    this.setStatus(STATUS.online);
    this.beat();
    try { this.onEvent({ v: 1, op: 'event', t: 'hello', d }); } catch { /* */ }
    await this.resubscribe().catch(() => {});
    await this.drain();
  }

  request(t, d = {}, { timeoutMs = REQUEST_TIMEOUT } = {}) {
    if (!this.ws || !this.hello) return Promise.reject(new ServerError('network', tx('servers.err.notConnected', 'Not connected.')));
    this.seq += 1;
    const id = `c${this.seq}`;
    return new Promise((resolve, reject) => {
      const timer = this.setT(() => { this.pending.delete(id); reject(new ServerError('network', tx('servers.err.noAnswer', 'No answer from the server.'))); }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      try { this.ws.send(JSON.stringify(req(id, t, d))); } catch (e) { this.clearT(timer); this.pending.delete(id); reject(new ServerError('network', e?.message)); }
    });
  }

  /** Follow a room: its events from now on, and everything after `fromSeq` (default: what was seen). */
  async follow(roomId, fromSeq = null) {
    if (this.state.seqs[roomId] == null) this.state.seqs[roomId] = fromSeq ?? 0;
    this.persist();
    if (this.hello) this.forgetGone(await this.request('subscribe', { rooms: { [roomId]: this.state.seqs[roomId] } }));
  }

  /**
   * Round 115: many rooms from their start in ONE subscribe (a sign-in brought every room of the
   * account, each with its own request and its own save of this connection's state).
   */
  async followMany(roomIds) {
    const rooms = {};
    for (const id of roomIds) { if (this.state.seqs[id] == null) this.state.seqs[id] = 0; rooms[id] = this.state.seqs[id]; }
    if (!Object.keys(rooms).length) return;
    this.persist();
    if (this.hello) this.forgetGone(await this.request('subscribe', { rooms }));
  }

  /** Rooms the host says this account cannot see any more: not followed again (round 36 B5). */
  forgetGone(r) {
    const gone = Array.isArray(r?.gone) ? r.gone : [];
    if (!gone.length) return;
    for (const id of gone) delete this.state.seqs[id];
    this.persist();
  }

  async resubscribe() {
    const rooms = { ...this.state.seqs };
    const withEntries = this.state.entries != null;
    if (!Object.keys(rooms).length && !withEntries) return;
    this.forgetGone(await this.request('subscribe', withEntries ? { rooms, entries: this.state.entries } : { rooms }));
  }

  /** Follow the account's Notebook from `fromSeq` (default: what was seen; 0 the first time). */
  async followEntries(fromSeq = null) {
    if (this.state.entries == null || fromSeq != null) this.state.entries = fromSeq ?? 0;
    this.persist();
    if (this.hello) await this.request('subscribe', { rooms: {}, entries: this.state.entries });
  }

  /**
   * Read rooms again from their start (round 77): this device lost their messages (the browser's
   * storage was cleared or full) while it still remembered how far it had read.
   */
  async rewind(roomIds) {
    const rooms = {};
    for (const id of roomIds) if (this.state.seqs[id] != null) { this.state.seqs[id] = 0; rooms[id] = 0; }
    if (!Object.keys(rooms).length) return;
    this.persist();
    if (this.hello) this.forgetGone(await this.request('subscribe', { rooms }));
  }

  /** Stop following a room (gone, or no longer visible). */
  unfollow(roomId) { delete this.state.seqs[roomId]; this.persist(); }

  unfollowEntries() { this.state.entries = null; this.persist(); }

  /** The Notebook seq a write of ours took: the next event from it is not news. */
  sawEntrySeq(seq) {
    if (seq && seq === (this.state.entries || 0) + 1) { this.state.entries = seq; this.persist(); }
  }

  /** Queue a message; resolves with the stored message once the server has it. */
  send(room, clientMessageId, body) {
    const item = { room, clientMessageId, body, at: Date.now() };
    if (!this.state.outbox.some(x => x.room === room && x.clientMessageId === clientMessageId)) {
      this.state.outbox.push(item);
      this.persist();
    }
    return new Promise((resolve, reject) => {
      item.resolve = resolve; item.reject = reject;
      this.waiting = this.waiting || new Map();
      this.waiting.set(`${room}|${clientMessageId}`, { resolve, reject });
      if (this.hello) this.drain();
    });
  }

  async drain() {
    if (this.draining) return;
    this.draining = true;
    try {
      while (this.hello && this.state.outbox.length) {
        const m = this.state.outbox[0];
        let r;
        // Round 125: the sender's UTC offset — the host's assistants know the person's local time. Not
        // part of the message (others in the room never see it); none for an encrypted room.
        const tz = m.body?.e2e ? undefined : -new Date().getTimezoneOffset();
        try { r = await this.request('message.send', { room: m.room, clientMessageId: m.clientMessageId, body: m.body, ...(tz === undefined ? {} : { tz }) }); }
        catch (e) {
          if (e.code === 'network') return;   // stays queued; sent after reconnecting
          // Refused for good (too large, room gone): out of the queue, the caller hears why.
          this.state.outbox.shift(); this.persist();
          this.settle(m, null, e);
          continue;
        }
        this.state.outbox.shift();
        // Our own change takes the room's next seq; when nothing else came between, we have seen up to it.
        const seq = r?.message?.changeSeq ?? r?.message?.seq;
        if (seq && seq === (this.state.seqs[m.room] || 0) + 1) this.state.seqs[m.room] = seq;
        this.persist();
        this.settle(m, r?.message || null, null);
      }
    } finally { this.draining = false; }
  }

  settle(m, message, err) {
    const w = this.waiting?.get(`${m.room}|${m.clientMessageId}`);
    if (!w) return;
    this.waiting.delete(`${m.room}|${m.clientMessageId}`);
    if (err) w.reject(err); else w.resolve(message);
  }

  persist() {
    const outbox = this.state.outbox.map(({ room, clientMessageId, body, at }) => ({ room, clientMessageId, body, at }));
    this.store.save({ seqs: this.state.seqs, outbox, entries: this.state.entries }).catch?.(() => {});
  }
}
