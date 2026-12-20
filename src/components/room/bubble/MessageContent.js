import { INVISIBLE } from './BubbleFoot';
import { t as tx } from '../../../i18n';
import React, { useMemo, useState, memo, useCallback, createContext, useContext } from 'react';
import { View, Text, Pressable, StyleSheet, Dimensions, Platform } from 'react-native';
// Tables scroll sideways inside a vertical list or the artifact page: the
// gesture handler's ScrollView keeps the touch that a plain one could lose.
import { ScrollView } from 'react-native-gesture-handler';
import Feather from '@expo/vector-icons/Feather';
import { useT } from '../../../i18n/useT';
import { parseBlocks } from '../../../utils/markdown/parseBlocks';
import { parseMd, parseInline } from '../../../utils/markdown/md';
import CodeBlock from './CodeBlock';
import TableSheet from './TableSheet';
import { SayWord, SAY } from './SayWord';
import * as Clipboard from 'expo-clipboard';
import { latexToUnicode, latexToRuns } from '../../../utils/markdown/latex';
import { stylesFor } from './styles';
import { useNavigation } from '@react-navigation/native';
import { openOver } from '../../../features/jobs/openJob';
import { linkMentions, openMention } from '../../../features/people/mentions';
import { openSettingsLink } from '../../../features/settings/settingsLinks';
import { openExternal } from '../../../utils/safeLink';

const Reasoning = memo(function Reasoning({ text, closed, theme }) {
  const s = stylesFor(theme);
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <View>
      <Pressable style={s.reasonHead} onPress={() => setOpen(o => !o)} hitSlop={6}>
        <Feather name={open ? 'chevron-down' : 'chevron-right'} size={12} color={theme.colors.textGhost} />
        <Text style={[s.reasonLabel, { color: theme.colors.textGhost }]}>
          {closed ? t('room.message.reasoning', 'Reasoning') : t('room.message.reasoningLive', 'Thinking…')}
        </Text>
      </Pressable>
      {open && <Text selectable={SELECT_WEB} style={[s.reasonBody, { color: theme.colors.textSecondary }]}>{text}</Text>}
    </View>
  );
});

/** Inline nodes -> nested <Text>. One Text per block, spans as children. */
// $…$ with real math in it (a backslash, ^, _ or =): converted to Unicode.
// Guarded so "$5 and $10" stays money.
const INLINE_MATH = /(^|[^\\$])\$([^$\n]{1,200}?)\$(?![\d$])/g;
// Round 88: a lone variable ($l$, $G$, $f$) is math too.
const withMath = (text) => String(text || '').replace(INLINE_MATH, (m, pre, expr) => (/[\\^_=]/.test(expr) || /^\s*[A-Za-z]\s*$/.test(expr) ? `${pre}${latexToUnicode(expr)}` : m));

/** Split out {{word|/IPA/|lang}} marks (skill "pronunciation"). */
function withSayWords(text, style, theme, render) {
  const src = String(text || '');
  if (!src.includes('{{')) return render(src);
  const out = [];
  let last = 0;
  let k = 0;
  for (const m of src.matchAll(SAY)) {
    if (m.index > last) out.push(<React.Fragment key={k++}>{render(src.slice(last, m.index))}</React.Fragment>);
    out.push(<SayWord key={k++} word={m[1].trim()} ipa={m[2].trim()} lang={m[3]} theme={theme} style={style} />);
    last = m.index + m[0].length;
  }
  if (last < src.length) out.push(<React.Fragment key={k++}>{render(src.slice(last))}</React.Fragment>);
  return out;
}

const Inline = memo(function Inline({ text, style, theme, trail = null }) {
  if (String(text || '').includes('{{')) {
    return <Text style={style}>{withSayWords(text, style, theme, part => <InlinePlain text={part} style={style} theme={theme} />)}</Text>;
  }
  return <InlinePlain text={text} style={style} theme={theme} trail={trail} />;
});

/**
 * Room for the time on the LAST line (round 39 R3): the footer's own text,
 * invisible, at the footer's size — the real footer is drawn over it at the
 * bubble's bottom-right. A short message stays one short line.
 */
// A small gap before the time (round 50: one figure space — round 49's two were too much).
const TRAIL_GAP = '\u2007 ';
const Trail = ({ trail }) => (trail ? <Text style={md.trail}>{`${TRAIL_GAP}${trail}`}</Text> : null);
/** The same invisible room for the time, for text shown outside MessageContent (InkReveal, round 139). */
export const TrailSpacer = Trail;
/**
 * The time did not fit on the last line and went to a line of its own (round 50):
 * that line is a full text line tall — the space above the time looked like an
 * empty line. Pulled up by part of a line then. Pure — tested.
 */
