// expo-crypto for tests: node's own secure random.
import { randomBytes } from 'node:crypto';
export const getRandomBytes = (n) => new Uint8Array(randomBytes(n));
export const getRandomValues = (a) => { a.set(randomBytes(a.length)); return a; };
