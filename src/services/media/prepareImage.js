/**
 * PICTURES FOR PROFILES (round 42 H1/U2/U3): headers and avatars, made small
 * before they are kept or sent — a header at most 1200 px wide (3:1), an
 * avatar 512 px square, JPEG at 0.78. A phone photo (4000 px, several MB)
 * became ~100–200 KB: quick to upload, quick to show everywhere (servers too).
 *
 *   pickPicture('header' | 'avatar') → a local file uri, or null
 *   sizeFor(kind, w, h)              pure: the resize to apply (tested)
 */
import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { File, Directory, Paths } from 'expo-file-system';

const SPEC = {
  header: { aspect: [3, 1], maxW: 1200 },
  avatar: { aspect: [1, 1], maxW: 512 },
};

export function sizeFor(kind, w, h) {
  const s = SPEC[kind] || SPEC.avatar;
  if (!w || !h || w <= s.maxW) return null;
  return { width: s.maxW, height: Math.round(h * (s.maxW / w)) };
}

let Manip = null;
try { Manip = require('expo-image-manipulator'); } catch { Manip = null; }   // eslint-disable-line global-require

export async function pickPicture(kind = 'avatar') {
  const spec = SPEC[kind] || SPEC.avatar;
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) return null;
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: spec.aspect, quality: 0.9 });
  const asset = r.canceled ? null : r.assets?.[0];
  if (!asset?.uri) return null;
  let uri = asset.uri;
  const resize = sizeFor(kind, asset.width, asset.height);
  // Round 80: a picture that may be see-through (PNG, WebP) stays PNG — as JPEG its clear parts
  // turned BLACK (a WebP avatar with alpha showed black first).
  const clear = /png|webp|gif/i.test(String(asset.mimeType || '')) || /\.(png|webp|gif)(\?|$)/i.test(String(asset.fileName || asset.uri || ''))
    || /^data:image\/(png|webp|gif)/i.test(String(asset.uri || ''));
  const ext = clear ? 'png' : 'jpg';
  if (Manip?.manipulateAsync) {
    try {
      const out = await Manip.manipulateAsync(uri, resize ? [{ resize }] : [], clear
        ? { format: Manip.SaveFormat?.PNG || 'png' }
        : { compress: 0.78, format: Manip.SaveFormat?.JPEG || 'jpeg' });
      uri = out.uri;
    } catch { /* keep the picked one */ }
  }
  // Kept in the app's documents (the picker's cache is emptied by the system).
  try {
    const dir = new Directory(Paths.document, 'pictures');
    if (!dir.exists) dir.create();
    const dest = new File(dir, `${kind}_${Date.now()}.${ext}`);
    // Round 80: in a browser the picked picture is a blob: address, read behind — the file was EMPTY
    // when the avatar first showed (black until a restart). Its bytes are read first, then written.
    if (Platform.OS === 'web') { dest.write(await new File(uri).bytes()); }
    else new File(uri).copy(dest);
    return dest.uri;
  } catch { return uri; }
}
