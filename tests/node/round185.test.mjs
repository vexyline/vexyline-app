/**
 * Round 185 — the desktop app's files live in a folder of their own since round 181; Settings → Data and
 * storage now shows where (On this computer → Open the folder), to look at them or back them up.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ok = (m) => console.log('  ✓', m);
const src = (p) => fs.readFileSync(`${process.cwd()}/${p}`, 'utf8');

{
  const rs = src('desktop/src-tauri/src/vxfs.rs');
  assert.match(rs, /pub async fn vxfs_reveal\(app: AppHandle\) -> Result<String, String> \{/);
  assert.match(rs, /std::fs::create_dir_all\(&dir\)[^\n]*\n[^\n]*let shown = dir\.to_string_lossy\(\)\.to_string\(\);\s*app\.opener\(\)\.open_path\(shown\.clone\(\), None::<&str>\)/);
  assert.match(rs, /pub async fn vxfs_root\(app: AppHandle\) -> Result<String, String>/);
  assert.match(src('desktop/src-tauri/src/lib.rs'), /vxfs::vxfs_free, vxfs::vxfs_reveal, vxfs::vxfs_root,/);
  const d = src('src/screens/settings/DataStorageScreen.js');
  assert.match(d, /useEffect\(\(\) => \{ if \(IS_DESKTOP\) invoke\('vxfs_root'\)\.then\(setFilesDir\)\.catch\(\(\) => \{\}\); \}, \[\]\);/);
  assert.match(d, /onPress=\{\(\) => invoke\('vxfs_reveal'\)\.catch\(\(\) => notice\(t\('settings\.data\.openFolderFailed'/);
  for (const l of ['en', 'es', 'ru', 'zh', 'fr', 'de', 'pl', 'ar', 'fa', 'he', 'ja']) {
    const j = JSON.parse(src(`src/i18n/locales/${l}/settings.json`)).data;
    assert.ok(j.onComputer && j.openFolder && j.openFolderFailed, `${l}: the folder's words`);
  }
  ok('Settings → Data and storage in the desktop app shows the files\' folder and opens it — 11 languages');
}
