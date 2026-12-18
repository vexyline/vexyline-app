/**
 * The server permissions as people read them (round 35 S11), grouped for the
 * roles editor. Names are the protocol's (vexyline-protocol permissions.rs).
 */
/**
 * The permissions something actually CHECKS today (round 41 P6): the roles
 * editor shows only these — a switch that does nothing misleads. The others
 * (threads, reactions, the audit log, tool limits, calls…) come back as their
 * features arrive; a role keeps their bits meanwhile (the editor never drops
 * what it does not show).
 */
export const LIVE_PERMS = new Set([
  'VIEW_ROOM', 'SEND_MESSAGES', 'ATTACH_FILES', 'MANAGE_MESSAGES', 'MANAGE_ROOMS',
  'MANAGE_INVITES', 'KICK', 'BAN', 'MANAGE_ROLES', 'MANAGE_SERVER',
  'USE_ASSISTANTS', 'ADD_ASSISTANTS', 'MANAGE_ASSISTANTS',
  'VIEW_NOTEBOOK', 'EDIT_NOTEBOOK', 'USE_APPS', 'ADMINISTRATOR',
  // Calls (round 46): checked by the host.
  'CONNECT', 'SPEAK', 'VIDEO', 'RING_MEMBERS', 'INVOKE_TOOLS_EXEC', 'SAVE_TO_LIBRARY', 'PUBLISH_APPS',
]);

/** The groups with what is live (`all`: every permission, for later). */
export function permGroups(t, { all = false } = {}) {
  const groups = allPermGroups(t);
  if (all) return groups;
  return groups.map(g => ({ ...g, perms: g.perms.filter(([p]) => LIVE_PERMS.has(p)) })).filter(g => g.perms.length);
}

function allPermGroups(t) {
  return [
    { id: 'rooms', title: t('servers.permGroup.rooms', 'Rooms and messages'), perms: [
      ['VIEW_ROOM', t('servers.permName.VIEW_ROOM', 'See rooms and their messages')],
      ['READ_HISTORY', t('servers.permName.READ_HISTORY', 'Read messages from before joining')],
      ['SEND_MESSAGES', t('servers.permName.SEND_MESSAGES', 'Write in rooms')],
      ['ATTACH_FILES', t('servers.permName.ATTACH_FILES', 'Send photos, files, recordings')],
      ['EMBED_ENTRIES', t('servers.permName.EMBED_ENTRIES', 'Send Library entries as cards')],
      ['ADD_REACTIONS', t('servers.permName.ADD_REACTIONS', 'React to messages')],
      ['CREATE_THREADS', t('servers.permName.CREATE_THREADS', 'Start threads')],
      ['MENTION_ALL', t('servers.permName.MENTION_ALL', 'Notify everyone in a room')],
      ['MANAGE_MESSAGES', t('servers.permName.MANAGE_MESSAGES', 'Delete or pin others\' messages')],
      ['MANAGE_ROOMS', t('servers.permName.MANAGE_ROOMS', 'Create, arrange and delete rooms and spaces')],
    ] },
    { id: 'people', title: t('servers.permGroup.people', 'People and the server'), perms: [
      ['MANAGE_INVITES', t('servers.permName.MANAGE_INVITES', 'Invite people and manage invite links')],
      ['KICK', t('servers.permName.KICK', 'Remove members')],
      ['BAN', t('servers.permName.BAN', 'Ban members')],
      ['MANAGE_ROLES', t('servers.permName.MANAGE_ROLES', 'Create roles and give them out')],
      ['MANAGE_SERVER', t('servers.permName.MANAGE_SERVER', 'Change the name, picture and settings')],
      ['VIEW_AUDIT_LOG', t('servers.permName.VIEW_AUDIT_LOG', 'Read the audit log')],
    ] },
    { id: 'assistants', title: t('servers.permGroup.assistants', 'Assistants'), perms: [
      ['USE_ASSISTANTS', t('servers.permName.USE_ASSISTANTS', 'Ask the server\'s assistants')],
      ['ADD_ASSISTANTS', t('servers.permName.ADD_ASSISTANTS', 'Add their own assistants')],
      ['MANAGE_ASSISTANTS', t('servers.permName.MANAGE_ASSISTANTS', 'Change or remove anyone\'s assistants')],
      ['INVOKE_TOOLS_READ', t('servers.permName.INVOKE_TOOLS_READ', 'Let assistants read the Library and files')],
      ['INVOKE_TOOLS_WRITE', t('servers.permName.INVOKE_TOOLS_WRITE', 'Let assistants write entries and files')],
      ['INVOKE_TOOLS_WEB', t('servers.permName.INVOKE_TOOLS_WEB', 'Let assistants use the web')],
      ['INVOKE_TOOLS_EXEC', t('servers.permName.INVOKE_TOOLS_EXEC', 'Let assistants run code')],
      ['INVOKE_TOOLS_EXTERNAL', t('servers.permName.INVOKE_TOOLS_EXTERNAL', 'Let assistants reach outside services')],
      ['START_TASKS', t('servers.permName.START_TASKS', 'Start background tasks')],
      ['SPEND_BUDGET', t('servers.permName.SPEND_BUDGET', 'Use paid models beyond the budget')],
    ] },
    { id: 'work', title: t('servers.permGroup.work', 'Library and work'), perms: [
      ['VIEW_NOTEBOOK', t('servers.permName.VIEW_NOTEBOOK', 'Read the server\'s Library')],
      ['EDIT_NOTEBOOK', t('servers.permName.EDIT_NOTEBOOK', 'Add and change the server\'s Library')],
      ['VIEW_WORKSPACES', t('servers.permName.VIEW_WORKSPACES', 'Read the server\'s projects')],
      ['EDIT_WORKSPACES', t('servers.permName.EDIT_WORKSPACES', 'Change the server\'s projects')],
      ['RUN_WORKFLOWS', t('servers.permName.RUN_WORKFLOWS', 'Run workflows')],
      ['MANAGE_SCHEDULES', t('servers.permName.MANAGE_SCHEDULES', 'Create and change schedules')],
      ['RUN_COMMANDS', t('servers.permName.RUN_COMMANDS', 'Run commands on connected machines')],
      ['USE_APPS', t('servers.permName.USE_APPS', 'Open the server\'s apps')],
      ['PUBLISH_APPS', t('servers.permName.PUBLISH_APPS', 'Add and change the server\'s apps')],
      ['SAVE_TO_LIBRARY', t('servers.permName.SAVE_TO_LIBRARY', 'Save copies of entries to their own Library')],
    ] },
    { id: 'voice', title: t('servers.permGroup.voice', 'Calls'), perms: [
      ['CONNECT', t('servers.permName.CONNECT', 'Join calls')],
      ['RING_MEMBERS', t('servers.permName.RING_MEMBERS', 'Ring other members into a call')],
      ['SPEAK', t('servers.permName.SPEAK', 'Talk')],
      ['VIDEO', t('servers.permName.VIDEO', 'Share camera and screen')],
      ['MUTE_OTHERS', t('servers.permName.MUTE_OTHERS', 'Mute and move others')],
    ] },
    { id: 'admin', title: t('servers.permGroup.admin', 'Everything'), perms: [
      ['ADMINISTRATOR', t('servers.permName.ADMINISTRATOR', 'Administrator — may do everything, everywhere')],
    ] },
  ];
}
