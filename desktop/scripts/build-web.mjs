#!/usr/bin/env node
/**
 * The web build the desktop app shows (../../dist-web): the same as app.vexyline.com. Run from desktop/
 * (`npm run web`); Tauri runs it before `tauri build`. Needs the app's packages (npm ci at the root).
 */
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
if (!fs.existsSync(path.join(root, 'node_modules'))) execSync('npm ci --no-audit --no-fund', { cwd: root, stdio: 'inherit' });
execSync('npm run web:build', { cwd: root, stdio: 'inherit' });
if (!fs.existsSync(path.join(root, 'dist-web', 'index.html'))) { console.error('dist-web/index.html is missing'); process.exit(1); }
console.log('✓ dist-web');
