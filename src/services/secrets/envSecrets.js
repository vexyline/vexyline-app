/**
 * Secrets — tokens for services the app has no built-in provider for
 * (CIVITAI_API_KEY, RUNPOD_API_KEY, HF_TOKEN…), named like environment
 * variables. Values live in the device keychain (expo-secure-store), never in
 * app data or the database; only the NAMES are listed in a keychain entry.
 * Later an assistant can be given a secret by name for a run — the value is
 * then injected where it is used, not shown in the conversation.
 */
import * as SecureStore from 'expo-secure-store';

const INDEX = 'env_secret_names';
const keyOf = (name) => `env_secret_${name}`;
export const SECRET_NAME = /^[A-Z][A-Z0-9_]{1,63}$/;

export async function listSecretNames() {
  try {
    const v = JSON.parse((await SecureStore.getItemAsync(INDEX)) || '[]');
    return Array.isArray(v) ? v.filter(n => typeof n === 'string' && SECRET_NAME.test(n)) : [];
  } catch { return []; }
}

export async function saveSecret(name, value) {
  if (!SECRET_NAME.test(name)) throw new Error('A name is capitals, digits and _ (like RUNPOD_API_KEY).');
  await SecureStore.setItemAsync(keyOf(name), String(value));
  const names = await listSecretNames();
  if (!names.includes(name)) await SecureStore.setItemAsync(INDEX, JSON.stringify([...names, name].sort()));
}

export const readSecret = (name) => SecureStore.getItemAsync(keyOf(name));

export async function deleteSecret(name) {
  await SecureStore.deleteItemAsync(keyOf(name));
  await SecureStore.setItemAsync(INDEX, JSON.stringify((await listSecretNames()).filter(n => n !== name)));
}

/** "••••1a2b" — enough to recognise a token without showing it. */
export const masked = (v) => (v ? `••••${String(v).slice(-4)}` : '');

// ── For assistants: by NAME only ────────────────────────────────────────────
// A secret is usable by assistants only if allowed here (off by default).
// Commands reference it as $NAME / ${NAME}; the app injects the value as an
// environment variable of that one process; the model never sees it.
const ALLOWED = 'env_secret_allowed';

export async function allowedSecretNames() {
  try {
    const v = JSON.parse((await SecureStore.getItemAsync(ALLOWED)) || '[]');
    const all = new Set(await listSecretNames());
    return Array.isArray(v) ? v.filter(n => all.has(n)) : [];
  } catch { return []; }
}

export async function setSecretAllowed(name, allowed) {
  const cur = new Set(await allowedSecretNames());
  if (allowed) cur.add(name); else cur.delete(name);
  await SecureStore.setItemAsync(ALLOWED, JSON.stringify([...cur].sort()));
}

/** The allowed secrets a command or script refers to → { env: { NAME: value }, names } */
export async function secretsFor(text) {
  const allowed = await allowedSecretNames();
  const used = allowed.filter(n => new RegExp(`\\$\\{?${n}\\b|\\b${n}\\b`).test(String(text || '')));
  const env = {};
  for (const n of used) { const v = await readSecret(n); if (v) env[n] = v; }
  return { env, names: Object.keys(env) };
}

/** Never let a value through to the model or the chat, whatever printed it. */
export function redact(text, env) {
  let out = String(text ?? '');
  for (const [name, value] of Object.entries(env || {})) {
    if (value && value.length >= 4) out = out.split(value).join(`[secret:${name}]`);
  }
  return out;
}
