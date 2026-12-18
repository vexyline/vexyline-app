/**
 * The per-row menu in the notebook list. A plain function over handlers, so
 * adding an action is an entry here and never a branch in the screen.
 * Every action closes the sheet first: a confirm dialog or a navigation
 * landing on top of a closing sheet is what leaves stray Modal windows behind.
 */
import { entryCaps } from './entryCaps';
import { downloadKind } from '../../services/media/save';

export const ROW_ACTION_SECTIONS = ['primary', 'danger'];

export function buildRowActions(a, { tr, close, open, openInfo, copy, share, select, remove, forward, move, exportEntry, shareAs, download, openAppSettings, access, saveMine = null, canChange = true }) {
  const caps = entryCaps(a);
  // Round 92 ("other users must not see app settings"): someone else's app kept here (added from
  // search, opened from a link) or a server's entry you may not change → no settings, no "who sees it".
  const foreign = !!(a.publishedFrom || a.sharedFrom || a.previewing);
  const changes = canChange && !foreign;
  const dk = downloadKind(a);
  const shareWays = [
    ...(caps.file ? [{ id: 'shareFile', icon: 'share-2', resolvedLabel: tr('common.share', 'Share'), run: () => { close(); setTimeout(() => share([a.id]), 280); } }] : []),
    ...(!caps.file && caps.text ? [{ id: 'shareText', icon: 'type', resolvedLabel: tr('notebook.actions.shareText', 'Share as text'), run: () => { close(); setTimeout(() => share([a.id]), 280); } }] : []),
    ...(caps.shareMd && shareAs ? [{ id: 'shareMd', icon: 'file-text', resolvedLabel: tr('notebook.actions.shareMd', 'Share as .md file'), run: () => { close(); setTimeout(() => shareAs(a, 'md'), 280); } }] : []),
    ...(caps.shareHtml && shareAs ? [{ id: 'shareHtml', icon: 'globe', resolvedLabel: tr('notebook.actions.shareHtml', 'Share as .html'), run: () => { close(); setTimeout(() => shareAs(a, 'html'), 280); } }] : []),
  ];
  // Quick actions run at once. Ones that open something else (the system
  // share sheet, another sheet) wait for this sheet to finish closing: two
  // at once made the share dialog misbehave and felt slow.
  const run = fn => () => { close(); fn(); };
  const after = fn => () => { close(); setTimeout(fn, 280); };
  return [
    {
      id: 'open', icon: 'maximize-2', section: 'primary',
      resolvedLabel: tr('notebook.actions.open', 'Open'),
      run: run(() => open(a.id)),
    },
    // An app: straight to its settings (they open over the app).
    ...(a.type === 'app' && openAppSettings && changes ? [{
      id: 'appSettings', icon: 'sliders', section: 'primary',
      resolvedLabel: tr('notebook.actions.appSettings', 'App settings'),
      run: run(() => openAppSettings(a.id)),
    }] : []),
    // A workspace (or an app's project) leaves as a .zip, a workflow as its file.
    ...((caps.zip || caps.exportFile) && exportEntry ? [{
      id: 'export', icon: 'upload', section: 'primary',
      resolvedLabel: caps.zip ? (a.type === 'app' ? tr('notebook.actions.exportProject', 'Export the project as .zip') : tr('notebook.actions.exportZip', 'Export as .zip'))
        : tr('notebook.actions.exportFile', 'Export as file'),
      run: after(() => exportEntry(a)),
    }] : []),
    // A server's entry (round 51): a copy in YOUR Library, from its ⋯ too.
    ...(a.serverId && saveMine ? [{
      id: 'saveMine', icon: 'download', section: 'primary',
      resolvedLabel: tr('notebook.saveMine.action', 'Save to my Library'),
      run: run(() => saveMine(a)),
    }] : []),
    {
      id: 'info', icon: 'info', section: 'primary',
      resolvedLabel: tr('notebook.actions.info', 'Details'),
      run: after(() => openInfo(a.id)),
    },
    ...(caps.text ? [{
      id: 'copy', icon: 'copy', section: 'primary',
      resolvedLabel: tr('notebook.actions.copy', 'Copy content'),
      run: run(() => copy(a.id)),
    }] : []),
    // ONE Share; when there is more than one way, they open in the sheet.
    ...(shareWays.length ? [{
      id: 'share', icon: 'share-2', section: 'primary',
      resolvedLabel: tr('common.share', 'Share'),
      children: shareWays.length > 1 ? shareWays : null,
      run: shareWays[0].run,
    }] : []),
    ...(dk && download ? [{
      id: 'download', icon: 'download', section: 'primary',
      resolvedLabel: dk === 'gallery' ? tr('notebook.actions.saveToGallery', 'Save to gallery')
        : dk === 'markdown' ? tr('notebook.actions.downloadMd', 'Download as .md')
          : dk === 'html' ? tr('notebook.actions.downloadHtml', 'Download as .html') : tr('notebook.actions.download', 'Download'),
      run: after(() => download(a)),
    }] : []),
    ...(move ? [{
      id: 'move', icon: 'folder', section: 'primary',
      resolvedLabel: tr('notebook.folders.moveShort', 'Move'),
      run: after(() => move(a.id)),
    }] : []),
    ...(access && changes ? [{
      id: 'access', icon: 'eye', section: 'primary',
      resolvedLabel: tr('notebook.actions.access', 'Who can see this'),
      run: after(() => access(a.id)),
    }] : []),
    ...(forward ? [{
      id: 'forward', icon: 'corner-up-right', section: 'primary',
      resolvedLabel: tr('notebook.actions.forward', 'Forward'),
      run: after(() => forward(a.id)),
    }] : []),
    {
      id: 'select', icon: 'check-square', section: 'primary',
      resolvedLabel: tr('notebook.actions.select', 'Select'),
      run: run(() => select(a.id)),
    },
    ...(canChange || foreign ? [{
      id: 'delete', icon: 'trash-2', section: 'danger', danger: true,
      resolvedLabel: tr('notebook.actions.delete', 'Delete'),
      // The confirm opens AT ONCE over the open sheet (waiting for the sheet to
      // close first was slow); the sheet closes when you answer.
      run: () => remove([a.id], { onDone: close, onCancel: close }),
    }] : []),
  ];
}
