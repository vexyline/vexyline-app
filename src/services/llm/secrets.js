/**
 * The only place an API key is ever written.
 *
 * Redux stores `hasKey: true` and nothing else. A key in the slice ends up in
 * redux-persist, in state dumps and in crash reports, and there is no way to
 * take it back out of a user's device once it has been written there.
 *
 * Keys are per connection id, so two OpenAI connections (work / personal) are
 * genuinely separate, and deleting a connection deletes its key.
 */
import * as SecureStore from 'expo-secure-store';

const key = (id) => `llm_key_${id}`;
/**
 * More Vexyline Cloud models (round 80): connections `vexyline-cloud-m…` each answer with their own
 * Cloud model (one for chat, another for translation, a fallback…) and share the Cloud's one key.
 */
export const isCloudExtra = (id) => /^vexyline-cloud-m[\w-]+$/.test(String(id || ''));
const keyId = (id) => (isCloudExtra(id) ? 'vexyline-cloud' : id);

export async function saveKey(id, value) {
  if (!value) return deleteKey(id);
  return SecureStore.setItemAsync(key(id), value, {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}

export async function loadKey(id) {
  try { return await SecureStore.getItemAsync(key(keyId(id))); } catch { return null; }
}

export async function deleteKey(id) {
  if (isCloudExtra(id)) return;   // the Cloud's key stays: the other Cloud models use it
  try { await SecureStore.deleteItemAsync(key(id)); } catch { /* already gone */ }
}

/** Never render a key back; this is what the editor shows for a stored one. */
export const maskKey = (k) => (k ? `${k.slice(0, 3)}••••${k.slice(-4)}` : '');
