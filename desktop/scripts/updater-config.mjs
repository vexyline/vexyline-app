#!/usr/bin/env node
/**
 * The updater's build config (round 118): src-tauri/tauri.updater.conf.json with the update key's
 * PUBLIC half (TAURI_UPDATER_PUBKEY — the .pub file of `npx tauri signer generate`). Built with
 * `--config src-tauri/tauri.updater.conf.json` (CI does when the key is set), the app carries the key
 * and each release gets signed update files. The private half stays a CI secret
 * (TAURI_SIGNING_PRIVATE_KEY). The file is written, not committed.
 */
import fs from 'node:fs';
import path from 'node:path';

/** The config for a public key. Pure — tested. */
export function updaterConfig(pubkey) {
  const k = String(pubkey || '').trim();
  // A minisign public key, base64 of its two lines ("untrusted comment: …" + the key).
  if (!/^[A-Za-z0-9+/=]{40,}$/.test(k)) throw new Error('TAURI_UPDATER_PUBKEY: not a public key from `tauri signer generate`');
  return { bundle: { createUpdaterArtifacts: true }, plugins: { updater: { pubkey: k } } };
}

if (process.argv[1] && path.basename(process.argv[1]) === 'updater-config.mjs') {
  try {
    const out = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', 'src-tauri', 'tauri.updater.conf.json');
    fs.writeFileSync(out, `${JSON.stringify(updaterConfig(process.env.TAURI_UPDATER_PUBKEY), null, 2)}\n`);
    console.log(`✓ ${path.relative(process.cwd(), out)}`);
  } catch (e) { console.error(e.message); process.exit(1); }
}
