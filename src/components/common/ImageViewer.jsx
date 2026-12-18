/**
 * ImageViewer — Telegram-style fullscreen image viewer.
 *
 * Features:
 *  - Pinch-to-zoom, pan when zoomed
 *  - Double-tap to zoom in / reset
 *  - Swipe down to dismiss (with drag-matched backdrop fade)
 *  - Share button (native share sheet)
 *  - Reusable: pass any { uri } or array of images for a gallery
 *
 * Usage (single image):
 *   <ImageViewer
 *     visible={viewerOpen}
 *     onClose={() => setViewerOpen(false)}
 *     source={{ uri: 'https://...' }}
 *   />
 *
 * Usage (gallery):
 *   <ImageViewer
 *     visible={viewerOpen}
 *     onClose={() => setViewerOpen(false)}
 *     images={[{ uri: '...' }, { uri: '...' }]}
 *     initialIndex={0}
 *   />
 */
import { ModalNotify } from '../ui/NotifyHost';
import React, { useRef, useCallback, useState, useEffect } from 'react';
import {
  View, StyleSheet, Modal, Animated, PanResponder,
  Dimensions, StatusBar, Pressable, Share, Image,
  ScrollView, Text,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@expo/vector-icons/Feather';

const { width: W, height: H } = Dimensions.get('window');
const DISMISS_THRESHOLD   = H * 0.18;
const DISMISS_VELOCITY    = 0.8;
const DOUBLE_TAP_DELAY    = 280;
const ZOOM_IN_SCALE       = 2.5;

function SingleImagePane({ source, onSwipeDismiss, onBackdropOpacity }) {
  const scale          = useRef(new Animated.Value(1)).current;
  const translateX     = useRef(new Animated.Value(0)).current;
  const translateY     = useRef(new Animated.Value(0)).current;
  const lastScale      = useRef(1);
  const lastTranslateX = useRef(0);
  const lastTranslateY = useRef(0);
  const lastTap        = useRef(0);
  const isZoomed       = useRef(false);

  // Reset state when source changes (gallery navigation)
  useEffect(() => {
    scale.setValue(1);
    translateX.setValue(0);
    translateY.setValue(0);
    lastScale.current = 1;
    lastTranslateX.current = 0;
    lastTranslateY.current = 0;
    isZoomed.current = false;
  }, [source?.uri]);

  const resetZoom = useCallback(() => {
    isZoomed.current = false;
    lastScale.current = 1;
    lastTranslateX.current = 0;
    lastTranslateY.current = 0;
    Animated.parallel([
      Animated.spring(scale,      { toValue: 1, tension: 80, friction: 10, useNativeDriver: true }),
      Animated.spring(translateX, { toValue: 0, tension: 80, friction: 10, useNativeDriver: true }),
      Animated.spring(translateY, { toValue: 0, tension: 80, friction: 10, useNativeDriver: true }),
    ]).start();
  }, [scale, translateX, translateY]);

  const zoomIn = useCallback((cx = 0, cy = 0) => {
    isZoomed.current = true;
    lastScale.current = ZOOM_IN_SCALE;
    Animated.parallel([
      Animated.spring(scale,      { toValue: ZOOM_IN_SCALE, tension: 80, friction: 10, useNativeDriver: true }),
      Animated.spring(translateX, { toValue: 0, tension: 80, friction: 10, useNativeDriver: true }),
      Animated.spring(translateY, { toValue: 0, tension: 80, friction: 10, useNativeDriver: true }),
    ]).start();
  }, [scale, translateX, translateY]);

  const panResponder = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder:  () => true,

    onPanResponderGrant: (e) => {
      // Double tap detection
      const now = Date.now();
      if (now - lastTap.current < DOUBLE_TAP_DELAY) {
        lastTap.current = 0;
        if (isZoomed.current) resetZoom();
        else                   zoomIn();
        return;
      }
      lastTap.current = now;
    },

    onPanResponderMove: (e, g) => {
      if (e.nativeEvent.touches.length === 2) {
        // Pinch: handled by calculating distance between touches
        const t = e.nativeEvent.touches;
        const dx = t[0].pageX - t[1].pageX;
        const dy = t[0].pageY - t[1].pageY;
        const dist = Math.sqrt(dx * dx + dy * dy);
        // Store initial distance on first pinch move
        if (!panResponder._initialPinchDist) panResponder._initialPinchDist = dist;
        const newScale = Math.max(0.8, Math.min(5, lastScale.current * (dist / panResponder._initialPinchDist)));
        scale.setValue(newScale);
        isZoomed.current = newScale > 1.05;
        return;
      }

      panResponder._initialPinchDist = null;

      if (isZoomed.current) {
        // Pan while zoomed
        translateX.setValue(lastTranslateX.current + g.dx);
        translateY.setValue(lastTranslateY.current + g.dy);
      } else {
        // Swipe-down to dismiss
        const progress = Math.min(1, Math.abs(g.dy) / DISMISS_THRESHOLD);
        onBackdropOpacity?.(1 - progress * 0.7);
        if (g.dy > 0) translateY.setValue(g.dy);
      }
    },

    onPanResponderRelease: (e, g) => {
      panResponder._initialPinchDist = null;

      if (isZoomed.current) {
        lastTranslateX.current = lastTranslateX.current + g.dx;
        lastTranslateY.current = lastTranslateY.current + g.dy;
        lastScale.current = lastScale.current; // already set on move end via scale.value? read-only, so just keep ref
      } else {
        // Check dismiss
        if (g.dy > DISMISS_THRESHOLD || g.vy > DISMISS_VELOCITY) {
          onSwipeDismiss?.();
        } else {
          onBackdropOpacity?.(1);
          Animated.spring(translateY, { toValue: 0, tension: 68, friction: 12, useNativeDriver: true }).start();
        }
      }
    },
  })).current;

  return (
    <Animated.View
      style={[s.imagePane, { transform: [{ scale }, { translateX }, { translateY }] }]}
      {...panResponder.panHandlers}
    >
      <Image source={source} style={s.fullImage} resizeMode="contain" />
    </Animated.View>
  );
}