export function trailAlone(lines, trail) {
  if (!trail || !Array.isArray(lines) || lines.length < 2) return false;
  const last = String(lines[lines.length - 1]?.text || '').replace(/[\s\u2007]+/g, ' ').trim();
  const want = String(trail).replace(/[\s\u2007]+/g, ' ').trim();
  return !!last && want.startsWith(last.slice(0, Math.max(1, Math.min(last.length, 6)))) && last.length <= want.length + 1;
}
const PULL_UP = -10;
// text + trail + screen width → was the time alone on its line (≤ 3000 kept).
const ALONE = new Map();
const aloneKey = (text, trail) => `${Dimensions.get('window').width | 0}|${trail}|${String(text).length}|${String(text).slice(0, 40)}|${String(text).slice(-40)}`;
function rememberAlone(key, v) {
  if (ALONE.get(key) === v) return;
  ALONE.delete(key);
  ALONE.set(key, v);
  if (ALONE.size > 3000) ALONE.delete(ALONE.keys().next().value);
}

/**
 * A screen that shows Markdown of its own (an app's README) can take its
 * links first: provide onLink(href) → true when it handled it (a link to
 * another .md file of the same app opens in place).
 */
export const MdLinkContext = createContext(null);

// Round 125: on the web and the desktop app a message's text is selectable with the mouse (the phone keeps
// its Select sheet — see below).
const SELECT_WEB = Platform.OS === 'web';

const InlinePlain = memo(function InlinePlain({ text, style, theme, selectable = SELECT_WEB, trail = null }) {
  const nodes = useMemo(() => parseInline(linkMentions(withMath(text))), [text]);
  const navigation = useNavigation();
  const onLink = useContext(MdLinkContext);
  // [title](entry:ID) — an assistant pointing at a Notebook entry: opens it.
  const open = useCallback((href) => {
    if (onLink?.(href)) return;
    // @person / #server / #space (round 36 S13): the screen decides what opens.
    if (/^vx:/.test(String(href || ''))) { openMention(href); return; }
    const m = /^entry:(\S+)$/.exec(String(href || ''));
    if (m) { openOver(navigation, 'Artifact', { artifactId: m[1] }); return; }
    // A settings page (round 80): [Who can reach me](settings:accessibility).
    if (/^settings:/.test(String(href || ''))) { openSettingsLink(navigation, href); return; }
    openExternal(href);   // round 129: only web, mail, phone and vexyline:// links leave the app
  }, [navigation, onLink]);
  // `code` spans copy on tap (with a brief flash).
  const [copied, setCopied] = useState(null);
  const copy = useCallback((i, value) => {
    Clipboard.setStringAsync(value).catch(() => {});
    setCopied(i);
    setTimeout(() => setCopied(c => (c === i ? null : c)), 900);
  }, []);
  // Only when it carries the time: does the time sit on a line of its own?
  // Remembered across mounts (round 52): measured once, a bubble shown again starts right — re-entering a
  // room no longer showed the big gap first and then the tight one.
  const key = trail ? aloneKey(text, trail) : null;
  const [alone, setAlone] = useState(() => (key ? ALONE.get(key) === true : false));
  const onTextLayout = useCallback((e) => {
    const a = trailAlone(e?.nativeEvent?.lines, trail);
    if (key) rememberAlone(key, a);
    setAlone(x => (x === a ? x : a));
  }, [trail, key]);
  return (
    // NOT selectable by default: a selectable Text inside a scrolling list
    // grabbed touches — text got highlighted while scrolling and Android left
    // its magnifier rectangles behind. Selecting has its own place: the
    // message's Select sheet, the entry's Select mode (a real text field).
    <Text style={[style, alone && { marginBottom: PULL_UP }]} selectable={selectable} onTextLayout={trail ? onTextLayout : undefined}>
      {nodes.map((n, i) => {
        const extra = [
          n.bold && md.bold,
          n.italic && md.italic,
          n.strike && md.strike,
          n.code && [md.codeSpan, {
            color: theme.colors.accent,
            backgroundColor: theme.colors.bgElevated,
            fontFamily: theme.typography.fontFamilyMono,
          }],
          n.href && [md.link, { color: theme.colors.accent }],
        ].filter(Boolean);
        if (n.href && /^settings:/.test(n.href)) {
          return (
            <Text key={i} style={extra} onPress={() => open(n.href)} accessibilityRole="link">
              <Feather name="settings" size={13} color={theme.colors.accent} />{` ${n.text}`}
            </Text>
          );
        }
        if (n.href) return <Text key={i} style={extra} onPress={() => open(n.href)}>{n.text}</Text>;
        if (n.code) {
          return (
            <Text key={i} style={[extra, copied === i && { backgroundColor: theme.colors.accentMuted }]}
              onPress={() => copy(i, n.text)} accessibilityHint={tx('room.ui.messageContent.tapToCopy', 'Tap to copy')}>
              {n.text}
            </Text>
          );
        }
        return <Text key={i} style={extra}>{n.text}</Text>;
      })}
      <Trail trail={trail} />
    </Text>
  );
});

