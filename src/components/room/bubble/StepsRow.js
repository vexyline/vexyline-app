/**
 * What a reply went through — under the assistant's text. Live while it is
 * working (open, the current step spinning); once done, one summary line
 * that expands to the list. Failed steps are marked.
 *
 * What it SAID between steps (round 41 R5) is message text, not a step: the
 * steps are cut into runs at each thing it said; the words show as the
 * reply's own text, always, and each run of steps folds on its own.
 */
import React, { memo, useMemo, useState } from 'react';
import { View, Text, Pressable, ActivityIndicator, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useWillGrow } from '../../../features/room/growAnchor';
import { useTheme } from '../../../theme';
import MessageContent from './MessageContent';
import { stepWords, currentLocale } from '../../../i18n';
import { pluralPick } from '../../../i18n/plural';

/** "1 step", "2 steps" — and "2 шага", "5 шагов" (round 125: the language's own plural forms). */
const stepsWord = (t, n) => pluralPick(n, currentLocale(), {
  one: t('room.steps.one', 'step'), two: t('room.steps.two', 'steps'), few: t('room.steps.few', 'steps'),
  many: t('room.steps.many', 'steps'), other: t('room.steps.other', 'steps'), zero: t('room.steps.other', 'steps'),
});

// The inspection sheet loads only when a step's link is tapped.
let FileSheetMod = null;
const fileSheet = () => { if (!FileSheetMod) FileSheetMod = require('../../notebook/WorkspaceFiles').FileSheet; return FileSheetMod; };   // eslint-disable-line global-require

/** A file step's sheet: a write → its diff (from the change journal); a read → the lines read. */
function StepInspect({ inspect, onClose }) {
  const theme = useTheme();
  const [diff, setDiff] = useState(null);
  React.useEffect(() => {
    if (inspect?.kind !== 'diff') return undefined;
    let live = true;
    // eslint-disable-next-line global-require
    const J = require('../../../services/workspace/journal');
    // THIS step's write (round 38 B6) — the change set holds every write of the turn.
    (inspect.changeId ? J.changeRow(inspect.workspaceId, inspect.changeId).then(r => (r ? [r] : [])) : J.changeFiles(inspect.workspaceId, inspect.changeSet))
      .then(files => { if (live) setDiff(files.filter(f => f.path === inspect.path).pop() || { path: inspect.path, kind: 'edit', kept: false }); })
      .catch(() => live && setDiff({ path: inspect.path, kind: 'edit', kept: false }));
    return () => { live = false; };
  }, [inspect]);
  const FileSheet = fileSheet();
  if (inspect.kind === 'diff' && !diff) return null;
  return (
    <FileSheet file={{ path: inspect.path, size: 0 }} workspaceId={inspect.workspaceId} theme={theme} onClose={onClose}
      diff={inspect.kind === 'diff' ? diff : null} range={inspect.kind === 'lines' ? { from: inspect.from || 1, to: inspect.to || 80 } : null} />
  );
}

const ICON = {
  search: 'search', read: 'book-open', vision: 'eye', lookup: 'database',
  summarize: 'minimize-2', document: 'file-text', help: 'help-circle',
  retry: 'refresh-cw', load: 'download', step: 'circle', image: 'image',
};

/** Steps cut into runs at what it said: [{ note } | { steps: [{ x, i }] }]. */
export function segmentsOf(steps) {
  const out = [];
  (steps || []).forEach((step, i) => {
    let x = step;
    if (x.kind === 'note') { out.push({ note: x.label, i }); return; }
    // Round 122: in the language shown now (a step keeps what its words were made from).
    if (x.o) x = { ...x, label: `${x.sub ? '↳ ' : ''}${stepWords(x)}` };
    const last = out[out.length - 1];
    if (last?.steps) last.steps.push({ x, i }); else out.push({ steps: [{ x, i }], i });
  });
  return out;
}

