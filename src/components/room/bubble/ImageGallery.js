/**
 * Several images on one message (files a machine sent, pictures a tool made):
 * a grid in the bubble; a tap opens a full-screen viewer to swipe left/right.
 */
import { ModalNotify } from '../../ui/NotifyHost';
import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import ForwardSheet from '../../notebook/ForwardSheet';
import { forwardArtifact } from '../../../features/notebook/forward';
import { notify } from '../../../ui/notifyStore';
import ImageDraw, { AnnotationOverlay } from './ImageDraw';
import { renderMask } from '../../../services/media/mask';
import { patchArtifact } from '../../../store/slices/notebookSlice';
import { View, Text, Pressable, Modal, FlatList, StyleSheet, useWindowDimensions, StatusBar, Platform } from 'react-native';
import { Image } from '../../../ui/LiveImage';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { runOnJS, useSharedValue, useAnimatedStyle, withTiming, withSpring, interpolate, Extrapolation } from 'react-native-reanimated';
import ZoomableImage from '../../notebook/ZoomableImage';
import ActionSheet from '../../ui/ActionSheet';
import { saveToGallery, savedPlace, revealSaved } from '../../../services/media/save';
import { shareFile } from '../../../services/media/shareFile';
import { savedNotice } from '../../../ui/notice';
import Feather from '@expo/vector-icons/Feather';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { t as tx } from '../../../i18n';
import VideoPlayer from '../../media/VideoPlayer';
import { useOpenMedia } from '../../../features/room/roomMedia';
import FastImage from '../../ui/FastImage';
import { shapeOf, galleryMaxWidth } from './gallerySize';

const GAP = 4;

function ImageGallery({ images, theme, onOpenEntry }) {
  const c = theme.colors;
  const [at, setAt] = useState(-1);
  // In a conversation: the conversation's media viewer (swipe through all its photos and videos).
  const openMedia = useOpenMedia();
  const shown = images.slice(0, 6);
  const more = images.length - shown.length;
  const cols = images.length === 1 ? 1 : images.length === 2 ? 2 : 3;
  return (
    <View style={[st.grid, { maxWidth: galleryMaxWidth(images) }]}>
      {shown.map((im, i) => (
        <Pressable key={im.id} onPress={() => (openMedia ? openMedia(im.id) : setAt(i))} accessibilityRole="imagebutton"
          accessibilityLabel={tx('room.gallery.open', 'Open image {{n}} of {{total}}', { n: i + 1, total: images.length })}
          style={[st.cell, { width: `${100 / cols}%`, aspectRatio: cols === 1 ? shapeOf(im) : 1 }]}>
          {/* Decoded at the tile's size (round 53): eight 1536 px pictures decoded whole in one bubble added up. */}
          <FastImage source={{ uri: im.type === 'video' ? (im.thumbUri || undefined) : im.uri }} style={[st.thumb, { backgroundColor: c.bgBase }]} resizeMode="cover" />
          {im.type === 'video' && <View style={st.playMark} pointerEvents="none"><Feather name="play" size={18} color="#fff" /></View>}
          {/* The last tile says how many more (round 53); tapping it opens the viewer there, the rest one swipe away. */}
          {i === shown.length - 1 && more > 0 && (
            <View style={st.more} pointerEvents="none" accessibilityLabel={tx('room.gallery.more', '{{n}} more', { n: more })}><Text style={st.moreTxt}>+{more}</Text></View>
          )}
        </Pressable>
      ))}
      {!openMedia && <ImageViewer images={images} index={at} onClose={() => setAt(-1)} onOpenEntry={onOpenEntry} />}
    </View>
  );
}

/**
 * Full screen, one image per page: swipe left / right; pinch or double-tap
 * to zoom (paging pauses while zoomed); swipe UP from the bottom edge to
 * close; ⋯ for save to gallery, share, open in the Notebook.
 */
