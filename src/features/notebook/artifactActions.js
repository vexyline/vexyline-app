import React from 'react';
import { hostOfServer, updateFromZip, diffWords } from '../../services/server/projects';
import { can as canDo } from '../../services/server/serverSync';
import { linkHostsOf } from '../../services/server/directory';
import { messageForArtifact } from '../../db/messages';
import { openRoomById } from '../jobs/openJob';
import { store } from '../../store';
import { downloadKind, savedPlace, revealSaved } from '../../services/media/save';
import { requestExport3d } from '../../services/model3d/exportRequests';
import { entryCaps } from './entryCaps';
import { addArtifact } from '../../store/slices/notebookSlice';
import { skillFromText } from '../../services/skills/guides';
import ConfirmDialogService from '../../components/ui/ConfirmDialogService';
import { notify } from '../../ui/notifyStore';
import { startHostTask } from '../../services/server/hostRuns';
import { listFiles } from '../../services/workspace/storage';
import { pushWorkspace } from '../../services/server/notebookSync';
import { serverText } from '../../services/server/protocol';
import { canPutOnline, wayHere } from '../../services/server/sites';
import { canReport, openReport } from '../../services/moderation/report';
import { openProject } from '../../components/projects/ProjectSheetHost';

const cloudId = () => (store.getState().instances?.list || []).find(h => h.mode === 'hosted')?.id || null;

/** How an entry goes online, remembered a few seconds (menus ask often). */
const ways = new Map();
function cachedWay(a) {
  const k = `${a.id}|${a.updatedAt || ''}`;
  const hit = ways.get(k);
  if (hit && Date.now() - hit.at < 10000) return hit.way;
  let way = null;
  try { way = wayHere(a); } catch { way = null; }
  ways.set(k, { way, at: Date.now() });
  return way;
}

// Round 87: a link to ANY entry (an app once it is published) — not to one you are only looking at.
export const linkable = (a) => !!a && !a.previewing && !a.sharedFrom && !a.writing;
const serverOfEntry = (a) => (store.getState().contacts?.servers || []).find(x => x.id === a.serverId) || null;
/** Hosts that keep this phone's Library (so a project's files are there). */
/** A Bevy project: said so by the app, or a Cargo.toml at the root. */
const isGameProject = (a) => a.engine === 'bevy' || (() => { try { return listFiles(a.workspaceId).some(f => f.path === 'Cargo.toml'); } catch { return false; } })();
/** A workspace of a server's Library that its host can run with containers. */
const isContainersProject = (a) => a?.type === 'workspace' && !!a.serverId && !!hostOfServer(store.getState(), a.serverId);
const syncingHosts = () => (store.getState().instances?.list || []).filter(x => x.notebookSync);

/** Entries made of text that can become a skill. */
const TEXTUAL = new Set(['report', 'document', 'summary', 'note', 'transcript']);
/**
 * Artifact action registry. Mirrors ROOM_ACTIONS: descriptors, not JSX, so
 * the sheet component never changes when the action list grows.
 *
 * ctx: { artifact, plainText, t, dispatch, navigation,
 *        ui: { confirm, share, copy, close } }
 */
