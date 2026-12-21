/**
 * ONE CHANGE OF A PROJECT (round 161): what a step of its history changed, line by line — each file with
 * its lines removed (red) and added (green) and the lines around them, numbered as in the file before and
 * after. From here a version comes back: the whole project, or one file, as it was at this step (a new
 * change — the host keeps the one it replaces). Only for those who may change the server's Library.
 *
 *   navigate('ProjectChange', { serverId, entryId, commit, canEdit, branch? })
 */
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet, Platform } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import Animated, { FadeIn } from 'react-native-reanimated';
// Round 173 — "When I entered to history page in android app the back button and expanding or minimizing
// … wasn't possible and also app navigation stopped working": Reanimated's entering animations (one per
// change, up to 60, while the screen slid in) are a known way to hang Android. The web keeps them.
const enter = (anim) => (Platform.OS === 'web' ? anim : undefined);
import { useSelector } from 'react-redux';

import { instantBack } from '../../features/navigation/instantBack';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import useScreenInsets from '../../navigation/useScreenInsets';
import { ScreenHeader } from '../../components/chrome/BarKit';
import Skeleton from '../../components/ui/Skeleton';
import { notify } from '../../ui/notifyStore';
import { loadChange, restoreVersion, undoChange, titleOf, whoOf, agoOf, historyError, clashText } from '../../services/server/projectHistory';
import { ask, Btn, makeStyles as historyStyles } from './ProjectHistoryScreen';

/** Files open at first; the rest open on a tap (a long change stays light). */
const OPEN_AT_FIRST = 3;

/** Leading spaces and tabs kept with the line when it wraps (a plain space is where a line may break). */
export const keepIndent = (text) => String(text || '').replace(/^[ \t]+/, (m) => m.replace(/\t/g, '  ').replace(/ /g, '\u00a0'));

/** A hunk's lines with their numbers in the file before (a) and after (b). Pure — tested. */
export function numbered(h) {
  let a = h?.a || 1;
  let b = h?.b || 1;
  return (h?.lines || []).map(([op, raw]) => {
    const text = keepIndent(raw);
    const row = { op, text, a: op === '+' ? null : a, b: op === '-' ? null : b };
    if (op !== '+') a += 1;
    if (op !== '-') b += 1;
    return row;
  });
}

