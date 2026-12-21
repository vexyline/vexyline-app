import { saveToGallery, downloadEntry, shareEntryFile } from '../../services/media/save';
import { afterInteractions } from '../../utils/afterInteractions';
import { savedNotice, notice } from '../../ui/notice';
/**
 * Notebook — artifacts plus the jobs that will become artifacts.
 *
 * This screen wires; it does not compute. Rows, header, filters and empty
 * states are components; filter state, commands and the row menu live in
 * features/notebook.
 *
 * Long-running work (TTS, ingestion, research) surfaces in the JobsDock above
 * the list, never as a blocked chat turn: the list is output, the dock is
 * pending output.
 *
 * SELECTION lives in createSelectionStore, outside React. Cards subscribe
 * per id and the header subscribes to the count, so one tap re-renders one
 * card and the bar, not this screen.
 */
import Animated, { useAnimatedStyle, useDerivedValue } from 'react-native-reanimated';
import { BAR_H } from '../../features/rooms/constants';
import { GestureDetector } from 'react-native-gesture-handler';
import { useCollapsibleBar } from '../../features/rooms/useCollapsibleBar';
import { formatNumber } from '../../utils/format';
import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { setBrowseOrder } from '../../features/notebook/browseOrder';
import { View, Text, StyleSheet, Keyboard, BackHandler, Pressable } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import Skeleton from '../../components/ui/Skeleton';
import { ROW_H as ARTIFACT_ROW_H } from '../../components/notebook/ArtifactCard';
import { useDispatch, useSelector, useStore } from 'react-redux';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import { useSearchKeys } from '../../services/shortcuts/useSearchKeys';

import { useTheme } from '../../theme';
import { useTranslation } from '../../i18n';
import useScreenInsets, { LIST_END_GAP } from '../../navigation/useScreenInsets';
import { useSpace, getSpace, useSpaceIdNow, useSpaceId } from '../../features/servers/spaceStore';
import { can } from '../../services/server/serverSync';
import { pullServerNotebook, tagForServer, saveToMyLibrary } from '../../services/server/serverNotebook';
import SendToServerSheet from '../../components/notebook/SendToServerSheet';

import ActionSheet from '../../components/ui/ActionSheet';
import DockedPlayerBar from '../../components/audio/DockedPlayerBar';
import JobsDock from '../../components/jobs/JobsDock';
import AgentLivePill from '../../components/agents/AgentLivePill';
import { useHostDockRows } from '../../components/jobs/HostJobs';
import FolderBar from '../../components/notebook/FolderBar';
import { warmNotebookGraph } from '../../services/notebookGraph';
import { FolderNameSheet, FolderPickerSheet, FolderActionsSheet } from '../../components/notebook/FolderSheets';
import GraphView, { SkiaWarmup } from '../../components/notebook/GraphView';
import FabButton from '../../components/rooms/FabButton';
import ContextMenu from '../../components/ui/ContextMenu';
import { inScope } from '../../services/server/notebookSync';
import { importFiles, exportWorkspace, exportWorkflow, exportMany, saveFileExport } from '../../services/workspace/transfer';
import { copyImagesToWorkspace, exportImagesZip } from '../../services/media/imageTransfer';
import { ensureOwnWorkspace } from '../../services/files/assistantFiles';
import { fileUriForWrite as fileUriOf } from '../../services/workspace/storage';
import AccessSheet from '../../components/notebook/AccessSheet';
import { addFolder, renameFolder, setFolderAccess, removeFolder, moveToFolder, moveFolder, patchArtifact } from '../../store/slices/notebookSlice';
import { treeCounts } from '../../features/notebook/folderTree';
import { usePickRequest, finishPick } from '../../features/notebook/pickRequest';
import { useSelectionCount } from '../../features/room/selectionStore';
import ArtifactInfoSheet from '../../components/notebook/ArtifactInfoSheet';
import ForwardSheet from '../../components/notebook/ForwardSheet';
import { forwardArtifact } from '../../features/notebook/forward';
import { openRoomById } from '../../features/jobs/openJob';
import { notifyForwarded } from '../../features/notebook/forwardNotice';
import { notify } from '../../ui/notifyStore';
import { messageForArtifact } from '../../db/messages';
import { artifactKind } from '../../features/notebook/artifactKind';
import { search as searchIndex } from '../../services/rag/retrieve';

/** Lower-cased text of an entry for in-memory search (whatever it carries). */
const textCache = new WeakMap();
function artifactSearchText(a) {
  let t = textCache.get(a);
  if (t != null) return t;
  const parts = [a.content, a.text, a.preview, a.speaker, a.fileName, a.description];
  t = parts.map(v => (typeof v === 'string' ? v : v ? JSON.stringify(v) : '')).join(' ').toLowerCase().slice(0, 200000);
  textCache.set(a, t);
  return t;
}
import ArtifactCard, { ArtifactSeparator, getItemLayout } from '../../components/notebook/ArtifactCard';
import NotebookHeader from '../../components/notebook/NotebookHeader';
import ActiveFilterChips from '../../components/notebook/ActiveFilterChips';
import NotebookFilterSheet from '../../components/notebook/NotebookFilterSheet';
import { NotebookEmpty, NotebookNoMatches } from '../../components/notebook/NotebookEmpty';

import { SelectionContext, createSelectionStore } from '../../features/room/selectionStore';
import FastList from '../../components/ui/FastList';
import { useNotebookFilters } from '../../features/notebook/useNotebookFilters';
import { useArtifactCommands } from '../../features/notebook/useArtifactCommands';
import { buildRowActions, ROW_ACTION_SECTIONS } from '../../features/notebook/rowActions';
import { mayChange } from '../../features/notebook/artifactActions';
import { meantToRemove } from '../../services/server/notebookSync';
import { refreshOnlineSoon } from '../../services/server/onlineState';
import { useServerStatus } from '../../services/server/instances';

import { selectLiveJobs } from '../../store/slices/jobsSlice';
import { selectAssistantsById } from '../../store/selectors/assistants';
import { cancelJob } from '../../services/jobs/jobs';
import { openJob as openJobTarget } from '../../features/jobs/openJob';
import { cmp } from '../../utils/compare';