export const ARTIFACT_ACTIONS = [
  {
    // A server's entry → a copy in YOUR Library, a folder chosen in the sheet (round 43 L1).
    id: 'saveMine',
    icon: 'download',
    section: 'primary',
    label: (c) => c.t('notebook.saveMine.action', 'Save to my Library'),
    // Shown for every server entry (round 51); a role without the right hears why when it saves.
    visible: (c) => !!c.artifact.serverId && !!serverOfEntry(c.artifact),
    panel: (c, p) => {
      const SaveToLibraryPanel = require('../../components/notebook/SaveToLibraryPanel').default;   // eslint-disable-line global-require
      return <SaveToLibraryPanel key="saveMine" artifact={c.artifact} server={serverOfEntry(c.artifact)} onDone={p.close} />;
    },
  },
  {
    id: 'info',
    icon: 'info',
    section: 'primary',
    label: (c) => c.t('notebook.actions.info', 'Details'),
    // After this sheet has closed: two native Modals opening together left
    // the info sheet unseen.
    run: (c) => { c.ui.close(); setTimeout(() => c.ui.openInfo(), 300); },
  },
  {
    id: 'forward',
    icon: 'corner-up-right',
    section: 'primary',
    label: (c) => c.t('notebook.actions.forward', 'Forward'),
    visible: (c) => !!c.ui.forward,
    run: (c) => { c.ui.close(); setTimeout(() => c.ui.forward(), 300); },
  },
  {
    id: 'access',
    icon: 'lock',
    section: 'primary',
    label: (c) => c.t('notebook.actions.access', 'Who can see this'),
    visible: (c) => !!c.ui.access,
    run: (c) => { c.ui.close(); setTimeout(() => c.ui.access(), 300); },
  },
  {
    id: 'speak',
    icon: 'volume-2',
    section: 'primary',
    label: (c) => c.t('notebook.actions.speak', 'Speak'),
    // Text entries only; read without markdown or code (speechText).
    visible: (c) => entryCaps(c.artifact).text && !!c.plainText && !!c.ui.speak,
    run: (c) => { c.ui.close(); c.ui.speak(); },
  },
  {
    id: 'copy',
    icon: 'copy',
    section: 'primary',
    label: (c) => c.t('notebook.actions.copy', 'Copy content'),
    visible: (c) => entryCaps(c.artifact).text && !!c.plainText,
    run: (c) => { c.ui.copy(c.plainText); c.ui.close(); },
  },
  {
    // ONE Share. A file (photo, recording, video, imported file) is shared as
    // it is; otherwise the ways that fit open inside the sheet: as text, as a
    // .md file, as an .html page (apps).
    id: 'share',
    icon: 'share-2',
    section: 'primary',
    label: (c) => c.t('notebook.actions.share', 'Share'),
    visible: (c) => shareWays(c).length > 0,
    // Round 88: a single way that is a PANEL ("Share a link" — an app, a 3D scene) opens as one
    // choice: it had no run, so Share did nothing at all.
    children: (c) => { const w = shareWays(c); return w.length > 1 || w[0]?.panel ? w : null; },
    run: (c) => shareWays(c)[0]?.run?.(c),
  },
  {
    // Photos to the gallery, audio as a file, reports as .md.
    id: 'download',
    icon: 'download',
    section: 'primary',
    label: (c) => (downloadKind(c.artifact) === 'gallery' ? c.t('notebook.actions.saveToGallery', 'Save to gallery')
      : downloadKind(c.artifact) === 'markdown' ? c.t('notebook.actions.downloadMd', 'Download as .md')
        : downloadKind(c.artifact) === 'html' ? c.t('notebook.actions.downloadHtml', 'Download as .html') : c.t('notebook.actions.download', 'Download')),
    visible: (c) => !!downloadKind(c.artifact) && !!c.ui.downloadEntry,
    run: (c) => { c.ui.close(); setTimeout(() => c.ui.downloadEntry(c.artifact), 300); },
  },
  {
    // Round 132: a picture this computer saved before (the desktop app) → shown in its folder.
    id: 'reveal',
    icon: 'folder',
    section: 'primary',
    label: (c) => c.t('media.showInFolder', 'Show in folder'),
    visible: (c) => downloadKind(c.artifact) === 'gallery' && !!savedPlace(c.artifact.uri),
    run: (c) => { c.ui.close(); revealSaved(c.artifact.uri).catch(() => {}); },
  },
  {
    // A workspace leaves as a .zip, a workflow as its Markdown file.
    id: 'export',
    icon: 'upload',
    section: 'primary',
    label: (c) => (entryCaps(c.artifact).zip ? (c.artifact.type === 'app' ? c.t('notebook.actions.exportProject', 'Export the project as .zip') : c.t('notebook.actions.exportZip', 'Export as .zip'))
      : c.t('notebook.actions.exportFile', 'Export as file')),
    visible: (c) => (entryCaps(c.artifact).zip || entryCaps(c.artifact).exportFile) && !!c.ui.exportEntry,
    run: (c) => { c.ui.close(); setTimeout(() => c.ui.exportEntry(c.artifact), 300); },
  },
  {
    // A 3D model (round 80): Export with a format and its options, in the viewer's own sheet.
    id: 'export3d',
    icon: 'upload',
    section: 'primary',
    label: (c) => c.t('notebook.actions.export3d', 'Export…'),
    visible: (c) => entryCaps(c.artifact).export3d,
    run: (c) => { c.ui.close(); setTimeout(() => requestExport3d(c.artifact.id), 300); },
  },
  {
    // An app's own settings (icon, permissions, data, screen, developer) —
    // from the Notebook row's menu and from the entry's ⋮ alike.
    id: 'appSettings',
    icon: 'sliders',
    section: 'primary',
    label: (c) => c.t('notebook.actions.appSettings', 'App settings'),
    visible: (c) => c.artifact.type === 'app' && !!c.navigation,
    run: (c) => {
      c.ui.close();
      const params = { artifactId: c.artifact.id, appSheet: 'settings', appSheetAt: Date.now() };
      setTimeout(() => {
        if (c.ui.openAppSheet) c.ui.openAppSheet('settings');
        else c.navigation.navigate('Artifact', params);
      }, 250);
    },
  },
  {
    // A skill: its own editor (round 36 K3).
    id: 'editSkill',
    icon: 'edit-3',
    section: 'primary',
    label: (c) => c.t('notebook.actions.editSkill', 'Edit skill'),
    visible: (c) => c.artifact.type === 'skill' && !!c.navigation,
    run: (c) => { c.ui.close(); setTimeout(() => c.navigation.navigate('SkillEdit', { artifactId: c.artifact.id }), 250); },
  },
  {
    // A report / document / note → a skill (round 36 K4): a NEW skill entry
    // with its text as the guidance; the original stays.
    id: 'toSkill',
    icon: 'award',
    section: 'primary',
    label: (c) => c.t('notebook.actions.toSkill', 'Convert to skill'),
    visible: (c) => TEXTUAL.has(c.artifact.type) && !!c.plainText && !!c.navigation,
    run: (c) => {
      c.ui.close();
      const id = `skill_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      store.dispatch(addArtifact({
        id, type: 'skill', title: c.artifact.title || c.t('settings.skills.newTitle', 'New skill'), content: skillFromText(c.artifact.title, c.plainText),
        createdAt: new Date().toISOString(), derivedFrom: c.artifact.id, ...(c.artifact.serverId ? { serverId: c.artifact.serverId } : {}),
      }));
      setTimeout(() => c.navigation.navigate('SkillEdit', { artifactId: id }), 250);
    },
  },
  {
    // A project → a coding task ON THE HOST (round 37 H4): its files go up,
    // the host's worker changes them, the new version syncs back. Jobs shows it.
    id: 'hostTask',
    icon: 'cpu',
    section: 'primary',
    label: (c) => c.t('notebook.actions.hostTask', 'Run a task on my host'),
    // Round 78: not offered any more — work on projects happens with assistants, in rooms (ask an
    // assistant that answers on your host). Kept for links and tests.
    visible: () => false,
    run: (c) => {
      c.ui.close();
      const inst = syncingHosts()[0];
      setTimeout(() => ConfirmDialogService.show({
        title: c.t('notebook.hostTask.title', 'A task on {{host}}', { host: inst.name }),
        message: c.t('notebook.hostTask.body', 'Say what to change in "{{name}}". Your host works on it in the background — this phone may sleep; the changed files come back here.', { name: c.artifact.title || '' }),
        input: { placeholder: c.t('notebook.hostTask.placeholder', 'e.g. add a dark mode toggle'), maxLength: 4000 },
        confirmLabel: c.t('notebook.hostTask.start', 'Start'),
        onConfirm: async (prompt) => {
          if (!String(prompt || '').trim()) return;
          try {
            await pushWorkspace(inst.id, c.artifact.workspaceId);
            await startHostTask(inst.id, { workspace: c.artifact.workspaceId, prompt: String(prompt).trim() });
            notify({ kind: 'ok', icon: 'cpu', text: c.t('notebook.hostTask.started', 'Started on {{host}} — follow it in Jobs', { host: inst.name }) });
          } catch (e) { notify({ kind: 'error', icon: 'alert-triangle', text: serverText(e) }); }
        },
      }), 300);
    },
  },
  {
    // PUT ONLINE (round 81, asked for): an app or a website project at its own address, from its
    // own sheet — files only, on Vexyline Cloud or a host of yours (components/apps/PutOnlineSheet).
    // Round 90: ONE "Go online" — files (a website) or containers (a project), on Vexyline Cloud or a
    // host of yours; once it is online, "Online — where it runs" opens what runs it.
    id: 'putOnline',
    icon: 'globe',
    section: 'primary',
    label: (c) => (c.artifact.online?.url ? c.t('notebook.actions.onlineWhere', 'Online — where it runs') : c.t('notebook.actions.goOnline', 'Go online')),
    // Round 91: only what can really go online (a page, a built game, a site, containers) — or is.
    visible: (c) => !!c.ui.openOnline && (!!c.artifact.online?.url || ((canPutOnline(c.artifact) || isContainersProject(c.artifact)) && !!cachedWay(c.artifact))),
    run: (c) => {
      c.ui.close();
      const on = c.artifact.online;
      // A project with containers: its page (state, address, logs, stop).
      if (on?.kind === 'project') {
        setTimeout(() => openProject({ instanceId: on.instanceId, serverId: on.server || c.artifact.serverId || null, entryId: c.artifact.id, entryTitle: c.artifact.title || null, projectId: on.id || null }), 250);
        return;
      }
      // A site (or not online yet): its sheet — the address, Update, Take offline.
      setTimeout(() => c.ui.openOnline(), 250);
    },
  },
  {
    // HOST ON THE WEB (round 64): a project of a server's Library runs on its host — its own
    // address, your domains (screens/servers/ProjectsScreen.js). A personal project goes to a
    // server first ("Send to a server…"), so the host has its files.
    id: 'hostWeb',
    icon: 'globe',
    section: 'primary',
    label: (c) => c.t('notebook.actions.hostWeb', 'Run with containers'),
    // Round 90: inside Go online (its sheet leads there) — kept for links and tests.
    visible: () => false,
    run: (c) => {
      c.ui.close();
      const instanceId = hostOfServer(store.getState(), c.artifact.serverId);
      setTimeout(() => openProject({ instanceId, serverId: c.artifact.serverId, entryId: c.artifact.id, entryTitle: c.artifact.title || null }), 250);
    },
  },
  {
    // A NEWER .ZIP (round 64): the project in a server's Library updated from a .zip made elsewhere
    // (Claude Code, a computer) — the host unpacks it, the phones get the changed files.
    id: 'zipUpdate',
    icon: 'upload',
    section: 'primary',
    label: (c) => c.t('notebook.actions.zipUpdate', 'Update from a newer .zip'),
    visible: (c) => c.artifact.type === 'workspace' && !!c.artifact.serverId && !!hostOfServer(store.getState(), c.artifact.serverId),
    run: async (c) => {
      c.ui.close();
      const instanceId = hostOfServer(store.getState(), c.artifact.serverId);
      try {
        const DocumentPicker = require('expo-document-picker');   // eslint-disable-line global-require
        const pick = await DocumentPicker.getDocumentAsync({ type: ['application/zip', 'application/x-zip-compressed', 'application/octet-stream'], copyToCacheDirectory: true });
        const file = pick?.assets?.[0];
        if (pick?.canceled || !file?.uri) return;
        notify({ kind: 'info', icon: 'upload', text: c.t('notebook.zipUpdate.sending', 'Sending the .zip…') });
        const r = await updateFromZip(instanceId, c.artifact.serverId, c.artifact.id, file.uri);
        notify({ kind: 'ok', icon: 'check', text: c.t('notebook.zipUpdate.done', 'Updated: {{what}}', { what: diffWords(r?.diff, c.t) }) });
      } catch (e) { notify({ kind: 'error', icon: 'alert-triangle', text: serverText(e) }); }
    },
  },
  {
    // HISTORY (round 161): every change to a project of a server's Library — who, when, which lines —
    // and its branches (copies changed apart from the live project, merged back line by line). Anyone
    // who may read the Library sees it; bringing a version back or merging is for who may change it.
    id: 'history',
    icon: 'clock',
    section: 'primary',
    label: (c) => c.t('history.action', 'History'),
    visible: (c) => !!c.navigation && !!c.artifact.serverId && (c.artifact.type === 'workspace' || c.artifact.type === 'app') && !!serverOfEntry(c.artifact) && !c.artifact.previewing,
    run: (c) => {
      c.ui.close();
      setTimeout(() => c.navigation.navigate('ProjectHistory', { serverId: c.artifact.serverId, entryId: c.artifact.id, title: c.artifact.title || null }), 250);
    },
  },
  {
    // BUILD (round 39 G3): one action for a game project, always shown — the
    // sheet lists every host and machine, with why one cannot (premium on a
    // hosted service, builds off on a host), and release / debug.
    id: 'build',
    icon: 'package',
    section: 'primary',
    label: (c) => c.t('notebook.actions.build', 'Build'),
    visible: (c) => !!c.artifact.workspaceId && isGameProject(c.artifact),
    run: (c) => { c.ui.close(); setTimeout(() => c.ui.openBuild?.(), 250); },
  },
  {
    id: 'openRoom',
    icon: 'message-square',
    section: 'primary',
    label: (c) => c.t('notebook.actions.openRoom', 'Open room'),
    // Text entries show "Convert to skill" instead (round 36 K4).
    visible: (c) => !!c.artifact.roomId && !TEXTUAL.has(c.artifact.type),
    run: (c) => {
      c.ui.close();
      const a = c.artifact;
      const go = (mid) => openRoomById(c.navigation, store, a.roomId, { focusMessageId: mid || null });
      if (a.messageId) go(a.messageId); else messageForArtifact(a.roomId, a.id).then(go);
    },
  },
  {
    // Round 93: someone else's app from app search, on Vexyline Cloud → its staff.
    id: 'report',
    icon: 'flag',
    section: 'danger',
    danger: true,
    label: (c) => c.t('report.title.app', 'Report this app'),
    visible: (c) => !!c.artifact.publishedFrom?.id && canReport({ instanceId: c.artifact.publishedFrom.instanceId || cloudId() }),
    run: (c) => {
      c.ui.close();
      const p = c.artifact.publishedFrom;
      setTimeout(() => openReport({ kind: 'entry', target: p.id, instanceId: p.instanceId || cloudId(), title: c.artifact.title }), 300);
    },
  },
  {
    id: 'delete',
    icon: 'trash-2',
    section: 'danger',
    danger: true,
    label: (c) => c.t('notebook.actions.delete', 'Delete'),
    run: (c) => c.ui.confirm({
      title: c.t('notebook.actions.deleteTitle', 'Delete this artifact?'),
      // Round 95 — "what happens when deleting a workspace that is hosted as a project?" Said before.
      message: c.artifact.online?.kind === 'project'
        ? c.t('notebook.actions.deleteHosted', 'This workspace runs online as a project. The project keeps running and keeps its data, but it can no longer be updated or started again from these files. To stop it, open Projects. This cannot be undone.')
        : c.artifact.serverId
          ? c.t('notebook.actions.deleteServer', 'It is deleted from the server\'s Library for every member, forever. This cannot be undone.')
          : c.t('notebook.actions.deleteBody', 'This cannot be undone.'),
      confirmLabel: c.t('common.delete', 'Delete'),
      destructive: true,
      onConfirm: () => c.deleteArtifact(),
    }),
  },
];

/**
 * Descriptors → ready actions with the context BOUND into run(). ActionSheet
 * calls `a.run()` with no arguments, so an unbound descriptor threw
 * ("cannot read property 'ui' of undefined") the moment one was tapped.
 */
/**
 * Round 90 ("apps settings and some other actions are not available to users who don't have rights
 * on app"): what changes an entry — its settings, who sees it, putting it online, building,
 * deleting — is for whoever may change it. A preview (from search or a link) is nobody's here yet;
 * a server's entry needs the right to change its Library. Pure — tested.
 */
export const CHANGES_IT = new Set(['access', 'appSettings', 'editSkill', 'toSkill', 'putOnline', 'hostWeb', 'zipUpdate', 'build', 'hostTask', 'delete']);
export function mayChange(a, server = null) {
  if (!a || a.previewing) return false;
  if (a.serverId) return !!server && canDo(server, 'EDIT_NOTEBOOK');
  return true;
}
/** Someone else's app kept in your Library (round 92: "other users must not see app settings"): a
 *  published app added from search, or one opened from a link. Yours to remove, not to change. */
export const foreignCopy = (a) => !!a && !!(a.publishedFrom || a.sharedFrom);
export function resolveArtifactActions(ctx, list = ARTIFACT_ACTIONS) {
  const mine = mayChange(ctx.artifact, ctx.artifact?.serverId ? serverOfEntry(ctx.artifact) : null);
  const foreign = foreignCopy(ctx.artifact);
  return list
    .filter(a => mine || !CHANGES_IT.has(a.id))
    .filter(a => !foreign || !CHANGES_IT.has(a.id) || a.id === 'delete')
    .filter(a => (a.visible ? a.visible(ctx) : true))
    .map(a => ({
      ...a,
      resolvedLabel: typeof a.label === 'function' ? a.label(ctx) : a.label,
      run: () => a.run(ctx),
      children: a.children ? (a.children(ctx) || null)?.map(ch => ({ ...ch, run: () => ch.run?.(ctx), panel: ch.panel ? (p) => ch.panel(ctx, p) : null })) || null : null,
      // Its own view inside the sheet (round 43 L1 / P3).
      panel: a.panel ? (p) => a.panel(ctx, p) : null,
    }));
}

/** The ways this entry can be shared (one → no sub-menu). */
function shareWays(c) {
  const caps = entryCaps(c.artifact);
  const out = [];
  // A link anyone can open (round 43 P3; round 87: any entry, on its page in the web app).
  const inst = linkable(c.artifact) ? (linkHostsOf(c.artifact)[0] || null) : null;
  if (inst) {
    out.unshift({
      id: 'shareLink', icon: 'link', resolvedLabel: c.t('share.link.action', 'Share a link'),
      panel: (x) => {
        const ShareLinkPanel = require('../../components/notebook/ShareLinkPanel').default;   // eslint-disable-line global-require
        return <ShareLinkPanel key="shareLink" artifact={x.artifact} instanceId={inst} />;
      },
    });
  }
  if (caps.file) out.push({ id: 'shareFile', icon: 'share-2', resolvedLabel: c.t('notebook.actions.shareFile', 'Send the file'), run: (x) => { x.ui.share(x.plainText); x.ui.close(); } });
  if (!caps.file && caps.text && c.plainText) out.push({ id: 'shareText', icon: 'type', resolvedLabel: c.t('notebook.actions.shareText', 'Share as text'), run: (x) => { x.ui.share(x.plainText); x.ui.close(); } });
  if (caps.shareMd && c.ui.shareAs) out.push({ id: 'shareMd', icon: 'file-text', resolvedLabel: c.t('notebook.actions.shareMd', 'Share as .md file'), run: (x) => { x.ui.close(); setTimeout(() => x.ui.shareAs(x.artifact, 'md'), 300); } });
  if (caps.shareHtml && c.ui.shareAs) out.push({ id: 'shareHtml', icon: 'globe', resolvedLabel: c.t('notebook.actions.shareHtml', 'Share as .html'), run: (x) => { x.ui.close(); setTimeout(() => x.ui.shareAs(x.artifact, 'html'), 300); } });
  return out;
}

export const SECTION_ORDER = ['primary', 'danger'];