export default function ProjectChangeScreen({ route, navigation }) {
  const theme = useTheme();
  const t = useT();
  const insets = useScreenInsets({ tabBar: true });
  const s = makeStyles(theme);
  const c = theme.colors;
  // Round 164: `preview` (a branch's name) — what the branch changed since it split: what merging brings.
  // Round 165: `since` (a change) — everything that changed from that version to the live project.
  // Round 166: `ofTitle` — for an undo, the title of the change it took back (as the timeline says it).
  const { serverId, entryId, commit, canEdit, branch, undoneAt = null, preview = null, since = null, ofTitle = null } = route.params || {};
  const server = useSelector(st => (st.contacts?.servers || []).find(x => x.id === serverId) || null);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [open, setOpen] = useState(() => new Set());
  const [busy, setBusy] = useState(false);

  // Round 173: the server as it is now, read when loading. `load` depended on the server's object, which
  // changes with every live update of it: each one loaded the change again and reset which files were
  // open — a file opened or closed went back at once ("expanding or minimizing … wasn't possible").
  const serverNow = React.useRef(server);
  serverNow.current = server;
  const load = useCallback(async () => {
    try {
      const r = await loadChange(serverNow.current, entryId, preview ? { to: preview } : since ? { from: since.id } : { to: commit?.id });
      setData(r);
      setOpen(new Set((r?.files || []).slice(0, OPEN_AT_FIRST).map(f => f.path)));
      setError(null);
    } catch (e) { setError(historyError(e, t)); }
  }, [serverId, entryId, commit?.id, preview, since?.id, t]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load]);

  // Round 166: `deleted` — a file this change deleted comes back from the version just before it.
  const bringBack = useCallback(async (path = null, deleted = false) => {
    const when = agoOf(commit?.updatedAt, t);
    const ok = await ask({
      title: deleted ? t('history.restore.deletedTitle', 'Bring back {{file}}?', { file: path })
        : path ? t('history.restore.fileTitle', 'Bring back {{file}} as it was {{when}}?', { file: path, when }) : t('history.restore.title', 'Bring back the project as it was {{when}}?', { when }),
      message: deleted ? t('history.restore.deletedBody', 'As it was just before this change deleted it. It is a new change of its own, so you can go back.')
        : t('history.restore.body', 'It is a new change: the version it replaces stays in the history, so you can go back.'),
      confirmLabel: t('history.restore.action', 'Bring back'),
    });
    if (!ok) return;
    setBusy(true);
    try {
      const r = await restoreVersion(server, entryId, deleted ? commit.parent : commit.id, path);
      notify(r?.unchanged
        ? { kind: 'info', icon: 'info', text: t('history.restore.same', 'It is already like this.') }
        : { kind: 'ok', icon: 'rotate-ccw', text: t('history.restore.done', 'Brought back — {{n}} files changed.', { n: (r.added || 0) + (r.changed || 0) + (r.removed || 0) }) });
      if (!r?.unchanged) instantBack(navigation);
    } catch (e) {
      notify({ kind: 'error', icon: 'alert-triangle', text: historyError(e, t) });
    } finally { setBusy(false); }
  }, [server, entryId, commit, navigation, t]);

  // Round 162: take back what THIS change did, keeping everything since (git's revert).
  const undo = useCallback(async () => {
    const ok = await ask({
      title: t('history.undo.title', 'Undo this change?'),
      message: t('history.undo.body', 'What it did is taken back; everything changed since stays. It is a new change itself, so it can be undone too.'),
      confirmLabel: t('history.undo.action', 'Undo this change'),
    });
    if (!ok) return;
    setBusy(true);
    try {
      const r = await undoChange(server, entryId, commit.id);
      if (r?.conflicts?.length) {
        notify({ kind: 'error', icon: 'alert-triangle', text: t('history.undo.clash', 'Later changes touched the same lines in {{files}} — nothing changed. Bring those files back instead, or change them by hand.', { files: r.conflicts.slice(0, 3).map(x => x.path).join(', ') }), detail: r.conflicts.map(x => `${x.path} — ${clashText(x, t)}`).join('\n') });
        return;
      }
      if (r?.nothing) { notify({ kind: 'info', icon: 'info', text: t('history.undo.already', 'There is nothing of this change left to take back.') }); return; }
      notify({ kind: 'ok', icon: 'corner-up-left', text: t('history.undo.done', 'Taken back — {{n}} files changed.', { n: (r.added || 0) + (r.changed || 0) + (r.removed || 0) }) });
      instantBack(navigation);
    } catch (e) {
      notify({ kind: 'error', icon: 'alert-triangle', text: historyError(e, t) });
    } finally { setBusy(false); }
  }, [server, entryId, commit, navigation, t]);

  const toggle = (p) => setOpen(prev => { const n = new Set(prev); if (n.has(p)) n.delete(p); else n.add(p); return n; });
  const may = !!canEdit && !branch && !preview && !since;   // a branch's versions come back through a merge
  const undoable = may && !undoneAt && !!commit?.parent && ((commit.added || 0) + (commit.changed || 0) + (commit.removed || 0)) > 0;

  return (
    <View style={[s.container, { paddingTop: insets.top }]}>
      <ScreenHeader theme={theme} onBack={() => instantBack(navigation)} backLabel={t('common.back', 'Back')}
        title={preview ? t('history.preview.title', 'What “{{branch}}” changes', { branch: preview }) : since ? t('history.since.title', 'Since “{{what}}”', { what: titleOf(since, t) }) : ofTitle ? t('history.title.undidOf', 'Took back “{{what}}”', { what: ofTitle }) : titleOf(commit, t)}
        subtitle={preview ? t('history.preview.subtitle', 'Since it split from the live project') : since ? t('history.since.subtitle', 'From that version ({{when}}) to the live project', { when: agoOf(since.updatedAt, t) }) : `${whoOf(commit, t)} · ${agoOf(commit?.updatedAt, t)}`}
        icon={preview ? 'git-branch' : since ? 'clock' : 'git-commit'} />

      <ScrollView contentContainerStyle={[s.scroll, { paddingBottom: insets.bottom + (undoable ? 150 : may ? 96 : 40) }]}>
        {!!data && (
          <Text style={s.lead}>
            {since
              ? t('history.since.lead', '{{added}} added · {{changed}} changed · {{removed}} deleted from that version to the live project.', { added: data.added, changed: data.changed, removed: data.removed })
              : preview
              ? t('history.preview.lead', '{{added}} added · {{changed}} changed · {{removed}} deleted since the branch split from the live project — merging brings these in.', { added: data.added, changed: data.changed, removed: data.removed })
              : data.from?.kind === 'nothing'
              ? t('history.change.first', 'The first version: everything in it.')
              : t('history.change.lead', '{{added}} added · {{changed}} changed · {{removed}} deleted, compared with the version before.', { added: data.added, changed: data.changed, removed: data.removed })}
          </Text>
        )}
        {/* Round 165: from this version to now — "what changed since this morning's version?" */}
        {!!data && !!commit && !preview && !since && !branch && (
          <Pressable onPress={() => navigation.push('ProjectChange', { serverId, entryId, canEdit, since: commit })} style={s.sinceLink} accessibilityRole="button">
            <Feather name="clock" size={14} color={c.accent} />
            <Text style={s.sinceLinkTxt}>{t('history.since.open', 'Compare with now')}</Text>
            <Feather name="chevron-right" size={14} color={c.accent} />
          </Pressable>
        )}
        {!!undoneAt && (
          <View style={[s.undoneNote, { borderColor: `${c.warning}55`, backgroundColor: `${c.warning}14` }]}>
            <Feather name="corner-up-left" size={14} color={c.warning} />
            <Text style={{ flex: 1, color: c.textSecondary, fontSize: 13 }}>{t('history.undone.note', 'This change was taken back {{when}}.', { when: agoOf(undoneAt, t) })}</Text>
          </View>
        )}
        {!data && !error && <Skeleton.Rows rows={6} rowH={44} inset={0} />}
        {!!error && (
          <Pressable onPress={load} style={historyStyles(theme).empty}>
            <Feather name="wifi-off" size={22} color={c.textGhost} />
            <Text style={historyStyles(theme).emptyTxt}>{error}</Text>
          </Pressable>
        )}
        {!!data && !data.files?.length && <Text style={s.lead}>{since ? t('history.since.none', 'Nothing has changed since then.') : t('history.change.none', 'No file changed in this step.')}</Text>}

        {(data?.files || []).map((f, i) => {
          const isOpen = open.has(f.path);
          const icon = f.kind === 'added' ? 'file-plus' : f.kind === 'removed' ? 'file-minus' : 'file-text';
          const tint = f.kind === 'added' ? c.online : f.kind === 'removed' ? c.danger : c.accent;
          return (
            <Animated.View key={f.path} entering={enter(FadeIn.delay(Math.min(i, 8) * 40).duration(200))} style={s.file}>
              <Pressable onPress={() => toggle(f.path)} style={s.fileHead} accessibilityRole="button" accessibilityState={{ expanded: isOpen }}>
                <Feather name={icon} size={15} color={tint} />
                <Text style={s.path} numberOfLines={2}>{f.path}</Text>
                {f.text === true && <Text style={[s.n, { color: c.online }]}>+{f.plus}</Text>}
                {f.text === true && <Text style={[s.n, { color: c.danger }]}>−{f.minus}</Text>}
                <Feather name={isOpen ? 'chevron-up' : 'chevron-down'} size={15} color={c.textGhost} />
              </Pressable>
              {isOpen && (
                <View style={s.body}>
                  {f.shown === false && <Text style={s.note}>{t('history.change.notShown', 'Too many changes to show them all here.')}</Text>}
                  {f.text === false && <Text style={s.note}>{t('history.change.notText', 'Not text (or too big to show) — it changed.')}</Text>}
                  {(f.hunks || []).map((h, k) => (
                    <View key={k}>
                      {k > 0 && <Text style={s.gap}>⋯</Text>}
                      {numbered(h).map((r, j) => (
                        <View key={j} style={[s.lineRow, r.op === '+' && { backgroundColor: `${c.online}1c` }, r.op === '-' && { backgroundColor: `${c.danger}1c` }]}>
                          <Text style={s.num}>{r.a ?? ''}</Text>
                          <Text style={s.num}>{r.b ?? ''}</Text>
                          <Text style={[s.op, r.op === '+' && { color: c.online }, r.op === '-' && { color: c.danger }]}>{r.op === ' ' ? '' : r.op === '-' ? '−' : '+'}</Text>
                          <Text style={s.code} selectable>{r.text || ' '}</Text>
                        </View>
                      ))}
                    </View>
                  ))}
                  {f.cut === true && <Text style={s.note}>{t('history.change.cut', 'The rest of this file’s changes are not shown.')}</Text>}
                  {may && f.kind !== 'removed' && (
                    <Pressable onPress={() => bringBack(f.path)} disabled={busy} style={s.fileAction} accessibilityRole="button">
                      <Feather name="rotate-ccw" size={13} color={c.accent} />
                      <Text style={s.fileActionTxt}>{t('history.restore.file', 'Bring back this file as it was here')}</Text>
                    </Pressable>
                  )}
                  {may && f.kind === 'removed' && !!commit?.parent && (
                    <Pressable onPress={() => bringBack(f.path, true)} disabled={busy} style={s.fileAction} accessibilityRole="button">
                      <Feather name="file-plus" size={13} color={c.accent} />
                      <Text style={s.fileActionTxt}>{t('history.restore.deleted', 'Bring back this deleted file')}</Text>
                    </Pressable>
                  )}
                </View>
              )}
            </Animated.View>
          );
        })}
        {!!data?.more && <Text style={s.note}>{t('history.change.more', 'More files changed than are shown here.')}</Text>}
      </ScrollView>

      {may && (
        <View style={[s.bar, { paddingBottom: insets.bottom + 12 }]}>
          {/* One above the other: side by side, a phone cut the second one short. */}
          <View style={{ gap: 8 }}>
            {undoable && <Btn theme={theme} primary icon="corner-up-left" label={t('history.undo.action', 'Undo this change')} onPress={undo} disabled={busy} />}
            <Btn theme={theme} primary={!undoable} icon="rotate-ccw" label={t('history.restore.all', 'Bring back this version')} onPress={() => bringBack(null)} disabled={busy} />
          </View>
        </View>
      )}
    </View>
  );
}

