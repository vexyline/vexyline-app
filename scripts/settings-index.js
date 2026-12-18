#!/usr/bin/env node
/**
 * Writes src/generated/settingsIndex.js — every page, section and row of
 * Settings (the app's and a server's) with its i18n key and English text, for
 * the local settings search (round 58). Read from the screens themselves, so a
 * new row is searchable as soon as `npm run docs` (or this script) runs.
 *
 * Entry: { id, route, params?, scope: 'app' | 'server' | 'both', icon,
 *          title: [key, en], hint?: [key, en], page: [key, en], section?: [key, en] }
 */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const S = 'src/screens/settings/';
const V = 'src/screens/servers/';

// file → where it opens. `split`: one file, two pages by a marker line.
const SCREENS = [
  { file: `${S}GeneralSettingsScreen.js`, route: 'SettingsGeneral', scope: 'app', icon: 'message-square', params: { section: 'conversation' },
    split: { marker: "section === 'appearance' && (", params: { section: 'appearance' }, icon: 'droplet', page: ['settings.sections.appearance', 'Appearance'] } },
  { file: `${S}ModelsScreen.js`, route: 'SettingsModels', scope: 'app', icon: 'cpu' },
  { file: `${S}ProvidersScreen.js`, route: 'SettingsProviders', scope: 'app', icon: 'server' },
  { file: `${S}McpServersScreen.js`, route: 'SettingsMcp', scope: 'app', icon: 'server' },
  { file: `${S}RolesScreen.js`, route: 'SettingsRoles', scope: 'app', icon: 'git-branch' },
  { file: `${S}TranslationSettingsScreen.js`, route: 'SettingsTranslation', scope: 'app', icon: 'repeat' },
  { file: `${S}SkillsScreen.js`, route: 'SettingsSkills', scope: 'both', icon: 'award' },
  { file: `${S}ServersScreen.js`, route: 'SettingsConnections', scope: 'app', icon: 'globe' },
  { file: `${S}KeysScreen.js`, route: 'SettingsKeys', scope: 'app', icon: 'key' },
  { file: `${S}AppLockScreen.js`, route: 'SettingsAppLock', scope: 'app', icon: 'lock' },
  { file: `${S}PrivacyScreen.js`, route: 'SettingsPrivacy', scope: 'app', icon: 'globe' },
  { file: `${S}AccessibilityScreen.js`, route: 'SettingsAccessibility', scope: 'both', icon: 'eye' },
  { file: `${S}NotificationsScreen.js`, route: 'SettingsNotifications', scope: 'app', icon: 'bell' },
  { file: `${S}CallsSettingsScreen.js`, route: 'SettingsCalls', scope: 'app', icon: 'phone' },
  { file: `${S}ShortcutsScreen.js`, route: 'SettingsShortcuts', scope: 'app', icon: 'command' },
  { file: `${S}DataStorageScreen.js`, route: 'SettingsData', scope: 'app', icon: 'hard-drive' },
  { file: `${S}UnderTheHoodScreen.js`, route: 'SettingsUnderTheHood', scope: 'app', icon: 'terminal' },
  { file: `${S}AboutScreen.js`, route: 'SettingsAbout', scope: 'app', icon: 'info' },
  { file: `${V}ServerPeopleScreen.js`, route: 'ServerPeople', scope: 'server', icon: 'users' },
  { file: `${V}ServerRolesScreen.js`, route: 'ServerRoles', scope: 'server', icon: 'shield' },
  { file: `${V}ServerAssistantsScreen.js`, route: 'ServerAssistants', scope: 'server', icon: 'zap' },
  { file: `${V}ServerBansScreen.js`, route: 'ServerBans', scope: 'server', icon: 'slash' },
  { file: `${S}HostKeysScreen.js`, route: 'HostKeys', scope: 'server', icon: 'lock' },
];

