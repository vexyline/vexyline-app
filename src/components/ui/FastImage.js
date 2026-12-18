/**
 * Images for photos, thumbnails and avatars: expo-image when the build has it
 * (disk + memory cache, decoded at display size, recycled in lists), the
 * standard Image otherwise. Same props as <Image> (resizeMode is mapped to
 * contentFit), so callers don't care which one they got.
 */
import React from 'react';
import { Image as RNImage, useLiveSource } from '../../ui/LiveImage';   // round 130: live on the desktop app

let ExpoImage = null;
try {
  // eslint-disable-next-line global-require, import/no-unresolved
  ExpoImage = require('expo-image').Image;
} catch { ExpoImage = null; }

const FIT = { cover: 'cover', contain: 'contain', stretch: 'fill', center: 'none', repeat: 'cover' };

export default function FastImage({ resizeMode = 'cover', source: given, ...rest }) {
  // Round 132: expo-image runs on the web too — the desktop app's pictures need the live address here as
  // well (they were blank in message bubbles and lists on Linux).
  const source = useLiveSource(given);
  if (!ExpoImage) return <RNImage source={source} resizeMode={resizeMode} {...rest} />;
  return (
    <ExpoImage
      source={source}
      contentFit={FIT[resizeMode] || 'cover'}
      cachePolicy="memory-disk"
      recyclingKey={typeof source === 'object' && source?.uri ? source.uri : undefined}
      transition={0}
      {...rest}
    />
  );
}

export const fastImageEngine = () => (ExpoImage ? 'expo-image' : 'react-native');