/** A photo of the viewer as an entry to forward (a Library picture is itself; a room photo goes as a photo). */
const asEntry = (it) => ({
  id: it.artifactId || it.id || it.uri, type: it.type === 'video' ? 'video' : 'image', uri: it.uri, thumbUri: it.thumbUri || null,
  mime: it.mime || null, width: it.width || null, height: it.height || null, title: it.title || tx('room.gallery.image', 'Image'), access: it.access || null,
});

export function ImageViewer({ images, index, onClose, onOpenEntry }) {
  const { width: winW, height } = useWindowDimensions();
  // Round 177: a page is as wide as the list really is (WebKitGTK's list could be narrower than
  // the window), so the page a scroll position means is the page on screen.
  const [boxW, setBoxW] = useState(0);
  const width = boxW || winW;
  const insets = useSafeAreaInsets();
  const [page, setPage] = useState(Math.max(0, index));
  // The viewer stays mounted between openings: each opening starts at the
  // photo that was tapped (the page used to keep the PREVIOUS opening's
  // index, so the counter, the drawing and swipes went to the wrong photo).
  useEffect(() => { if (index >= 0) { setPage(index); setZoomed(false); setDrawing(false); } }, [index]);
  const [zoomed, setZoomed] = useState(false);
  const [menu, setMenu] = useState(false);
  const [forwarding, setForwarding] = useState(false);   // round 64: Forward from the viewer
  const me = useSelector(st => st.auth);
  const [drawing, setDrawing] = useState(false);
  // Draw mode is laid over the viewer and shown only once its photo is drawn:
  // the drawings stay on screen the whole time (they used to blink off).
  const [drawReady, setDrawReady] = useState(false);
  useEffect(() => { if (!drawing) setDrawReady(false); }, [drawing]);
  const dispatch = useDispatch();
  // Natural size of the current image: the strokes' frame, and the mask's size.
  const [dims, setDims] = useState({});
  const current0 = images[Math.max(0, page)];
  useEffect(() => {
    if (!current0?.uri || current0.type === 'video' || dims[current0.id]) return;
    Image.getSize(current0.uri, (w, h) => setDims(d => ({ ...d, [current0.id]: { w, h } })), () => {});
  }, [current0, dims]);
  const ratioOf = (im) => (dims[im.id] ? dims[im.id].w / dims[im.id].h : im.ratio || (im.width && im.height ? im.width / im.height : 1));
  // Save: the strokes on the entry; mask strokes also as a mask PNG at the image's size.
  const saveDrawing = async (strokes) => {
    const im = current0;
    const d = dims[im.id] || { w: 1024, h: Math.round(1024 / ratioOf(im)) };
    const maskInfo = strokes.some(x => x.mask) ? renderMask(strokes, d.w, d.h, im.id) : null;
    dispatch(patchArtifact({
      id: im.id,
      annotations: { strokes, updatedAt: new Date().toISOString() },
      maskUri: maskInfo?.uri || null, maskWidth: maskInfo?.width || null, maskHeight: maskInfo?.height || null,
    }));
    // Close once the viewer has drawn the saved strokes under it (no blink).
    setTimeout(() => setDrawing(false), 120);
  };
  // Round 90: while the list glides to the next one, its scroll passes back through the old page —
  // the counter on top flickered. It follows the scroll again once the glide arrives (or stops).
  const going = useRef(null);
  // Round 177: on the desktop app the last photo opened on the one before it — the list was put at
  // its page before it was laid out, the engine clamped the position and snapped one page back,
  // and that scroll became the page. Opening, the list is put at the tapped photo once laid out
  // (and again in case the engine moves it), and the scroll events of the opening are not pages.
  const opening = useRef(0);
  const onScroll = useCallback(e => {
    if (Date.now() < opening.current) return;
    const at = Math.round(e.nativeEvent.contentOffset.x / width);
    if (going.current) {
      if (at !== going.current.to && Date.now() < going.current.until) return;
      going.current = null;
    }
    setPage(at);
  }, [width]);
  // Round 88: the next / previous one without a finger swipe (the web: a mouse can't drag the list,
  // and a touch on the photo went to its zoom) — arrows on screen, ← → keys, a horizontal swipe.
  const list = useRef(null);
  const goTo = useCallback((i) => {
    const n = Math.max(0, Math.min(images.length - 1, i));
    going.current = { to: n, until: Date.now() + 700 };
    opening.current = 0;
    setPage(n); setZoomed(false);
    try { list.current?.scrollToIndex({ index: n, animated: true }); } catch { /* not laid out yet */ }
  }, [images.length]);
  const pageRef = useRef(page);
  pageRef.current = page;
  useEffect(() => {
    if (Platform.OS !== 'web' || index < 0) return undefined;
    opening.current = Date.now() + 600;
    const put = () => { if (opening.current) { try { list.current?.scrollToOffset({ offset: index * width, animated: false }); } catch { /* not laid out yet */ } } };
    const frame = requestAnimationFrame(put);
    const later = [setTimeout(put, 120), setTimeout(put, 360)];
    return () => { cancelAnimationFrame(frame); later.forEach(clearTimeout); };
  }, [index, width]);
  useEffect(() => {
    if (Platform.OS !== 'web' || index < 0 || typeof window === 'undefined') return undefined;
    const key = (e) => {
      if (drawing) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); goTo(pageRef.current + 1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); goTo(pageRef.current - 1); }
      else if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [index, goTo, drawing, onClose]);
  const sideSwipe = Gesture.Pan().enabled(Platform.OS === 'web' && !zoomed).activeOffsetX([-24, 24]).failOffsetY([-30, 30])
    .onEnd((e) => {
      if (e.translationX < -60 || e.velocityX < -600) runOnJS(goTo)(pageRef.current + 1);
      else if (e.translationX > 60 || e.velocityX > 600) runOnJS(goTo)(pageRef.current - 1);
    });
  // Swipe up from the bottom edge: the strip at the bottom catches it, and
  // the photo FOLLOWS the finger (fading as it goes) — far or fast enough
  // and it flies off and closes; otherwise it springs back.
  const lift = useSharedValue(0);
  useEffect(() => { if (index >= 0) lift.value = 0; }, [index, lift]);
  const closeSwipe = Gesture.Pan().activeOffsetY([-12, 12])
    .onUpdate((e) => { lift.value = Math.min(0, e.translationY); })
    .onEnd((e) => {
      if (lift.value < -height * 0.18 || e.velocityY < -900) {
        lift.value = withTiming(-height, { duration: 180 }, (done) => { if (done) runOnJS(onClose)(); });
      } else {
        lift.value = withSpring(0, { damping: 22, stiffness: 260 });
      }
    });
  const liftStyle = useAnimatedStyle(() => ({
    opacity: interpolate(lift.value, [-height * 0.6, 0], [0.2, 1], Extrapolation.CLAMP),
    transform: [
      { translateY: lift.value },
      { scale: interpolate(lift.value, [-height, 0], [0.86, 1], Extrapolation.CLAMP) },
    ],
  }));
  if (index < 0) return null;
  const current = images[page];
  const actions = [
    { id: 'save', icon: 'download', section: 'primary', resolvedLabel: tx('notebook.actions.saveToGallery', 'Save to gallery'),
      run: () => { setMenu(false); saveToGallery([current.uri]).then(r => savedNotice(r, tx)).catch(() => {}); } },
    // Round 132: saved on this computer before → show it there.
    ...(current && savedPlace(current.uri) ? [{ id: 'reveal', icon: 'folder', section: 'primary', resolvedLabel: tx('media.showInFolder', 'Show in folder'),
      run: () => { setMenu(false); revealSaved(current.uri).catch(() => {}); } }] : []),
    { id: 'share', icon: 'share-2', section: 'primary', resolvedLabel: tx('common.share', 'Share'),
      run: () => { setMenu(false); shareFile(current.uri, { title: current.title || undefined }).catch(() => {}); } },
    { id: 'forward', icon: 'corner-up-right', section: 'primary', resolvedLabel: tx('room.gallery.forward', 'Forward'),
      run: () => { setMenu(false); setForwarding(true); } },
    ...(onOpenEntry ? [{ id: 'open', icon: 'external-link', section: 'primary', resolvedLabel: tx('room.gallery.openEntry', 'Open in the Library'),
      run: () => { setMenu(false); onClose(); onOpenEntry(current.id); } }] : []),
  ];
  return (
    <Modal visible transparent={false} animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <StatusBar barStyle="light-content" backgroundColor="#000" />
      <GestureHandlerRootView style={{ flex: 1, backgroundColor: '#000' }}>
        <GestureDetector gesture={sideSwipe}>
        <Animated.View style={[StyleSheet.absoluteFill, liftStyle]} onLayout={e => { const w = Math.round(e.nativeEvent.layout.width); if (w > 0 && w !== boxW) setBoxW(w); }}>
        <FlatList
          ref={list}
          onScrollToIndexFailed={() => {}}
          // The web has no momentum end for a wheel or a trackpad: the page follows the scroll itself.
          {...(Platform.OS === 'web' ? { onScroll, scrollEventThrottle: 120 } : {})}
          data={images}
          keyExtractor={im => im.id}
          horizontal
          pagingEnabled
          scrollEnabled={!zoomed}
          showsHorizontalScrollIndicator={false}
          initialScrollIndex={index}
          getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
          onMomentumScrollEnd={onScroll}
          windowSize={3}
          renderItem={({ item, index: i }) => (item.type === 'video' ? (
            // Between the top bar and the name: the seek bar never sits under
            // the name (it was at 80 % of the screen, the name over it).
            <View style={{ width, height, paddingTop: insets.top + VIDEO_TOP, backgroundColor: '#000' }}>
              {/* Only the page on screen plays; mounted near it only (windowSize). */}
              <VideoPlayer uri={item.uri} active={i === page} style={{ width, height: height - insets.top - VIDEO_TOP - insets.bottom - VIDEO_BOTTOM }} />
            </View>
          ) : (
            <View style={{ width, height, justifyContent: 'center' }}>
              <ZoomableImage uri={item.uri} ratio={ratioOf(item)}
                height={height} backgroundColor="#000" fullBleed onZoomChange={setZoomed} />
              {/* Saved drawings over the photo (not while zoomed: they would not line up). */}
              {!zoomed && !!item.annotations?.strokes?.length && (
                <AnnotationOverlay strokes={item.annotations.strokes} ratio={ratioOf(item)} width={width} height={height} />
              )}
            </View>
          ))}
          extraData={page}
        />
        </Animated.View>
        </GestureDetector>
        {images.length > 1 && !zoomed && !drawing && page > 0 && (
          <Pressable onPress={() => goTo(page - 1)} hitSlop={10} style={[st.round, st.side, { left: 10 }]} accessibilityLabel={tx('room.gallery.previous', 'Previous')}>
            <Feather name="chevron-left" size={24} color="#fff" />
          </Pressable>
        )}
        {images.length > 1 && !zoomed && !drawing && page < images.length - 1 && (
          <Pressable onPress={() => goTo(page + 1)} hitSlop={10} style={[st.round, st.side, { right: 10 }]} accessibilityLabel={tx('room.gallery.next', 'Next')}>
            <Feather name="chevron-right" size={24} color="#fff" />
          </Pressable>
        )}
        <View style={[st.bar, { top: insets.top + 8 }]}>
          <Pressable onPress={onClose} hitSlop={12} accessibilityLabel={tx('common.close', 'Close')} style={st.round}>
            <Feather name="x" size={20} color="#fff" />
          </Pressable>
          <Text style={st.counter}>{`${page + 1} / ${images.length}`}</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {current?.type !== 'video' && (
              <Pressable onPress={() => setDrawing(true)} hitSlop={10} style={st.round} accessibilityLabel={tx('room.draw.open', 'Draw or mask')}>
                <Feather name="edit-2" size={17} color="#fff" />
              </Pressable>
            )}
            <Pressable onPress={() => setMenu(true)} hitSlop={12} style={st.round} accessibilityLabel={tx('common.more', 'More')}>
              <Feather name="more-vertical" size={19} color="#fff" />
            </Pressable>
          </View>
        </View>
        {!!current?.title && (
          // A video's name sits low, under its controls; a photo's a little higher.
          <Text pointerEvents="none" style={[st.caption, { bottom: insets.bottom + (current.type === 'video' ? 22 : 40) }]}
            numberOfLines={current.type === 'video' ? 1 : 2}>{current.title}</Text>
        )}
        <GestureDetector gesture={closeSwipe}>
          <View style={[st.edge, { height: 56 + insets.bottom, paddingBottom: insets.bottom }]}>
            <View style={st.handle} />
          </View>
        </GestureDetector>
        {drawing && !!current && (
          <View style={[StyleSheet.absoluteFill, { backgroundColor: drawReady ? '#000' : 'transparent' }]}>
            <ImageDraw uri={current.uri} ratio={ratioOf(current)} strokes={current.annotations?.strokes || []}
              onSave={saveDrawing} onCancel={() => setDrawing(false)} onReady={() => setDrawReady(true)} />
          </View>
        )}
        <ActionSheet visible={menu} onClose={() => setMenu(false)} title={current?.title || tx('room.gallery.image', 'Image')} actions={menu ? actions : []} />
        {forwarding && !!current && (
          <ForwardSheet
            visible
            artifact={asEntry(current)}
            onClose={() => setForwarding(false)}
            onSend={(targets) => {
              const r = forwardArtifact({ artifact: asEntry(current), targets, dispatch,
                from: { userId: me?.user?.id || me?.guestId || null, displayName: me?.user?.displayName || me?.guestDisplayName || 'You' } });
              setForwarding(false);
              if (r.posted.length) notify({ kind: 'ok', icon: 'corner-up-right', text: tx('room.gallery.forwarded', 'Forwarded') });
            }}
          />
        )}
        <ModalNotify />
      </GestureHandlerRootView>
    </Modal>
  );
}