const cache = new WeakMap();
function makeStyles(theme) {
  let s = cache.get(theme);
  if (s) return s;
  const c = theme.colors;
  const mono = theme.typography?.fontFamilyMono;
  s = StyleSheet.create({
    container: { flex: 1, backgroundColor: c.bgBase },
    scroll: { padding: 16, gap: 12 },
    lead: { fontSize: 13, color: c.textSecondary, lineHeight: 18 },
    undoneNote: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: 12, borderWidth: 1 },
    sinceLink: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingVertical: 2 },
    sinceLinkTxt: { color: c.accent, fontWeight: '700', fontSize: 13.5 },
    file: { borderRadius: 12, backgroundColor: c.bgElevated, overflow: 'hidden' },
    fileHead: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12 },
    path: { flex: 1, fontSize: 13, color: c.textPrimary, fontFamily: mono },
    n: { fontSize: 12, fontWeight: '700', fontFamily: mono },
    body: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border, paddingVertical: 6 },
    lineRow: { flexDirection: 'row', alignItems: 'flex-start', paddingRight: 8 },
    // (Never squeezed by a long line of code: the numbers and the sign keep their columns.)
    num: { width: 34, flexShrink: 0, textAlign: 'right', fontSize: 11, lineHeight: 18, color: c.textGhost, fontFamily: mono, paddingRight: 4 },
    op: { width: 14, flexShrink: 0, textAlign: 'center', fontSize: 12, lineHeight: 18, color: c.textGhost, fontFamily: mono },
    code: { flex: 1, minWidth: 0, fontSize: 12, lineHeight: 18, color: c.textPrimary, fontFamily: mono },
    gap: { fontSize: 12, color: c.textGhost, textAlign: 'center', paddingVertical: 2 },
    note: { fontSize: 12, color: c.textGhost, paddingHorizontal: 12, paddingVertical: 6, lineHeight: 17 },
    fileAction: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingTop: 10, paddingBottom: 6 },
    fileActionTxt: { fontSize: 13, color: c.accent, fontWeight: '600' },
    bar: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 12, backgroundColor: c.bgBase, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border, alignItems: 'stretch' },
  });
  cache.set(theme, s);
  return s;
}
