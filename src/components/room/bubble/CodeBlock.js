import React, { useState, memo, useCallback, useEffect, useMemo, useRef } from 'react';
import { View, Text, Pressable, Modal, useWindowDimensions } from 'react-native';
import { tokenize } from '../../../utils/markdown/highlight';
// The gesture handler's ScrollView: inside the bubble (which handles taps and
// long-presses) a plain one could lose the touch and never scroll.
import { ScrollView } from 'react-native-gesture-handler';
import Feather from '@expo/vector-icons/Feather';
import * as Clipboard from 'expo-clipboard';
import { useT } from '../../../i18n/useT';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { stylesFor } from './styles';
import { t as tx } from '../../../i18n';

/**
 * `closed` is false while the closing fence is still streaming in. The copy
 * button stays hidden until then — copying half a function is worse than
 * waiting a beat.
 */
const PREVIEW = 14;   // lines shown in the bubble
const STEP = 60;      // "Show all" grows the block by this many lines a frame — no one long freeze

/** `expanded`: every line, no "Show all" (an entry's own screen). */
function CodeBlock({ lang, text, closed, theme, expanded = false }) {
  const c = theme.colors;
  const palette = {
    comment: c.textGhost,
    string: c.success || '#7FBF7F',
    number: c.warning || '#E0A100',
    keyword: c.accent,
    func: c.llm || '#8FA8FF',
  };
  const s = stylesFor(theme);
  const t = useT();
  const insets = useSafeAreaInsets();
  const { width: winW } = useWindowDimensions();
  const [copied, setCopied] = useState(false);

  const copy = useCallback(async () => {
    await Clipboard.setStringAsync(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  }, [text]);

  // In the bubble: NOT selectable (a selectable Text grabbed the touch —
  // selection or scroll by luck, and the list's scrolling broke), long
  // blocks collapsed to PREVIEW lines. The full code — scrollable both
  // ways and selectable — opens in its own viewer.
  const lines = String(text || '').split('\n');
  // How many lines show: PREVIEW, or (after "Show all") growing STEP a frame up to all.
  const [count, setCount] = useState(PREVIEW);
  const total = lines.length;
  const limit = expanded ? total : count;
  const long = total > limit || (!expanded && total > PREVIEW);
  const cut = total > limit;
  // Only the lines shown are coloured (round 47 B1): a long block's preview
  // tokenized the WHOLE file on every mount — scrolling past code froze.
  const shown = useMemo(() => tokenize(cut ? lines.slice(0, limit).join('\n') : text, lang), [cut, limit, text, lang]);   // eslint-disable-line react-hooks/exhaustive-deps
  // The whole file only when its viewer is open.
  const [full, setFull] = useState(false);
  const tokens = useMemo(() => (full ? tokenize(text, lang) : []), [full, text, lang]);
  const grow = useRef(null);
  useEffect(() => () => cancelAnimationFrame(grow.current), []);
  const showAll = useCallback(() => {
    const step = (n) => {
      setCount(n);
      if (n < total) grow.current = requestAnimationFrame(() => step(Math.min(total, n + STEP)));
    };
    step(Math.min(total, PREVIEW + STEP));
  }, [total]);
  const showLess = useCallback(() => { cancelAnimationFrame(grow.current); setCount(PREVIEW); }, []);
  const paint = (list) => list.map((tk, i) => (tk.kind === 'plain' ? tk.text : <Text key={i} style={{ color: palette[tk.kind] }}>{tk.text}</Text>));
  const mono = { color: theme.colors.textPrimary, fontFamily: theme.typography.fontFamilyMono };

  return (
    // In a bubble the block gets a WIDTH of its own (round 43 U6): a bubble is as
    // wide as its content, and a sideways-scrolling block inside it had none —
    // the code was laid out one letter per line: endlessly tall, looking empty.
    // Its height is capped to the lines shown, too.
    <View style={[s.codeWrap, { borderColor: theme.colors.border, backgroundColor: theme.colors.bgBase }, !expanded && { width: Math.round(winW * 0.82 - 40) }]}>
      <View style={[s.codeHead, { backgroundColor: theme.colors.bgElevated }]}>
        <Text style={[s.codeLang, { color: theme.colors.textGhost }]}>
          {lang || t('room.code.plain', 'code')}{total > PREVIEW ? ` · ${t('room.code.lines', '{{n}} lines', { n: total })}` : ''}
        </Text>
        <View style={{ flexDirection: 'row', gap: 14 }}>
          {total > PREVIEW && (
            <Pressable hitSlop={8} onPress={() => setFull(true)} accessibilityLabel={t('room.code.open', 'Open the full code')}>
              <Feather name="maximize-2" size={13} color={theme.colors.textGhost} />
            </Pressable>
          )}
          <Pressable hitSlop={8} onPress={copy} accessibilityLabel={t('room.code.copy', 'Copy code')}>
            <Feather name={copied ? 'check' : 'copy'} size={13} color={copied ? theme.colors.accent : theme.colors.textGhost} />
          </Pressable>
        </View>
      </View>
      {/* Round 122: code reads left to right in every language (in Arabic it ran right to left,
          scrolled from the wrong end, its punctuation flipped) — Help's samples too. */}
      <ScrollView horizontal nestedScrollEnabled directionalLockEnabled showsHorizontalScrollIndicator={false} contentContainerStyle={s.codeBody}
        style={[{ direction: 'ltr' }, !expanded ? { maxHeight: Math.min(limit, total) * 18 + 32 } : null]}>
        <Text style={[s.code, mono, { writingDirection: 'ltr', textAlign: 'left' }]}>{paint(shown)}</Text>
      </ScrollView>
      {long && !expanded && (
        <Pressable onPress={cut ? showAll : showLess} style={[s.more, { borderTopColor: theme.colors.border }]}
          accessibilityRole="button">
          <Text style={{ fontSize: 12.5, fontWeight: '600', color: theme.colors.accent }}>
            {cut ? t('room.code.showAll', 'Show all {{n}} lines', { n: total }) : t('room.code.showLess', 'Show less')}
          </Text>
        </Pressable>
      )}
      {full && (
        <Modal visible animationType="slide" statusBarTranslucent onRequestClose={() => setFull(false)}>
          <View style={{ flex: 1, backgroundColor: theme.colors.bgBase, paddingTop: insets.top + 8 }}>
            <View style={[s.codeHead, { backgroundColor: theme.colors.bgElevated }]}>
              <Text style={[s.codeLang, { color: theme.colors.textGhost }]}>{`${lang || t('room.code.plain', 'code')} · ${t('room.code.lines', '{{n}} lines', { n: total })}`}</Text>
              <View style={{ flexDirection: 'row', gap: 18 }}>
                <Pressable accessibilityRole="button" accessibilityLabel={tx('common.copy', 'Copy')} hitSlop={10} onPress={copy}><Feather name={copied ? 'check' : 'copy'} size={16} color={copied ? theme.colors.accent : theme.colors.textSecondary} /></Pressable>
                <Pressable hitSlop={10} onPress={() => setFull(false)} accessibilityLabel={t('common.close', 'Close')}><Feather name="x" size={18} color={theme.colors.textSecondary} /></Pressable>
              </View>
            </View>
            <ScrollView style={{ flex: 1 }}>
              <ScrollView horizontal contentContainerStyle={[s.codeBody, { paddingBottom: 40 }]}>
                <Text selectable style={[s.code, mono]}>{paint(tokens)}</Text>
              </ScrollView>
            </ScrollView>
          </View>
        </Modal>
      )}
    </View>
  );
}

export default memo(CodeBlock);
