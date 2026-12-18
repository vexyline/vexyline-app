/**
 * An app's README.md on its start screen (round 30 C7): the app's own
 * description, styled like the Notebook's text — and a link to another .md
 * file of the app ([Guide](docs/guide.md)) opens THAT page here, with ‹ back.
 * Read from the app's project (workspace); nothing shows when it has none.
 * Known in the FIRST frame (the file list is read synchronously): an app
 * with a README shows its skeleton — sized from the file — until the text is
 * read, then the text (kept per app, so coming back shows it at once). No
 * README: nothing, from the start — never a box that appears and goes.
 */
import React, { memo, useCallback, useEffect, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import MessageContent, { MdLinkContext } from '../../room/bubble/MessageContent';
import { readFile, listFiles } from '../../../services/workspace/storage';
import { onWorkspaceChange } from '../../../services/workspace/journal';
import Skeleton from '../../ui/Skeleton';

// The last text read per app/page: re-entering the app shows it at once.
const cache = new Map();   // `${ws}:${path}` → text

/** The README of a project: README.md / readme.md / Readme.md at the root. */
export function readmePath(files) {
  return (files || []).map(f => f.path).find(p => /^readme\.md$/i.test(p)) || null;
}

/** A link from `from` (a .md path in the project) → the project path it names, or null. */
export function resolveMdLink(from, href) {
  const h = String(href || '').trim();
  if (!h || /^[a-z][a-z0-9+.-]*:/i.test(h) || h.startsWith('#')) return null;   // web, entry:, anchors
  const clean = h.split('#')[0].split('?')[0];
  if (!/\.md$/i.test(clean)) return null;
  const base = clean.startsWith('/') ? [] : String(from || '').split('/').slice(0, -1);
  for (const part of clean.replace(/^\//, '').split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') { if (!base.length) return null; base.pop(); } else base.push(part);
  }
  return base.join('/');
}

function AppReadme({ workspaceId, theme, tr, tint, plain = false }) {
  const c = theme.colors;
  // Synchronous: whether there is a README (and how big) is known before the first paint.
  const [first] = useState(() => {
    const files = listFiles(workspaceId);
    const p = readmePath(files);
    return { path: p, size: p ? (files.find(f => f.path === p)?.size || 0) : 0 };
  });
  const [stack, setStack] = useState(() => (first.path ? [first.path] : []));   // paths, the README first
  const [pages, setPages] = useState(() => (first.path && cache.has(`${workspaceId}:${first.path}`) ? { [first.path]: cache.get(`${workspaceId}:${first.path}`) } : {}));   // path → text | null
  const [missing, setMissing] = useState(null);

  const load = useCallback(async (path) => {
    const text = await readFile(workspaceId, path).catch(() => null);
    if (text != null) cache.set(`${workspaceId}:${path}`, text);
    setPages(p => (p[path] === text ? p : { ...p, [path]: text }));
    return text;
  }, [workspaceId]);

  useEffect(() => {
    const p = readmePath(listFiles(workspaceId));
    if (!p) { setStack([]); return undefined; }
    setStack(s => (s[0] === p ? s : [p])); load(p);
    // The assistant edits it while you look: shown as it changes.
    return onWorkspaceChange((ws, path) => {
      if (ws !== workspaceId) return;
      // A README written after the screen opened shows too (round 54).
      if (/^readme\.md$/i.test(path || '')) setStack(s => (s.length ? s : [path]));
      if (/\.md$/i.test(path || '')) load(path);
    });
  }, [workspaceId, load]);

  const here = stack[stack.length - 1];
  const onLink = useCallback((href) => {
    const target = resolveMdLink(here, href);
    if (!target) return false;
    load(target).then((t) => {
      if (t == null) { setMissing(target); setTimeout(() => setMissing(null), 2500); return; }
      setStack(s => [...s, target]);
    });
    return true;
  }, [here, load]);

  if (!here) return null;
  if (pages[here] === undefined && here === first.path) {
    // Still reading: its shape, about as tall as the text will be.
    const lines = Math.max(3, Math.min(10, Math.round((first.size || 300) / 70)));
    return (
      <View style={plain ? st.page : [st.card, { backgroundColor: c.bgElevated, borderColor: `${tint}33` }]}>
        <Skeleton.Pulse>
          <Skeleton.Block w="45%" h={16} r={6} style={{ backgroundColor: c.bgBase }} />
          {Array.from({ length: lines }, (_, i) => <Skeleton.Block key={i} w={`${92 - (i % 3) * 14}%`} h={11} r={5} style={{ marginTop: 9, backgroundColor: c.bgBase }} />)}
        </Skeleton.Pulse>
      </View>
    );
  }
  if (pages[here] == null) return null;
  return (
    // plain: the README as a page of text, like a document's (round 40 A4) — no box.
    <View style={plain ? st.page : [st.card, { backgroundColor: c.bgElevated, borderColor: `${tint}33` }]}>
      {stack.length > 1 && (
        <Pressable onPress={() => setStack(s => s.slice(0, -1))} hitSlop={8} style={st.back} accessibilityRole="button" accessibilityLabel={tr('common.back', 'Back')}>
          <Feather name="chevron-left" size={16} color={tint} />
          <Text style={{ color: tint, fontWeight: '700', fontSize: 13 }} numberOfLines={1}>{stack[stack.length - 2]}</Text>
        </Pressable>
      )}
      <MdLinkContext.Provider value={onLink}>
        <MessageContent text={pages[here]} role="assistant" theme={theme} style={{ color: c.textPrimary, fontSize: 14.5, lineHeight: 21 }} />
      </MdLinkContext.Provider>
      {!!missing && <Text style={{ color: c.danger, fontSize: 12 }}>{tr('notebook.app.mdMissing', '{{p}} is not in this app', { p: missing })}</Text>}
    </View>
  );
}

export default memo(AppReadme);

const st = StyleSheet.create({
  card: { alignSelf: 'stretch', borderRadius: 18, borderWidth: 1, padding: 16, marginTop: 24, gap: 8 },
  page: { alignSelf: 'stretch', marginTop: 8, paddingHorizontal: 4, gap: 8 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 4 },
});