// The pages the main Settings screen lists (its rows: their names and hints).
const MAIN_PAGES = [
  { route: 'SettingsModels', icon: 'cpu', title: ['settings.nav.models', 'Models on this device'], hint: ['settings.nav.modelsHint', 'Download, update and free up space'] },
  { route: 'SettingsProviders', icon: 'server', title: ['settings.nav.providers', 'Providers and keys'], hint: ['settings.nav.providersEmpty', 'Add your own API key or server'] },
  { route: 'SettingsMcp', icon: 'server', title: ['settings.nav.mcp', 'MCP servers'], hint: ['settings.nav.mcpEmpty', 'Give assistants tools on other services'] },
  { route: 'SettingsRoles', icon: 'git-branch', title: ['settings.nav.routing', 'Routing'], hint: ['settings.nav.routingHint', 'Chat, translation, speech, search indexing'] },
  { route: 'SettingsTranslation', icon: 'repeat', title: ['settings.nav.translation', 'Translation'], hint: ['settings.nav.translationHint', 'Engines, routing and formality'] },
  { route: 'SettingsSkills', icon: 'award', title: ['settings.nav.skills', 'Skills'], hint: ['settings.nav.skillsHint', 'Built-in and your own know-how for assistants'] },
  { route: 'SettingsDevices', icon: 'smartphone', title: ['settings.nav.devices', 'Devices'], hint: ['settings.nav.devicesHint', 'This phone, your other devices, linking'] },
  { route: 'SettingsConnections', icon: 'globe', title: ['settings.nav.connections', 'Connections'], hint: ['settings.nav.hostsEmpty', 'Link your own host or the hosted one'] },
  { route: 'SettingsKeys', icon: 'key', title: ['settings.nav.passwordsSecrets', 'Passwords & secrets'], hint: ['settings.nav.keysHint', 'PIN code, provider keys'] },
  { route: 'SettingsPrivacy', icon: 'globe', title: ['settings.nav.proxies', 'Proxies'] },
  { route: 'SettingsAccessibility', icon: 'eye', title: ['settings.nav.accessibility', 'Accessibility'] },
  { route: 'SettingsNotifications', icon: 'bell', title: ['settings.nav.notifications', 'Notifications'], hint: ['notify.diag.row', 'From your hosts, also when the app is closed'] },
  { route: 'SettingsCalls', icon: 'phone', title: ['settings.nav.calls', 'Calls'], hint: ['calls.subtitle', 'Sounds, layout, overlay and shortcuts'] },
  { route: 'SettingsShortcuts', icon: 'command', title: ['settings.nav.shortcuts', 'Keyboard shortcuts'], hint: ['shortcuts.subtitle', 'Tap one and press your own combination'] },
  { route: 'SettingsGeneral', params: { section: 'conversation' }, icon: 'message-square', title: ['settings.sections.conversation', 'Rooms'], hint: ['settings.nav.conversationHint', 'Languages, mic, reading aloud'] },
  { route: 'SettingsGeneral', params: { section: 'appearance' }, icon: 'droplet', title: ['settings.sections.appearance', 'Appearance'], hint: ['settings.appearance.subtitle', 'Theme and the language of the app'] },
  { route: 'SettingsData', icon: 'hard-drive', title: ['settings.nav.data', 'Data and storage'], hint: ['settings.nav.dataHint', 'Space used, clean up, where files are saved'] },
  { route: 'SettingsUnderTheHood', icon: 'terminal', title: ['settings.nav.hood', 'Diagnostics'], hint: ['settings.nav.hoodHint', 'Advanced: timing, database, maps, jobs'] },
  { route: 'SettingsAbout', icon: 'info', title: ['settings.about.label', 'About'] },
].map(p => ({ ...p, scope: 'app', page: null }));
const SERVER_PAGES = [
  { route: 'ServerPeople', icon: 'users', title: ['rooms.serverManage', 'Members and invites'] },
  { route: 'ServerRoles', icon: 'shield', title: ['servers.roles.title', 'Roles and permissions'] },
  { route: 'ServerAssistants', icon: 'zap', title: ['servers.assistants.title', 'Assistants'], hint: ['servers.assistants.row2', 'Defaults, providers, routing, tools'] },
  { route: 'SettingsSkills', icon: 'award', title: ['settings.nav.skills', 'Skills'], hint: ['settings.skills.serverRow', 'Know-how for this server\'s rooms'] },
  { route: 'HostKeys', icon: 'lock', title: ['serverAi.secrets', 'Secrets'], hint: ['serverAi.secretsRow', 'Keys and tokens, sealed on the host'] },
  { route: 'SettingsAccessibility', icon: 'eye', title: ['settings.nav.accessibility', 'Accessibility'], hint: ['servers.privateRow', 'Private server'] },
].map(p => ({ ...p, scope: 'server', page: null }));

