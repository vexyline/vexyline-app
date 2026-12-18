/**
 * Image that shows this device's files on the DESKTOP app too (round 130).
 *
 * The desktop app on Linux and macOS has no service worker, so a file is shown through an address made
 * for this run (platform/web/file-system); addresses kept from an earlier run — your avatar, a photo in a
 * room — are dead after a restart while the file is still here. This Image turns such an address into a
 * live one (loading the file first when needed). Everywhere else it is React Native's Image, untouched.
 */
import React, { forwardRef, useEffect, useState } from 'react';
import { Image as RNImage, Platform } from 'react-native';
import { liveFileUri, liveFileUriAsync } from '../utils/localUri';

/**
 * A file address the page can show now (round 132: shared — expo-image in FastImage and the artifact
 * screen's Animated.Image went around LiveImage, so on the desktop their pictures stayed blank). null
 * while the file comes back from storage. Phones: the address as it is.
 */
export function useLiveUri(uri) {
  const web = Platform.OS === 'web';
  const now = web && uri ? liveFileUri(uri) : uri;
  const [late, setLate] = useState(null);
  useEffect(() => {
    setLate(null);
    if (!web || !uri || now !== null) return undefined;
    let live = true;
    liveFileUriAsync(uri).then((u) => { if (live) setLate(u); });
    return () => { live = false; };
  }, [web, uri, now]);
  return now ?? late;
}

/** The same for a source ({ uri, … }); anything else comes back as it is. */
export function useLiveSource(source) {
  const uri = source && !Array.isArray(source) && typeof source === 'object' ? source.uri : null;
  const use = useLiveUri(uri);
  return uri && use && use !== uri ? { ...source, uri: use } : source;
}

const LiveImage = forwardRef(function LiveImage({ source, ...rest }, ref) {
  const live = useLiveSource(source);
  return <RNImage ref={ref} source={live} {...rest} />;
});
for (const k of ['getSize', 'getSizeWithHeaders', 'prefetch', 'queryCache', 'resolveAssetSource']) if (RNImage[k]) LiveImage[k] = RNImage[k];

export const Image = Platform.OS === 'web' ? LiveImage : RNImage;
export default Image;
