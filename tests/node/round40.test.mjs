/**
 * Round 40: a server secret travels with the addresses it may be sent to,
 * sealed in (X1) — the same origins and context the host computes
 * (secrets::origins / seal_ctx); who sees the add circle in a server (N1);
 * the solid storage pie's segments (A7).
 */
import assert from 'node:assert/strict';

const ok = (m) => console.log('  ✓', m);
const { originOf, originsOf, defaultBase, secretPayload, setHostSealing } = await import('../../src/services/server/hostRuns.js');
const { openSealed, toB64 } = await import('../../src/services/server/sealTo.js');
const { canAddInServer } = await import('../../src/features/rooms/useRoomsMenu.js');

{
  assert.equal(originOf('https://API.openai.com/v1/'), 'https://api.openai.com');
  assert.equal(originOf('http://127.0.0.1:8080/mcp?x=1'), 'http://127.0.0.1:8080');
  assert.equal(originOf('api.example.com/v1'), 'https://api.example.com');
  assert.deepEqual(originsOf(['https://b.io/x', ' https://a.io ', 'https://b.io/y', '']), ['https://a.io', 'https://b.io']);
  assert.equal(originsOf(Array.from({ length: 12 }, (_, i) => `https://h${String(i).padStart(2, '0')}.io`)).length, 8);
  assert.equal(originOf(defaultBase('anthropic')), 'https://api.anthropic.com');
  assert.equal(originOf(defaultBase('openai')), 'https://api.openai.com');
  ok('origins match the host (lowercase, no path, sorted, unique, at most 8)');
}

{
  const sk = new Uint8Array(32).fill(9);
  const { x25519 } = await import('@noble/curves/ed25519');
  setHostSealing('h40', { x25519: toB64(x25519.getPublicKey(sk)), fingerprint: 'x' }, 'acc1');
  const p = secretPayload('h40', 'openai key', 'sk-live-1', 's1', ['https://api.openai.com/v1', 'https://api.openai.com/v2']);
  assert.equal(p.value, undefined, 'never plain when the host can seal');
  assert.deepEqual(p.for, ['https://api.openai.com']);
  assert.equal(openSealed(sk, p.sealed, `secret:srv:s1:${p.name}|for=https://api.openai.com`), 'sk-live-1');
  assert.throws(() => openSealed(sk, p.sealed, `secret:srv:s1:${p.name}|for=https://evil.example`), 'the addresses cannot be swapped');
  assert.throws(() => openSealed(sk, p.sealed, `secret:srv:s1:${p.name}`), 'nor dropped');
  const a = secretPayload('h40', 'MINE', 'v', null, []);
  assert.equal(a.for, undefined);
  assert.equal(openSealed(sk, a.sealed, 'secret:acct:acc1:MINE'), 'v');
  ok('a server secret is sealed with its addresses; an account secret without');
}

{
  assert.equal(canAddInServer(null), true);
  assert.equal(canAddInServer({ perms: [] }), false);
  assert.equal(canAddInServer({ perms: ['SEND_MESSAGES', 'EDIT_NOTEBOOK'] }), false);
  assert.equal(canAddInServer({ perms: ['MANAGE_INVITES'] }), true);
  assert.equal(canAddInServer({ perms: ['ADMINISTRATOR'] }), true);
  assert.equal(canAddInServer({ isOwner: true, perms: [] }), true);
  ok('the add circle shows only with something to add');
}

console.log('round40 ok');
