/**
 * Text you can select across lines, as a READ-ONLY TEXT FIELD rather than a
 * <Text selectable>: the field manages its own selection handles and
 * magnifier. (A big selectable Text inside a scroll view left Android's
 * magnifier rectangles on screen, stacking up while scrolling.) Reports the
 * selection, so a small bar can Copy or Listen to exactly what's selected.
 */
import React, { useState } from 'react';
import { View, Text, TextInput, Pressable, Platform, StyleSheet } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import Feather from '@expo/vector-icons/Feather';
import { speakWord } from '../../services/speech/speakWord';
import { detectLanguage } from '../../services/language/detect';
import { t as tx } from '../../i18n';

// onPick(text): the screen shows the Copy / Listen bar in a FIXED place (it
// used to appear above the text and push everything down). Without it, the
// bar is drawn here as before.
export default function SelectableText({ text, style, theme, onPick }) {
  const c = theme.colors;
  const [sel, setSel] = useState({ start: 0, end: 0 });
  const [copied, setCopied] = useState(false);
  const picked = sel.end > sel.start ? String(text || '').slice(sel.start, sel.end) : '';
  return (
    <View>
      {!onPick && picked.length > 0 && (
        <View style={[st.tools, { backgroundColor: c.bgElevated, borderColor: c.border }]}>
          <Text style={{ flex: 1, fontSize: 12, color: c.textGhost }} numberOfLines={1}>{`“${picked.slice(0, 40)}${picked.length > 40 ? '…' : ''}”`}</Text>
          <Pressable hitSlop={8} style={st.tool} accessibilityLabel={tx('common.copySelection', 'Copy selection')}
            onPress={() => { Clipboard.setStringAsync(picked).catch(() => {}); setCopied(true); setTimeout(() => setCopied(false), 1200); }}>
            <Feather name={copied ? 'check' : 'copy'} size={16} color={copied ? c.accent : c.textSecondary} />
          </Pressable>
          <Pressable hitSlop={8} style={st.tool} accessibilityLabel={tx('common.listenSelection', 'Listen to selection')}
            onPress={() => speakWord(picked, detectLanguage(picked).lang || 'en').catch(() => {})}>
            <Feather name="volume-2" size={16} color={c.textSecondary} />
          </Pressable>
        </View>
      )}
      <TextInput
        value={String(text || '')}
        onChangeText={() => {}}
        multiline
        scrollEnabled={false}
        editable={Platform.OS === 'ios' ? false : true}
        showSoftInputOnFocus={false}
        caretHidden
        contextMenuHidden={false}
        onSelectionChange={(e) => {
          const ns = e.nativeEvent.selection;
          setSel(ns);
          onPick?.(ns.end > ns.start ? String(text || '').slice(ns.start, ns.end) : '');
        }}
        style={[style, { color: c.textPrimary, padding: 0, textAlignVertical: 'top' }]}
      />
    </View>
  );
}

const st = StyleSheet.create({
  tools: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, paddingLeft: 12, paddingRight: 4, marginBottom: 10 },
  tool: { width: 38, height: 36, alignItems: 'center', justifyContent: 'center' },
});
