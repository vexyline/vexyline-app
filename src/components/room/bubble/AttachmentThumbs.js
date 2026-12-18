/**
 * Photos and videos on a message. Tap → the conversation's media viewer at
 * that one (swipe through every photo and video of the conversation); outside
 * a conversation, the entry's screen. Long-press → the message menu, like the
 * rest of the bubble.
 */
import { t as tx } from '../../../i18n';
import FastImage from '../../ui/FastImage';
import React, { memo, useEffect } from 'react';
import { refetchFiles } from '../../../services/server/roomSync';
import { View, Pressable, useWindowDimensions } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { openOver } from '../../../features/jobs/openJob';
import SharedEntry from './SharedEntry';
import Feather from '@expo/vector-icons/Feather';
import { useOpenMedia } from '../../../features/room/roomMedia';
import { useTheme } from '../../../theme';
import { useT } from '../../../i18n/useT';
import { photoRows } from '../../../features/room/photoRows';

const GRID_MAX = 264;   // the bubble's photo width, at most
const GAP = 4;

function AttachmentThumbs({ attachments, onLongPress, trail = null, roomId = null, messageId = null }) {
  const navigation = useNavigation();
  const theme = useTheme();
  const t = useT();
  const images = attachments.filter(a => a.type === 'image' || a.type === 'video');
  // What fits INSIDE the bubble on this screen (it overflowed on the right):
  // the message column (82% of the row), minus the row's side padding, the
  // avatar and the bubble's own padding and border (round 35 P3).
  const { width: winW } = useWindowDimensions();
  const GRID_W = Math.max(160, Math.min(GRID_MAX, Math.floor((winW - 24) * 0.82 - 56)));
  const openMedia = useOpenMedia();
  // A picture from another device whose file has not arrived (round 64): ask for it again.
  const missing = images.some(a => !a.uri && a.blob?.hash);
  useEffect(() => { if (missing && roomId && messageId) refetchFiles(roomId, messageId); }, [missing, roomId, messageId]);
  // Forwarded Notebook entries: the entry's own card (title, size), tap opens it.
  const seen = new Set();
  const entries = attachments.filter(a => {
    if (a.type !== 'artifact' || !a.artifactId || seen.has(a.artifactId)) return false;
    seen.add(a.artifactId);
    return true;
  });

  if (!entries.length && !images.length) return null;
  return (
    <View style={{ gap: 6, marginBottom: trail != null && !images.length ? 0 : 6 }}>
    {/* A real width: in your own (right-aligned) bubble the card was
        squeezed to its narrowest — thin and tall. */}
    {entries.map((a, i) => (
      <View key={a.artifactId} style={{ width: 260, maxWidth: '100%' }}>
        <SharedEntry a={a} roomId={roomId} theme={theme} t={t} trail={!images.length && i === entries.length - 1 ? trail : null} />
        {!!a.serverId && (
          // In the server's Library (round 38 M2): members can open it there.
          <View pointerEvents="none" style={{ position: 'absolute', top: 6, right: 6, width: 20, height: 20, borderRadius: 10, backgroundColor: theme.colors.bgElevated, alignItems: 'center', justifyContent: 'center' }}
            accessibilityLabel={tx('room.ui.attachmentThumbs.inServerLibrary', 'In the server\'s Library')}>
            <Feather name="book" size={11} color={theme.colors.accent} />
          </View>
        )}
      </View>
    ))}
    {!!images.length && (
    // Justified rows at the photos' own shapes (not a column of squares).
    <View style={{ width: GRID_W, maxWidth: '100%', gap: GAP }}>
      {photoRows(images.map(a => (a.width && a.height ? a.width / a.height : 1)), GRID_W, { gap: GAP }).map((row, ri) => (
        <View key={ri} style={{ flexDirection: 'row', gap: GAP }}>
          {row.items.map(({ index, width }) => {
            const a = images[index];
            const r = 8;
            return (
              <Pressable
                key={a.artifactId || a.uri}
                onPress={() => (openMedia ? openMedia(a.artifactId || a.uri) : a.artifactId && openOver(navigation, 'Artifact', { artifactId: a.artifactId }))}
                onLongPress={onLongPress}
                delayLongPress={320}
                accessibilityRole="imagebutton"
                accessibilityLabel={a.type === 'video' ? tx('room.ui.attachmentThumbs.openVideo', 'Open video') : tx('room.ui.attachmentThumbs.openPhoto', 'Open photo')}
                style={({ pressed }) => [{ width, height: row.height }, pressed && { opacity: 0.85 }]}
              >
                {!a.uri
                  ? <View style={{ flex: 1, borderRadius: r, backgroundColor: theme.colors.bgElevated, alignItems: 'center', justifyContent: 'center' }}
                      accessibilityLabel={tx('room.ui.attachmentThumbs.arriving', 'Photo arriving')}>
                      <Feather name={a.blob?.hash ? 'download-cloud' : 'image'} size={24} color={theme.colors.textGhost} />
                    </View>
                  : a.type === 'video' && !a.thumbUri
                  ? <View style={{ flex: 1, borderRadius: r, backgroundColor: '#111', alignItems: 'center', justifyContent: 'center' }}><Feather name="film" size={28} color="#fff" /></View>
                  : <FastImage source={{ uri: a.type === 'video' ? a.thumbUri : a.uri }} style={{ width, height: row.height, borderRadius: r }} resizeMode="cover" />}
                {a.type === 'video' && (
                  <View pointerEvents="none" style={{ position: 'absolute', left: width / 2 - 16, top: row.height / 2 - 16, width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' }}>
                    <Feather name="play" size={16} color="#fff" />
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
    )}
    </View>
  );
}

export default memo(AttachmentThumbs);
