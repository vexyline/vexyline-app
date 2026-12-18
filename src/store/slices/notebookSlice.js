import { createSlice } from '@reduxjs/toolkit';

const initialState = {
  artifacts: [],
  // Folders: { id, name, access?, parentId? } — a tree (features/notebook/folderTree);
  // entries point at one with folderId.
  folders: [],
  loading: false,
};

const notebookSlice = createSlice({
  name: 'notebook',
  initialState,
  reducers: {
    addFolder(state, { payload }) {
      if (!state.folders) state.folders = [];
      if (state.folders.some(f => f.id === payload.id)) return;
      state.folders.push({ id: payload.id, name: String(payload.name || 'Folder').slice(0, 60), access: payload.access || null, parentId: payload.parentId || null, ...(payload.serverId ? { serverId: payload.serverId } : {}) });
    },
    /** Put a folder inside another (null: at the top) — never inside itself. */
    moveFolder(state, { payload: { id, parentId } }) {
      const all = state.folders || [];
      const f = all.find(x => x.id === id);
      if (!f) return;
      let cur = parentId ? all.find(x => x.id === parentId) : null;
      const seen = new Set();
      while (cur && !seen.has(cur.id)) { if (cur.id === id) return; seen.add(cur.id); cur = all.find(x => x.id === cur.parentId); }
      f.parentId = parentId || null;
    },
    renameFolder(state, { payload: { id, name } }) {
      const f = (state.folders || []).find(x => x.id === id);
      if (f) f.name = String(name || f.name).slice(0, 60);
    },
    setFolderAccess(state, { payload: { id, access } }) {
      const f = (state.folders || []).find(x => x.id === id);
      if (f) f.access = access || null;
    },
    /** Delete a folder; its entries and subfolders move up to where it was. */
    removeFolder(state, { payload: id }) {
      const gone = (state.folders || []).find(x => x.id === id);
      const up = gone?.parentId || null;
      state.folders = (state.folders || []).filter(x => x.id !== id);
      state.folders.forEach((f) => { if (f.parentId === id) f.parentId = up; });
      state.artifacts.forEach((a) => { if (a.folderId === id) a.folderId = up; });
    },
    /** Move entries into a folder (folderId null = out of any folder). */
    moveToFolder(state, { payload: { ids, folderId } }) {
      const set = new Set(ids || []);
      state.artifacts.forEach((a) => { if (set.has(a.id)) a.folderId = folderId || null; });
    },
    setArtifacts(state, action) {
      state.artifacts = action.payload;
    },
    addArtifact(state, action) {
      // Round 90: one entry per id, always — adding one that is here already updates it (a second
      // copy under the same id was a duplicate in the Library and a conflict on the host).
      const p = action.payload;
      const have = p?.id ? state.artifacts.find(x => x.id === p.id) : null;
      if (have) { Object.assign(have, p); return; }
      state.artifacts.unshift(p);
    },
    /** Merge fields into one artifact (a document still being written). */
    patchArtifact(state, { payload: { id, ...fields } }) {
      const a = state.artifacts.find(x => x.id === id);
      if (a) Object.assign(a, fields);
    },
    removeArtifacts(state, { payload: ids }) {
      const drop = new Set(ids);
      state.artifacts = state.artifacts.filter(a => !drop.has(a.id));
    },
    setLoading(state, action) {
      state.loading = action.payload;
    },
  },
});

export const removeArtifact = (id) => removeArtifacts([id]);

export const {
  addFolder, renameFolder, setFolderAccess, removeFolder, moveToFolder, moveFolder,
  setArtifacts,
  addArtifact,
  patchArtifact,
  removeArtifacts,
  setLoading,
} = notebookSlice.actions;

export default notebookSlice.reducer;
