const m = new Map();
export const WHEN_UNLOCKED_THIS_DEVICE_ONLY = 1;
export async function setItemAsync(k, v) { m.set(k, v); }
export async function getItemAsync(k) { return m.get(k) ?? null; }
export async function deleteItemAsync(k) { m.delete(k); }
