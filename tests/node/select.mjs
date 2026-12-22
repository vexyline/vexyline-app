/**
 * Which specs a change reaches (round 194) — pure, used by run.mjs and tested in round194.test.mjs.
 */

/** What a spec's TEXT names in the repository: quoted paths (a template's fixed start too — marked with *),
 *  and the host's sources for a spec that starts the host. `exists(topLevelName)` keeps repository paths. */
export function namedPaths(text, exists) {
  const found = new Set();
  for (const m of String(text).matchAll(/['"`]((?:[\w@.-]+\/)+[\w@.-]*)(\$\{)?/g)) {
    const p = m[1].replace(/^(\.\.\/)+/, '').replace(/^\.\//, '');
    if (!p || !exists(p.split('/')[0])) continue;
    found.add(m[2] ? `${p}*` : p);
  }
  if (startsHostText(text)) found.add('server/crates/');
  return [...found];
}

/** Does a changed file reach a spec through one of its paths? */
export function reaches(changed, dep) {
  if (dep.endsWith('*')) return changed.startsWith(dep.slice(0, -1));
  return changed === dep || changed.startsWith(dep.endsWith('/') ? dep : `${dep}/`);
}

/** The files that run every spec when they change: the runner, its stubs, the packages. */
export const runsAll = (f) => /^tests\/node\/(run|select)\.mjs$|^tests\/node\/stubs\//.test(f) || f === 'package.json' || f === 'package-lock.json';

/** A spec that starts the real host (it runs alone: its timings are sensitive). */
export const startsHostText = (text) => /target[/'", ]+debug[/'", ]+vexyline-server/.test(String(text));
