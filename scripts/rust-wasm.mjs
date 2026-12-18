#!/usr/bin/env node
/**
 * THE RUST CORES AS WEBASSEMBLY (round 101): "build our rust for web and actually use rust
 * implementations". Builds the two crates for wasm32, shrinks them with binaryen's wasm-opt and puts
 * them in assets/rust/ — bundled with the app (key-handling code is never fetched from a server):
 *   vexyline_wallet.wasm   Monero: scanning, key images, decoys, CLSAG + Bulletproofs+ (monero-oxide)
 *   vexyline_wallet_wow.wasm  Wownero: the same, Wownero's rules (rings of 22, its header, its numbers)
 *                          — the web app runs it directly; phones run it in a hidden WebView
 *                          (Hermes has no WebAssembly) — one file for every phone, no per-CPU library.
 *   vexyline_core.wasm     the notebook graph layout, terms, chunking, diff… — the web app's copy of
 *                          the native core phones link in.
 * Needs: rustup target wasm32-unknown-unknown (or its rust-std), and wasm-opt (WASM_OPT=… or
 * `npx binaryen`). Usage: npm run rust:wasm
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const out = path.join(root, 'assets/rust');
mkdirSync(out, { recursive: true });
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: 'inherit', ...opts });

const CRATES = [
  // Size first for the wallet (it is downloaded with the app); speed for the core (layout of big graphs).
  { dir: 'rust/vexyline-wallet', file: 'vexyline_wallet.wasm', env: {}, opt: '-Oz' },
  // Wownero (round 102): the same engine over monero-oxide adapted to Wownero's rules.
  { dir: 'rust/vexyline-wallet-wow', file: 'vexyline_wallet_wow.wasm', env: {}, opt: '-Oz' },
  { dir: 'rust/vexyline-core', file: 'vexyline_core.wasm', env: {}, opt: '-O3' },
];

function wasmOpt() {
  if (process.env.WASM_OPT) return [process.env.WASM_OPT, []];
  const local = path.join(root, 'node_modules/.bin/wasm-opt');
  if (existsSync(local)) return [local, []];
  return ['npx', ['-y', '-p', 'binaryen', 'wasm-opt']];
}

for (const c of CRATES) {
  const dir = path.join(root, c.dir);
  run('cargo', ['build', '--release', '--lib', '--target', 'wasm32-unknown-unknown'], { cwd: dir, env: { ...process.env, ...c.env } });
  const built = path.join(dir, 'target/wasm32-unknown-unknown/release', c.file);
  const dest = path.join(out, c.file);
  const [bin, pre] = wasmOpt();
  try {
    run(bin, [...pre, c.opt, '--enable-bulk-memory', '--enable-sign-ext', '--enable-mutable-globals', '--enable-nontrapping-float-to-int', built, '-o', dest]);
  } catch {
    console.warn(`wasm-opt unavailable — ${c.file} copied unoptimised`);
    copyFileSync(built, dest);
  }
  const size = statSync(dest).size;
  console.log(`${c.file}: ${(size / 1024).toFixed(0)} KB (${(gzipSync(readFileSync(dest)).length / 1024).toFixed(0)} KB gzipped)`);
}