export default memo(ImageGallery);

const VIDEO_TOP = 60;      // under the close / counter bar
const VIDEO_BOTTOM = 50;   // the name and the swipe handle below the video

const st = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', margin: -GAP / 2, borderRadius: 12, overflow: 'hidden' },
  cell: { padding: GAP / 2 },
  thumb: { width: '100%', height: '100%', borderRadius: 8 },
  more: { ...StyleSheet.absoluteFillObject, margin: GAP / 2, borderRadius: 8, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' },
  moreTxt: { color: '#fff', fontSize: 20, fontWeight: '800' },
  playMark: { position: 'absolute', alignSelf: 'center', top: '50%', marginTop: -16, width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' },
  bar: { position: 'absolute', left: 12, right: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  // Round 180: a faint ring — over the black bars beside a photo the dark circle vanished, leaving a
  // bare icon at the screen's edge (seen in WebKitGTK at desktop width).
  round: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.45)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.22)', alignItems: 'center', justifyContent: 'center' },
  side: { position: 'absolute', top: '50%', marginTop: -20 },
  counter: { color: '#fff', fontSize: 15, fontWeight: '700' },
  caption: { position: 'absolute', left: 20, right: 20, color: 'rgba(255,255,255,0.85)', fontSize: 13.5, textAlign: 'center' },
  edge: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'flex-end' },
  handle: { width: 44, height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.45)', marginBottom: 12 },
});
