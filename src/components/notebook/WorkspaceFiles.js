/**
 * Inspect a workspace: its folders and files as a tree, and for one file its
 * STRUCTURE (functions, classes, methods with line ranges — from the project
 * map's code index) and its numbered content. Read-only.
 */
import { afterInteractions } from '../../utils/afterInteractions';
import { importImagesFromWorkspace } from '../../services/media/imageTransfer';
import { onWorkspaceChange } from '../../services/workspace/journal';
import { t as tx } from '../../i18n';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Image } from '../../ui/LiveImage';
// Gesture-handler ScrollView: inside sheets and bubbles a plain one loses the touch.
import { ScrollView } from 'react-native-gesture-handler';
import Feather from '@expo/vector-icons/Feather';
import BottomSheet from '../ui/BottomSheet';
import Skeleton from '../ui/Skeleton';
import { listDir, readFile, readBase64 } from '../../services/workspace/storage';
import { useScreenInsets } from '../../navigation/useScreenInsets';
import { listMaps, symbolsOfFile } from '../../db/maps';
import { diffLines } from '../../utils/lineDiff';
import { downloadWorkspaceFile, shareWorkspaceFile } from '../../services/media/save';
import { notice } from '../../ui/notice';
import { unzipSync } from 'fflate';
import MessageContent from '../room/bubble/MessageContent';

