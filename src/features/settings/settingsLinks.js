/**
 * LINKS TO SETTINGS (round 80): an assistant can point at a settings page — `[Who can reach me](settings:accessibility)`
 * — shown in its message as a link with a gear; tapping it opens that page (in the app and in the
 * web app). Server pages take the server: `settings:server/assistants?server=<id>`.
 */
export const SETTINGS_PAGES = {
  main: { route: 'SettingsMain', title: 'Settings' },
  general: { route: 'SettingsGeneral', title: 'Rooms (languages, mic, reading aloud)', params: { section: 'conversation' } },
  appearance: { route: 'SettingsGeneral', title: 'Appearance (theme, app language)', params: { section: 'appearance' } },
  models: { route: 'SettingsModels', title: 'Models on this device' },
  providers: { route: 'SettingsProviders', title: 'Providers and machines' },
  routing: { route: 'SettingsRoles', title: 'Routing (which model does which job)' },
  translation: { route: 'SettingsTranslation', title: 'Translation' },
  skills: { route: 'SettingsSkills', title: 'Skills' },
  mcp: { route: 'SettingsMcp', title: 'MCP servers' },
  connections: { route: 'SettingsConnections', title: 'Connections (hosts, sync)' },
  devices: { route: 'SettingsDevices', title: 'Devices' },
  keys: { route: 'SettingsKeys', title: 'Passwords and secrets' },
  proxies: { route: 'SettingsPrivacy', title: 'Proxies' },
  blocked: { route: 'SettingsBlocked', title: 'Blocked people' },
  accessibility: { route: 'SettingsAccessibility', title: 'Accessibility (who can reach me, and filters)' },
  reach: { route: 'SettingsAccessibility', params: { page: 'reach' }, title: 'Who can reach me (messages, invitations, calls)' },
  filters: { route: 'SettingsAccessibility', params: { page: 'filters' }, title: 'Filters (what search shows you)' },
  notifications: { route: 'SettingsNotifications', title: 'Notifications' },
  data: { route: 'SettingsData', title: 'Data and storage' },
  diagnostics: { route: 'SettingsUnderTheHood', title: 'Diagnostics' },
  about: { route: 'SettingsAbout', title: 'About' },
  'server/people': { route: 'ServerPeople', title: 'A server: members and invites', server: true },
  'server/roles': { route: 'ServerRoles', title: 'A server: roles and permissions', server: true },
  'server/assistants': { route: 'ServerAssistants', title: 'A server: assistants, providers, routing', server: true },
  'server/bans': { route: 'ServerBans', title: 'A server: bans', server: true },
};

/** `settings:<page>[?server=<id>]` → { route, params } or null. Pure — tested. */
export function settingsTarget(href) {
  const m = /^settings:([\w/-]+)(?:\?(.*))?$/.exec(String(href || ''));
  if (!m) return null;
  const page = SETTINGS_PAGES[m[1]];
  if (!page) return null;
  const q = Object.fromEntries(String(m[2] || '').split('&').filter(Boolean).map(kv => kv.split('=').map(decodeURIComponent)));
  const params = { ...(page.params || {}), ...(page.server && q.server ? { serverId: q.server } : {}) };
  return { route: page.route, params };
}

/** Open it: the Settings tab, then the page (so Back goes to Settings). */
export function openSettingsLink(navigation, href) {
  const to = settingsTarget(href);
  if (!to || !navigation) return false;
  try {
    navigation.navigate('Tabs', { screen: 'Settings', params: { screen: to.route, params: to.params, initial: false } });
  } catch {
    try { navigation.navigate(to.route, to.params); } catch { return false; }
  }
  return true;
}

/** The list for the assistant's tool. */
export const settingsPagesText = () => Object.entries(SETTINGS_PAGES).map(([k, v]) => `${k} — ${v.title}`).join('\n');