import { useRoomListActions } from '../../features/rooms/useRoomListActions';
import { setDraft } from '../../store/slices/roomsSlice';
/** The card's content line: duration / words / dimensions, with an icon. */
// Per entry OBJECT (redux replaces it when the entry changes): counting the
// words of a long document on every row render made scrolling stutter, and a
// new object each time defeated ArtifactCard's memo.
const metaCache = new WeakMap();
function cardMeta(a) {
  if (metaCache.has(a)) return metaCache.get(a);
  const m = computeCardMeta(a);
  metaCache.set(a, m);
  return m;
}
function computeCardMeta(a) {
  if (a.durationMillis) {
    const sec = Math.round(a.durationMillis / 1000);
    return { icon: 'clock', text: `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}` };
  }
  if (a.type === 'image' && a.width && a.height) return { icon: 'maximize', text: `${a.width}×${a.height}` };
  const text = typeof a.content === 'string' ? a.content : a.preview || '';
  const words = a.wordCount || (text.match(/\S+/g) || []).length;
  if (words > 3) return { icon: 'align-left', text: `${formatNumber(words)} words` };
  return null;
}

const EMPTY = Object.freeze([]);
const keyExtractor = item => item.id;

const NO_FOLDERS = [];

export default function NotebookScreen({ navigation }) {
  const space = useSpace();
  const screenFocused = useIsFocused();   // the graph never rebuilds while another tab is shown
  const theme = useTheme();
  const tr = useTranslation();
  // Round 141: an empty Library offers to ask the built-in assistant to make something — its room opens
  // with the request started in the composer, for you to finish.
  const brand = useSelector(st => (st.contacts?.contacts || []).find(x => x.id === 'assistant_brand') || null);
  const { createRoomWith: startWith } = useRoomListActions({ navigation });
  const dispatchDraft = useDispatch();
  const askBrand = useCallback(() => {
    const room = brand ? startWith(brand) : null;
    if (room) dispatchDraft(setDraft({ roomId: room.id, text: tr('notebook.empty.askDraft', 'Make me a small app: ') }));
  }, [brand, startWith, dispatchDraft, tr]);
  const insets = useScreenInsets();
  const s = makeStyles(theme);

  // No preloading: 'Artifact' needs an artifactId, and a preloaded stack
  // route was a suspect for the Settings touch-lock.

  // One selection store per screen instance.
  const selectionRef = useRef(null);
  if (!selectionRef.current) selectionRef.current = createSelectionStore();
  const selection = selectionRef.current;

  const store = useStore();

  // Asked by another screen to CHOOSE entries (what a host syncs): selection
  // mode at once (0 selected, or the earlier choice); search and filters work.
  const pick = usePickRequest();
  useEffect(() => {
    if (pick) selection.begin(pick.initial || []);
  }, [pick?.at]);   // eslint-disable-line react-hooks/exhaustive-deps
  const endPick = useCallback((ok) => {
    const ids = ok ? selection.ids() : null;
    selection.clear();
    finishPick(ids);
    if (pick?.returnTo) navigation.navigate(pick.returnTo);
  }, [selection, pick, navigation]);
  const pickRef = useRef(null); pickRef.current = pick;
  const endPickRef = useRef(endPick); endPickRef.current = endPick;

  // ── Data ─────────────────────────────────────────────────────────────────
  // Your own Notebook, or — in server mode — the SERVER's (round 35 S1):
  // entries marked serverId belong to that server and show only there.
  const allArtifacts = useSelector(st => st.notebook.artifacts) || EMPTY;
  const spaceKey = space?.id || null;
  // A published app being looked at (a preview, round 44 R7) is not in your Library.
  const artifacts = useMemo(() => allArtifacts.filter(a => !a.previewing && (spaceKey ? a.serverId === spaceKey : !a.serverId)), [allArtifacts, spaceKey]);
  const canEditHere = !space || can(space, 'EDIT_NOTEBOOK');
  // Server mode: catch up with the host's copy when opened.
  // Again once its host is connected and the server's rights are known (round 92: opened before
  // that, the Library stayed empty until it was opened again).
  const spaceHostUp = useServerStatus(space?.instanceId || '__none')?.status === 'online';
  const spaceCanView = !!space && can(space, 'VIEW_NOTEBOOK');
  useEffect(() => { if (space) pullServerNotebook(space).catch(() => {}); }, [spaceKey, spaceHostUp, spaceCanView]);   // eslint-disable-line react-hooks/exhaustive-deps
  const [sendOpen, setSendOpen] = useState(null);   // 'from' (server mode: add yours) | ids (your Notebook: send to a server)
  // Conversation names for the "Conversation" filter.
  const roomsList = useSelector(st => st.rooms.rooms) || EMPTY;
  const roomsById = useMemo(() => Object.fromEntries(roomsList.map(r => [r.id, { title: r.title || r.code }])), [roomsList]);
  const assistants = useSelector(selectAssistantsById);
  const liveJobs = useSelector(selectLiveJobs);
  // Your hosts' running work too (round 52).
  const hostDock = useHostDockRows({ enabled: true });
  const dockJobs = useMemo(() => [...liveJobs, ...hostDock.rows], [liveJobs, hostDock.rows]);

  const byId = useMemo(() => new Map(artifacts.map(a => [a.id, a])), [artifacts]);
  const filters = useNotebookFilters(artifacts, { theme, tr, assistants, rooms: roomsById });
  // Computed once per change of entries or filters — it was re-filtering
  // every entry on every render, including each frame the sheet animated.
  const filteredCount = useMemo(() => filters.apply(artifacts).length, [filters.filters, artifacts]);   // eslint-disable-line react-hooks/exhaustive-deps

  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [sheetFor, setSheetFor] = useState(null);
  // List or graph: one screen, two ways to see the same (filtered) entries.
  const [mode, setMode] = useState('list');
  // Once opened, the graph stays mounted (hidden in list mode) and the list
  // stays mounted in graph mode: switching is a visibility change, not a rebuild.
  const [graphOpened, setGraphOpened] = useState(false);
  useEffect(() => { if (mode === 'graph') setGraphOpened(true); }, [mode]);
  // Skia's first canvas and font lookup, done while the Notebook is idle.
  const [warm, setWarm] = useState(false);
  useEffect(() => {
    let t = null;
    const task = afterInteractions(() => { t = setTimeout(() => setWarm(true), 1200); });
    return () => { task.cancel?.(); clearTimeout(t); };
  }, []);
  // The "+" menu, as on Rooms: Import first.
  const [fabMenu, setFabMenu] = useState(null);
  const [selMenu, setSelMenu] = useState(false);   // selection mode: ⋯
  const [projectPick, setProjectPick] = useState(null);   // round 55: { ids, mode: 'copy' | 'zip' } — which project
  // Import into a folder chosen first (null = out of any folder).
  const runImport = useCallback((folderId) => {
    importFiles({ dispatch: tagForServer(store.dispatch, getSpace()), userId: store.getState().auth?.user?.id || null, folderId })
      .then((d) => {
        const n = (d?.workflows || 0) + (d?.documents || 0) + (d?.workspaces || 0);
        if (!n && !d?.skipped?.length) return;
        // Nothing importable (round 78): say so — the files were not silently dropped.
        if (!n) {
          notice(tr('notify.importUnsupported', 'This file type can\'t be imported'), { kind: 'error',
            detail: tr('notify.importUnsupportedDetail', '{{names}} — the Library takes documents (PDF, Word, text, Markdown, CSV, JSON), photos, audio, videos and .zip projects.', { names: d.skipped.join(', ') }) });
          return;
        }
        notice(tr('notify.imported', 'Importing {{n}} item(s)', { n }), {
          kind: d.skipped?.length ? 'info' : 'ok',
          detail: [d.workflows ? tr('notify.importedWorkflows', '{{n}} workflow(s)', { n: d.workflows }) : null,
            d.workspaces ? tr('notify.importedWorkspaces', '{{n}} workspace(s)', { n: d.workspaces }) : null,
            d.documents ? tr('notify.importedFiles', '{{n}} file(s)', { n: d.documents }) : null,
            d.skipped?.length ? tr('notify.importSkippedFormat', 'Not imported (file type not supported): {{names}}', { names: d.skipped.join(', ') }) : null].filter(Boolean).join(' · '),
        });
      })
      .catch(e => notice(tr('notify.importFailed', 'Import failed'), { kind: 'error', detail: e?.message || null }));
  }, [store, tr]);
  // The filters sheet keeps its own open state (NotebookFilterHost): opening
  // it doesn't re-render this screen.
  const filterSheet = useRef(null);

  const { apply: applyFilters } = filters;

  // Full-text matches from the search index (the same FTS index assistants
  // use): finds words anywhere in a long document, not just its preview.
  const [indexHits, setIndexHits] = useState(null);   // Set of artifact ids | null
  useEffect(() => {
    const q = query.trim();
    if (q.length < 3) { setIndexHits(null); return undefined; }
    let alive = true;
    const timer = setTimeout(() => {
      searchIndex(q, { limit: 40, scope: { corpora: ['artifacts'] } })
        .then(hits => alive && setIndexHits(new Set(hits.map(h => String(h.documentId).replace(/^artifact:/, '')))))
        .catch(() => alive && setIndexHits(null));
    }, 250);
    return () => { alive = false; clearTimeout(timer); };
  }, [query]);

  // ── Folders ──────────────────────────────────────────────────────────────
  const allFolders = useSelector(st => st.notebook.folders) || EMPTY;
  const folders = useMemo(() => allFolders.filter(f => (spaceKey ? f.serverId === spaceKey : !f.serverId)), [allFolders, spaceKey]);
  // Always there (with no folders its + makes the first one): the strip is how folders are reached.
  // In search too (round 56): the folders follow the words typed (no + there).
  const showStrip = true;
  // Prepare the graph in the background, so its button opens instantly — but
  // never while the list is scrolling, and not on every change: it may remap
  // entries and lay out the graph, which made scrolling stutter.
  const scrolling = useRef(false);
  useEffect(() => {
    let timer = null;
    const attempt = () => {
      if (scrolling.current) { timer = setTimeout(attempt, 1500); return; }
      afterInteractions(() => warmNotebookGraph(artifacts));
    };
    timer = setTimeout(attempt, 2500);
    return () => clearTimeout(timer);
  }, [artifacts]);
  const fbar = useCollapsibleBar();
  const [folderBarH, setFolderBarH] = useState(54);
  // Slides by exactly the strip's height (the hook's offset runs 0…BAR_H).
  const fOffset = fbar.offset;
  // TRANSFORM ONLY. The block is permanently taller than the screen by the
  // strip's height (a constant negative margin below) and just slides: the
  // old per-frame marginBottom re-laid out the list — and the whole graph
  // canvas — on every frame of the collapse (the lag in graph mode).
  const stripShift = useAnimatedStyle(() => ({
    transform: [{ translateY: -Math.round(fOffset.value * (folderBarH / BAR_H)) }],
  }));
  // How far the block has slid up: the graph's bottom overlays (legend,
  // buttons, the selected entry's card) move back down by it, so they keep
  // their place above the bottom edge whether the strip shows or not.
  const stripLift = useDerivedValue(() => Math.round(fOffset.value * (folderBarH / BAR_H)));
  const [openFolder, setOpenFolder] = useState(null);
  const [folderUi, setFolderUi] = useState(null);   // { mode: 'new'|'rename'|'pick'|'actions'|'access', folder?, ids? }
  const folderCounts = useMemo(() => treeCounts(folders, artifacts), [folders, artifacts]);
  // A folder that is gone (deleted elsewhere): back to the top.
  useEffect(() => { if (openFolder && !folders.some(f => f.id === openFolder)) setOpenFolder(null); }, [folders, openFolder]);
  const [accessFor, setAccessFor] = useState(null);
  const closeFolderUi = useCallback(() => setFolderUi(null), []);
  const moveIds = useCallback((ids) => setFolderUi({ mode: 'pick', ids }), []);
  const onMoveSelected = useCallback(() => { moveIds(selection.ids()); }, [moveIds, selection]);

  // Typing in search (and opening it) stays instant; the list follows.
  const deferredQuery = useDeferredValue(query);
  // A filter or a folder tapped: the chips answer at once; the list (and the
  // graph) follow as a low-priority render, with a skeleton / spinner over
  // them meanwhile — never the old result looking current.
  const deferredApply = useDeferredValue(applyFilters);
  const deferredFolder = useDeferredValue(openFolder);
  // Leaving (or entering) server mode (round 58): the header switches at once and the list shows
  // its skeleton at once, until the other Library has been built — not the old one, frozen.
  const spaceSwitching = useSpaceIdNow() !== useSpaceId();
  const refiltering = deferredApply !== applyFilters || deferredFolder !== openFolder || spaceSwitching;
  const data = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    let out = deferredApply(artifacts);
    // An open folder shows only its entries.
    if (deferredFolder) out = out.filter(a => a.folderId === deferredFolder);
    const byDate = (x, y) => cmp(y.createdAt, x.createdAt);
    if (!q) return out.slice().sort(byDate);   // copy: never mutate a redux array
    // Title first, then the entry's own text, then index-only matches.
    const inTitle = [];
    const inText = [];
    const inIndex = [];
    for (const a of out) {
      if ((a.title || '').toLowerCase().includes(q)) inTitle.push(a);
      else if (artifactSearchText(a).includes(q)) inText.push(a);
      else if (indexHits?.has(a.id)) inIndex.push(a);
    }
    return [...inTitle.sort(byDate), ...inText.sort(byDate), ...inIndex.sort(byDate)];
  }, [artifacts, deferredApply, deferredQuery, indexHits, deferredFolder]);

  // ── Navigation ───────────────────────────────────────────────────────────
  // Declared before anything that closes over it.
  // The list as shown right now: the entry screen browses through it
  // (pull past the end → next, past the top → previous).
  const dataRef = useRef(data);
  dataRef.current = data;
  const onOpen = useCallback(
    (artifactId, opts) => {
      setBrowseOrder(dataRef.current.map(a => a.id));
      navigation.navigate('Artifact', { artifactId, ...(opts?.run ? { runWorkflow: true } : {}) });
    },
    [navigation],
  );
  // Info opens the SAME info sheet as on the artefact screen, right here —
  // after the actions sheet has closed (two modals at once lose the second).
  const [infoFor, setInfoFor] = useState(null);
  const infoArtifact = useMemo(() => artifacts.find(a => a.id === infoFor) || null, [artifacts, infoFor]);
  const openInfo = useCallback(
    artifactId => setInfoFor(artifactId),   // the row action already waited for the sheet to close
    [navigation],
  );
  const openAllJobs = useCallback(() => navigation.navigate('Jobs'), [navigation]);
  const openJob = useCallback(job => openJobTarget(job, { navigation, store }), [navigation, store]);

  // ── Search ───────────────────────────────────────────────────────────────
  const openSearch = useCallback(() => setSearching(true), []);
  const closeSearch = useCallback(() => {
    Keyboard.dismiss();
    setSearching(false);
    setQuery('');
  }, []);
  const clearQuery = useCallback(() => setQuery(''), []);
  useSearchKeys(openSearch, closeSearch, searching);   // round 138: Ctrl/⌘+K here searches the Library; Esc closes

  // ── Sheets ───────────────────────────────────────────────────────────────
  const onActions = useCallback(id => setSheetFor(id), []);
  const closeSheet = useCallback(() => setSheetFor(null), []);
  const openFilters = useCallback(() => {
    Keyboard.dismiss();
    filterSheet.current?.open();
  }, []);

  // ── Commands ─────────────────────────────────────────────────────────────
  const { copy, share, remove } = useArtifactCommands({ byId, theme, tr });

  const clearSelection = useCallback(() => selection.clear(), [selection]);
  const startSelection = useCallback(id => selection.start(id), [selection]);
  const onDeleteSelected = useCallback(
    () => remove(selection.ids(), { onDone: clearSelection }),
    [remove, selection, clearSelection],
  );
  const onShareSelected = useCallback(() => {
    share(selection.ids());
    selection.clear();
  }, [share, selection]);

  // The sheet follows its artifact: deleted elsewhere, the sheet closes.
  const sheetArtifact = sheetFor ? byId.get(sheetFor) : null;
  // The last entry the sheet was for, kept while it animates shut — clearing
  // it at once left a blank sheet on screen for the length of the animation.
  const lastSheetArtifact = useRef(null);
  if (sheetArtifact) lastSheetArtifact.current = sheetArtifact;
  const shownSheetArtifact = sheetArtifact || lastSheetArtifact.current;
  useEffect(() => { if (sheetArtifact?.online?.instanceId) refreshOnlineSoon(sheetArtifact.online.instanceId); }, [sheetArtifact?.id]);   // eslint-disable-line react-hooks/exhaustive-deps
  const [forwardFor, setForwardFor] = useState(null);
  const me = useSelector(st => st.auth);
  const serversAll = useSelector(st => st.contacts?.servers) || EMPTY;
  const editableServers = useMemo(() => serversAll.filter(x => x.instanceId && can(x, 'EDIT_NOTEBOOK')), [serversAll]);

  // Server entries → copies in your own Library, at its top (round 51; move them from there).
  const saveCopies = useCallback((list) => {
    let n = 0;
    for (const a of list) {
      const sv = serversAll.find(x => x.id === a.serverId);
      if (sv && saveToMyLibrary(sv, a.id, null)) n += 1;
    }
    notice(n ? tr('notebook.saveMine.doneN', '{{n}} saved to your Library', { n }) : tr('notebook.saveMine.failed', 'Could not save a copy'), { kind: n ? 'ok' : 'error' });
  }, [serversAll, tr]);

  const rowActions = useMemo(() => (shownSheetArtifact
    ? buildRowActions(shownSheetArtifact, {
        forward: (id) => setForwardFor(id),
        move: (id) => moveIds([id]),
        access: (id) => setAccessFor(id),
        tr,
        close: closeSheet,
        open: onOpen,
        openAppSettings: (id) => navigation.navigate('Artifact', { artifactId: id, appSheet: 'settings', appSheetAt: Date.now() }),
        openInfo,
        copy,
        share,
        select: startSelection,
        remove,
        exportEntry: (a) => (a.workspaceId ? exportWorkspace(a) : exportWorkflow(a)).then(r => savedNotice(r, tr)).catch(e => savedNotice({ ok: false, reason: e?.message }, tr)),
        shareAs: (a, as) => shareEntryFile(a, as).catch(e => notice(tr('notify.shareFailed', 'Could not share'), { kind: 'error', detail: e?.message || null })),
        download: (a) => downloadEntry(a).then(r => savedNotice(r, tr)).catch(e => savedNotice({ ok: false, reason: e?.message }, tr)),
        saveMine: (a) => saveCopies([a]),
        canChange: mayChange(shownSheetArtifact, shownSheetArtifact.serverId ? serversAll.find(x => x.id === shownSheetArtifact.serverId) || null : null),
      })
    : EMPTY
  ), [shownSheetArtifact, tr, closeSheet, onOpen, openInfo, copy, share, startSelection, remove, navigation, saveCopies, serversAll]);

  // ── Hardware back: leave selection, then search, then the screen ─────────
  // Reads the store on press instead of subscribing, so selection changes
  // never re-render this screen.
  useFocusEffect(useCallback(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (pickRef.current) { endPickRef.current(false); return true; }
      if (selection.isActive()) { selection.clear(); return true; }
      if (searching) { closeSearch(); return true; }
      return false;
    });
    return () => sub.remove();
  }, [selection, searching, closeSearch]));

  // ── List ─────────────────────────────────────────────────────────────────
  // Not on any host (round 78): a small mark by its kind, while a host syncs your Library.
  const hostList = useSelector(st => st.instances?.list);
  const syncingHosts = useMemo(() => (hostList || []).filter(i => i.notebookSync), [hostList]);
  const unsynced = useCallback((a) => !!syncingHosts.length && !a.serverId && !syncingHosts.some(h => inScope(h.syncScope, a)), [syncingHosts]);
  const renderItem = useCallback(({ item }) => (
    <ArtifactCard
      id={item.id}
      type={item.type}
      title={item.title}
      unsynced={unsynced(item)}
      meta={cardMeta(item)}
      appIcon={item.appIcon || null}
      createdAt={item.createdAt}
      theme={theme}
      tr={tr}
      onOpen={onOpen}
      onActions={onActions}
      selection={selection}
    />
  ), [theme, tr, onOpen, onActions, selection, unsynced]);

  const trimmedQuery = query.trim();

  // Round 55: the projects to copy pictures into / put their ZIP in; a ZIP can also go to the device.
  const projectActions = ({ ids, mode }) => {
    const done = (fn) => () => { setProjectPick(null); selection.clear(); setTimeout(fn, 280); };
    const projects = artifacts.filter(a => a.type === 'workspace' && a.workspaceId && !a.serverId).slice(0, 30);
    const notice = (text, ok = true) => notify({ kind: ok ? 'ok' : 'error', icon: ok ? 'check' : 'alert-triangle', text });
    const rows = projects.map(w => ({
      id: `ws:${w.id}`, icon: 'folder', section: 'primary', resolvedLabel: w.title || w.workspaceId,
      run: done(async () => {
        try {
          if (mode === 'copy') {
            const r = await copyImagesToWorkspace(ids, w.workspaceId, { dir: 'images', captions: true });
            notice(tr('notebook.photos.copied', '{{n}} photo(s) copied to {{p}} / images', { n: r.copied.length, p: w.title }));
          } else {
            const r = await exportImagesZip(ids, { workspaceId: w.workspaceId, name: 'photos' });
            notice(tr('notebook.photos.zipped', 'ZIP saved in {{p}}: {{path}}', { p: w.title, path: r.path }));
          }
        } catch (e) { notice(e?.message || String(e), false); }
      }),
    }));
    if (mode === 'zip') {
      rows.unshift({
        id: 'device', icon: 'download', section: 'primary', resolvedLabel: tr('notebook.photos.zipDevice', 'Save to this device (Downloads)…'),
        run: done(async () => {
          try {
            const own = await ensureOwnWorkspace({ id: 'exports', name: tr('notebook.photos.exportsName', 'Exports') });
            const r = await exportImagesZip(ids, { workspaceId: own.id, name: 'photos' });
            savedNotice(await saveFileExport(fileUriOf(own.id, r.path), r.path.split('/').pop(), 'application/zip'), tr);
          } catch (e) { notice(e?.message || String(e), false); }
        }),
      });
    }
    return rows;
  };

  // The selection's actions; "Export as .zip" when it is only workspaces and workflows.
  const selectionActions = () => {
    const ids = selection.ids();
    const chosen = ids.map(id => artifacts.find(a => a.id === id)).filter(Boolean);
    const exportable = chosen.length > 0 && chosen.every(a => a.type === 'workspace' || a.type === 'workflow');
    const after = fn => () => { setSelMenu(false); setTimeout(fn, 280); };
    const photos = chosen.filter(a => a.type === 'image' && a.uri);
    return [
      // Everything on screen — inside an open folder, that folder's entries.
      { id: 'all', icon: 'check-square', section: 'primary', resolvedLabel: openFolder ? tr('notebook.selectAllFolder', 'Select all in this folder') : tr('notebook.selectAll', 'Select all'), run: () => { setSelMenu(false); selection.selectAll(data.map(a => a.id)); } },
      ...(photos.length ? [{ id: 'gallery', icon: 'download', section: 'primary', resolvedLabel: tr('notebook.actions.savePhotos', 'Save {{n}} photo(s) to gallery', { n: photos.length }), run: after(() => saveToGallery(photos.map(a => a.uri)).then(r => savedNotice(r, tr)).catch(() => {})) }] : []),
      // Pictures between the Library and projects (round 55): the files themselves, captions, provenance.
      ...(photos.length ? [
        { id: 'toProject', icon: 'folder-plus', section: 'primary', resolvedLabel: tr('notebook.actions.photosToProject', 'Copy {{n}} photo(s) to a project…', { n: photos.length }), run: after(() => setProjectPick({ ids: photos.map(a => a.id), mode: 'copy' })) },
        { id: 'zip', icon: 'archive', section: 'primary', resolvedLabel: tr('notebook.actions.photosZip', 'Export {{n}} photo(s) as ZIP (with captions)…', { n: photos.length }), run: after(() => setProjectPick({ ids: photos.map(a => a.id), mode: 'zip' })) },
        { id: 'toChat', icon: 'send', section: 'primary', resolvedLabel: tr('notebook.actions.photosToChat', 'Send {{n}} photo(s) to a conversation…', { n: photos.length }), run: after(() => setForwardFor(photos.map(a => a.id))) },
      ] : []),
      { id: 'move', icon: 'folder', section: 'primary', resolvedLabel: tr('notebook.folders.moveShort', 'Move'), run: after(onMoveSelected) },
      ...(chosen.length && chosen.every(a => a.serverId) ? [{ id: 'saveMine', icon: 'download', section: 'primary', resolvedLabel: tr('notebook.saveMine.actionN', 'Save {{n}} to my Library', { n: chosen.length }), run: () => { setSelMenu(false); saveCopies(chosen); selection.clear(); } }] : []),
      { id: 'share', icon: 'share-2', section: 'primary', resolvedLabel: tr('common.share', 'Share'), run: after(onShareSelected) },
      ...(!space && editableServers.length ? [{ id: 'toServer', icon: 'globe', section: 'primary', resolvedLabel: tr('notebook.actions.toServer', 'Send to a server…'), run: after(() => setSendOpen(selection.ids())) }] : []),
      ...(exportable ? [{ id: 'export', icon: 'upload', section: 'primary', resolvedLabel: tr('notebook.actions.exportAllZip', 'Export as .zip'), run: after(() => exportMany(chosen).then(r => savedNotice(r.ok ? { ...r, ok: true } : r, tr)).catch(e => savedNotice({ ok: false, reason: e?.message }, tr))) }] : []),
      { id: 'delete', icon: 'trash-2', section: 'danger', danger: true, resolvedLabel: tr('common.delete', 'Delete'), run: after(onDeleteSelected) },
    ];
  };

  // The graph shows exactly what the list shows: filters, search and the open folder.
  // Range selection follows what is on screen, in its order.
  useEffect(() => { selection.setOrder(data.map(a => a.id)); }, [data, selection]);

  const graphIds = useMemo(() => (graphOpened ? data.map(a => a.id) : EMPTY), [graphOpened, data]);

  let body;
  if (!artifacts.length) {
    // Centred in what is VISIBLE (round 58): the tab bar floats over the bottom of the screen.
    // Round 95: also the folder strip's height when it shows (the list block reaches that far below).
    // Round 156: a server's Library says whose it is and how to add to it only while it is EMPTY — and how
    // to add only to those who may (it was a banner over every server Library, full ones included).
    body = space ? (
      <NotebookEmpty theme={theme} tr={tr} bottomInset={insets.bottom + (showStrip ? folderBarH : 0)} icon="globe"
        title={tr('space.libraryEmpty', '{{name}}\'s Library is empty', { name: space.name })}
        subtitle={canEditHere
          ? tr('space.libraryEmptyEdit', 'It is kept on its host and shared with its members. Add entries from your Library with +, or let its assistants save them.')
          : tr('space.libraryEmptyView', 'It is shared with its members: what they add appears here.')} />
    ) : (
      <NotebookEmpty theme={theme} tr={tr} bottomInset={insets.bottom + (showStrip ? folderBarH : 0)} onAsk={brand ? askBrand : null} askName={brand?.name || 'Vexy'} />
    );
  } else if (!data.length) {
    body = (
      <NotebookNoMatches
        theme={theme}
        tr={tr}
        bottomInset={insets.bottom + (showStrip ? folderBarH : 0)}
        hasFilters={filters.count > 0}
        hasQuery={!!trimmedQuery}
        onClearFilters={filters.clear}
        onClearQuery={clearQuery}
      />
    );
  } else {
    body = (
      // components/ui/FastList: a screenful first, a wider window after.
      <FastList
        // A fresh list per Library (round 57): leaving server mode drew a screenful at once
        // instead of reconciling every row of the other Library.
        key={spaceKey || 'mine'}
        onScroll={fbar.scrollHandler}
        onScrollBeginDrag={() => { scrolling.current = true; }}
        onMomentumScrollEnd={() => { scrolling.current = false; }}
        onScrollEndDrag={(e) => { if (!e.nativeEvent?.velocity?.y) scrolling.current = false; }}
        onLayout={fbar.onLayout}
        onContentSizeChange={fbar.onContentSizeChange}
        data={data}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        ItemSeparatorComponent={ArtifactSeparator}
        contentContainerStyle={{ ...StyleSheet.flatten(s.list), paddingBottom: insets.bottom + LIST_END_GAP + (showStrip ? folderBarH : 0) }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        getItemLayout={getItemLayout}
      />
    );
  }
  // The folder strip slides like the entity bar: over the top of the list
  // (which keeps a constant space for it), hidden by scrolling down, back with
  // a drag down on the header.
  const folderStrip = (
    <View style={{ backgroundColor: theme.colors.bgBase }}
      onLayout={e => { const h = Math.round(e.nativeEvent.layout.height); if (h && h !== folderBarH) setFolderBarH(h); }}>
          <FolderBar
        // The other Library's folders are not shown while it switches (round 60).
        folders={spaceSwitching ? NO_FOLDERS : folders}
        counts={folderCounts}
        selectedId={openFolder}
        onSelect={setOpenFolder}
        onAdd={searching ? null : () => setFolderUi({ mode: 'new' })}
        onLongPress={f => setFolderUi({ mode: 'actions', folder: f })}
        theme={theme}
        tr={tr}
        query={searching ? query : null}
      />
    </View>
  );

  return (
    <SelectionContext.Provider value={selection}>
      <View style={[s.container, { paddingTop: insets.top }]}>

        {!!pick && <PickBar title={pick.title} theme={theme} tr={tr} onCancel={() => endPick(false)} onDone={() => endPick(true)} />}
        <GestureDetector gesture={fbar.headerGesture}>
        <View collapsable={false} style={pick ? st.hidden : null}>
        <NotebookHeader
          theme={theme}
          tr={tr}
          selection={selection}
          hasArtifacts={artifacts.length > 0}
          canFilter={filters.facets.length > 0}
          filterCount={filters.count}
          searching={searching}
          query={query}
          onQuery={setQuery}
          onOpenSearch={openSearch}
          onCloseSearch={closeSearch}
          onOpenFilters={openFilters}
          onDeleteSelected={onDeleteSelected}
          onShareSelected={onShareSelected}
          onMoveSelected={onMoveSelected}
          mode={mode}
          onToggleMode={() => setMode(m => (m === 'graph' ? 'list' : 'graph'))}
          onSelectionMenu={() => setSelMenu(true)}
        />
        </View>
        </GestureDetector>

        {/* Round 136: an agent building here (Claude over MCP) — live, for every member. */}
        {!!space && spaceCanView && <AgentLivePill server={space} theme={theme} t={tr} />}

        <JobsDock
          jobs={dockJobs}
          theme={theme}
          tr={tr}
          onOpenAll={openAllJobs}
          onOpenJob={(j) => (j?.host ? openAllJobs() : openJob(j))}
          onCancel={(id) => { const r = hostDock.rows.find(x => x.id === id); if (r) hostDock.cancel(r); else cancelJob(id); }}
        />

        <DockedPlayerBar id="notebook" />

        <ActiveFilterChips
          chips={filters.chips}
          theme={theme}
          tr={tr}
          onRemove={filters.toggle}
          onClear={filters.clear}
        />

        {/* The strip and the list move TOGETHER (like Conversations): hiding
            the strip closes its space — it used to leave an empty gap. No
            folders → no strip (New folder is in the header). */}
        <View style={{ flex: 1, overflow: 'hidden' }}>
          <Animated.View style={[{ flex: 1 }, showStrip && { marginBottom: -folderBarH }, showStrip && stripShift]}>
            {mode === 'list' && showStrip && folderStrip}
            {/* Graph mode: the same strip, moving the same way — swipe UP on it
                to hide, drag DOWN on the header to bring it back (no list
                scroll here to hide it). */}
            {mode === 'graph' && showStrip && (
              <GestureDetector gesture={fbar.barGesture}>
                <View collapsable={false}>{folderStrip}</View>
              </GestureDetector>
            )}
            <View style={mode === 'list' ? { flex: 1 } : st.hidden}>
              {body}
              {refiltering && (
                <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.colors.bgBase }]} pointerEvents="none">
                  <Skeleton.Rows rows={8} rowH={ARTIFACT_ROW_H} gap={0} avatar={44} avatarGap={14} avatarRadius={12} />
                </View>
              )}
            </View>
            {graphOpened && (
              <View style={mode === 'graph' ? { flex: 1 } : st.hidden}>
                <GraphView artifacts={artifacts} visibleIds={graphIds} theme={theme} tr={tr} bottomInset={insets.bottom + (showStrip ? folderBarH : 0)} lift={showStrip ? stripLift : null} onOpenArtifact={onOpen} active={mode === 'graph' && screenFocused} busy={refiltering} />
              </View>
            )}
            {warm && !graphOpened && <SkiaWarmup />}
          </Animated.View>
        </View>

        <ActionSheet
          visible={!!sheetArtifact}
          onClose={closeSheet}
          title={sheetArtifact?.title || null}
          actions={rowActions}
          sectionOrder={ROW_ACTION_SECTIONS}
        />

        <NotebookFilterSheet
          ref={filterSheet}
          facets={filters.facets}
          active={filters.filters}
          onChange={filters.setFilters}
          theme={theme}
          tr={tr}
          resultCount={filteredCount}
        />

        <FolderNameSheet
          visible={folderUi?.mode === 'new' || folderUi?.mode === 'rename' || folderUi?.mode === 'newThenMove' || folderUi?.mode === 'newThenImport'}
          initial={folderUi?.mode === 'rename' ? folderUi.folder?.name : ''}
          title={folderUi?.mode === 'rename' ? tr('notebook.folders.rename', 'Rename') : tr('notebook.folders.new', 'New folder')}
          onClose={closeFolderUi}
          onSave={(name) => {
            if (folderUi?.mode === 'rename') store.dispatch(renameFolder({ id: folderUi.folder.id, name }));
            else {
              const id = `fld_${Date.now().toString(36)}`;
              store.dispatch(addFolder({ id, name, parentId: folderUi?.parentId || null, ...(space ? { serverId: space.id } : {}) }));
              if (folderUi?.mode === 'new' && folderUi?.open) setOpenFolder(id);
              if (folderUi?.mode === 'newThenImport') runImport(id);
              if (folderUi?.mode === 'newThenMove' && folderUi.ids?.length) {
                store.dispatch(moveToFolder({ ids: folderUi.ids, folderId: id }));
                selection.clear();
              }
            }
            setFolderUi(null);
          }}
          theme={theme}
          tr={tr}
        />
        {mode === 'list' && canEditHere && (
          <FabButton label={tr('notebook.fab.label', 'Add to Library')} onPress={(e) => setFabMenu({ x: e?.nativeEvent?.pageX ?? 0, y: e?.nativeEvent?.pageY ?? 0 })} style={{ bottom: insets.bottom + 20 }} />
        )}
        <ActionSheet
          visible={!!projectPick}
          onClose={() => setProjectPick(null)}
          title={projectPick?.mode === 'zip' ? tr('notebook.photos.zipWhere', 'Put the ZIP in which project?') : tr('notebook.photos.copyWhere', 'Copy to which project?')}
          actions={projectPick ? projectActions(projectPick) : EMPTY}
        />
        <ActionSheet
          visible={selMenu}
          onClose={() => setSelMenu(false)}
          title={tr('notebook.selectedCount', '{{count}} selected', { count: selMenu ? selection.ids().length : 0 })}
          actions={selMenu ? selectionActions() : EMPTY}
        />
        <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
          <ContextMenu
            visible={!!fabMenu}
            onClose={() => setFabMenu(null)}
            position={fabMenu}
            align="left"
            bottomInset={insets.bottom}
            items={[
              ...(space ? [{ id: 'fromMine', icon: 'book-open', label: tr('notebook.fab.fromMine', 'Add from my Library') }] : []),
              { id: 'import', icon: 'download', label: tr('notebook.fab.import', 'Import from files') },
              { id: 'folder', icon: 'folder-plus', label: openFolder ? tr('notebook.fab.folderHere', 'New folder here') : tr('notebook.folders.new', 'New folder') },
            ]}
            onSelect={(itemId) => {
              setFabMenu(null);
              if (itemId === 'fromMine') { setTimeout(() => setSendOpen('from'), 250); return; }
              // Inside a folder, a new folder goes in it (at any depth) — and imports default there.
              if (itemId === 'folder') setFolderUi({ mode: 'new', parentId: openFolder || null, open: false });
              else setFolderUi({ mode: 'pickImport', start: openFolder || null });
            }}
          />
        </View>
        <FolderPickerSheet
          visible={folderUi?.mode === 'pick' || folderUi?.mode === 'pickImport' || folderUi?.mode === 'pickFolder'}
          folders={folders}
          mode={folderUi?.mode === 'pickImport' ? 'import' : folderUi?.mode === 'pickFolder' ? 'folder' : 'move'}
          start={folderUi?.start ?? openFolder ?? null}
          moving={folderUi?.mode === 'pickFolder' ? folderUi.folder?.id : null}
          count={folderUi?.ids?.length || 1}
          onClose={closeFolderUi}
          onNew={folderUi?.mode === 'pickFolder' ? null : (at) => setFolderUi(folderUi?.mode === 'pickImport' ? { mode: 'newThenImport', parentId: at } : { mode: 'newThenMove', ids: folderUi.ids, parentId: at })}
          onPick={(folderId) => {
            if (folderUi?.mode === 'pickImport') { setFolderUi(null); runImport(folderId); return; }
            if (folderUi?.mode === 'pickFolder') { store.dispatch(moveFolder({ id: folderUi.folder.id, parentId: folderId })); setFolderUi(null); return; }
            store.dispatch(moveToFolder({ ids: folderUi.ids, folderId }));
            selection.clear();
            setFolderUi(null);
          }}
          theme={theme}
          tr={tr}
        />
        <FolderActionsSheet
          visible={folderUi?.mode === 'actions'}
          folder={folderUi?.folder}
          onClose={closeFolderUi}
          onRename={() => setFolderUi({ mode: 'rename', folder: folderUi.folder })}
          onAccess={() => setFolderUi({ mode: 'access', folder: folderUi.folder })}
          onMove={() => setFolderUi({ mode: 'pickFolder', folder: folderUi.folder, start: folderUi.folder?.parentId || null })}
          onNewInside={() => setFolderUi({ mode: 'new', parentId: folderUi.folder.id, open: true })}
          onDelete={() => {
            meantToRemove([`folder:${folderUi.folder.id}`]);   // on purpose: a server's folder goes from its host too
            store.dispatch(removeFolder(folderUi.folder.id));
            if (openFolder === folderUi.folder.id) setOpenFolder(folderUi.folder.parentId || null);
            setFolderUi(null);
          }}
          theme={theme}
          tr={tr}
        />
        <AccessSheet
          visible={folderUi?.mode === 'access'}
          artifact={folderUi?.folder ? { id: folderUi.folder.id, title: folderUi.folder.name, access: folderUi.folder.access } : null}
          onClose={closeFolderUi}
          onSave={(access) => { store.dispatch(setFolderAccess({ id: folderUi.folder.id, access })); setFolderUi(null); }}
        />

        <AccessSheet
          visible={!!accessFor}
          artifact={accessFor ? artifacts.find(a => a.id === accessFor) || null : null}
          onClose={() => setAccessFor(null)}
          onSave={(access) => { store.dispatch(patchArtifact({ id: accessFor, access })); setAccessFor(null); }}
        />

        {!!sendOpen && (
          <SendToServerSheet
            visible
            mode={sendOpen === 'from' ? 'from' : 'to'}
            server={space}
            servers={editableServers}
            ids={Array.isArray(sendOpen) ? sendOpen : null}
            mine={sendOpen === 'from' ? allArtifacts.filter(a => !a.serverId) : null}
            folderId={sendOpen === 'from' ? openFolder : null}
            onClose={() => setSendOpen(null)}
            onDone={() => { setSendOpen(null); selection.clear(); }}
          />
        )}

        <ForwardSheet
          visible={!!forwardFor}
          artifact={artifacts.find(a => a.id === (Array.isArray(forwardFor) ? forwardFor[0] : forwardFor)) || null}
          onClose={() => setForwardFor(null)}
          onSend={(targets) => {
            // Several photos at once (round 55): each forwarded, one notice.
            const ids = Array.isArray(forwardFor) ? forwardFor : [forwardFor];
            let last = null;
            for (const fid of ids) {
              const art = artifacts.find(a => a.id === fid);
              if (!art) continue;
              last = forwardArtifact({
                artifact: art, targets, dispatch: store.dispatch,
                from: { userId: me.user?.id || me.guestId || null, displayName: me.user?.displayName || me.guestDisplayName || 'You' },
              });
            }
            if (last) notifyForwarded(last, { navigation, store, tr });
            if (ids.length > 1) selection.clear();
            setForwardFor(null);
          }}
        />

        <ArtifactInfoSheet
          visible={!!infoFor}
          onClose={() => setInfoFor(null)}
          artifact={infoArtifact}
          accent={infoArtifact ? artifactKind(infoArtifact.type, theme).color : undefined}
          onOpenSource={() => {
            const a = infoArtifact;
            setInfoFor(null);
            if (!a?.roomId) return;
            const go = (mid) => openRoomById(navigation, store, a.roomId, { focusMessageId: mid || null });
            if (a.messageId) go(a.messageId); else messageForArtifact(a.roomId, a.id).then(go);
          }}
        />
      </View>
    </SelectionContext.Provider>
  );
}

