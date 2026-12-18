/** Copy / share link / share image under a QR code (invites, pairing). */
import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import Feather from '@expo/vector-icons/Feather';
import { qrPngFile } from '../../services/server/qr';
import { shareFile } from '../../services/media/shareFile';
import { shareText } from '../../services/media/shareText';
import { notify } from '../../ui/notifyStore';

export default function QrActions({ link, name, title, c, t, onError }) {
  const items = [
    { id: 'copy', icon: 'copy', label: t('servers.qr.copy', 'Copy'), run: () => { Clipboard.setStringAsync(link); notify({ kind: 'ok', icon: 'copy', text: t('servers.copied', 'Link copied') }); } },
    { id: 'link', icon: 'link', label: t('servers.qr.shareLink', 'Share link'), run: () => shareText(link, { title }) },
    { id: 'image', icon: 'image', label: t('servers.qr.shareImage', 'Share image'), run: () => { try { shareFile(qrPngFile(link, { name }), { mimeType: 'image/png', title }); } catch (e) { onError?.(e?.message || String(e)); } } },
  ];
  return (
    <View style={st.qrActions}>
      {items.map(x => (
        <Pressable key={x.id} onPress={x.run} accessibilityRole="button" accessibilityLabel={x.label} style={({ pressed }) => [st.qrAction, pressed && { opacity: 0.6 }]}>
          <View style={[st.qrIcon, { backgroundColor: c.accentMuted }]}><Feather name={x.icon} size={18} color={c.accent} /></View>
          <Text style={{ fontSize: 11.5, fontWeight: '600', color: c.textSecondary }}>{x.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const st = StyleSheet.create({
  qrActions: { flexDirection: 'row', justifyContent: 'center', gap: 28, paddingTop: 4 },
  qrAction: { alignItems: 'center', gap: 5, minWidth: 64 },
  qrIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
