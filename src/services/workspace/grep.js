/**
 * (The search is in packages/vexy-agent/src/grep.js.) grep for assistants: a regular expression over a workspace's text files,
 * with the lines around each hit — the fast way to find code before reading
 * it (read_file ranges) or reaching for the project map (which is for big
 * projects and dependency tracing).
 */
import { listFiles, readFile } from './storage';
import { grepFiles, globToRegex as glob0, grepText as gt } from '../../../packages/vexy-agent/src/grep';

export const globToRegex = glob0;
export const grepText = gt;
/** A workspace on the phone (storage) — the search itself is shared (packages/vexy-agent). */
export function grepWorkspace(wsId, opts = {}) {
  return grepFiles({ list: () => (opts.list || listFiles)(wsId), read: (p) => (opts.read || readFile)(wsId, p) }, opts);
}