/** The bar of a "choose entries" request: what it is for, how many, Cancel / Done. */
function PickBar({ title, theme, tr, onCancel, onDone }) {
  const c = theme.colors;
  const n = useSelectionCount();
  return (
    <View style={[st.pickBar, { backgroundColor: c.accentMuted, borderColor: c.accent }]}>
      <Pressable onPress={onCancel} hitSlop={10} accessibilityRole="button" accessibilityLabel={tr('common.cancel', 'Cancel')}>
        <Feather name="x" size={20} color={c.textSecondary} />
      </Pressable>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 14.5, fontWeight: '700', color: c.textPrimary }} numberOfLines={1}>{title}</Text>
        <Text style={{ fontSize: 12, color: c.textSecondary }}>{tr('notebook.pick.count', '{{n}} chosen · search and filters work', { n })}</Text>
      </View>
      <Pressable onPress={onDone} style={({ pressed }) => [st.pickDone, { backgroundColor: c.accent }, pressed && { opacity: 0.85 }]} accessibilityRole="button">
        <Text style={{ color: c.bgBase, fontWeight: '800' }}>{tr('common.done', 'Done')}</Text>
      </Pressable>
    </View>
  );
}

const styleCache = new WeakMap();
function makeStyles(theme) {
  let s = styleCache.get(theme);
  if (!s) {
    s = StyleSheet.create({
      container: { flex: 1, backgroundColor: theme.colors.bgBase },
      list: { paddingTop: 4 },
    });
    styleCache.set(theme, s);
  }
  return s;
}

const st = StyleSheet.create({
  hidden: { display: 'none' },
  pickBar: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 12, marginTop: 6, marginBottom: 6, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 16, borderWidth: 1 },
  pickDone: { paddingHorizontal: 16, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
});
