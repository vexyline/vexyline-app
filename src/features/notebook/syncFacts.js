/**
 * WHERE AN ENTRY LIVES AND HOW IT SYNCS (round 42 Y2) — for its Info sheet.
 * Pure (tested): what the entry is, the hosts linked here, the servers.
 *
 *   syncFacts(artifact, { instances, servers, inScope, fileCount, t })
 *     → [{ icon, title, subtitle }]
 */
export function syncFacts(a, { instances = [], servers = [], inScope = () => false, fileCount = null, t = (k, d) => d } = {}) {
  if (!a) return [];
  const out = [];
  const hostName = (id) => instances.find(i => i.id === id)?.name || t('info.sync.aHost', 'a host');
  if (a.serverId) {
    const sv = servers.find(x => x.id === a.serverId);
    out.push({ icon: 'globe', title: t('info.sync.server', 'In {{server}}\'s Library', { server: sv?.name || t('info.sync.aServer', 'a server') }),
      subtitle: t('info.sync.serverHow', 'Kept on {{host}}; every member who may read the Library gets it, and changes go up a second after they settle', { host: hostName(sv?.instanceId) }) });
  } else {
    const hosts = instances.filter(i => i.notebookSync && inScope(i.syncScope, a));
    if (hosts.length) {
      out.push({ icon: 'refresh-cw', title: t('info.sync.yours', 'Yours, synced with {{hosts}}', { hosts: hosts.map(h => h.name).join(', ') }),
        subtitle: t('info.sync.yoursHow', 'Your other devices on that account get it; only you see it') });
    } else {
      out.push({ icon: 'smartphone', title: t('info.sync.local', 'Only on this phone'),
        subtitle: instances.some(i => i.notebookSync)
          ? t('info.sync.outOfScope', 'Not in what you chose to sync (Settings → the host → Sync my Library)')
          : t('info.sync.noSync', 'Link a host and turn on Sync my Library to have it on your other devices') });
    }
    if (a.syncedFrom) out.push({ icon: 'download-cloud', title: t('info.sync.came', 'Came from {{host}}', { host: hostName(a.syncedFrom) }), subtitle: t('info.sync.cameHow', 'Made on another device of yours') });
  }
  if (a.workspaceId) {
    out.push({ icon: 'folder', title: fileCount != null ? t('info.sync.files', '{{n}} project file(s)', { n: fileCount }) : t('info.sync.project', 'A project of files'),
      subtitle: a.serverId || instances.some(i => i.notebookSync && inScope(i.syncScope, a))
        ? t('info.sync.filesTravel', 'Its files travel with it (a changed file goes up by itself)')
        : t('info.sync.filesHere', 'Its files are on this phone') });
  }
  return out;
}
