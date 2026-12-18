/**
 * PEOPLE'S CARDS (round 85): a person's picture, a few words about them (bio) and their plan's mark,
 * as their host says — kept for this run and on this device, so a profile shows them AT ONCE (the
 * PRO / PLUS mark appeared late, and another person's profile had none), then asked again quietly.
 *
 *   useAccountCard(instanceId, accountId)   → { avatar, bio, plan, … } | null
 *   rememberCard(instanceId, card)          after your own change
 *   cardKey(instanceId, accountId)          (pure — tested)
 */
import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const STORE = 'vx.accountCards.v1';
const cards = new Map();
const subs = new Set();
let loaded = null;

export const cardKey = (instanceId, accountId) => `${instanceId}|${accountId}`;

function load() {
  if (!loaded) {
    loaded = AsyncStorage.getItem(STORE).then((raw) => {
      for (const [k, v] of Object.entries(JSON.parse(raw || '{}') || {})) if (!cards.has(k)) cards.set(k, v);
      subs.forEach(f => f());
    }).catch(() => {});
  }
  return loaded;
}
let saveT = null;
function save() {
  clearTimeout(saveT);
  saveT = setTimeout(() => {
    AsyncStorage.setItem(STORE, JSON.stringify(Object.fromEntries([...cards.entries()].slice(-500)))).catch(() => {});
  }, 400);
}

export function cardOf(instanceId, accountId) { return cards.get(cardKey(instanceId, accountId)) || null; }

const mineAt = new Map();   // key → when this device changed that card itself
export function rememberCard(instanceId, card, { mine = false } = {}) {
  if (!instanceId || !card?.id) return;
  if (mine) mineAt.set(cardKey(instanceId, card.id), Date.now());
  // A member list or card read just before your own change would put the old words back (round 97).
  else if (Date.now() - (mineAt.get(cardKey(instanceId, card.id)) || 0) < 15000) return;
  cards.set(cardKey(instanceId, card.id), { ...(cards.get(cardKey(instanceId, card.id)) || {}), ...card });
  save();
  subs.forEach(f => f());
}

const asking = new Map();
export function refreshCard(instanceId, accountId) {
  const k = cardKey(instanceId, accountId);
  if (asking.has(k)) return asking.get(k);
  // eslint-disable-next-line global-require
  const asked = Date.now();
  const p = require('../../services/server/serverSync').accountCard(instanceId, accountId)
    // Round 97: an answer asked for before this device changed the card itself is older than it.
    .then((a) => { if (a && (mineAt.get(k) || 0) < asked) rememberCard(instanceId, a); return a; })
    .catch(() => null)
    .finally(() => setTimeout(() => asking.delete(k), 30000));   // at most every 30 s
  asking.set(k, p);
  return p;
}

export function useAccountCard(instanceId, accountId) {
  const [, bump] = useState(0);
  useEffect(() => {
    const f = () => bump(n => n + 1);
    subs.add(f);
    load();
    if (instanceId && accountId) refreshCard(instanceId, accountId);
    return () => { subs.delete(f); };
  }, [instanceId, accountId]);
  return instanceId && accountId ? cardOf(instanceId, accountId) : null;
}
