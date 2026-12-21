import BuildSheet from '../../components/apps/BuildSheet';
import PutOnlineSheet from '../../components/apps/PutOnlineSheet';
import CloudMachinesSheet from '../../components/machines/CloudMachinesSheet';
import { afterInteractions } from '../../utils/afterInteractions';
import { artifactById } from '../../store/selectors/artifactIndex';
import { keepPreview, dropPreview } from '../../services/server/directory';
import { FolderPickerSheet } from '../../components/notebook/FolderSheets';
const EMPTY_FOLDERS = [];
import { savedNotice, notice } from '../../ui/notice';
import { downloadEntry, shareEntryFile } from '../../services/media/save';
import { entryCaps } from '../../features/notebook/entryCaps';
import EntryIcon from '../../components/notebook/EntryIcon';
import { videoPageTouch } from '../../components/media/VideoPlayer';
import { firstWindow, cutAt, WINDOW_STEP } from '../../features/notebook/textWindow';
import { exportWorkspace, exportWorkflow } from '../../services/workspace/transfer';
import Skeleton from '../../components/ui/Skeleton';
/**
 * ArtifactScreen — the shell around one artifact.
 *
 * It knows nothing about artifact types. It resolves a renderer from the
 * registry, docks a player if the renderer asks for one, and owns the header,
 * the meta row and the action sheet. Type-specific rendering and
 * serialization live in features/notebook/renderers.
 *
 * HOOK ORDER: every hook runs before the `!artifact` branch. A deleted
 * artifact can outlive its route (delete from the list, then navigate back
 * forward), and a hook after that return would break the order on the render
 * where it disappears.
 */
import { instantBack } from '../../features/navigation/instantBack';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, useWindowDimensions } from 'react-native';
import { shareText } from '../../services/media/shareText';
import Feather from '@expo/vector-icons/Feather';
import { useDispatch, useSelector } from 'react-redux';
import * as Clipboard from 'expo-clipboard';

import { useTheme } from '../../theme';
import { useTranslation } from '../../i18n';
import useScreenInsets from '../../navigation/useScreenInsets';
import { useHideTabBar } from '../../features/navigation/tabBarVisibility';
import { patchArtifact } from '../../store/slices/notebookSlice';
import { useDocumentDraft } from '../../features/notebook/documentDrafts';
import { artifactPlainText } from '../../features/notebook/plainText';
import { speakText } from '../../features/audio/speakText';
import ForwardSheet from '../../components/notebook/ForwardSheet';
import ArtifactMetaRow from '../../components/notebook/ArtifactMetaRow';
import TranslatePanel from '../../components/notebook/TranslatePanel';
import { translatable, translateEntry, shownIn, madeFor, translationsOf, withLanguage, languageName, sourceOf } from '../../features/notebook/entryTranslation';
import { translate as translateText, detectLanguage as detectText } from '../../services/translationService';
import ArtifactDock from '../../components/notebook/ArtifactDock';
import { WorkflowPanel, WorkspacePanel } from '../../components/notebook/WorkflowPanels';
import { ArtifactViewContext } from '../../features/notebook/renderers/viewContext';
import AccessSheet from '../../components/notebook/AccessSheet';
import { forwardArtifact } from '../../features/notebook/forward';
import { PillButton, TitleChip, barStyles } from '../../components/chrome/BarKit';
import ActionSheet from '../../components/ui/ActionSheet';
import ConfirmDialogService from '../../components/ui/ConfirmDialogService';
import InlineAudioPlayer from '../../components/audio/InlineAudioPlayer';
import AppView from '../../components/notebook/AppView';
import ArtifactInfoSheet from '../../components/notebook/ArtifactInfoSheet';

import { artifactKind, typeLabel } from '../../features/notebook/artifactKind';
import { resolveRenderer } from '../../features/notebook/renderers';
import { Prose } from '../../features/notebook/renderers/prose';
import { useArtifactAccent } from '../../features/notebook/useArtifactAccent';
import { resolveArtifactActions, SECTION_ORDER } from '../../features/notebook/artifactActions';
import { useIsFocused } from '@react-navigation/native';
import Animated, { useSharedValue, useAnimatedStyle, withTiming } from 'react-native-reanimated';
import NeighborPull, { PullScrollView } from '../../components/notebook/NeighborPull';
import { neighbours } from '../../features/notebook/browseOrder';
import { shareFile } from '../../services/media/shareFile';
import { speakWord } from '../../services/speech/speakWord';
import { openRoomById } from '../../features/jobs/openJob';
import { notifyForwarded } from '../../features/notebook/forwardNotice';
import { messageForArtifact } from '../../db/messages';
import { store } from '../../store';
import { projectHome } from '../../services/server/projects';
import { refreshOnlineSoon } from '../../services/server/onlineState';
import { detectLanguage } from '../../services/language/detect';
import { deleteArtifacts } from '../../features/notebook/deleteArtifacts';
import { BAR } from '../../components/chrome/BarKit';
import { openProject } from '../../components/projects/ProjectSheetHost';

