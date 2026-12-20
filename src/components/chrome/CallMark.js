/**
 * In a call (round 46 K6): the header's logo — or the server's avatar in
 * server mode — becomes a green, gently pulsing phone; tap → the call.
 */
import React, { useEffect, useRef } from 'react';
import { Pressable, Animated, Easing } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { navRef } from '../../navigation/navRef';
import { useCurrentCall } from '../../services/calls/callStore';
import { t as tx } from '../../i18n';

import { useReduceMotion } from '../../ui/motion';
export function useInCall() { return useCurrentCall(); }

export default function CallMark({ size = 28, theme, style = null }) {
  const call = useCurrentCall();
  const pulse = useRef(new Animated.Value(0)).current;
  const calm = useReduceMotion();
  useEffect(() => {
    if (!call) return undefined;
    if (calm) { pulse.setValue(0.6); return undefined; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 900, easing: Easing.out(Easing.quad), useNativeDriver: true, isInteraction: false }),
      Animated.timing(pulse, { toValue: 0, duration: 900, easing: Easing.in(Easing.quad), useNativeDriver: true, isInteraction: false }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [call, pulse, calm]);
  if (!call) return null;
  const live = theme.colors.accent;
  return (
    <Pressable onPress={() => { if (navRef.isReady()) navRef.navigate('Call', { roomId: call.localRoomId }); }} hitSlop={8} style={style}
      accessibilityRole="button" accessibilityLabel={tx('call.backToCall', 'Back to the call')}>
      <Animated.View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: live, alignItems: 'center', justifyContent: 'center',
        transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] }) }] }}>
        <Feather name="phone-call" size={Math.round(size * 0.5)} color="#fff" />
      </Animated.View>
    </Pressable>
  );
}

/** The logo, or the call when there is one. */
export function LogoOrCall({ size, theme, style, children }) {
  const call = useCurrentCall();
  return call ? <CallMark size={size} theme={theme} style={style} /> : children;
}
