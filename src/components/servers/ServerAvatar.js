/**
 * A server's picture (round 35 S8): its avatar photo when it has one, else
 * its colour with the first letter. `onEdit` (people with MANAGE_SERVER)
 * shows a small camera badge; tapping picks a square photo.
 */
import React, { useState } from 'react';
import { View, Text, Pressable, ActivityIndicator } from 'react-native';
import { pickPicture } from '../../services/media/prepareImage';
import Feather from '@expo/vector-icons/Feather';
import FastImage from '../ui/FastImage';
import { useTheme } from '../../theme';
import { t as tx } from '../../i18n';
import { useHostDown } from '../../services/server/instances';

/** A square photo, resized to 512 px (round 42 — prepareImage). */
export async function pickSquarePhoto() {
  return pickPicture('avatar');
}

/** A red dot when the server's host is not connected (round 45 M6). */
export function OfflineDot({ instanceId, size = 40, c }) {
  const down = useHostDown(instanceId);
  if (!down) return null;
  const d = Math.max(9, Math.round(size * 0.26));
  return (
    <View pointerEvents="none" accessibilityLabel={tx('servers.notConnected', 'Not connected')}
      style={{ position: 'absolute', right: -1, top: -1, width: d, height: d, borderRadius: d / 2, backgroundColor: c.danger, borderWidth: 2, borderColor: c.bgBase }} />
  );
}

export default function ServerAvatar({ server, size = 40, onEdit = null, style = null, status = false }) {
  const c = useTheme().colors;
  const [busy, setBusy] = useState(false);
  // A picture that cannot be read (its file gone): the letter, not an empty circle.
  const [broken, setBroken] = useState(null);
  const uri = server?.avatarUri && server.avatarUri !== broken ? server.avatarUri : null;
  const body = (
    <View style={[{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: uri ? c.bgElevated : (server?.avatarColor || c.accent) }, style]}>
      {uri
        ? <FastImage source={{ uri }} style={{ width: size, height: size }} resizeMode="cover" onError={() => setBroken(uri)} />
        : <Text style={{ color: '#fff', fontWeight: '800', fontSize: Math.round(size * 0.4) }}>{(server?.name || '#')[0].toUpperCase()}</Text>}
      {busy && <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.35)' }}><ActivityIndicator color="#fff" /></View>}
    </View>
  );
  if (!onEdit) return status ? <View>{body}<OfflineDot instanceId={server?.instanceId} size={size} c={c} /></View> : body;
  return (
    <Pressable
      onPress={async () => {
        const picked = await pickSquarePhoto();
        if (!picked) return;
        setBusy(true);
        try { await onEdit(picked); } finally { setBusy(false); }
      }}
      accessibilityRole="button"
      accessibilityLabel={tx('servers.avatar.change', 'Change the server picture')}
    >
      {body}
      <View style={{ position: 'absolute', right: -2, bottom: -2, width: 22, height: 22, borderRadius: 11, backgroundColor: c.accent, borderWidth: 2, borderColor: c.bgBase, alignItems: 'center', justifyContent: 'center' }}>
        <Feather name="camera" size={11} color={c.bgBase} />
      </View>
    </Pressable>
  );
}
