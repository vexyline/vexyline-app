#!/usr/bin/env node
/**
 * Before `npm run dev` / `npm run build`: the Tauri command-line tool is this folder's own package, so a
 * build started before `npm ci` here said only "tauri: command not found". Installs it (and says so).
 * Round 128: and llama.cpp for this computer when it is not bundled yet (VEXYLINE_SKIP_LLAMA=1: not).
 */
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const here = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const bin = path.join(here, 'node_modules', '.bin', process.platform === 'win32' ? 'tauri.cmd' : 'tauri');
if (!fs.existsSync(bin)) {
  console.log('The Tauri tool is not installed in desktop/ yet — running `npm ci` here first.');
  execSync('npm ci --no-audit --no-fund', { cwd: here, stdio: 'inherit' });
}

// Round 128: llama.cpp for this computer, bundled — fetched when it is not there yet (a build made
// without `npm run llama` had no local models). If that fails (offline, GitHub's limit), the build goes
// on: the app gets llama.cpp by itself the first time a model starts.
const exe = path.join(here, 'src-tauri', 'llama', process.platform === 'win32' ? 'llama-server.exe' : 'llama-server');
if (!fs.existsSync(exe) && process.env.VEXYLINE_SKIP_LLAMA !== '1') {
  console.log('llama.cpp is not bundled yet — fetching the build for this computer (npm run llama).');
  try { execSync('node scripts/fetch-llama.mjs', { cwd: here, stdio: 'inherit' }); }
  catch { console.warn('llama.cpp could not be fetched now — the app will get it by itself the first time a local model starts.'); }
}