const MAX_LINES = 400;
// Shown as a picture, not as text.
const IMAGE = /\.(png|jpe?g|gif|webp|bmp)$/i;
// Not read as text (a .zip or .docx read as text froze the sheet): listed, extracted or just offered.
const BINARY = /\.(zip|docx|xlsx|pptx|pdf|mp3|m4a|wav|ogg|mp4|mov|webm|gz|tar|7z|rar|bin|exe|so|dylib|wasm|sqlite|db|ttf|otf|woff2?)$/i;
const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp' };
const KIND_ICON = { class: 'box', method: 'corner-down-right', function: 'code', type: 'hash', variable: 'circle', module: 'package', macro: 'zap', section: 'bookmark' };
const fmtSize = (n) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(1)} MB`);

/**
 * The tree, LAZY: the top level is read after the screen has opened (a
 * skeleton until then), each folder when it is expanded; listings are cached
 * for this workspace so re-expanding is instant.
 */
const listings = new Map();   // `${workspaceId}:${path}` (+ ":h" with hidden folders) → { dirs, files }
// Round 116: hidden folders (.vexyline — the context cards, .git) shown or not; kept while the app runs.
let showHidden = false;
/** Forget what was listed for a workspace (round 54): files an assistant wrote while the
 * screen was open did not show until the app restarted — the listing was cached for good. */
export function forgetListings(workspaceId) {
  for (const k of [...listings.keys()]) if (k.startsWith(`${workspaceId}:`)) listings.delete(k);
}
const listingOf = (workspaceId, path) => {
  const key = `${workspaceId}:${path}${showHidden ? ':h' : ''}`;
  if (!listings.has(key)) listings.set(key, listDir(workspaceId, path, { hidden: showHidden }));
  return listings.get(key);
};

/** A section title you tap to fold / unfold (Files, History). */
export function FoldHeader({ label, open, onToggle, c, right = null }) {
  return (
    <Pressable onPress={onToggle} hitSlop={6} accessibilityRole="button" accessibilityState={{ expanded: !!open }}
      style={({ pressed }) => [st.fold, pressed && { opacity: 0.6 }]}>
      <Text style={[st.label, { color: c.textGhost, marginTop: 0, marginBottom: 0 }]}>{label}</Text>
      <Feather name={open ? 'chevron-down' : 'chevron-right'} size={13} color={c.textGhost} />
      <View style={{ flex: 1 }} />
      {right}
    </Pressable>
  );
}

export default function WorkspaceFiles({ workspaceId, theme }) {
  const c = theme.colors;
  const [shown, setShown] = useState(true);   // Files: open by default
  const [hidden, setHidden] = useState(showHidden);
  const [root, setRoot] = useState(() => listings.get(`${workspaceId}:${showHidden ? ':h' : ''}`) || null);
  const [open, setOpen] = useState(() => new Map());   // path → listing (expanded)
  const [viewing, setViewing] = useState(null);
  useEffect(() => {
    if (root) return undefined;
    const task = afterInteractions(() => setRoot(listingOf(workspaceId, '')));
    return () => task.cancel();
  }, [workspaceId, root]);
  // Written while you look (an assistant, a sync): the tree is read again, a moment later.
  useEffect(() => {
    let timer = null;
    const off = onWorkspaceChange((ws) => {
      if (ws !== workspaceId || timer) return;
      timer = setTimeout(() => {
        timer = null;
        forgetListings(workspaceId);
        setRoot(listingOf(workspaceId, ''));
        setOpen((m) => { const n = new Map(); for (const k of m.keys()) n.set(k, listingOf(workspaceId, k)); return n; });
      }, 600);
    });
    return () => { off(); clearTimeout(timer); };
  }, [workspaceId]);
  const toggle = useCallback((path) => setOpen((m) => {
    const n = new Map(m);
    if (n.has(path)) n.delete(path); else n.set(path, listingOf(workspaceId, path));
    return n;
  }), [workspaceId]);

  const flipHidden = () => {
    showHidden = !hidden;
    setHidden(showHidden);
    setRoot(listingOf(workspaceId, ''));
    setOpen((m) => { const n = new Map(); for (const k of m.keys()) n.set(k, listingOf(workspaceId, k)); return n; });
  };
  const eye = shown ? (
    <Pressable onPress={flipHidden} hitSlop={8} accessibilityRole="switch" accessibilityState={{ checked: hidden }}
      accessibilityLabel={tx('notebook.ui.workspaceFiles.hidden', 'Show hidden folders')} style={({ pressed }) => [st.hiddenBtn, pressed && { opacity: 0.6 }]}>
      <Feather name={hidden ? 'eye' : 'eye-off'} size={13} color={hidden ? c.accent : c.textGhost} />
      <Text style={{ fontSize: 11.5, color: hidden ? c.accent : c.textGhost }}>{tx('notebook.ui.workspaceFiles.hiddenShort', 'Hidden')}</Text>
    </Pressable>
  ) : null;
  const head = <FoldHeader label={tx('notebook.ui.workspaceFiles.title', 'Files')} open={shown} onToggle={() => setShown(v => !v)} c={c} right={eye} />;
  if (!shown) return head;
  if (!root) return <View>{head}<Skeleton.Rows rows={5} rowH={30} inset={0} /></View>;
  const rows = [];
  const walk = (listing, depth) => {
    listing.dirs.forEach((d) => {
      const isOpen = open.has(d.path);
      rows.push(
        <Pressable key={`d:${d.path}`} onPress={() => toggle(d.path)} style={({ pressed }) => [st.row, { paddingLeft: 4 + depth * 14 }, pressed && { backgroundColor: c.bgBase }]}>
          <Feather name={isOpen ? 'chevron-down' : 'chevron-right'} size={13} color={c.textGhost} />
          <Feather name="folder" size={14} color={c.accent} />
          <Text style={[st.name, { color: c.textPrimary }]} numberOfLines={1}>{d.name}</Text>
        </Pressable>,
      );
      if (isOpen) walk(open.get(d.path), depth + 1);
    });
    listing.files.forEach((f) => {
      rows.push(
        <Pressable key={`f:${f.path}`} onPress={() => setViewing(f)} style={({ pressed }) => [st.row, { paddingLeft: 21 + depth * 14 }, pressed && { backgroundColor: c.bgBase }]}>
          <Feather name="file-text" size={14} color={c.textSecondary} />
          <Text style={[st.name, { color: c.textPrimary }]} numberOfLines={1}>{f.name}</Text>
          <Text style={{ fontSize: 11.5, color: c.textGhost }}>{fmtSize(f.size)}</Text>
        </Pressable>,
      );
    });
  };
  walk(root, 0);
  const empty = !root.dirs.length && !root.files.length;

  return (
    <View>
      {head}
      {empty ? <Text style={{ fontSize: 12.5, color: c.textGhost }}>{tx('notebook.ui.workspaceFiles.empty', 'No files yet.')}</Text> : rows}
      <FileSheet file={viewing} workspaceId={workspaceId} onClose={() => setViewing(null)} theme={theme} />
    </View>
  );
}

/**
 * One file, read-only: structure + numbered content — or, with `diff`
 * ({ before, after, kind, kept }), what a change did to it, GitHub-style.
 */
export function FileSheet({ file, workspaceId, onClose, theme, diff = null, range = null }) {
  const c = theme.colors;
  // The sheet's end stays clear of the system / tab bar (the last lines were under it).
  const insets = useScreenInsets();
  const [text, setText] = useState(null);
  const [image, setImage] = useState(null);   // data URI of an image file
  const [symbols, setSymbols] = useState([]);
  const isMd = !!file && /\.(md|markdown)$/i.test(file.path);
  const [mdText, setMdText] = useState(!!range);   // .md: rendered by default; "Text" shows the source (a range: the lines)
  useEffect(() => { setMdText(!!range); }, [file?.path, range]);
  useEffect(() => {
    if (!file || diff) return undefined;
    let live = true;
    setText(null); setSymbols([]); setImage(null);
    if (IMAGE.test(file.path)) {
      const ext = file.path.split('.').pop().toLowerCase();
      readBase64(workspaceId, file.path).then(b64 => { if (live) { setImage(b64 ? `data:${MIME[ext] || 'image/png'};base64,${b64}` : ''); setText(''); } }).catch(() => live && setText(''));
      return () => { live = false; };
    }
    if (BINARY.test(file.path)) {
      // A .zip: its contents listed; a .docx: its text; anything else: download / share only.
      const ext = file.path.split('.').pop().toLowerCase();
      if (ext === 'zip' || ext === 'docx') {
        readBase64(workspaceId, file.path).then((b64) => {
          if (!live) return;
          // eslint-disable-next-line global-require
          const { base64ToBytes } = require('../../services/workspace/transfer');
          const bytes = base64ToBytes(b64 || '');
          if (ext === 'docx') {
            // eslint-disable-next-line global-require
            try { setText(require('../../services/documents/extract/docx').extractDocx(bytes).text || ''); } catch { setText('\u0000'); }
          } else {
            // Round 178: through the import at the top — a require() here took fflate's CommonJS build, so
            // phones carried fflate twice (its ESM build for every other import).
            const names = [];
            try { unzipSync(bytes, { filter: (f) => { names.push(`${f.name}  (${fmtSize(f.originalSize || 0)})`); return false; } }); } catch { /* not a zip */ }
            setText(names.length ? names.join('\n') : '\u0000');
          }
        }).catch(() => live && setText('\u0000'));
      } else setText('\u0000');
      return () => { live = false; };
    }
    readFile(workspaceId, file.path).then(t => live && setText(t ?? '')).catch(() => live && setText(''));
    listMaps({ kind: 'project', scopeId: workspaceId })
      .then(maps => (maps[0] ? symbolsOfFile(maps[0].id, file.path) : []))
      .then(s => live && setSymbols(s)).catch(() => {});
    return () => { live = false; };
  }, [file, workspaceId, diff]);
  const lines = String(text || '').split('\n');
  const binary = text != null && /\u0000/.test(text.slice(0, 2000));
  const width = String(Math.min(lines.length, MAX_LINES)).length;
  return (
    <BottomSheet visible={!!file} onClose={onClose} snapTo={0.85} eager
      header={<Text style={[st.title, { color: c.textPrimary }]} numberOfLines={2}>{file?.path}</Text>}>
      {/* The sheet's body does not scroll by itself: a long file ran under the
          navigation bar with no way to reach its end. */}
      <ScrollView style={{ flex: 1 }} contentContainerStyle={[st.pad, { paddingBottom: insets.bottom + 24 }]} nestedScrollEnabled showsVerticalScrollIndicator>
        <Text style={{ fontSize: 12, color: c.textGhost }}>
          {diff ? diffSummary(diff) : range ? tx('notebook.ui.workspaceFiles.linesRead', 'Lines {{from}}–{{to}} of {{total}} (what was read)', { from: range.from, to: range.to, total: lines.length })
            : file ? (image != null ? fmtSize(file.size) : `${fmtSize(file.size)} · ${lines.length} ${tx('notebook.ui.workspaceFiles.lines', 'lines')}`) : ''}
        </Text>
        {!diff && !!file && <FileActions workspaceId={workspaceId} path={file.path} c={c} />}
        {!!diff && <DiffBody diff={diff} c={c} />}
        {!diff && symbols.length > 0 && (
          <View style={{ gap: 2 }}>
            <Text style={[st.label, { color: c.textGhost }]}>{tx('notebook.ui.workspaceFiles.structure', 'Structure')}</Text>
            {symbols.slice(0, 80).map(sym => (
              <View key={sym.id} style={[st.sym, { paddingLeft: (sym.meta?.qualified || '').split(/\.|::/).length > 1 ? 16 : 0 }]}>
                <Feather name={KIND_ICON[sym.type] || 'code'} size={12} color={c.accent} />
                <Text style={{ flex: 1, fontSize: 12.5, color: c.textPrimary, fontFamily: 'monospace' }} numberOfLines={1}>
                  {sym.meta?.signature || sym.title}
                </Text>
                <Text style={{ fontSize: 11, color: c.textGhost }}>{sym.lineFrom}–{sym.lineTo}</Text>
              </View>
            ))}
          </View>
        )}
        {!diff && (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={[st.label, { color: c.textGhost }]}>{tx('notebook.ui.workspaceFiles.content', 'Content')}</Text>
            {isMd && (
              <View style={[st.seg, { borderColor: c.border }]}>
                {[[false, tx('notebook.ui.workspaceFiles.rendered', 'Rendered')], [true, tx('notebook.ui.workspaceFiles.source', 'Text')]].map(([v, label]) => (
                  <Pressable key={String(v)} onPress={() => setMdText(v)} accessibilityRole="button" accessibilityState={{ selected: mdText === v }}
                    style={[st.segBtn, { backgroundColor: mdText === v ? c.accent : 'transparent' }]}>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: mdText === v ? '#fff' : c.textSecondary }}>{label}</Text>
                  </Pressable>
                ))}
              </View>
            )}
          </View>
        )}
        {!diff && image != null ? (
          image ? <Image source={{ uri: image }} style={[st.image, { backgroundColor: c.bgBase }]} resizeMode="contain" accessibilityLabel={file?.path} />
            : <Text style={{ fontSize: 12.5, color: c.textGhost }}>{tx('notebook.ui.workspaceFiles.imageFailed', 'This image could not be read.')}</Text>
        ) : diff ? null : text == null ? <Skeleton.Code lines={14} />
          : binary ? <Text style={{ fontSize: 12.5, color: c.textGhost }}>{tx('notebook.ui.workspaceFiles.binary', 'Binary file — not shown.')}</Text>
            : isMd && !mdText ? (
              <View style={[st.code, { backgroundColor: c.bgBase, paddingHorizontal: 14 }]}>
                <MessageContent text={text} role="assistant" theme={theme} style={{ color: c.textPrimary, fontSize: 14.5, lineHeight: 21 }} />
              </View>
            ) : (
              <View style={[st.code, { backgroundColor: c.bgBase }]}>
                <ScrollView horizontal nestedScrollEnabled directionalLockEnabled showsHorizontalScrollIndicator={false}>
                  <Text selectable style={{ fontFamily: 'monospace', fontSize: 12, color: c.textPrimary }}>
                    {range
                      // Only the lines a step read, with their real numbers.
                      ? lines.slice(Math.max(0, range.from - 1), Math.min(lines.length, range.to)).map((l, i) => `${String(range.from + i).padStart(String(range.to).length)}│ ${l}`).join('\n')
                      : lines.slice(0, MAX_LINES).map((l, i) => `${String(i + 1).padStart(width)}│ ${l}`).join('\n')}
                  </Text>
                </ScrollView>
                {!range && lines.length > MAX_LINES && (
                  <Text style={{ fontSize: 12, color: c.textGhost, marginTop: 8 }}>
                    {tx('notebook.ui.workspaceFiles.more', 'First {{n}} of {{total}} lines shown.', { n: MAX_LINES, total: lines.length })}
                  </Text>
                )}
              </View>
            )}
      </ScrollView>
    </BottomSheet>
  );
}

/** Download (where you choose) and Share (any app). */
function FileActions({ workspaceId, path, c }) {
  const [busy, setBusy] = useState(null);
  const run = async (which) => {
    if (busy) return;
    setBusy(which);
    try {
      if (which === 'library') {
        // A picture of the project into the Library (round 55): its .txt caption paired; one that
        // came from the Library is the same entry again.
        const r = await importImagesFromWorkspace(workspaceId, [path]);
        notice(r.linked.length ? tx('notebook.ui.workspaceFiles.alreadyInLibrary', 'Already in your Library — linked, not copied again') : tx('notebook.ui.workspaceFiles.addedToLibrary', 'Added to your Library'));
        return;
      }
      const r = which === 'download' ? await downloadWorkspaceFile(workspaceId, path) : await shareWorkspaceFile(workspaceId, path);
      if (which === 'download' && r?.ok) notice(tx('notebook.ui.workspaceFiles.saved', 'Saved {{name}}', { name: path.split('/').pop() }));
    } finally { setBusy(null); }
  };
  const Btn = ({ id, icon, label }) => (
    <Pressable onPress={() => run(id)} disabled={!!busy} accessibilityRole="button" accessibilityLabel={label}
      style={({ pressed }) => [st.btn, { borderColor: c.border, backgroundColor: pressed ? c.bgBase : 'transparent', opacity: busy && busy !== id ? 0.5 : 1 }]}>
      <Feather name={icon} size={15} color={c.accent} />
      <Text style={{ fontSize: 13.5, fontWeight: '600', color: c.textPrimary }}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <Btn id="download" icon="download" label={tx('notebook.ui.workspaceFiles.download', 'Download')} />
      <Btn id="share" icon="share-2" label={tx('notebook.ui.workspaceFiles.share', 'Share')} />
      {IMAGE.test(path) && <Btn id="library" icon="book" label={tx('notebook.ui.workspaceFiles.toLibrary', 'To Library')} />}
    </View>
  );
}

const diffSummary = (d) => (d.kind === 'create' ? tx('notebook.ui.diff.created', 'New file')
  : d.kind === 'delete' ? tx('notebook.ui.diff.deleted', 'Deleted') : tx('notebook.ui.diff.edited', 'Edited'));

/** Hunks with old / new line numbers; additions and removals tinted. */
function DiffBody({ diff, c }) {
  const d = useMemo(() => (diff.kept ? diffLines(diff.before, diff.after) : null), [diff]);
  if (!d) return <Text style={{ fontSize: 12.5, color: c.textGhost }}>{tx('notebook.ui.diff.tooLarge', 'This file was too large to keep its earlier version, so the change cannot be shown line by line.')}</Text>;
  if (!d.hunks.length) return <Text style={{ fontSize: 12.5, color: c.textGhost }}>{tx('notebook.ui.diff.same', 'No line changed.')}</Text>;
  const green = 'rgba(46,160,67,0.18)'; const red = 'rgba(248,81,73,0.18)';
  return (
    <View style={{ gap: 10 }}>
      <Text style={{ fontSize: 12.5, fontWeight: '700' }}>
        <Text style={{ color: '#3fb950' }}>+{d.added}</Text><Text style={{ color: c.textGhost }}>  </Text><Text style={{ color: '#f85149' }}>−{d.removed}</Text>
      </Text>
      {d.hunks.slice(0, 40).map((h, i) => (
        <View key={i} style={[st.code, { backgroundColor: c.bgBase, padding: 0, overflow: 'hidden' }]}>
          <Text style={{ fontFamily: 'monospace', fontSize: 11.5, color: c.textGhost, paddingHorizontal: 8, paddingVertical: 4 }}>
            {`@@ −${h.oldStart} +${h.newStart} @@`}
          </Text>
          <ScrollView horizontal nestedScrollEnabled directionalLockEnabled showsHorizontalScrollIndicator={false}>
            <View>
              {h.lines.map((l, k) => (
                <Text key={k} selectable style={{ fontFamily: 'monospace', fontSize: 12, color: c.textPrimary, backgroundColor: l.t === '+' ? green : l.t === '-' ? red : 'transparent', paddingHorizontal: 8 }}>
                  {`${String(l.a ?? '').padStart(4)} ${String(l.b ?? '').padStart(4)} ${l.t} ${l.text}`}
                </Text>
              ))}
            </View>
          </ScrollView>
        </View>
      ))}
    </View>
  );
}

const st = StyleSheet.create({
  label: { fontSize: 11.5, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5, marginTop: 6, marginBottom: 2 },
  fold: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingTop: 6, paddingBottom: 4 },
  hiddenBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 4 },
  seg: { flexDirection: 'row', borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  segBtn: { paddingHorizontal: 10, paddingVertical: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingVertical: 6, paddingRight: 4 },
  name: { flex: 1, fontSize: 13.5 },
  title: { fontSize: 15, fontWeight: '700', paddingHorizontal: 20, paddingBottom: 8, fontFamily: 'monospace' },
  pad: { paddingHorizontal: 20, paddingBottom: 30, gap: 8 },
  sym: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 2 },
  code: { borderRadius: 8, padding: 10 },
  image: { width: '100%', height: 320, borderRadius: 10 },
  btn: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth },
});