const H_SIZE = [0, 21, 19, 17, 16, 15, 15];

const MarkdownText = memo(function MarkdownText({ text, style, theme, trail = null }) {
  const blocks = useMemo(() => parseMd(text), [text]);
  const [tableOpen, setTableOpen] = useState(null);
  return (
    <View style={md.stack}>
      {!!tableOpen && (
        <TableSheet table={tableOpen} theme={theme} onClose={() => setTableOpen(null)} />
      )}
      {blocks.map((b, i) => {
        if (b.type === 'hr') {
          return <View key={i} style={[md.hr, { backgroundColor: theme.colors.border }]} />;
        }
        if (b.type === 'h') {
          return (
            <Inline
              key={i}
              text={b.text}
              theme={theme}
              style={[style, md.h, { fontSize: H_SIZE[b.level], lineHeight: H_SIZE[b.level] + 6 }]}
            />
          );
        }
        if (b.type === 'quote') {
          return (
            <View key={i} style={[md.quote, { borderLeftColor: theme.colors.borderStrong }]}>
              <Inline text={b.text} theme={theme} style={[style, { color: theme.colors.textSecondary }]} />
            </View>
          );
        }
        if (b.type === 'math') {
          return (
            <Text key={i} style={[style, md.math, { color: theme.colors.textPrimary }]}>
              {/* Round 88: scripts with no Unicode letters (W_L, x^{(l)}) small, not "_(…)". */}
              {latexToRuns(b.text).map((r, k) => (r.kind === 'norm' ? r.text : (
                <Text key={k} style={[md.mathScript, Platform.OS === 'web' ? { verticalAlign: r.kind === 'sup' ? 'super' : 'sub' } : null]}>{r.text}</Text>
              )))}
            </Text>
          );
        }
        if (b.type === 'table') {
          const cols = Math.max(b.head.length, ...b.rows.map(r => r.length));
          // Inside a bubble the tap/long-press handling competes with sideways
          // scrolling; a tap on the table opens it in a sheet where nothing
          // competes and it scrolls freely (TableSheet).
          const openTable = () => setTableOpen(b);
          const width = Math.max(110, Math.round(260 / Math.min(3, cols)) + 40);
          return (
            // Horizontal scroll: a wide table must not squash or clip. Round 167: on the web the block is
            // as wide as its table (up to the bubble), so "N columns · open" sits at the table's edge — on a
            // desktop it was a whole screen away from a narrow table.
            <View key={i} style={Platform.OS === 'web' ? md.tableBlockWeb : null}>
            <Pressable onPress={openTable} hitSlop={6} style={md.tableOpen} accessibilityRole="button"
              accessibilityLabel={tx('room.ui.messageContent.openTable', 'Open table')}>
              <Feather name="maximize-2" size={12} color={theme.colors.textGhost} />
              <Text style={{ fontSize: 11, color: theme.colors.textGhost }}>{tx('room.ui.messageContent.colsColumnsOpen', '{{cols}} columns · open', { cols })}</Text>
            </Pressable>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}
              nestedScrollEnabled style={md.tableScroll} contentContainerStyle={md.table}>
              <View>
                <View style={[md.trHead, { borderBottomColor: theme.colors.borderStrong }]}>
                  {Array.from({ length: cols }).map((_, ci) => (
                    <Inline key={ci} text={b.head[ci] || ''} theme={theme}
                      style={[style, md.th, { width, textAlign: b.align[ci] || 'left' }]} />
                  ))}
                </View>
                {b.rows.map((r, ri) => (
                  <View key={ri} style={[md.tr, { borderBottomColor: theme.colors.border }]}>
                    {Array.from({ length: cols }).map((_, ci) => (
                      <Inline key={ci} text={r[ci] || ''} theme={theme}
                        style={[style, md.td, { width, textAlign: b.align[ci] || 'left' }]} />
                    ))}
                  </View>
                ))}
              </View>
            </ScrollView>
            </View>
          );
        }
        if (b.type === 'ul' || b.type === 'ol') {
          return (
            <View key={i} style={md.list}>
              {b.items.map((it, j) => (
                <View key={j} style={md.li}>
                  <Text style={[style, md.bullet, { color: theme.colors.textGhost }]}>
                    {b.type === 'ol' ? `${j + 1}.` : '•'}
                  </Text>
                  <Inline text={it} theme={theme} style={[style, md.liText]} />
                </View>
              ))}
            </View>
          );
        }
        return <Inline key={i} text={b.text} theme={theme} style={style} trail={i === blocks.length - 1 ? trail : null} />;
      })}
    </View>
  );
});