/**
 * Keyed by the entry: moving to the next / previous one (NeighborPull) swaps
 * the params, and the screen starts fresh — scroll, windows, sheets.
 */
/** Which layouts are read as pages of text (cut into windows). Pure — tested. */
export const isPageable = (layout) => layout === 'prose' || layout === 'words' || layout === 'document' || layout === 'report';

export default function ArtifactScreen(props) {
  const id = props.route?.params?.artifactId || 'none';
  return <ArtifactScreenBody key={id} {...props} />;
}

function ArtifactScreenBody({ route, navigation }) {
  const { artifactId } = route.params || {};
  const theme = useTheme();
  const tr = useTranslation();
  const dispatch = useDispatch();
  // Over a conversation (root route ArtifactView) there's no tab bar below.
  const insets = useScreenInsets({ tabBar: route?.name !== 'ArtifactView' });
  const s = makeStyles(theme);
  const b = barStyles(theme);
  const isFocused = useIsFocused();

  // The one artifact, never the list — this screen shouldn't re-render when
  // an unrelated artifact lands in the store.
  const stored = useSelector(st =>
    (artifactId ? artifactById(st, artifactId) : null) || null
  );
  // A document still being written: its live text is in documentDrafts.
  const draft = useDocumentDraft(artifactId);
  const artifact = useMemo(
    () => (stored && stored.writing && draft != null ? { ...stored, content: draft } : stored),
    [stored, draft],
  );

  const [sheetOpen, setSheetOpen] = useState(false);
  // Round 177: the ⋯ sheet can open at one action's panel (the 🌐 on the info line → Translate).
  const [sheetAt, setSheetAt] = useState(null);
  // Round 177: the language the entry is shown in (null = the original) and a translation under way.
  const [viewLang, setViewLang] = useState(null);
  const [translating, setTranslating] = useState(null);   // { lang, done, total }
  // An imported document's whole text (read below, for copying too) is what it translates from.
  const plainTextRef = useRef('');
  const [plainTextSeen, setPlainTextSeen] = useState(0);
  useEffect(() => { setViewLang(null); setTranslating(null); plainTextRef.current = ''; }, [artifactId]);
  // Its ⋯ says whether it is online — read again when it opens (round 94).
  useEffect(() => { if (sheetOpen && artifact?.online?.instanceId) refreshOnlineSoon(artifact.online.instanceId); }, [sheetOpen]);   // eslint-disable-line react-hooks/exhaustive-deps
  const [forwardOpen, setForwardOpen] = useState(false);
  const [buildOpen, setBuildOpen] = useState(false);
  const [onlineOpen, setOnlineOpen] = useState(false);      // Put online (round 81)
  const reopenOnline = useRef(false);                       // back from Cloud machines: Go online again
  useEffect(() => navigation.addListener?.('focus', () => {
    if (reopenOnline.current) { reopenOnline.current = false; setOnlineOpen(true); }
  }), [navigation]);
  const [machinesAt, setMachinesAt] = useState(null);       // Cloud machines, from Put online
  // Rendered or original text — switched in the bottom panel (ArtifactDock).
  const [viewMode, setViewMode] = useState('rendered');
  // The screen opens at once (header, title, skeleton); the heavy parts —
  // a large body, a workspace's panel — render after the transition.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const task = afterInteractions(() => setReady(true));
    return () => task.cancel();
  }, []);
  const [accessOpen, setAccessOpen] = useState(false);
  const me = useSelector(st => st.auth);
  const openSheet = useCallback(() => { setSheetAt(null); setSheetOpen(true); }, []);
  const closeSheet = useCallback(() => { setSheetOpen(false); setSheetAt(null); }, []);
  const openTranslate = useCallback(() => { setSheetAt('translate'); setSheetOpen(true); }, []);
    const [infoOpen, setInfoOpen] = useState(false);
  // An app running full screen: the header steps aside (AppView says when).
  const [appFull, setAppFull] = useState(false);
  useEffect(() => { setAppFull(false); }, [artifactId]);
  // Full screen from the Notebook: the app's tab bar goes too (given back on leaving).
  useHideTabBar(`artifact:${artifactId}`, appFull && route?.name !== 'ArtifactView');
  // A full-screen app owns every touch: no swipe-back from the edge (Back / ✕ leave full screen).
  useEffect(() => {
    navigation.setOptions?.({ gestureEnabled: !appFull, fullScreenGestureEnabled: !appFull });
  }, [navigation, appFull]);

  const goBack = useCallback(() => instantBack(navigation), [navigation]);

  const openInfo = useCallback(() => setInfoOpen(true), []);
  const closeInfo = useCallback(() => setInfoOpen(false), []);
  const openSource = useCallback(() => {
    if (!artifact?.roomId) return;
    setInfoOpen(false);
    // Through openRoomById: the room is made active first (title, colours, participants loaded),
    // then scrolled to the message the entry came from, which flashes.
    const go = (mid) => openRoomById(navigation, store, artifact.roomId, { focusMessageId: mid || null });
    if (artifact.messageId) go(artifact.messageId);
    else messageForArtifact(artifact.roomId, artifact.id).then(go);
  }, [artifact, navigation]);

  const kind = useMemo(
    () => (artifact ? artifactKind(artifact.type, theme) : null),
    [artifact, theme],
  );

  // Live colour of the assistant that generated this, resolved every render.
  const accent = useArtifactAccent(artifact, theme);

  // PAGES OF TEXT: only a window of a long entry renders — about two
  // screens, then more as the reader nears the end. While it is being
  // written, text past the window does not re-render; it appears on scroll.
  const { height: screenH, width: screenW } = useWindowDimensions();
  const [limit, setLimit] = useState(() => firstWindow(screenH, screenW));
  // Only text is cut into pages (round 84): a 3D scene, quiz or app is DATA — cut, it did not parse
  // and its JSON was shown as text (a long scene on the web's taller window).
  const pageable = isPageable(kind?.layout);
  // Round 177: in the language picked on the info line (its text and a recording's transcript).
  // (plainText is declared below; read through a ref so the order of hooks stays as it was.)
  const viewed = useMemo(() => shownIn(artifact, viewLang, sourceOf(artifact, plainTextRef.current)), [artifact, viewLang, translating, plainTextSeen]);   // eslint-disable-line react-hooks/exhaustive-deps
  const fullText = pageable && typeof viewed?.content === 'string' ? viewed.content : null;
  const windowText = useMemo(() => (fullText == null ? null : cutAt(fullText, limit)), [fullText, limit]);
  const more = fullText != null && windowText.length < fullText.length;
  const shown = useMemo(
    () => (viewed && windowText != null && more ? { ...viewed, content: windowText } : viewed),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [windowText, more, viewed?.id, viewed?.title, viewed?.type, viewed?.writing, viewed?.shownLang, more ? null : viewed],
  );
  const canTranslate = translatable(artifact, plainTextRef.current);
  // Translates into `lang` and shows it. A language translated before comes back from the translation
  // cache at once; nothing here can translate → says where to choose a translator.
  const showIn = useCallback(async (lang) => {
    if (!lang) { setViewLang(null); return; }
    if (!artifact) return;
    const text = sourceOf(artifact, plainTextRef.current);
    if (madeFor(artifact, lang, text)) { setViewLang(lang); return; }
    if (translating) return;
    setTranslating({ lang, done: 0, total: 0 });
    try {
      await translateEntry(artifact, lang, {
        text,
        translateText: (text, from, to) => translateText(text, from, to, null, { noQueue: true }),
        detect: detectText,
        onProgress: (done, total) => setTranslating({ lang, done, total }),
      });
      if (!translationsOf(artifact).some(x => x.lang === lang)) {
        dispatch(patchArtifact({ id: artifact.id, translatedTo: withLanguage(translationsOf(artifact), lang) }));
      }
      setViewLang(lang);
    } catch (e) {
      notice(e?.message === 'no-translator'
        ? tr('notebook.translate.none', 'Nothing here can translate it yet: choose a provider for Translation in Providers and machines.')
        : tr('notebook.translate.failed', 'Could not translate this entry'), { kind: 'error' });
      setViewLang(null);
    } finally { setTranslating(null); }
  }, [artifact, translating, dispatch, tr]);
  // Shown in a language whose text is not here yet (after a restart, or the entry changed): again.
  useEffect(() => {
    if (viewLang && artifact && !translating && !madeFor(artifact, viewLang, sourceOf(artifact, plainTextRef.current))) showIn(viewLang);
  }, [viewLang, artifact, translating, showIn, plainTextSeen]);
  const onNearEnd = useCallback(() => setLimit(l => l + WINDOW_STEP), []);

  // Next / previous in the Notebook's order (only when opened from the Notebook).
  // Workspaces too: the pull starts only at the very top / end of the page, so
  // the file tree inside scrolls as usual.
  // Zoomed into a photo, or selecting text: drags belong to that, not to the pull.
  const [bodyZoomed, setBodyZoomed] = useState(false);
  // Select mode: the selected text, for the bar in a FIXED place above the dock.
  const [picked, setPicked] = useState('');
  const [pickCopied, setPickCopied] = useState(false);
  useEffect(() => { if (viewMode !== 'text') setPicked(''); }, [viewMode]);
  const nb = route?.name === 'Artifact' && !bodyZoomed && viewMode !== 'text'
    ? neighbours(artifactId) : { prev: null, next: null };
  const prevArt = useSelector(st => (nb.prev ? artifactById(st, nb.prev) : null) || null);
  const nextArt = useSelector(st => (nb.next ? artifactById(st, nb.next) : null) || null);
  const goNeighbour = useCallback((dir) => {
    const to = dir === 'next' ? nextArt : prevArt;
    if (to) navigation.setParams({ artifactId: to.id, enter: dir, runWorkflow: undefined });
  }, [navigation, nextArt, prevArt]);
  // Arriving from a neighbour: the page slides in from that side.
  const enter = route.params?.enter;
  const slide = useSharedValue(enter === 'next' ? 60 : enter === 'prev' ? -60 : 0);
  const fadeIn = useSharedValue(enter ? 0 : 1);
  useEffect(() => {
    if (!enter) return;
    slide.value = withTiming(0, { duration: 220 });
    fadeIn.value = withTiming(1, { duration: 200 });
  }, [enter, slide, fadeIn]);
  const enterStyle = useAnimatedStyle(() => ({ flex: 1, opacity: fadeIn.value, transform: [{ translateY: slide.value }] }));
  const resolved = useMemo(
    () => (shown ? resolveRenderer(shown, kind.layout) : null),
    [shown, kind],
  );

  // The WHOLE text for copy/share: an imported document's text is a file and
  // a document being written is in documentDrafts, so this is async
  // (features/notebook/plainText.js). Copy used to get a preview or nothing.
  const [plainText, setPlainText] = useState('');
  useEffect(() => {
    let alive = true;
    artifactPlainText(artifact, theme).then(r => { if (!alive) return; setPlainText(r.text); plainTextRef.current = r.text || ''; setPlainTextSeen(n => n + 1); });
    return () => { alive = false; };
  }, [artifact, theme]);

  // Deleted from here (round 58): on to the next entry of the list it was opened from (or the
  // previous one at the end), not back to the Library.
  const deleteArtifact = useCallback(() => {
    if (!artifact) return;
    const to = nextArt ? 'next' : prevArt ? 'prev' : null;
    if (to) goNeighbour(to);
    else goBack();
    dispatch(deleteArtifacts([artifact.id]));
  }, [artifact, dispatch, nextArt, prevArt, goNeighbour, goBack]);

  const actions = useMemo(() => {
    if (!artifact) return [];
    return resolveArtifactActions({
      artifact,
      plainText,
      t: tr,
      dispatch,
      navigation,
      deleteArtifact,
      ui: {
        openInfo: () => setInfoOpen(true),
        // An app's Files / Settings, over the running app (AppView reads the params).
        openAppSheet: (sheet) => navigation.setParams({ appSheet: sheet, appSheetAt: Date.now() }),
        forward: () => setForwardOpen(true),
        openBuild: () => setBuildOpen(true),
        openOnline: () => setOnlineOpen(true),
        access: () => setAccessOpen(true),
        close: closeSheet,
        exportEntry: (a) => (a.workspaceId ? exportWorkspace(a) : exportWorkflow(a)).then(r => savedNotice(r, tr)).catch(e => savedNotice({ ok: false, reason: e?.message }, tr)),
        shareAs: (a, as) => shareEntryFile(a, as).catch(e => notice(tr('notify.shareFailed', 'Could not share'), { kind: 'error', detail: e?.message || null })),
        downloadEntry: (a) => downloadEntry(a).then(r => savedNotice(r, tr)).catch(() => {}),
        // Streamed like message audio; markdown and code are not read out.
        speak: () => speakText({ id: `art_${artifact.id}`, title: artifact.title, text: plainText, dispatch, artifactId: artifact.id }),
        copy: (text) => Clipboard.setStringAsync(text),
        // Photos, recordings, documents with a file: share the FILE, not its text.
        // Round 88: where the system can't share (a desktop browser), the text is copied instead of nothing happening.
        share: (message) => {
          const file = entryCaps(artifact).file;
          // Round 125: text through shareText (the share sheet, else copied with a notice).
          if (!file) return shareText(message, { title: artifact.title || undefined });
          return Promise.resolve(shareFile(file, { title: artifact.title || undefined })).catch(() => {
            if (message) { Clipboard.setStringAsync(message).catch(() => {}); notice(tr('notebook.actions.copiedInstead', 'Sharing is not available here — copied instead'), { kind: 'ok' }); }
            else notice(tr('notify.shareFailed', 'Could not share'), { kind: 'error' });
          });
        },
        // Root-hosted: a ConfirmDialog mounted in this screen would leave its
        // native Modal window behind on navigation and eat every touch.
        // At once over the sheet; the sheet closes with the answer.
        confirm: (cfg) => ConfirmDialogService.show({ ...cfg, onConfirm: (v) => { closeSheet(); cfg.onConfirm?.(v); }, onCancel: () => { closeSheet(); cfg.onCancel?.(); } }),
      },
    });
  }, [artifact, plainText, tr, dispatch, navigation, deleteArtifact, closeSheet]);

  // Round 177: Translate, with the language list in the same sheet.
  const sheetActions = useMemo(() => {
    if (!canTranslate) return actions;
    const translateAction = {
      id: 'translate', icon: 'globe', section: 'primary',
      resolvedLabel: tr('notebook.translate.action', 'Translate'),
      hint: viewLang ? languageName(viewLang) : null,
      panel: ({ close }) => (
        <TranslatePanel theme={theme} tr={tr} artifact={artifact} viewLang={viewLang} translating={translating}
          onShow={(lang) => { close(); showIn(lang); }}
          onTranslate={(lang) => showIn(lang)} />
      ),
    };
    const at = actions.findIndex(a => a.id === 'copy' || a.id === 'share');
    return at < 0 ? [...actions, translateAction] : [...actions.slice(0, at), translateAction, ...actions.slice(at)];
  }, [actions, canTranslate, viewLang, translating, artifact, theme, tr, showIn]);
  // A translation that finished while its sheet is open: the sheet goes, the translation is shown.
  const wasTranslating = useRef(null);
  useEffect(() => {
    if (wasTranslating.current && !translating && sheetAt === 'translate') closeSheet();
    wasTranslating.current = translating;
  }, [translating, sheetAt, closeSheet]);

  // A preview (round 44 R7): kept with "Add to my Library", else gone when this screen goes.
  const [keepOpen, setKeepOpen] = useState(false);
  const myFolders = useSelector(st => st.notebook?.folders || EMPTY_FOLDERS).filter(f => !f.serverId);
  useEffect(() => () => { if (artifactId) dropPreview(artifactId); }, [artifactId]);

  useLayoutEffect(() => {
    if (artifactId && !artifact && isFocused) instantBack(navigation);
  }, [artifactId, artifact, isFocused, navigation]);

  if (!artifactId) return <View style={s.container} />;

  if (!artifact) {
    return (
      <View style={[s.container, { paddingTop: insets.top }]}>
        {/* Above the page (and solid): a pulled page slides UNDER it, never over. */}
        <View style={[b.bar, { zIndex: 10, backgroundColor: theme.colors.bgBase }]}>
          <PillButton theme={theme} icon="chevron-left" label={tr('common.back', "Back")} onPress={goBack} />
          <Text style={b.plainTitle} numberOfLines={1}>{tr('notebook.notFound.title', "Entry not found")}</Text>
        </View>
        <View style={s.notFound}>
          <View style={s.notFoundIcon}>
            <Feather name="file-minus" size={28} color={theme.colors.textGhost} />
          </View>
          <Text style={s.notFoundText}>{tr('notebook.notFound.body', "It may have been deleted.")}</Text>
        </View>
      </View>
    );
  }

  const { renderer, data, empty, degraded } = resolved;
  const Body = renderer.Body;
  // Text entries get Select / Speak in the info row (photos and audio don't).
  const isText = !['image', 'audio', 'video', 'workspace', 'app'].includes(artifact.type) && !!plainText;
  // pageHeight: what is visible under the header and the info row, above the
  // tab bar (when there is one) — a video is sized to fit it.
  // Round 95 — "image and video screens should fill the whole screen by default, like a high-quality
  // viewer": a photo or a video takes all the room under the header (its details are behind the title).
  const media = artifact.type === 'image' || artifact.type === 'video';
  const viewCtx = { selecting: viewMode === 'text', onZoomChange: setBodyZoomed, onTextPick: setPicked, fill: media,
    pageHeight: media ? screenH - insets.top - insets.bottom - 56 : screenH - insets.top - insets.bottom - 56 - 52 - 24 - 12 - 8 };   // header (· info row · page padding · gap under the video)

  return (
    <View style={[s.container, { paddingTop: appFull ? 0 : insets.top }]}
      // A video's controls hide when you tap anywhere else on the page.
      onTouchStart={artifact.type === 'video' ? (e) => videoPageTouch(e.nativeEvent.pageX, e.nativeEvent.pageY) : undefined}>

      {/* Above the page (and solid): a pulled page slides UNDER it, never over.
          Gone while an app runs full screen (the app keeps its place in the tree). */}
      {!appFull && (
      <View style={[b.bar, { zIndex: 10, backgroundColor: theme.colors.bgBase }]}>
        <PillButton theme={theme} icon="chevron-left" label={tr('common.back', "Back")} onPress={goBack} />
          <TitleChip theme={theme} onPress={openInfo} accessibilityLabel={tr('notebook.info.open', 'Artifact details')}>
          {/* Badge keeps the TYPE colour — the kind of thing this is. The
              accent (assistant colour) carries authorship everywhere else. */}
          <View style={[s.badge, { backgroundColor: `${kind.color}22` }]}>
            <EntryIcon icon={kind.icon} color={kind.color} size={11} appIcon={artifact.appIcon || null} />
          </View>
          <View style={b.chipText}>
            <Text style={b.titleText} numberOfLines={1}>
              {artifact.title || tr('notebook.fallbackTitle', "From a room")}
            </Text>
            <Text style={[b.kindText, { color: accent }]} numberOfLines={1}>
              {typeLabel(artifact.type)}
            </Text>
          </View>
        </TitleChip>
        <View style={b.actions}>
          {artifact.previewing ? (
            // A published app looked at from search (round 44 R7): keep it, in a folder you choose.
            <PillButton theme={theme} icon="download" label={tr('apps.addMine', 'Add to my Library')} onPress={() => setKeepOpen(true)} />
          ) : (
          <PillButton
            theme={theme}
            icon="more-vertical"
            label={tr('common.more', "More")}
            onPress={openSheet}
          />
          )}
        </View>
      </View>
      )}

      {/* Docked, not floating, and outside the ScrollView: the transport must
          not scroll away while you read along with the transcript. Claims the
          player slot, so the root mini bar hides while this screen is up. */}
      {data.wantsPlayer && (
        <InlineAudioPlayer artifact={artifact} accent={accent} cues={data.cues} bottomInset={insets.bottom} />
      )}

      {/* An app fills the space under the header: no page around it. */}
      {artifact.type === 'app' ? (
        <AppView key={artifact.id} artifact={artifact} theme={theme} tr={tr} bottomInset={insets.bottom} prev={prevArt} next={nextArt} onGo={goNeighbour} onFullChange={setAppFull}
          openSheet={route.params?.appSheet ? { sheet: route.params.appSheet, at: route.params.appSheetAt } : null} />
      ) : artifact.type === 'model3d' ? (
        // A 3D model fills the space under the header too (round 80): the viewport is the page.
        <View style={{ flex: 1 }}>
          <Body data={data} artifact={artifact} theme={theme} accent={accent} tr={tr} bottomInset={insets.bottom} />
        </View>
      ) : (
      <Animated.View style={enterStyle}>
      <NeighborPull prev={prevArt} next={nextArt} onGo={goNeighbour} onNearEnd={onNearEnd} watchEnd={more}
        theme={theme} tr={tr} bottomInset={insets.bottom}>
      {(pull) => (
      <PullScrollView
        {...pull}
        contentContainerStyle={[s.scroll, media ? { paddingTop: 0, paddingBottom: artifact.notes ? insets.bottom + 24 : 0 } : { paddingBottom: insets.bottom + 24 }]}
        showsVerticalScrollIndicator={false}
      >
        {!ready && (artifact.type === 'workflow' || artifact.type === 'workspace') && (
          <View style={{ paddingHorizontal: 16, paddingVertical: 10, gap: 10 }}>
            <Skeleton.Block h={38} r={10} />
            <Skeleton.Rows rows={4} rowH={30} inset={0} />
          </View>
        )}
        {/* The info row scrolls WITH the page (it stayed fixed on top). A photo or a video: none.
            Round 177: on top of every entry (a workflow's or a workspace's was under its panel), with
            the 🌐 that translates it. */}
        {!media && <ArtifactMetaRow
          artifact={artifact}
          typeLabel={typeLabel(artifact.type)}
          plainText={plainText}
          theme={theme}
          hint={null}
          language={canTranslate ? {
            // Round 186: what a screen reader says for the bare 🌐 (it shows no words any more).
            label: translating ? tr('notebook.translate.progress', 'Translating: {{n}}%', { n: translating.total ? Math.round((translating.done / translating.total) * 100) : 0 })
              : viewLang ? tr('notebook.translate.shownIn', 'In {{language}} · translate', { language: languageName(viewLang) }) : tr('notebook.translate.short', 'Translate'),
            on: !!viewLang || !!translating,
            busy: !!translating,
            onPress: openTranslate,
          } : null}
        />}
        {ready && artifact.type === 'workflow' && <WorkflowPanel artifact={artifact} theme={theme} autoRun={!!route.params?.runWorkflow} />}
        {ready && artifact.type === 'workspace' && !!artifact.workspaceId && <WorkspacePanel artifact={artifact} theme={theme} />}

        {degraded && (
          <View style={s.metaRow}>
            <Text style={s.meta}>{tr('notebook.rawFallback', "Shown as plain text: this entry could not be displayed in its usual form.")}</Text>
          </View>
        )}

        {/* A workspace's content is its panel (files, README) — never "no content" under it (round 54). */}
        {empty && artifact.type === 'workspace' ? null : empty ? (
          <View style={s.block}>
            <Text style={s.emptyBody}>{tr('notebook.noContent', "This entry has no content yet.")}</Text>
          </View>
        ) : (<>
          {ready || artifact.type === 'video' || artifact.type === 'image' ? (
            // A video draws its own placeholder at its real size (no text skeleton first).
            <ArtifactViewContext.Provider value={viewCtx}>
              {/* Long-press the text: Select mode (a real text field: Android's own
                  handles across lines). The normal view never selects by itself. */}
              {isText && viewMode !== 'text' ? (
                <Pressable onLongPress={() => setViewMode('text')} delayLongPress={650} android_disableSound unstable_pressDelay={120}>
                  <Body data={data} artifact={artifact} theme={theme} accent={accent} tr={tr} />
                </Pressable>
              ) : (
                <Body data={data} artifact={artifact} theme={theme} accent={accent} tr={tr} />
              )}
            </ArtifactViewContext.Provider>
          ) : (
            <View style={{ paddingHorizontal: 16, paddingTop: 8 }}><Skeleton.Rows rows={7} rowH={44} inset={0} /></View>
          )}
          {/* Notes kept with the entry (Markdown; an assistant's set_notes or yours). */}
          {ready && !!artifact.notes && (
            <View style={{ gap: 6, paddingTop: 10 }}>
              <Text style={[s.meta, { paddingHorizontal: 20, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 }]}>{tr('notebook.notesLabel', 'Notes')}</Text>
              <Prose text={artifact.notes} theme={theme} />
            </View>
          )}
          {ready && more && (
            // More text below: rendered when the reader gets near it.
            <View style={{ paddingHorizontal: 16, paddingTop: 4 }}><Skeleton.Rows rows={2} rowH={30} inset={0} /></View>
          )}
        </>)}
      </PullScrollView>
      )}
      </NeighborPull>
      </Animated.View>
      )}

      {/* The selection's actions: always in the same place (over the dock), so
          nothing in the text moves when a selection starts or ends. */}
      {viewMode === 'text' && !!picked && (
        <View pointerEvents="box-none" style={[st2.pickBar, { bottom: insets.bottom + 64 }]}>
          <View style={[st2.pickInner, { backgroundColor: theme.colors.bgElevated, borderColor: theme.colors.border }]}>
            <Text style={{ flex: 1, fontSize: 12.5, color: theme.colors.textSecondary }} numberOfLines={1}>{`“${picked.slice(0, 60)}${picked.length > 60 ? '…' : ''}”`}</Text>
            <Pressable hitSlop={8} style={st2.pickBtn} accessibilityLabel={tr('common.copySelection', 'Copy selection')}
              onPress={() => { Clipboard.setStringAsync(picked).catch(() => {}); setPickCopied(true); setTimeout(() => setPickCopied(false), 1200); }}>
              <Feather name={pickCopied ? 'check' : 'copy'} size={17} color={pickCopied ? theme.colors.accent : theme.colors.textSecondary} />
            </Pressable>
            <Pressable hitSlop={8} style={st2.pickBtn} accessibilityLabel={tr('common.listenSelection', 'Listen to selection')}
              onPress={() => speakWord(picked, detectLanguage(picked).lang || 'en').catch(() => {})}>
              <Feather name="volume-2" size={17} color={theme.colors.textSecondary} />
            </Pressable>
          </View>
        </View>
      )}


      {artifact.type !== 'model3d' && <ArtifactDock
        artifact={artifact}
        theme={theme}
        t={tr}
        mode={viewMode}
        onMode={setViewMode}
        canSwitch={isText}
        bottomInset={insets.bottom}
      />}

      <ArtifactInfoSheet
        visible={infoOpen}
        onClose={closeInfo}
        artifact={artifact}
        accent={accent}
        onOpenSource={openSource}
      />

      <BuildSheet visible={buildOpen} onClose={() => setBuildOpen(false)} artifact={artifact} />

      <PutOnlineSheet visible={onlineOpen} onClose={() => setOnlineOpen(false)} artifact={artifact}
        onMachines={() => {
          // Over this screen: Back returns here, with Go online open again (round 91).
          const h = (store.getState().instances?.list || []).find(i => i.mode === 'hosted');
          setOnlineOpen(false);
          if (h) { reopenOnline.current = true; setTimeout(() => navigation.navigate('CloudMachines', { instanceId: h.id }), 300); }
        }}
        onProjects={() => {
          const home = projectHome(store.getState(), artifact);
          if (!home) return;
          setOnlineOpen(false);
          setTimeout(() => openProject({ instanceId: home.instanceId, serverId: home.server, entryId: artifact.id, entryTitle: artifact.title || null }), 250);
        }} />
      {machinesAt ? <CloudMachinesSheet visible instanceId={machinesAt} onClose={() => setMachinesAt(null)} /> : null}

      <ForwardSheet
        visible={forwardOpen}
        artifact={artifact}
        onClose={() => setForwardOpen(false)}
        onSend={(targets) => {
          const r = forwardArtifact({
            artifact, targets, dispatch,
            from: { userId: me.user?.id || me.guestId || null, displayName: me.user?.displayName || me.guestDisplayName || 'You' },
          });
          notifyForwarded(r, { navigation, store, tr });
          setForwardOpen(false);
        }}
      />
      <AccessSheet
        visible={accessOpen}
        artifact={artifact}
        onClose={() => setAccessOpen(false)}
        onSave={(access) => { dispatch(patchArtifact({ id: artifact.id, access })); setAccessOpen(false); }}
      />

      {!!artifact.previewing && (
        <FolderPickerSheet visible={keepOpen} folders={myFolders} theme={theme} tr={tr} mode="import"
          onClose={() => setKeepOpen(false)}
          onNew={null}
          onPick={(folderId) => { setKeepOpen(false); keepPreview(artifact.id, folderId); notice(tr('apps.added', '{{name}} is in your Library', { name: artifact.title || 'App' }), { kind: 'ok' }); }} />
      )}
      <ActionSheet
        visible={sheetOpen}
        onClose={closeSheet}
        title={artifact.title}
        actions={sheetActions}
        sectionOrder={SECTION_ORDER}
        startWith={sheetAt}
      />
    </View>
  );
}

