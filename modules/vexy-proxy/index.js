/**
 * vexy-proxy — HTTP / SOCKS5 proxy for ALL of the app's networking.
 *
 * Android: React Native's OkHttp client gets a dynamic proxy selector and
 *   authenticator (installed in Application.onCreate) — changes apply at once.
 * iOS: React Native's URLSession configuration gets the proxy at launch —
 *   changes apply on the next app start.
 * Settings are saved natively (password: Android encrypted prefs / iOS
 * Keychain) so the proxy is in force from the first request. If the proxy
 * fails, requests FAIL — they never silently go direct.
 *
 * Without the native module (a build from before it), everything here is a
 * safe no-op and `available` is false.
 */
import { requireOptionalNativeModule } from 'expo-modules-core';

const Native = requireOptionalNativeModule('VexyProxy');

export const available = !!Native;

/** config: { type: 'http'|'socks', host, port, username?, password?, bypassLocal? } | null */
export function setProxy(config) {
  if (!Native) return false;
  return Native.setProxy(config);
}

export function getStatus() {
  if (!Native) return { platform: null, active: false, available: false };
  return { ...Native.getStatus(), available: true };
}

/** One request through `config`: { ok, status?, ms, body? (exit IP), error? } */
export async function testProxy(config, url = null) {
  if (!Native) return { ok: false, error: 'This build does not include the proxy module — rebuild the app.' };
  return Native.testProxy(config, url);
}
