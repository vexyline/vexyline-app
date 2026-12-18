/**
 * A video entry: the player as wide as the screen and as TALL as the video
 * needs — but never taller than what is visible between the header and the
 * tab bar (the controls were under the bar).
 *
 * Its SHAPE is known before anything is drawn, so a vertical video opens
 * vertical (it used to open landscape and then jump):
 *   1. artifact.videoRatio — the real shape, saved the first time it played;
 *   2. the still frame's size (read from the file, a few ms) — as shown;
 *   3. width / height from the picker (may be the stored, unrotated size).
 * Until 1 or 2 is known, a black box of the final kind of size (skeleton).
 * The player mounts after the page has arrived.
 */
import { afterInteractions } from '../../../utils/afterInteractions';
import React, { memo, useContext, useEffect, useState } from 'react';
import { View, useWindowDimensions, ActivityIndicator, StyleSheet } from 'react-native';
import { Image } from '../../../ui/LiveImage';
import VideoPlayer from '../../../components/media/VideoPlayer';
import FastImage from '../../../components/ui/FastImage';
import Skeleton from '../../../components/ui/Skeleton';
import { ArtifactViewContext } from './viewContext';
import { appDispatchAction } from '../../../services/appState';
import { patchArtifact } from '../../../store/slices/notebookSlice';

export const normalize = (artifact) => ({
  uri: artifact.uri || null,
  poster: artifact.thumbUri || null,
  savedRatio: artifact.videoRatio || null,
  ratio: artifact.width && artifact.height ? artifact.width / artifact.height : null,
  isEmpty: !artifact.uri,
});

const ratioCache = new Map();   // poster uri → ratio (this session)

function useVideoRatio(data, artifactId) {
  const known = data.savedRatio || (data.poster && ratioCache.get(data.poster)) || null;
  const [ratio, setRatio] = useState(known);
  useEffect(() => {
    if (known || !data.poster) { if (!known) setRatio(data.ratio || 16 / 9); return undefined; }
    let live = true;
    Image.getSize(data.poster, (w, h) => {
      if (!live) return;
      const r = w && h ? w / h : (data.ratio || 16 / 9);
      ratioCache.set(data.poster, r);
      setRatio(r);
      // Kept with the entry: the next time it opens at its shape at once.
      if (artifactId && w && h) appDispatchAction(patchArtifact({ id: artifactId, videoRatio: r }));
    }, () => live && setRatio(data.ratio || 16 / 9));
    return () => { live = false; };
  }, [known, data.poster, data.ratio]);
  return [ratio, setRatio];
}

export const Body = memo(function VideoBody({ data, artifact }) {
  const { width, height } = useWindowDimensions();
  const view = useContext(ArtifactViewContext) || {};
  const [ratio, setRatio] = useVideoRatio(data, artifact?.id);
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const task = afterInteractions(() => setMounted(true));
    return () => task.cancel();
  }, []);
  // What is visible for the video: the page minus header, info row and tab bar.
  const avail = Math.max(200, (view.pageHeight || height * 0.8) - (view.fill ? 0 : 16));
  const r = ratio || 16 / 9;
  // Round 95: filling the page (a viewer) — the whole area, the video centred in black.
  const h = view.fill ? Math.round(avail) : Math.round(Math.min(r < 1 ? avail : Math.min(avail, height * 0.62), width / r));
  const box = { width, height: h, backgroundColor: '#000' };
  const learn = (real) => {
    if (Math.abs(real - r) <= 0.02) return;
    setRatio(real);
    // Remember the real shape: next time it opens right at once.
    if (artifact?.id) appDispatchAction(patchArtifact({ id: artifact.id, videoRatio: real }));
  };
  // Shape not known yet (a few ms: the still frame's size): a landscape box —
  // most videos are; a tall one corrects itself once, before the player.
  if (!ratio) return <View style={{ marginBottom: view.fill ? 0 : 12 }}><View style={[box, { height: Math.round(width / (16 / 9)) }]}><Skeleton.Block w={width} h={Math.round(width / (16 / 9))} r={0} /></View></View>;
  return (
    <View style={{ marginBottom: view.fill ? 0 : 12 }}>
      {mounted
        ? <VideoPlayer uri={data.uri} poster={data.poster} style={box} onRatio={learn} />
        : (
          // Before the player mounts: the still frame and the loading spinner, at the final size.
          <View style={box}>
            {!!data.poster && <FastImage source={{ uri: data.poster }} style={{ width, height: h }} resizeMode="contain" />}
            <View style={st.center} pointerEvents="none"><View style={st.big}><ActivityIndicator color="#fff" /></View></View>
          </View>
        )}
    </View>
  );
});

export const toPlainText = () => '';

const st = StyleSheet.create({
  center: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  big: { width: 60, height: 60, borderRadius: 30, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center' },
});
