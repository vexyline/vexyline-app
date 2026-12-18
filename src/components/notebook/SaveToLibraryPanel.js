/**
 * "Save to my Library" (round 43 L1) — in the entry's ⋯ sheet, not a new one:
 * browse YOUR folders (the Move sheet's look), make a new one where you are,
 * and "Save here" puts a copy there. The server's entry stays as it is.
 */
import React from 'react';
import { useSelector } from 'react-redux';
import { store } from '../../store';
import { addFolder } from '../../store/slices/notebookSlice';
import { saveToMyLibrary } from '../../services/server/serverNotebook';
import { generateLocalId } from '../../utils/guestId';
import { notify } from '../../ui/notifyStore';
import { FolderBrowser } from './FolderSheets';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';

const EMPTY = [];

export default function SaveToLibraryPanel({ artifact, server, onDone }) {
  const theme = useTheme();
  const t = useT();
  const all = useSelector(st => st.notebook?.folders || EMPTY);
  const mine = React.useMemo(() => all.filter(f => !f.serverId), [all]);
  const save = (folderId) => {
    const id = saveToMyLibrary(server, artifact.id, folderId);
    const where = folderId ? mine.find(f => f.id === folderId)?.name : t('notebook.folders.top', 'Library');
    notify(id
      ? { kind: 'ok', icon: 'download', text: t('notebook.saveMine.done', 'Saved to {{where}}', { where }) }
      : { kind: 'error', icon: 'alert-triangle', text: t('notebook.saveMine.failed', 'Could not save a copy'), detail: t('notebook.saveMine.noRight', 'Your role in this server may not save its entries to your Library.') });
    onDone?.();
  };
  const create = (name, parentId) => {
    const id = `fld_${generateLocalId()}`;
    store.dispatch(addFolder({ id, name, parentId }));
    return id;
  };
  return (
    <FolderBrowser folders={mine} theme={theme} tr={t} onPick={save} onCreate={create} hereIcon="download"
      title={t('notebook.saveMine.title', 'Save a copy to')} hereLabel={t('notebook.saveMine.here', 'Save here')} />
  );
}
