/**
 * YOUR PLAN on a host (round 85): "plus" / "pro" / null, known AT ONCE — the account box and your
 * profile asked the host every time they opened, so the PRO / PLUS mark appeared late. Kept for this
 * run and on this device; asked again quietly (at most once a minute per host).
 */
import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { connectionOf } from '../../services/server/instances';

const STORE = 'vx.plans.v1';
const plans = new Map();
const subs = new Set();
const asked = new Map();
let loaded = null;

const load = () => {
  if (!loaded) {
    loaded = AsyncStorage.getItem(STORE).then((raw) => {
      for (const [k, v] of Object.entries(JSON.parse(raw || '{}') || {})) if (!plans.has(k)) plans.set(k, v);
      subs.forEach(f => f());
    }).catch(() => {});
  }
  return loaded;
};

export function setPlanOf(instanceId, plan) {
  if (!instanceId || plans.get(instanceId) === (plan || null)) return;
  plans.set(instanceId, plan || null);
  AsyncStorage.setItem(STORE, JSON.stringify(Object.fromEntries(plans))).catch(() => {});
  subs.forEach(f => f());
}

function ask(instanceId) {
  if (Date.now() - (asked.get(instanceId) || 0) < 60000) return;
  const c = connectionOf(instanceId);
  if (!c) return;
  asked.set(instanceId, Date.now());
  c.request('plan.get', {}).then(r => setPlanOf(instanceId, r?.limits?.plan || null)).catch(() => asked.delete(instanceId));
}

export function usePlan(instanceId) {
  const [, bump] = useState(0);
  useEffect(() => {
    if (!instanceId) return undefined;
    const f = () => bump(n => n + 1);
    subs.add(f);
    load().then(() => ask(instanceId));
    return () => { subs.delete(f); };
  }, [instanceId]);
  return instanceId ? (plans.get(instanceId) || null) : null;
}