/**
 * Does the text END with a plain paragraph — so the time can sit on its last
 * line (round 39 R3)? A code block, list, table or heading at the end: no,
 * the time goes on its own line.
 */
export function canTrail(text) {
  const blocks = parseBlocks(text || '');
  const last = blocks[blocks.length - 1];
  if (!last || last.type !== 'text') return false;
  const paras = splitParagraphs(last.text);
  const mdBlocks = parseMd(paras[paras.length - 1] || '');
  const end = mdBlocks[mdBlocks.length - 1];
  return !!end && end.type === 'p' && !String(end.text || '').includes('{{');
}

function MessageContent({ text, role, theme, style, codeExpanded = false, trail = null }) {
  // People's messages are rendered too (round 36 S12): code blocks, lists,
  // links, @mentions — the same as an assistant's.
  const blocks = useMemo(() => parseBlocks(text || ''), [text]);

  // Prose split into PARAGRAPH blocks, each memoized: while a reply streams,
  // only the last (growing) paragraph is parsed and rendered again — the
  // whole prose used to be re-parsed and rebuilt on every update, which
  // saturated the JS thread on long replies (the "freeze" while writing).
  return (
    <View style={{ gap: 2 }}>
      {blocks.flatMap((b, i) => {
        if (b.type === 'code') return [<CodeBlock key={`c${i}`} {...b} theme={theme} expanded={codeExpanded} />];
        if (b.type === 'reasoning') return [<Reasoning key={`r${i}`} {...b} theme={theme} />];
        const paras = splitParagraphs(b.text);
        return paras.map((p, j) => <MarkdownText key={`t${i}.${j}`} text={p} style={style} theme={theme}
          trail={i === blocks.length - 1 && j === paras.length - 1 ? trail : null} />);
      })}
    </View>
  );
}

/** Blank-line separated paragraphs (a table or list without blank lines stays whole). */
function splitParagraphs(text) {
  const parts = String(text || '').split(/\n{2,}/);
  return parts.length > 1 ? parts.filter(x => x.trim()) : [text];
}

const md = StyleSheet.create({
  trail: { fontSize: 11, color: INVISIBLE },
  math: { textAlign: 'center', fontStyle: 'italic', fontSize: 17, marginVertical: 6 },
  mathScript: { fontSize: 12 },
  tableScroll: { marginVertical: 4 },
  tableBlockWeb: { alignSelf: 'flex-start', maxWidth: '100%' },
  tableOpen: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-end', paddingVertical: 2 },
  table: { paddingRight: 8 },
  trHead: { flexDirection: 'row', borderBottomWidth: 1, paddingBottom: 4 },
  tr: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 4 },
  th: { fontWeight: '700', paddingRight: 12 },
  td: { paddingRight: 12 },
  stack: { gap: 4 },
  bold: { fontWeight: '700' },
  italic: { fontStyle: 'italic' },
  strike: { textDecorationLine: 'line-through' },
  link: { textDecorationLine: 'underline' },
  codeSpan: { fontSize: 13 },
  h: { fontWeight: '700', marginTop: 2 },
  hr: { height: StyleSheet.hairlineWidth, marginVertical: 6 },
  quote: { borderLeftWidth: 2, paddingLeft: 8 },
  list: { gap: 2 },
  li: { flexDirection: 'row', gap: 6 },
  bullet: { minWidth: 16 },
  liText: { flex: 1 },
});

export default memo(MessageContent);
