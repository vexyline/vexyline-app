/**
 * "Select text": the whole message as ONE selectable block.
 *
 * Markdown is rendered as separate text blocks (paragraphs, headings, code),
 * and the system can only select inside one block at a time — so dragging up
 * a line was impossible. Long-pressing a message opens this instead: plain
 * text, selectable across lines, with Copy all as a shortcut.
 */
import { t as tx } from '../../i18n';
import { speakWord } from '../../services/speech/speakWord';
import { detectLanguage } from '../../services/language/detect';
import React, { memo, useCallback } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet, TextInput, Platform } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import * as Clipboard from 'expo-clipboard';
import BottomSheet from '../ui/BottomSheet';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import useScreenInsets from '../../navigation/useScreenInsets';

function SelectTextSheet({ visible, text, title, onClose }) {
  const [sel, setSel] = React.useState({ start: 0, end: 0 });
  const [copied, setCopied] = React.useState(false);
  const picked = sel.end > sel.start ? String(text || '').slice(sel.start, sel.end) : '';
  const theme = useTheme();
  const t = useT();
  const insets = useScreenInsets({ tabBar: false });
  const c = theme.colors;

  const copyAll = useCallback(() => {
    Clipboard.setStringAsync(String(text || '')).catch(() => {});
    onClose?.();
  }, [text, onClose]);

  const header = (
    <View style={st.head}>
      <View style={{ flex: 1 }}>
        <Text style={[st.title, { color: c.textPrimary }]} numberOfLines={1}>
          {title || t('room.select.title', 'Select text')}
        </Text>
        <Text style={[st.hint, { color: c.textGhost }]}>
          {t('room.select.hint', 'Press and hold to select any part.')}
        </Text>
      </View>
      <Pressable onPress={copyAll} hitSlop={8} style={st.copy}>
        <Feather name="copy" size={15} color={c.accent} />
        <Text style={{ color: c.accent, fontWeight: '700', fontSize: 13 }}>{t('room.select.copyAll', 'Copy all')}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={tx('common.close', 'Close')} onPress={onClose} hitSlop={10}><Feather name="x" size={19} color={c.textSecondary} /></Pressable>
    </View>
  );

  return (
    <BottomSheet visible={visible} onClose={onClose} snapTo={0.75} expandable header={header}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 24 }}>
        {picked.length > 0 && (
          <View style={[st.tools, { backgroundColor: c.bgElevated, borderColor: c.border }]}>
            <Text style={{ flex: 1, fontSize: 12, color: c.textGhost }} numberOfLines={1}>{`“${picked.slice(0, 40)}${picked.length > 40 ? '…' : ''}”`}</Text>
            <Pressable onPress={() => { Clipboard.setStringAsync(picked).catch(() => {}); setCopied(true); setTimeout(() => setCopied(false), 1200); }} hitSlop={8} style={st.tool} accessibilityLabel={tx('room.ui.selectTextSheet.copySelection', 'Copy selection')}>
              <Feather name={copied ? 'check' : 'copy'} size={16} color={copied ? c.accent : c.textSecondary} />
            </Pressable>
            <Pressable onPress={() => speakWord(picked, detectLanguage(picked).lang || 'en').catch(() => {})} hitSlop={8} style={st.tool} accessibilityLabel={tx('room.ui.selectTextSheet.listenToSelection', 'Listen to selection')}>
              <Feather name="volume-2" size={16} color={c.textSecondary} />
            </Pressable>
          </View>
        )}
        {/* A read-only field instead of <Text selectable>: it REPORTS the
            selection, so our own bar can act on exactly what's selected.
            (No keyboard: it never takes input.) */}
        <TextInput
          value={text}
          onChangeText={() => {}}
          multiline
          scrollEnabled={false}
          editable={Platform.OS === 'ios' ? false : true}
          showSoftInputOnFocus={false}
          caretHidden
          onSelectionChange={e => setSel(e.nativeEvent.selection)}
          style={[st.body, { color: c.textPrimary, padding: 0, textAlignVertical: 'top' }]}
        />
      </ScrollView>
    </BottomSheet>
  );
}

const st = StyleSheet.create({
  tools: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, paddingLeft: 12, paddingRight: 4, marginBottom: 10 },
  tool: { width: 38, height: 36, alignItems: 'center', justifyContent: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 8 },
  title: { fontSize: 15, fontWeight: '700' },
  hint: { fontSize: 12, marginTop: 1 },
  copy: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  body: { fontSize: 15, lineHeight: 22 },
});

export default memo(SelectTextSheet);