const CALL = String.raw`\b(?:t|tr|tx)\(\s*'([\w.]+)'\s*,\s*(['"])((?:\\.|(?!\2).)*?)\2`;
const unq = (s) => s.replace(/\\(['"])/g, '$1');

function scan(src) {
  // Every SectionHeader title and every *Row / SettingsPage label, in order, with their line.
  const out = [];
  const tag = new RegExp(String.raw`<(SettingsPage|SectionHeader|Row|SwitchRow|ToggleRow|Field)\b([\s\S]*?)(\/>|(?<![=\s])>(?=\s*[\n<{]))`, 'g');
  let m;
  while ((m = tag.exec(src))) {
    const attrs = m[2];
    const line = src.slice(0, m.index).split('\n').length;
    const pick = (name) => {
      const r = new RegExp(String.raw`\b${name}=\{\s*` + CALL).exec(attrs);
      return r ? [r[1], unq(r[3])] : null;
    };
    const label = pick('label') || pick('title');
    if (!label || /\{\{/.test(label[1])) continue;   // a value with blanks is not a name
    const hint = pick('value') || pick('hint') || pick('subtitle');
    out.push({ kind: m[1], line, label, hint: hint && !/\{\{/.test(hint[1]) ? hint : null });
  }
  return out;
}

function entriesOf(spec) {
  const src = fs.readFileSync(path.join(root, spec.file), 'utf8');
  const splitAt = spec.split ? src.split('\n').findIndex(l => l.includes(spec.split.marker)) + 1 : 0;
  const items = scan(src);
  const out = [];
  let page = null;
  let altPage = spec.split?.page || null;
  let section = null;
  for (const it of items) {
    const alt = spec.split && it.line >= splitAt;
    if (it.kind === 'SettingsPage') { if (!page) page = it.label; continue; }
    if (it.kind === 'SectionHeader') { section = it.label; continue; }
    const pg = alt ? altPage : page;
    out.push({
      route: spec.route, scope: spec.scope, icon: alt ? spec.split.icon : spec.icon,
      ...(alt ? { params: spec.split.params } : spec.params ? { params: spec.params } : {}),
      title: it.label, ...(it.hint ? { hint: it.hint } : {}), ...(pg ? { page: pg } : {}), ...(section ? { section } : {}),
    });
  }
  // The page itself is a result too.
  if (page) out.unshift({ route: spec.route, scope: spec.scope, icon: spec.icon, ...(spec.params ? { params: spec.params } : {}), title: page, page: null });
  if (altPage) out.unshift({ route: spec.route, scope: spec.scope, icon: spec.split.icon, params: spec.split.params, title: altPage, page: null });
  return out;
}

const all = [...MAIN_PAGES, ...SERVER_PAGES];
for (const s of SCREENS) {
  try { all.push(...entriesOf(s)); } catch (e) { console.warn(`[settings-index] ${s.file}: ${e.message}`); }
}
// The main screen's own rows that open sheets or pages not listed above (server mode).
all.push(
  { action: 'serverInfo', scope: 'server', icon: 'info', title: ['servers.info.settings', 'Server info'], hint: ['servers.info.settingsHint', 'Picture, name, description'] },
  { action: 'serverNotify', scope: 'server', icon: 'bell', title: ['people.notifications', 'Notifications'], hint: ['servers.notify.row', 'This server on this phone'] },
  { action: 'profile', scope: 'both', icon: 'user', title: ['settings.profile', 'Profile'], hint: ['settings.profileHint', 'Your name, picture and account'] },
);

// One entry per (route, params, title key): the same row in two places is one result.
const seen = new Set();
const index = [];
for (const e of all) {
  const k = `${e.scope}|${e.route || e.action}|${JSON.stringify(e.params || {})}|${e.page === null ? 'PAGE' : e.title[0]}`;
  if (seen.has(k)) continue;
  seen.add(k);
  index.push({ id: `s${index.length}`, ...e });
}

const out = `// Generated by scripts/settings-index.js — do not edit.\n/* eslint-disable */\nexport const SETTINGS_INDEX = ${JSON.stringify(index)};\n`;
const file = path.join(root, 'src/generated/settingsIndex.js');
if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== out) fs.writeFileSync(file, out);
console.log(`[settings-index] ${index.length} entries`);