export default function ImageViewer({
  visible,
  onClose,
  source,           // single image: { uri }
  images,           // gallery:  [{ uri }, ...]
  initialIndex = 0,
}) {
  const insets       = useSafeAreaInsets();
  const backdropAnim = useRef(new Animated.Value(0)).current;
  const [index, setIndex] = useState(initialIndex);

  const gallery = images || (source ? [source] : []);

  useEffect(() => {
    if (visible) {
      setIndex(initialIndex);
      Animated.timing(backdropAnim, { toValue: 1, duration: 200, useNativeDriver: true }).start();
    }
  }, [visible, initialIndex]);

  const close = useCallback(() => {
    Animated.timing(backdropAnim, { toValue: 0, duration: 180, useNativeDriver: true }).start(onClose);
  }, [backdropAnim, onClose]);

  const handleBackdropOpacity = useCallback((opacity) => {
    backdropAnim.setValue(opacity);
  }, [backdropAnim]);

  const handleShare = useCallback(async () => {
    const uri = gallery[index]?.uri;
    if (!uri) return;
    try { await Share.share({ url: uri }); } catch {}
  }, [gallery, index]);

  const current = gallery[index];

  return (
    <Modal visible={visible} transparent animationType="none" statusBarTranslucent onRequestClose={close}>
      <StatusBar hidden />

      {/* Backdrop */}
      <Animated.View style={[s.backdrop, { opacity: backdropAnim }]} />

      {/* Image */}
      {current && (
        <SingleImagePane
          source={current}
          onSwipeDismiss={close}
          onBackdropOpacity={handleBackdropOpacity}
        />
      )}

      {/* Top bar */}
      <Animated.View style={[s.topBar, { paddingTop: insets.top + 8, opacity: backdropAnim }]}>
        <Pressable style={s.iconBtn} onPress={close} hitSlop={12}>
          <Feather name="x" size={22} color="#fff" />
        </Pressable>

        {gallery.length > 1 && (
          <Text style={s.counter}>{index + 1} / {gallery.length}</Text>
        )}

        <Pressable style={s.iconBtn} onPress={handleShare} hitSlop={12}>
          <Feather name="share" size={20} color="#fff" />
        </Pressable>
      </Animated.View>

      {/* Gallery dots */}
      {gallery.length > 1 && (
        <Animated.View style={[s.dotsRow, { paddingBottom: insets.bottom + 16, opacity: backdropAnim }]}>
          {gallery.map((_, i) => (
            <Pressable key={i} onPress={() => setIndex(i)}>
              <View style={[s.dot, i === index && s.dotActive]} />
            </Pressable>
          ))}
        </Animated.View>
      )}

      {/* Gallery prev / next tap zones */}
      {gallery.length > 1 && (
        <View style={s.navOverlay} pointerEvents="box-none">
          <Pressable style={s.navZone} onPress={() => setIndex(i => Math.max(0, i - 1))} />
          <Pressable style={s.navZone} onPress={() => setIndex(i => Math.min(gallery.length - 1, i + 1))} />
        </View>
      )}
      <ModalNotify />
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop:   { ...StyleSheet.absoluteFillObject, backgroundColor: '#000' },
  imagePane:  { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  fullImage:  { width: W, height: H },
  topBar:     {
    position: 'absolute', top: 0, left: 0, right: 0,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingBottom: 8,
  },
  iconBtn:    {
    width: 38, height: 38, borderRadius: 19,
    backgroundColor: 'rgba(0,0,0,0.4)',
    alignItems: 'center', justifyContent: 'center',
  },
  counter:    { fontSize: 14, fontWeight: '600', color: '#fff' },
  dotsRow:    {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    flexDirection: 'row', justifyContent: 'center', gap: 6,
  },
  dot:        { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.4)' },
  dotActive:  { backgroundColor: '#fff', width: 16 },
  navOverlay: { ...StyleSheet.absoluteFillObject, flexDirection: 'row' },
  navZone:    { flex: 1 },
});
