/**
 * ASSISTANTS IN OTHER APPS (round 63) — the phone's side of the host's apiaccess.rs: keys for an
 * app's server (secret) or a web page (widget, its sites only), and the app's own tools.
 */
import { connectionOf } from './instances';
import { t as tx } from '../../i18n';

const conn = (id) => { const c = connectionOf(id); if (!c) throw new Error(tx('errors.hostNotLinked', 'That host is not linked on this phone.')); return c; };

export const listAppKeys = (host, assistant) => conn(host).request('apikey.list', { assistant });
export const createAppKey = (host, d) => conn(host).request('apikey.create', d);
export const revokeAppKey = (host, id) => conn(host).request('apikey.revoke', { id });
export const listAppTools = (host, assistant) => conn(host).request('apptool.list', { assistant }).then(r => r.tools || []);
export const saveAppTool = (host, d) => conn(host).request('apptool.save', d);
export const deleteAppTool = (host, assistant, name) => conn(host).request('apptool.delete', { assistant, name });

/** "https://a.example/, b.example" → ["https://a.example", "https://b.example"]. Pure — tested. */
export function originsFrom(text) {
  return String(text || '').split(/[\s,]+/).map(s => s.trim()).filter(Boolean)
    .map(s => (/^https?:\/\//i.test(s) ? s : `https://${s}`)).map(s => s.replace(/\/+$/, '').split('/').slice(0, 3).join('/').toLowerCase());
}

/** What to paste into a web page. Pure — tested. */
export const widgetSnippet = (hostUrl, key, title = 'Help') =>
  `<script src="${String(hostUrl).replace(/\/+$/, '')}/v1/widget.js" data-key="${key}" data-title="${title.replace(/"/g, '')}" async></script>`;

/** A first request for an app's server. Pure — tested. */
export const apiExample = (hostUrl, key) => {
  const base = String(hostUrl).replace(/\/+$/, '');
  return `curl -s -X POST ${base}/v1/api/conversations -H "Authorization: Bearer ${key}" -d '{"user":"u-1"}'\n`
    + `curl -s -X POST ${base}/v1/api/conversations/CONVERSATION/messages -H "Authorization: Bearer ${key}" -H "content-type: application/json" -d '{"text":"Hi","wait":60}'`;
};

/**
 * Connect an MCP client (round 66): Claude Code's one-liner and a JSON config for others. Pure — tested.
 * The token only ever goes in the user's own agent configuration.
 */
export const mcpSnippet = (hostUrl, key, name = 'vexyline') => {
  const url = `${String(hostUrl).replace(/\/+$/, '')}/v1/mcp`;
  const id = String(name || 'vexyline').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'vexyline';
  return `claude mcp add --transport http ${id} ${url} --header "Authorization: Bearer ${key}"\n\n`
    + JSON.stringify({ mcpServers: { [id]: { type: 'http', url, headers: { Authorization: `Bearer ${key}` } } } }, null, 2);
};

/** What an agent token may do (round 136: functions with their own t() calls, so every language gets them). */
export const SCOPE_LABELS = {
  ask: (t) => t('appAccess.scope.ask', 'Talk to the assistant'),
  tools: (t) => t('appAccess.scope.tools', 'Call its app tools directly'),
  models: (t) => t('appAccess.scope.models', 'Make 3D models in your Library'),
  // Round 121: another agent hands the long-running part to this assistant's goals.
  goals: (t) => t('appAccess.scope.goals', 'Set and start its goals (long-running work)'),
  // Round 136: the agent IS the assistant's model inside one server — its Library, projects, hosting.
  build: (t) => t('appAccess.scope.build', 'Build inside a server'),
};

/**
 * The connector address (round 136): the key IN the address, for clients that can't send a header —
 * claude.ai's custom connectors. Anyone with the address acts with the key: keep it like the key.
 */
export const connectorUrl = (hostUrl, key) => `${String(hostUrl).replace(/\/+$/, '')}/v1/mcp/k/${key}`;

/** Ability groups a key may switch off, with the words people know them by. */
export const GROUP_LABELS = {
  web: (t) => t('appAccess.group.web', 'Web search and pages'), runner: (t) => t('appAccess.group.runner', 'Commands on machines'),
  images: (t) => t('appAccess.group.images', 'Pictures'), artifacts: (t) => t('appAccess.group.artifacts', 'Documents'),
  workspace: (t) => t('appAccess.group.workspace', 'Projects'), mcp: (t) => t('appAccess.group.mcp', 'Connected tools (MCP)'),
  app_tools: (t) => t('appAccess.group.app_tools', 'The app\'s own tools'), calls: (t) => t('appAccess.group.calls', 'Calls'),
  reminders: (t) => t('appAccess.group.reminders', 'Reminders'),
};
