/**
 * VEXYLINE CLOUD (round 64) — the hosted service the app signs up to and signs in with.
 *
 * An account on the Cloud is a LINKED HOST like any other (instances.js): its tokens live in the
 * keychain, its servers and rooms sync through the same connection. What makes it "the Cloud" is
 * only its address: EXPO_PUBLIC_VEXYLINE_CLOUD_URL at build time (a staging Cloud, your own), else
 * https://cloud.vexyline.com.
 *
 * The person's identity on THIS device stays local-first: rooms with assistants, the Library and
 * on-device models keep working without the Cloud; signing in links it and shows the account name.
 *
 *   CLOUD_URL                       the address
 *   handleProblem(handle)           why a handle would be refused (the host's rule): 'empty' | 'short' |
 *                                   'long' | 'chars' — or null (the screen words it)
 *   emailProblem(email)             'empty' | 'bad' — or null
 *   signUp({ handle, displayName, email, password, url? })   → { entry, account, mail }
 *   signIn({ who, password, url? })                          → entry ("who" = handle or verified email)
 *   forgot(who, url?) / reset(who, code, password, url?)
 *   cloudEntry(state)               the linked Cloud instance, if any
 */
import * as api from './api';
import { thisDeviceName } from './deviceName';
import { registerAt, linkWithPassword } from './instances';
import { normalizeUrl } from './pairLink';

export const CLOUD_URL = (process.env.EXPO_PUBLIC_VEXYLINE_CLOUD_URL || 'https://cloud.vexyline.com').replace(/\/+$/, '');

// The host's rule (auth.rs: 3–32 letters, digits, dots, dashes or underscores).
const HANDLE = /^[a-z0-9._-]{3,32}$/;

/** What is wrong with a handle, or null. Pure — tested. */
export function handleProblem(handle) {
  const h = String(handle || '').trim().replace(/^@/, '').toLowerCase();
  if (!h) return 'empty';
  if (h.length < 3) return 'short';
  if (h.length > 32) return 'long';
  if (!HANDLE.test(h)) return 'chars';
  return null;
}

/** What is wrong with an email address, or null. Pure — tested. */
export function emailProblem(email) {
  const e = String(email || '').trim();
  if (!e) return 'empty';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) || e.length > 254) return 'bad';
  return null;
}

const addressOf = (url) => normalizeUrl(url || CLOUD_URL) || CLOUD_URL;
const platformName = () => { try { return require('react-native').Platform.OS; } catch { return ''; } };

export async function signUp({ handle, displayName, email, password, url, deviceName = thisDeviceName() }) {
  return registerAt(addressOf(url), {
    handle: String(handle).trim().replace(/^@/, '').toLowerCase(), displayName: String(displayName || '').trim(),
    email: String(email).trim(), password, deviceName, platform: platformName(),
  });
}

export async function signIn({ who, password, url, deviceName = thisDeviceName() }) {
  return linkWithPassword(addressOf(url), String(who).trim().replace(/^@/, ''), password, { deviceName, platform: platformName() });
}

export const forgot = (who, url) => api.forgotPassword(addressOf(url), String(who).trim());
export const reset = (who, code, password, url) => api.resetPassword(addressOf(url), String(who).trim(), String(code).trim(), password);

/** The linked Cloud instance (by address), if this device is signed in to it. */
export function cloudEntry(state) {
  return (state?.instances?.list || []).find(i => normalizeUrl(i.url) === normalizeUrl(CLOUD_URL)) || null;
}
