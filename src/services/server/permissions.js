/**
 * Permissions — the SAME resolution as the server
 * (server/crates/vexyline-protocol/src/permissions.rs); both run
 * server/fixtures/permissions.json. Masks are BigInt (64 bits).
 *
 *   resolve(everyone, { id, isOwner, roles: [[roleId, mask]] }, [categoryOverwrites, roomOverwrites])
 *   forAssistant(assistantMask, invokerMask)    never more than either
 *   can(mask, 'SEND_MESSAGES')                   one permission
 *
 * Today everything in the app is local and allowed; checks still go through
 * can() so servers (phase 2) plug in without hunting for call sites.
 */
import { PERMISSION_BITS, DEFAULT_EVERYONE } from '../../generated/protocol';

export const ALL = (1n << 64n) - 1n;
export const bit = (name) => {
  const b = PERMISSION_BITS[name];
  if (b === undefined) throw new Error(`unknown permission ${name}`);
  return 1n << BigInt(b);
};
export const mask = (names = []) => names.reduce((m, n) => (n === 'ALL' ? ALL : m | bit(n)), 0n);
export const namesOf = (m) => Object.entries(PERMISSION_BITS).filter(([, b]) => (m >> BigInt(b)) & 1n).map(([n]) => n);
export const DEFAULT_EVERYONE_MASK = BigInt(DEFAULT_EVERYONE);
const VIEW = 1n;
const ADMIN = 1n << 63n;
export const EVERYONE = 'everyone';

export function resolve(everyone, member, layers = []) {
  if (member?.isOwner) return ALL;
  let p = BigInt(everyone);
  const roles = member?.roles || [];
  for (const [, m] of roles) p |= BigInt(m);
  if (p & ADMIN) return ALL;
  const has = new Set(roles.map(([id]) => id));
  for (const list of layers) {
    const ev = list.find(o => o.kind === 'role' && o.id === EVERYONE);
    if (ev) p = (p & ~BigInt(ev.deny || 0n)) | BigInt(ev.allow || 0n);
    let deny = 0n; let allow = 0n;
    for (const o of list) if (o.kind === 'role' && has.has(o.id)) { deny |= BigInt(o.deny || 0n); allow |= BigInt(o.allow || 0n); }
    p = (p & ~deny) | allow;
    const me = list.find(o => o.kind === 'member' && o.id === member?.id);
    if (me) p = (p & ~BigInt(me.deny || 0n)) | BigInt(me.allow || 0n);
  }
  if (!(p & VIEW)) return 0n;
  return p & ALL;
}

export const forAssistant = (assistant, invoker) => BigInt(assistant) & BigInt(invoker);
export const can = (m, name) => (BigInt(m) & bit(name)) !== 0n;

/** Local (no server): you may do everything — the single place that says so. */
export const LOCAL_MEMBER_MASK = ALL;