const styleCache = new WeakMap();
function makeStyles(theme) {
  let s = styleCache.get(theme);
  if (!s) { s = build(theme); styleCache.set(theme, s); }
  return s;
}

function build(theme) {
  const c = theme.colors;
  const ty = theme.typography;
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: c.bgBase },
    badge: { width: BAR.avatar, height: BAR.avatar, borderRadius: BAR.avatar / 2, alignItems: 'center', justifyContent: 'center' },
    scroll: { paddingTop: 4 },
    block: { paddingHorizontal: 20 },

    metaRow: {
      flexDirection: 'row', alignItems: 'center', gap: 6,
      paddingHorizontal: 20, paddingBottom: 16, flexWrap: 'wrap',
    },
    meta: { fontSize: ty.sizeXs, color: c.textGhost },
    metaDot: { width: 3, height: 3, borderRadius: 2, backgroundColor: c.textGhost, marginHorizontal: 2 },

    emptyBody: { fontSize: 15, lineHeight: 23, color: c.textGhost },

    notFound: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: 40 },
    notFoundIcon: {
      width: 64, height: 64, borderRadius: 32, borderWidth: 1, borderColor: c.borderStrong,
      alignItems: 'center', justifyContent: 'center',
    },
    notFoundText: { color: c.textSecondary, fontSize: ty.sizeMd, textAlign: 'center' },
  });
}

const st2 = StyleSheet.create({
  pickBar: { position: 'absolute', left: 12, right: 12, zIndex: 20 },
  pickInner: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, paddingLeft: 14, paddingRight: 4, height: 46 },
  pickBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
});