function StepRun({ run, working, color, theme, t, messageId, onInspect }) {
  const [open, setOpen] = useState(false);
  const [openStep, setOpenStep] = useState(null);
  const willGrow = useWillGrow();
  const c = theme.colors;
  const live = working;
  const showAll = live || open;
  const failed = run.filter(r => r.x.status === 'failed').length;
  return (
    <View style={st.run}>
      {!live && (
        <Pressable onPress={() => { willGrow(messageId); setOpen(v => !v); }} hitSlop={6} style={st.head} accessibilityRole="button"
          accessibilityState={{ expanded: open }}>
          <Feather name={open ? 'chevron-down' : 'chevron-right'} size={13} color={c.textGhost} />
          <Text style={[st.summary, { color: c.textGhost }]} numberOfLines={1}>
            {`${run.length} ${stepsWord(t, run.length)}`}
            {failed ? ` · ${failed} ${t('room.steps.failed', 'failed')}` : ''}
            {!open ? ` · ${run.map(r => r.x.label.split(':')[0]).filter((v, k, a) => a.indexOf(v) === k).slice(0, 3).join(' · ')}` : ''}
          </Text>
        </Pressable>
      )}
      {showAll && run.map(({ x, i }) => {
        // Only a step with something to show is expandable (it gets the
        // chevron); tapping shows what it found or which relations it walked.
        const expandable = !!x.detail || !!x.inspect;
        const isOpen = openStep === i;
        return (
          <View key={`${i}_${x.label}`}>
            <Pressable
              disabled={!expandable}
              onPress={() => { willGrow(messageId); setOpenStep(isOpen ? null : i); }}
              style={st.row}
              accessibilityRole={expandable ? 'button' : undefined}
              accessibilityState={expandable ? { expanded: isOpen } : undefined}
            >
              {x.status === 'running'
                ? <ActivityIndicator size="small" color={color || c.accent} style={st.spin} />
                : <Feather name={x.status === 'failed' ? 'x-circle' : x.status === 'stopped' ? 'pause-circle' : ICON[x.kind] || 'check'} size={13}
                    color={x.status === 'failed' ? c.danger : c.textGhost} style={st.icon} />}
              <Text style={[st.label, { color: x.status === 'running' ? c.textSecondary : c.textGhost }]}>{x.label}</Text>
              {expandable && (
                <Feather name={isOpen ? 'chevron-down' : 'chevron-right'} size={13} color={c.textGhost} style={st.icon} />
              )}
            </Pressable>
            {isOpen && (
              <Text style={[st.detail, { color: c.textSecondary, borderLeftColor: c.border }]}>
                {x.detail ? `${x.detail}${x.inspect ? '  ' : ''}` : ''}
                {!!x.inspect && (
                  <Text onPress={() => onInspect(x.inspect)} style={{ color: color || c.accent, textDecorationLine: 'underline', fontWeight: '600' }} suppressHighlighting>
                    {x.inspect.kind === 'diff' ? t('room.steps.showChanges', 'Show the changes') : t('room.steps.showLines', 'Show lines {{from}}–{{to}}', { from: x.inspect.from || 1, to: x.inspect.to || '' })}
                  </Text>
                )}
              </Text>
            )}
          </View>
        );
      })}
    </View>
  );
}

function StepsRow({ steps, working, color, theme, t, messageId, textStyle = null }) {
  const [inspecting, setInspecting] = useState(null);
  const lang = currentLocale();   // round 122: words again when the language changes
  const segs = useMemo(() => segmentsOf(steps), [steps, lang]);   // eslint-disable-line react-hooks/exhaustive-deps
  if (!steps?.length) return null;
  return (
    <View style={st.wrap}>
      {segs.map((g, k) => (g.note != null
        // Its words, as the reply's own text.
        ? <MessageContent key={`n${g.i}`} text={g.note} role="assistant" theme={theme} style={textStyle || [st.note, { color: theme.colors.textPrimary }]} />
        // Only the LAST run is live while it works; earlier runs are done.
        : <StepRun key={`r${g.i}`} run={g.steps} working={working && k === segs.length - 1} color={color} theme={theme} t={t} messageId={messageId} onInspect={setInspecting} />))}
      {!!inspecting && <StepInspect inspect={inspecting} onClose={() => setInspecting(null)} />}
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { gap: 6 },   // no margins of its own (round 56): the bubble's gap is the only space around the steps
  run: { gap: 4 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  summary: { fontSize: 12, flexShrink: 1 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingLeft: 2 },
  spin: { transform: [{ scale: 0.7 }], width: 14, height: 14 },
  icon: { marginTop: 2 },
  label: { fontSize: 12.5, flexShrink: 1, lineHeight: 17 },
  note: { fontSize: 15, lineHeight: 21 },
  detail: { fontSize: 12, lineHeight: 17, marginLeft: 22, marginTop: 2, marginBottom: 4, paddingLeft: 8, borderLeftWidth: 2 },
});

export default memo(StepsRow);
