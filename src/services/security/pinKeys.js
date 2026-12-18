/**
 * Round 108 — a keyboard on the PIN pad: what a key does to the PIN typed so far (digits add, Backspace
 * takes one away; anything else → null, not the pad's). Pure — tested.
 */
import { PIN_LENGTH } from './appLock';

export function keyToPin(value, key, length = PIN_LENGTH) {
  if (/^[0-9]$/.test(key)) return value.length < length ? value + key : value;
  if (key === 'Backspace') return value.slice(0, -1);
  return null;
}
