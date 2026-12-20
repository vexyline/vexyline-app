/**
 * A ROOM'S CALL (rounds 45–46) — a session like a voice channel: people join
 * and leave, microphone and camera start off, a screen can be shared. Each
 * person is their video (camera or screen) or their picture in a circle that
 * lights up while they speak. People being rung show ringing. The room's own
 * chat is one tap away (the call goes on; its pill brings you back).
 *
 * ⋯ (top right) → a sheet: Invite to call (the room's people first, then the
 * server's members — the same picker as inviting to a room), switch camera,
 * the room chat.
 *
 * Being rung (a person, or an assistant with call_people) shows the incoming
 * screen: pick up or decline. An assistant's words, once picked up, type out
 * in a terminal-style card.
 */
import { isDesktop, openExternal } from '../../platform/desktop';
import { WEB_APP_HOSTS } from '../../features/links/appPath';
import { useRoomIdParam, sharedRoomId } from '../../features/room/roomIdParam';
import { useReadWhileFocused } from '../../features/rooms/useRoomUnread';
import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { View, Text, Pressable, StyleSheet, ScrollView, Animated, Easing, FlatList, useWindowDimensions, PanResponder, LayoutAnimation, TextInput } from 'react-native';
import { Canvas, Rect, LinearGradient, vec } from '@shopify/react-native-skia';
import { Keyboard, Dimensions } from 'react-native';
import { withSkia } from '../../ui/skiaGate';
import { useFocusEffect } from '@react-navigation/native';
import { useScreenInsets } from '../../navigation/useScreenInsets';
import ContextMenu from '../../components/ui/ContextMenu';
import UserProfileSheet from '../../components/people/UserProfileSheet';
import Feather from '@expo/vector-icons/Feather';
import { useDispatch, useSelector } from 'react-redux';
import { setCallLayout } from '../../store/slices/uiSlice';
import { nextLayout, splitScreens, isScreenKey, ownerOf } from '../../services/calls/callLayout';
import { useCallLayout } from '../../features/calls/useCallLayout';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import MiniAvatar from '../../components/ui/MiniAvatar';
import AssistantAvatar from '../../components/assistants/AssistantAvatar';
import BottomSheet from '../../components/ui/BottomSheet';
import { useRoomCall, peopleIn, amIn, useCurrentCall, useRoomSpeaking } from '../../services/calls/callStore';
import { joinCall, leaveCall, setCallState, declineRing, inviteToCall, moderate, sendRoomText } from '../../services/calls/calls';
import { stopRinging, silenceRinging } from '../../services/calls/ringtone';
import { setOverLock } from '../../../modules/vexy-call';
import { useCaptions } from '../../services/calls/captions';
import { chatWithCaptions } from '../../services/calls/captionLines';
import { setCallCaptions, syncCaptionEngine } from '../../services/calls/captions';
import { useCallMedia, useMicLevel, mediaAvailable, lastMediaError, switchCamera, rtcView, listCameras, prewarmMic } from '../../services/calls/mediaEngine';
import { linkedInstance, useHostDown } from '../../services/server/instances';
import { memberListsOn, membersOf, roomPeople, can } from '../../services/server/serverSync';
import { invitablePeople } from '../../features/rooms/invitePeople';
import { useAccountPic } from '../../features/people/accountPic';
import { messageStore } from '../../db/store';
import { notify } from '../../ui/notifyStore';
import { serverText } from '../../services/server/protocol';

import { useReduceMotion, reduceMotion } from '../../ui/motion';
import { currentBindings, display, isMac } from '../../services/shortcuts/shortcuts';
import { t as tx } from '../../i18n';
const EMPTY = [];
/** The call's colour: the theme's accent (round 47 K6). */
const live = (c) => c.accent;

/** Someone's face: their picture, else their colour and letter. */
function Face({ instanceId, account, name, avatar, size, me = false }) {
  const uri = useAccountPic(instanceId, account, avatar);
  // Round 132 ("I also don't see my avatar in call screen"): you — your own picture when the host's copy
  // has not come (no hash in the call, not in a member list yet).
  const mine = useSelector(st => (me ? st.ui?.myAvatarUri || null : null));
  return <MiniAvatar uri={uri || mine} id={account} name={name} size={size} />;
}

/** A pulse around a circle: speaking (a quick glow) or ringing (a slow wave). */
function usePulse(on, slow) {
  const v = useRef(new Animated.Value(0)).current;
  const calm = useReduceMotion();
  useEffect(() => {
    if (!on) { v.stopAnimation(); v.setValue(0); return undefined; }
    if (calm) { v.setValue(1); return undefined; }   // round 139: a steady ring, still meaning "speaking"
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: slow ? 1100 : 420, easing: Easing.out(Easing.quad), useNativeDriver: true, isInteraction: false }),
      Animated.timing(v, { toValue: slow ? 0 : 0.45, duration: slow ? 300 : 520, easing: Easing.in(Easing.quad), useNativeDriver: true, isInteraction: false }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [on, slow, v, calm]);
  return v;
}

/** A person in the call: their video, or their circle lit while they speak. */
function Tile({ p, me, instanceId, theme, w, h, url, mirror, ringing = false, t, onFull = null, full = false, onPress = null, onLongPress = null, faceSize = null }) {
  const c = theme.colors;
  const pulse = usePulse(ringing || p.speaking, ringing);
  const RTCView = url ? rtcView() : null;
  // In focus the circle keeps the size it had in the grid (round 49).
  const size = faceSize || Math.min(w || 200, h || 200) * (ringing ? 0.5 : full ? 0.34 : 0.56);
  // Over video: white with a shadow; on the tile's own colour: the theme's text (light themes).
  const ink = RTCView ? '#fff' : c.textPrimary;
  return (
    <Pressable onPress={onPress} onLongPress={onLongPress} delayLongPress={320} disabled={!onPress && !onLongPress}
      style={[st.tile, full && st.full, { width: full ? undefined : w, height: full ? undefined : h, backgroundColor: c.bgElevated, borderColor: p.speaking && !full ? live(c) : 'transparent' }]}>
      {RTCView ? (
        <RTCView streamURL={url} style={StyleSheet.absoluteFill} objectFit={p.screen || full || faceSize ? 'contain' : 'cover'} mirror={mirror} zOrder={0} />
      ) : (
        <View style={{ alignItems: 'center', justifyContent: 'center' }}>
          <Animated.View pointerEvents="none" style={{
            position: 'absolute', width: size + 16, height: size + 16, borderRadius: (size + 16) / 2, borderWidth: 3, borderColor: live(c),
            opacity: pulse, transform: [{ scale: ringing ? pulse.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1.18] }) : 1 }],
          }} />
          <View style={{ opacity: ringing ? 0.75 : 1 }}>
            <Face instanceId={instanceId} account={p.account} name={p.name} avatar={p.avatar} size={size} me={!!me} />
          </View>
        </View>
      )}
      {!!RTCView && !!onFull && (
        <Pressable onPress={onFull} hitSlop={10} style={st.fullBtn} accessibilityLabel={full ? t('call.exitFull', 'Exit full screen') : t('call.full', 'Full screen')}>
          <Feather name={full ? 'minimize-2' : 'maximize-2'} size={15} color="#fff" />
        </Pressable>
      )}
      <View style={st.tag}>
        {!ringing && !p.mic && !p.screenTile && <Feather name="mic-off" size={12} color={RTCView ? '#fff' : c.danger} />}
        {!ringing && p.screen && <Feather name="monitor" size={12} color={ink} />}
        <Text style={[st.tagText, { color: ink }, !RTCView && st.noShadow]} numberOfLines={1}>
          {ringing ? t('call.ringingName', '{{name}} · ringing…', { name: p.name || '…' })
            : p.screenTile ? t('call.screenOf', "{{name}}'s screen", { name: p.name || '…' })
              : `${p.name || '…'}${me ? ` · ${t('call.you', 'You')}` : ''}`}
        </Text>
      </View>
    </Pressable>
  );
}

/** `#rrggbb` (or `#rgb`) with an alpha — Skia and styles take rgba(). */
function alpha(hex, a) {
  const h = String(hex || '#000').replace('#', '');
  const f = h.length === 3 ? h.split('').map(x => x + x).join('') : h.slice(0, 6);
  const n = parseInt(f, 16) || 0;
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

const GLASS = 0.62;   // the chat's background: medium opacity (round 49)
const EDGE = 44;      // its top edge fades in over this many points

/**
 * The chat's glass (round 49): a SMOOTH fade at its top edge (a Skia gradient
 * — no bands), then a see-through tint below; both follow the top as it grows.
 */
// Round 143: drawn once CanvasKit is in on the web (ui/skiaGate); the tint below is there at once.
const GlassEdge = withSkia(function GlassEdge({ color, solid, width }) {
  return (
    <Canvas style={{ position: 'absolute', top: 0, left: 0, width, height: EDGE }}>
      <Rect x={0} y={0} width={width} height={EDGE}>
        <LinearGradient start={vec(0, 0)} end={vec(0, EDGE)} colors={[alpha(color, 0), solid]} />
      </Rect>
    </Canvas>
  );
});

function Glass({ color, width }) {
  const solid = alpha(color, GLASS);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {width > 0 && <GlassEdge color={color} solid={solid} width={width} />}
      <View style={{ position: 'absolute', top: EDGE, left: 0, right: 0, bottom: 0, backgroundColor: solid }} />
    </View>
  );
}

/**
 * The room's chat in the call (round 48): lines on a glassy fade (see-through
 * at its top edge, solid below). Drag it with your finger — it follows the
 * finger exactly and STAYS where you leave it; pull far enough and an arrow
 * fills (like moving between entries) — let go there and it becomes the room.
 * Tap a line to read it whole. The chat button opens a text field in place of
 * the call buttons.
 */
function ChatPeek({ lines, theme, t, onOpen, isMine, maxH, typing, onToggleTyping }) {
  const c = theme.colors;
  const MIN = 92;
  const OPEN_AT = Math.max(MIN + 160, maxH - 40);   // past here: it opens the room
  const REVEAL_FROM = MIN + 40;                      // the arrow starts answering the pull here
  const h = useRef(new Animated.Value(MIN)).current;
  const hNow = useRef(MIN);
  const start = useRef(MIN);
  const boxRef = useRef(null);
  const [width, setWidth] = useState(0);
  const [armed, setArmed] = useState(false);
  const [open, setOpen] = useState(null);   // the line read whole
  const scrollRef = useRef(null);
  useEffect(() => { const id = h.addListener(({ value }) => { hNow.current = value; }); return () => h.removeListener(id); }, [h]);
  const measure = useCallback((e) => {
    setWidth(Math.round(e.nativeEvent.layout.width));
  }, []);
  // Grabbed by its top edge only (round 50): a strip across the whole width, always there; the
  // lines below scroll on their own — the two no longer fight over the finger.
  const responder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 2,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => { start.current = hNow.current; },
    onPanResponderMove: (_, g) => {
      // 1:1 with the finger; past the room's line it slows (a rubber band).
      let v = start.current - g.dy;
      if (v > OPEN_AT) v = OPEN_AT + (v - OPEN_AT) * 0.35;
      h.setValue(Math.max(MIN, v));
      const on = v >= OPEN_AT;
      setArmed(x => (x === on ? x : on));
    },
    onPanResponderRelease: () => {
      if (hNow.current >= OPEN_AT) { setArmed(false); h.setValue(MIN); onOpen(); return; }
      setArmed(false);
      // Stays where it was left (never below its smallest).
      if (hNow.current < MIN) Animated.spring(h, { toValue: MIN, useNativeDriver: false }).start();
    },
    onPanResponderTerminate: () => setArmed(false),
  }), [h, onOpen, OPEN_AT]);
  // The artifact screens' pull cue (NeighborPull): a strip that stretches and a chevron that nudges up.
  const f = h.interpolate({ inputRange: [REVEAL_FROM, OPEN_AT], outputRange: [0, 1], extrapolate: 'clamp' });
  const stripW = f.interpolate({ inputRange: [0, 1], outputRange: [24, 120] });
  const stripO = f.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] });
  const nudge = f.interpolate({ inputRange: [0, 1], outputRange: [0, -6] });
  const scale = f.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1.1] });
  const shown = lines.slice(-30);
  return (
    <Animated.View ref={boxRef} onLayout={measure}
      style={{ height: h, marginHorizontal: 12, marginTop: 4, marginBottom: 8, borderRadius: 18, overflow: 'hidden', justifyContent: 'flex-end' }}>
      <Glass color={c.bgElevated} width={width} />
      {/* The grab strip: the whole width, on top of everything in the box. */}
      <View {...responder.panHandlers} style={st.grab} hitSlop={{ top: 10 }}
        accessibilityRole="adjustable" accessibilityLabel={t('call.chatHint', 'Swipe up for the room chat')}>
      <View pointerEvents="none" style={{ alignItems: 'center', gap: 2, paddingTop: 4 }}>
        <Animated.View style={{ transform: [{ translateY: nudge }, { scale }] }}>
          <Feather name="chevron-up" size={20} color={c.textGhost} />
          {armed && <View style={StyleSheet.absoluteFill}><Feather name="chevron-up" size={20} color={c.accent} /></View>}
        </Animated.View>
        <Animated.View style={{ height: 4, borderRadius: 2, width: stripW, opacity: stripO, backgroundColor: armed ? c.accent : c.border }} />
      </View>
      </View>
      <ScrollView style={{ flexGrow: 0 }} nestedScrollEnabled contentContainerStyle={{ paddingHorizontal: 12, paddingTop: 34, paddingBottom: 8, justifyContent: 'flex-end', flexGrow: 1 }}
        showsVerticalScrollIndicator={false} ref={scrollRef} onContentSizeChange={() => scrollRef.current?.scrollToEnd?.({ animated: false })}>
        {shown.map((m) => {
          // Round 138 ("the transcriptions of live calls should be in the regular chat box, with an icon
          // to tell they are not a message"): spoken lines sit among the messages, marked by a mic.
          const spoken = !!m.caption || !!m.transcript;
          return (
            <Pressable key={m.id} onPress={() => setOpen(open === m.id ? null : m.id)}>
              <Text style={{ color: c.textPrimary, fontSize: 13.5, lineHeight: 19, opacity: m.caption && !m.final ? 0.72 : 1 }} numberOfLines={open === m.id ? 8 : 1}>
                {spoken ? <Text style={{ color: c.textGhost }}><Feather name="mic" size={11} color={c.textGhost} />{' '}</Text> : null}
                <Text style={{ color: c.accent, fontWeight: '600' }}>{m.caption ? (m.mine ? t('call.you', 'You') : (m.displayName || '…')) : isMine(m) ? t('call.you', 'You') : (m.displayName || (m.role === 'assistant' ? t('room.info.assistant', 'Assistant') : '…'))}  </Text>
                <Text style={spoken ? { fontStyle: 'italic' } : null}>{m.originalText}</Text>
              </Text>
              {!!m.translated && <Text style={{ color: c.textSecondary, fontSize: 12.5, lineHeight: 17, marginLeft: 14 }} numberOfLines={open === m.id ? 8 : 2}>{m.translated}</Text>}
            </Pressable>
          );
        })}
        {!shown.length && <Text style={{ color: c.textGhost, fontSize: 12.5, textAlign: 'center' }}>{t('call.chatHint', 'Swipe up for the room chat')}</Text>}
      </ScrollView>
      {/* Write here: a text field in place of the call buttons. */}
      <Pressable onPress={onToggleTyping} hitSlop={8} style={[st.chatBtn, { backgroundColor: typing ? c.accent : c.bgBase }]}
        accessibilityLabel={typing ? t('call.backToButtons', 'Call buttons') : t('call.write', 'Write in the chat')}>
        <Feather name={typing ? 'phone' : 'message-square'} size={15} color={typing ? '#fff' : c.textSecondary} />
      </Pressable>
    </Animated.View>
  );
}

/** Long press on someone in the call (round 48 C4): their profile, focus — and for who may, mute or remove. */
function PersonSheet({ person, onClose, theme, t, mayModerate, onFocus, onMute, onRemove, onProfile, isMe }) {
  const c = theme.colors;
  const Row = ({ icon, label, onPress, danger = false }) => (
    <Pressable onPress={() => { onClose(); onPress(); }} style={({ pressed }) => [st.row, pressed && { opacity: 0.7 }]}>
      <View style={[st.rowIcon, { backgroundColor: danger ? `${c.danger}1F` : c.bgBase }]}><Feather name={icon} size={16} color={danger ? c.danger : c.textSecondary} /></View>
      <Text style={{ fontSize: 15, color: danger ? c.danger : c.textPrimary, flex: 1 }}>{label}</Text>
    </Pressable>
  );
  return (
    <BottomSheet visible={!!person} onClose={onClose} snapTo={0.42} expandable={false}
      header={<Text style={{ textAlign: 'center', fontSize: 15, fontWeight: '600', color: c.textPrimary, paddingVertical: 10 }} numberOfLines={1}>{person?.name || ''}</Text>}>
      {!!person && (
        <View style={[st.group, { backgroundColor: c.bgElevated, marginHorizontal: 14 }]}>
          {!isMe && <Row icon="user" label={t('call.viewProfile', 'Profile')} onPress={onProfile} />}
          <Row icon="maximize" label={t('call.focusOn', 'Show only them')} onPress={onFocus} />
          {mayModerate && !isMe && person.mic && <Row icon="mic-off" label={t('call.muteThem', 'Mute')} onPress={onMute} />}
          {mayModerate && !isMe && <Row icon="phone-off" label={t('call.removeThem', 'Remove from the call')} onPress={onRemove} danger />}
        </View>
      )}
    </BottomSheet>
  );
}

/** What a calling assistant says, typed out like a terminal (voice later). */
function Terminal({ ring, theme, t }) {
  const text = String(ring?.text || '');
  const [n, setN] = useState(0);
  useEffect(() => {
    setN(0);
    if (!text) return undefined;
    const step = Math.max(1, Math.round(text.length / 90));
    const id = setInterval(() => setN((x) => { const nx = Math.min(text.length, x + step); if (nx >= text.length) clearInterval(id); return nx; }), 28);
    return () => clearInterval(id);
  }, [text]);
  const done = n >= text.length;
  return (
    <View style={[st.term, { backgroundColor: theme.colors.bgElevated, borderColor: theme.colors.border }]}>
      <View style={st.termHead}>
        <View style={[st.dot, { backgroundColor: live(theme.colors) }]} />
        <Text style={{ color: theme.colors.textSecondary, fontSize: 12, fontWeight: '600' }} numberOfLines={1}>
          {done ? t('call.said', '{{name}} said', { name: ring?.name || '' }) : t('call.speaking', '{{name}} is speaking', { name: ring?.name || '' })}
        </Text>
      </View>
      <Text selectable style={[st.termText, { color: theme.colors.textPrimary }]}>
        <Text style={{ color: theme.colors.accent }}>{'› '}</Text>
        {text.slice(0, n)}
        {!done && <Text style={{ color: theme.colors.accent }}>▍</Text>}
      </Text>
    </View>
  );
}

/** ⋯ → actions, and Invite to call on its second page (the room-invite picker). */
function CallActions({ visible, onClose, room, server, call, me, instanceId, theme, t, onChat }) {
  const c = theme.colors;
  const [page, setPage] = useState('main');
  const [picked, setPicked] = useState(() => new Set());
  const [writers, setWriters] = useState([]);   // the room's people (who wrote), newest first
  useEffect(() => { if (visible) { setPage('main'); setPicked(new Set()); } }, [visible]);
  useEffect(() => {
    if (page !== 'invite' || !room?.sync?.serverId || !instanceId) return;
    roomPeople(instanceId, room.sync.roomId, { limit: 40 }).then(r => setWriters(r?.people || [])).catch(() => {});
  }, [page, room?.sync?.roomId, room?.sync?.serverId, instanceId]);
  const inCall = useMemo(() => new Set([...peopleIn(call).map(p => p.account), ...(call?.ringing || []).map(r => r.account)]), [call]);
  const people = useMemo(() => {
    if (page !== 'invite') return [];
    // Your own room: its owner and guests. A server room: its people first, then the server's members.
    const lists = room?.sync?.serverId ? [[server?.name || '', membersOf(room.sync.serverId)]] : memberListsOn(instanceId);
    const all = invitablePeople(lists, me, [...inCall]);
    const guests = new Set([...(room?.guestIds || []), room?.guestOf].filter(Boolean));
    const pool = room?.sync?.serverId ? all : all.filter(p => guests.has(p.id));
    const wrote = new Map(writers.map((w, i) => [w.id, i]));
    return pool.map(p => ({ ...p, here: wrote.has(p.id) || guests.has(p.id) }))
      .sort((a, b) => (a.here === b.here ? (wrote.get(a.id) ?? 99) - (wrote.get(b.id) ?? 99) || a.name.localeCompare(b.name) : a.here ? -1 : 1));
  }, [page, instanceId, me, inCall, room, server?.name, writers]);
  const mayRing = !room?.sync?.serverId || can(server, 'RING_MEMBERS');
  const media = useCallMedia();

  const ring = async () => {
    const ids = [...picked];
    onClose();
    try {
      const rung = await inviteToCall(room.id, ids);
      notify({ kind: 'ok', icon: 'phone-outgoing', text: t('call.ringingN', 'Ringing {{n}}', { n: rung.length }) });
    } catch (e) { notify({ kind: 'error', icon: 'phone-off', text: t('call.couldNotRing', 'Could not ring them'), detail: e?.message }); }
  };

  const header = (
    <View style={st.sheetHead}>
      {page !== 'main' ? (
        <Pressable accessibilityRole="button" accessibilityLabel={tx('common.back', 'Back')} onPress={() => setPage('main')} hitSlop={10} style={st.sheetBtn}><Feather name="chevron-left" size={20} color={c.textSecondary} /></Pressable>
      ) : <View style={st.sheetBtn} />}
      <Text style={{ flex: 1, textAlign: 'center', fontSize: 15, fontWeight: '600', color: c.textPrimary }} numberOfLines={1}>
        {page === 'invite' ? t('call.inviteTitle', 'Invite to the call') : t('call.title', 'Call')}
      </Text>
      {page === 'invite' ? (
        <Pressable onPress={ring} disabled={!picked.size} hitSlop={10} style={[st.sheetBtn, { opacity: picked.size ? 1 : 0.35 }]} accessibilityLabel={t('call.ringThem', 'Ring them')}>
          <Feather name="check" size={20} color={picked.size ? c.accent : c.textGhost} />
        </Pressable>
      ) : (
        <Pressable accessibilityRole="button" accessibilityLabel={tx('common.close', 'Close')} onPress={onClose} hitSlop={10} style={st.sheetBtn}><Feather name="x" size={19} color={c.textSecondary} /></Pressable>
      )}
    </View>
  );

  const Row = ({ icon, label, onPress, disabled = false, hint = null }) => (
    <Pressable onPress={onPress} disabled={disabled} style={({ pressed }) => [st.row, { opacity: disabled ? 0.45 : pressed ? 0.75 : 1 }]}>
      <View style={[st.rowIcon, { backgroundColor: c.bgBase }]}><Feather name={icon} size={16} color={c.textSecondary} /></View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 15, color: c.textPrimary }}>{label}</Text>
        {!!hint && <Text style={{ fontSize: 12, color: c.textGhost }}>{hint}</Text>}
      </View>
      <Feather name="chevron-right" size={16} color={c.textGhost} />
    </Pressable>
  );

  return (
    <BottomSheet visible={visible} onClose={onClose} snapTo={page === 'invite' ? 0.75 : 0.45} expandable={false} header={header}>
      {page === 'main' ? (
        <View style={[st.group, { backgroundColor: c.bgElevated, marginHorizontal: 14 }]}>
          <Row icon="user-plus" label={t('call.invite', 'Invite to call')} onPress={() => setPage('invite')} disabled={!mayRing || !amIn(call, me)}
            hint={!mayRing ? t('call.cannotRing', 'Your role cannot ring members here') : !amIn(call, me) ? t('call.joinFirst', 'Join the call first') : null} />
          <Row icon="refresh-cw" label={t('call.switchCamera', 'Switch camera')} onPress={() => { switchCamera(); onClose(); }} disabled={!media.cam} />
          <Row icon="message-square" label={t('call.chat', 'Room chat')} onPress={() => { onClose(); onChat(); }} />
          {/* Round 86: live captions for everyone — each person's own device writes their words down. */}
          <Row icon="type" label={call?.captions ? t('call.captions.off', 'Turn captions off') : t('call.captions.on', 'Live captions')}
            hint={t('call.captions.hint', 'For everyone in the call, translated into each one\'s language')} disabled={!amIn(call, me)}
            onPress={() => { onClose(); setCallCaptions(room.id, !call?.captions).catch((e) => notify({ kind: 'error', icon: 'alert-triangle', text: serverText(e) || e?.message })); }} />
        </View>
      ) : (
        <FlatList
          data={people}
          keyExtractor={p => p.id}
          contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 24 }}
          ListEmptyComponent={<Text style={{ color: c.textGhost, textAlign: 'center', paddingTop: 16, fontSize: 13.5 }}>{t('call.nobodyToRing', 'Nobody else to ring here.')}</Text>}
          renderItem={({ item: p, index }) => {
            const on = picked.has(p.id);
            const first = index === 0 || people[index - 1].here !== p.here;
            return (
              <>
                {first && <Text style={[st.section, { color: c.textSecondary }]}>{p.here ? t('call.inThisRoom', 'In this room') : t('call.otherMembers', 'Other members')}</Text>}
                <Pressable disabled={p.inRoom} onPress={() => setPicked((s) => { const n = new Set(s); if (n.has(p.id)) n.delete(p.id); else n.add(p.id); return n; })}
                  style={({ pressed }) => [st.pick, on && { backgroundColor: `${c.accent}18` }, { opacity: p.inRoom ? 0.45 : pressed ? 0.8 : 1 }]}>
                  <MiniAvatar uri={p.avatarUri} color={p.color} id={p.id} name={p.name} size={34} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={{ fontSize: 15, color: c.textPrimary }} numberOfLines={1}>{p.name}{p.inRoom ? `  · ${t('call.alreadyIn', 'in the call')}` : ''}</Text>
                    {!!p.handle && <Text style={{ fontSize: 12.5, color: c.textGhost }} numberOfLines={1}>@{p.handle}</Text>}
                  </View>
                  <View style={[st.check, { borderColor: on ? c.accent : c.border, backgroundColor: on ? c.accent : 'transparent' }]}>
                    {on && <Feather name="check" size={13} color="#fff" />}
                  </View>
                </Pressable>
              </>
            );
          }}
        />
      )}
    </BottomSheet>
  );
}

export default function CallScreen({ route, navigation }) {
  const roomId = useRoomIdParam(route.params?.roomId);   // round 133: a link from another device
  const theme = useTheme();
  const t = useT();
  const c = theme.colors;
  const insets = useScreenInsets({ tabBar: false });   // the call is over the tabs: system bars only
  const { width, height: winH } = useWindowDimensions();
  const [typing, setTyping] = useState(false);
  // Writing (round 50): the field sits on the keyboard's TOP EDGE as the screen reports it (its
  // height alone left the field under it on phones where the window and the screen differ).
  const [kb, setKb] = useState(0);
  useEffect(() => {
    // Back to the call buttons (round 58): the keyboard goes with the chat line.
    if (!typing) { Keyboard.dismiss(); setKb(0); return undefined; }
    const at = (e) => {
      const screenH = Dimensions.get('screen').height;
      const y = e?.endCoordinates?.screenY;
      const byTop = Number.isFinite(y) && y > 0 ? screenH - y : 0;
      setKb(Math.max(byTop, e?.endCoordinates?.height || 0));
    };
    const a = Keyboard.addListener('keyboardDidShow', at);
    const b = Keyboard.addListener('keyboardDidChangeFrame', at);
    const c2 = Keyboard.addListener('keyboardDidHide', () => setKb(0));
    return () => { a.remove(); b.remove(); c2.remove(); };
  }, [typing]);
  const room = useSelector(s => (s.rooms?.rooms || []).find(r => r.id === roomId)) || null;
  const server = useSelector(s => (room?.serverId ? (s.contacts?.servers || []).find(x => x.id === room.serverId) : null));
  const call = useRoomCall(roomId);
  const speaking = useRoomSpeaking(roomId);   // apart from the call (round 51)
  const media = useCallMedia();
  const running = useCurrentCall();
  const instanceId = room?.sync?.instanceId || null;
  const inst = linkedInstance(instanceId);
  const hostDown = useHostDown(instanceId);
  const [leaving, setLeaving] = useState(false);   // hung up: the screen goes, nothing re-renders into "join again"
  const me = inst?.accountId || null;
  const meDevice = inst?.deviceId || null;
  // The call's chat shows the room's lines: seen here = read (round 64).
  useReadWhileFocused(roomId);
  const people = useMemo(() => peopleIn(call).map(p => ({ ...p, speaking: speaking.has(`${p.account}:${p.device}`) })), [call, speaking]);
  // Round 137: the layout — sized to the room the tiles have, for any number of people.
  const dispatch = useDispatch();
  const layoutMode = useSelector(s => s.ui.callLayout) || 'auto';
  const [area, setArea] = useState({ w: 0, h: 0 });
  const onArea = useCallback((e) => { const { width: aw, height: ah } = e.nativeEvent.layout; setArea(a => (Math.abs(a.w - aw) < 1 && Math.abs(a.h - ah) < 1 ? a : { w: Math.round(aw), h: Math.round(ah) })); }, []);
  // Round 139: someone sharing a screen with the camera on is two tiles (face + screen) when their screen
  // comes on its own slot; an older app sends one picture and stays one tile.
  const pttCombo = currentBindings().pushToTalk || null;
  const pttKey = pttCombo ? display(pttCombo, isMac()) : null;
  const twoVideosKey = Object.entries(media.remotes || {}).filter(([, r]) => r?.screenUrl).map(([k]) => k).sort().join('|');
  const tilePeople = useMemo(() => splitScreens(peopleIn(call).map(p => ({ key: `${p.account}:${p.device}`, cam: !!p.cam, screen: !!p.screen })),
    new Set(twoVideosKey ? twoVideosKey.split('|') : [])), [call, twoVideosKey]);
  const ringingList = call?.ringing || EMPTY;
  // In it on THIS run of the app (a call left by an earlier run is not ours to steer).
  const inIt = amIn(call, me, meDevice) && running?.localRoomId === roomId;
  const listed = amIn(call, me, meDevice);
  const rungMe = !listed && ringingList.find(r => r.account === me) || null;
  // An assistant's words, kept once picked up (the host clears its ring then).
  const [picked, setPicked] = useState(null);
  const ring = !listed ? call?.ring || null : null;
  const assistantId = (ring || picked)?.assistant || null;
  const assistant = useSelector(s => (assistantId ? (s.contacts?.contacts || []).find(x => x.id === assistantId) : null));
  const [busy, setBusy] = useState(false);
  const [actions, setActions] = useState(false);
  // Focus (round 137: pinned — on the stage, the others beside it); full: their video over the middle
  // of the screen (round 48 C2/C3).
  const [focus, setFocusRaw] = useState(null);
  const [full, setFullRaw] = useState(false);
  const layout = useCallLayout({ people: tilePeople, me: me && meDevice ? `${me}:${meDevice}` : null, speaking, mode: layoutMode, pinned: focus, w: area.w, h: area.h });
  const animate = () => !reduceMotion() && LayoutAnimation.configureNext(LayoutAnimation.create(180, 'easeInEaseOut', 'opacity'));
  const cycleLayout = () => {
    animate();
    const next = nextLayout(layoutMode);
    dispatch(setCallLayout(next));
    setFocus(null);   // round 138: a new layout starts without a pin
    notify({ kind: 'ok', icon: next === 'grid' ? 'grid' : next === 'speaker' ? 'user' : 'layout', text: next === 'grid' ? t('call.layout.grid', 'Grid — everyone the same size') : next === 'speaker' ? t('call.layout.speaker', 'Speaker — whoever talks, large') : t('call.layout.auto', 'Auto — the layout follows the call') });
  };
  const setFocus = (k) => { animate(); setFocusRaw(k); if (!k) setFullRaw(false); };
  const setFull = (on, k = null) => { animate(); if (k) setFocusRaw(k); setFullRaw(on); };
  const [person, setPerson] = useState(null);   // long-pressed (its actions)
  const [profile, setProfile] = useState(null);
  const [draft, setDraft] = useState('');
  const [camMenu, setCamMenu] = useState(null);
  const localMe = useSelector(s => (s.auth?.isGuest ? s.auth?.guestId : s.auth?.user?.id) || null);
  // Your own lines, whatever name they carry (an old "Guest"): "You".
  const isMine = useCallback((m) => !!m.isOwn || (!!me && m.userId === me) || (!!localMe && m.userId === localMe), [me, localMe]);
  const mayModerate = room?.sync?.serverId ? can(server, 'MUTE_OTHERS') : (!!room && !room.guestOf);
  // This device writes its own microphone down while captions are on and it is unmuted (round 86).
  useEffect(() => { syncCaptionEngine(roomId, { on: !!call?.captions && inIt, mic: !!media.mic }); }, [roomId, call?.captions, inIt, media.mic]);
  useEffect(() => () => syncCaptionEngine(roomId, { on: false }), [roomId]);

  // The room's latest lines (its chat), live.
  const window = useSyncExternalStore(
    useCallback(l => messageStore.subscribe(roomId, l), [roomId]),
    useCallback(() => messageStore.snapshot(roomId), [roomId]),
  );
  useEffect(() => { messageStore.load(roomId); }, [roomId]);
  const recentMessages = useMemo(() => (window?.data || EMPTY).filter(m => (m.originalText || '').trim()).slice(0, 30).reverse(), [window]);
  // Round 138: the call's spoken lines in the same box, in order (captions/captionLines.chatWithCaptions).
  const captionLines = useCaptions(roomId);
  const recent = useMemo(() => chatWithCaptions(recentMessages, call?.captions ? captionLines : [], (acc) => people.find(p => p.account === acc)?.name), [recentMessages, captionLines, call?.captions, people]);

  // Off this screen (minimized, or back): a ring here goes quiet (round 49) — no pill either.
  // Away from it (round 50: also by the swipe down, which now follows the finger like a sheet): the ring
  // goes quiet but stays in the notification shade; the app no longer shows over the lock screen.
  useFocusEffect(useCallback(() => () => { silenceRinging(roomId); setOverLock(false); }, [roomId]));
  // Down: back where you came from — or the room, when the call was the first screen (opened at start).
  const minimize = useCallback(() => {
    silenceRinging(roomId);
    if (navigation.canGoBack()) navigation.goBack();
    else navigation.replace('Room', { roomId });
  }, [navigation, roomId]);

  const act = useCallback(async (fn) => {
    if (busy) return;
    setBusy(true);
    try { await fn(); } catch (e) { notify({ kind: 'error', icon: 'phone-off', text: t('call.failed', 'The call could not do that'), detail: e?.message }); }
    finally { setBusy(false); }
  }, [busy, t]);

  const title = room?.title || t('call.title', 'Call');
  const pickUp = useCallback(() => act(async () => { setPicked(call?.ring || null); await joinCall(roomId, { title }); }), [act, call?.ring, roomId, title]);
  const decline = useCallback(() => { stopRinging(roomId); setLeaving(true); minimize(); declineRing(roomId).catch(() => {}); }, [roomId, minimize]);
  // Hang up (round 49): the screen goes at once and smoothly; leaving happens behind it.
  const hangUp = useCallback(() => { setLeaving(true); minimize(); leaveCall(roomId).catch(() => {}); }, [roomId, minimize]);
  const toggle = useCallback((k, extra = {}) => act(async () => {
    if (!mediaAvailable()) notify({ kind: 'info', icon: 'alert-circle', text: isDesktop() ? t('call.noMediaDesktop', "This computer's web engine has no WebRTC, so the app can't use the microphone or camera here.") : t('call.noMediaBuild', 'This build has no audio and video — update the app') });
    const want = extra.force ?? !(k === 'mic' ? media.mic : k === 'cam' ? media.cam : media.screen);
    const out = await setCallState(roomId, { [k]: want, ...(extra.deviceId ? { deviceId: extra.deviceId } : {}) });
    // Round 135: a picker you cancelled is your answer, not an error; a computer has no "phone's settings".
    const cancelled = k === 'screen' && lastMediaError()?.kind === 'screen' && lastMediaError()?.name === 'NotAllowedError';
    if (want && out[k] === false && !cancelled) {
      const desk = isDesktop();
      notify({ kind: 'error', icon: k === 'mic' ? 'mic-off' : k === 'cam' ? 'video-off' : 'monitor',
        text: k === 'mic' ? (desk ? t('call.noMicDesktop', 'The microphone is not available — check that one is connected and not in use by another app') : t('call.noMic', 'The microphone is not available — allow it in the phone\'s settings'))
          : k === 'cam' ? (desk ? t('call.noCamDesktop', 'The camera is not available — check that one is connected and not in use by another app') : t('call.noCam', 'The camera is not available — allow it in the phone\'s settings'))
            : t('call.noScreen', 'Screen sharing did not start') });
    }
  }), [act, roomId, media.mic, media.cam, media.screen, t]);
  // Round 151: how many cameras — "Switch camera" only where there is another one (a computer with
  // one camera showed it, and it did nothing).
  const [camCount, setCamCount] = useState(null);
  useEffect(() => {
    let live = true;
    if (media.cam) listCameras().then((cams) => { if (live) setCamCount(cams.length); }).catch(() => {});
    return () => { live = false; };
  }, [media.cam]);
  // The camera button (round 48 C5): off → which camera (when there is more than one).
  const onCam = useCallback(async (e) => {
    if (media.cam) { toggle('cam'); return; }
    const cams = await listCameras();
    if (cams.length < 2) { toggle('cam'); return; }
    setCamMenu({ x: e?.nativeEvent?.pageX || width / 2, y: (e?.nativeEvent?.pageY || winH - 120) - 12, cams });
  }, [media.cam, toggle, width, winH]);
  // The room: back to it when it is under the call, else the call becomes it.
  const openChat = useCallback(() => {
    const routes = navigation.getState?.()?.routes || [];
    const below = routes[routes.length - 2];
    if (below?.name === 'Room' && below.params?.roomId === roomId) navigation.goBack();
    else navigation.replace('Room', { roomId });
  }, [navigation, roomId]);
  // Round 57: the text is read from a ref (always the latest), taken once, and a second press
  // within 600 ms does nothing — a busy phone sent the same (or half the) text several times.
  const draftRef = useRef('');
  draftRef.current = draft;
  const lastSend = useRef(0);
  const sendLine = useCallback(() => {
    const now = Date.now();
    const text = String(draftRef.current || '').trim();
    if (!text || now - lastSend.current < 600) return;
    lastSend.current = now;
    draftRef.current = '';
    setDraft('');
    sendRoomText(roomId, text, { userId: me || localMe, displayName: inst?.displayName || null });
  }, [roomId, me, localMe, inst?.displayName]);
  // Answer pressed on the notification (round 50): picked up as soon as the ring is known here.
  const answered = useRef(null);
  useEffect(() => {
    const want = route.params?.answer;
    if (!want || answered.current === want || listed) return;
    if (!(ring || rungMe)) return;
    answered.current = want;
    pickUp();
  }, [route.params?.answer, ring, rungMe, listed, pickUp]);
  // Full screen on someone whose video went (a shared screen stopped): back to the call (round 50).
  const focusVideo = (() => {
    const fp = focus && people.find(p => `${p.account}:${p.device}` === ownerOf(focus));
    if (!fp) return null;
    if (fp.account === me && fp.device === inst?.deviceId) return media.local;
    const r = media.remotes[`${fp.account}:${fp.device}`];
    if (isScreenKey(focus)) return fp.screen && r?.screenUrl ? 'v' : null;
    return (r?.video || r?.screenUrl) && (fp.cam || fp.screen) ? 'v' : null;
  })();
  useEffect(() => { if (full && !focusVideo) setFullRaw(false); }, [full, focusVideo]);
  const connecting = !!route.params?.incoming && !call && !leaving;

  // ── Being rung: a person, or an assistant ──
  if (((ring || rungMe) && !listed && !leaving) || connecting) {
    const caller = rungMe ? (people.find(p => p.account === rungMe.by) || { account: rungMe.by, name: '' }) : null;
    return (
      <View style={[st.fill, { backgroundColor: c.bgBase, paddingTop: insets.top, paddingBottom: insets.bottom + 28 }]}>
        {/* The call screen's own header (round 49): ⌄ or a swipe down minimizes — and the ring goes quiet. */}
        <View style={st.head}>
          <Pressable onPress={minimize} hitSlop={10} style={[st.pill, { backgroundColor: c.bgElevated }]} accessibilityLabel={t('call.minimizeRing', 'Minimize')}>
            <Feather name="chevron-down" size={18} color={c.textSecondary} />
          </Pressable>
          <View style={{ flex: 1 }} />
        </View>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, paddingHorizontal: 24 }}>
          {connecting && !ring && !caller
            ? <MiniAvatar id={roomId} name={title} size={112} />
            : caller
            ? <Face instanceId={instanceId} account={caller.account} name={caller.name} avatar={caller.avatar} size={112} />
            : <AssistantAvatar icon={assistant?.avatarIcon || 'zap'} color={assistant?.avatarColor || c.llm} uri={assistant?.avatarUri} size={112} />}
          <Text style={{ color: c.textPrimary, fontSize: 24, fontWeight: '700' }} numberOfLines={1}>
            {caller ? (caller.name || title) : ring ? (ring.name || assistant?.name || t('room.info.assistant', 'Assistant')) : title}
          </Text>
          <Text style={{ color: c.textSecondary, fontSize: 15 }}>{connecting && !ring && !caller ? t('call.connectingCall', 'Connecting to the call…') : t('call.isCalling', 'is calling you · {{room}}', { room: title })}</Text>
        </View>
        <View style={st.ringRow}>
          <Pressable onPress={decline} style={[st.bigBtn, { backgroundColor: c.danger }]} accessibilityLabel={t('call.decline', 'Decline')}>
            <Feather name="phone-off" size={26} color="#fff" />
          </Pressable>
          <Pressable onPress={pickUp} disabled={connecting && !ring && !caller} style={[st.bigBtn, { backgroundColor: '#2EBD6B', opacity: connecting && !ring && !caller ? 0.4 : 1 }]} accessibilityLabel={t('call.pickUp', 'Pick up')}>
            <Feather name="phone" size={26} color="#fff" />
          </Pressable>
        </View>
      </View>
    );
  }

  const keyOfP = (p) => `${p.account}:${p.device}`;
  const urlOf = (p, asScreen = false) => {
    const isMe = p.account === me && p.device === inst?.deviceId;
    // Your own camera and your own shared screen too (round 48): you see what the others see.
    if (isMe) return asScreen ? media.localScreen : media.local;
    const r = media.remotes[keyOfP(p)];
    if (!r) return null;
    // Round 139: a screen that comes on its own slot is shown from there — as its own tile, or as the
    // person's one picture while their camera is off.
    if (asScreen || (p.screen && !p.cam && r.screenUrl)) return p.screen ? r.screenUrl || (asScreen ? null : r.url) : null;
    return r.video && (p.cam || p.screen) ? r.url : null;
  };
  /** A tile's person: `key#screen` is their screen — the same person, shown as their screen. */
  const tileOf = (key) => {
    const p = people.find(x => keyOfP(x) === ownerOf(key));
    if (!p) return null;
    if (isScreenKey(key)) return { ...p, cam: false, screen: true, speaking: false, screenTile: true };
    // Round 151: their screen has its own tile — this one is their camera (it carried the screen's
    // mark too, so both tiles said "screen").
    return tilePeople.some(x => isScreenKey(x.key) && ownerOf(x.key) === key) ? { ...p, screen: false } : p;
  };
  const focused = focus && tileOf(focus);
  const ringingShown = ringingList;
  const chatMax = Math.round(winH * 0.62);
  const myTile = people.find(p => p.account === me && p.device === inst?.deviceId);
  const fullP = full && focused;

  return (
    <View style={[st.fill, { backgroundColor: c.bgBase, paddingTop: insets.top, paddingBottom: typing ? Math.max(kb, insets.bottom) + 8 : insets.bottom + 12 }]}>
      {/* The same header as a room's: its pills where the room's are; swipe it down to go back. */}
      <View style={st.head}>
        <Pressable onPress={minimize} hitSlop={10} style={[st.pill, { backgroundColor: c.bgElevated }]} accessibilityLabel={t('call.minimize', 'Back to the room')}>
          <Feather name="chevron-down" size={18} color={c.textSecondary} />
        </Pressable>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={{ color: c.textPrimary, fontSize: 16, fontWeight: '700' }} numberOfLines={1}>{title}</Text>
          <Text style={{ color: hostDown ? c.warning || c.textGhost : c.textGhost, fontSize: 12 }}>{hostDown ? t('call.reconnecting', 'Reconnecting…') : t('call.inCall', '{{n}} in the call', { n: people.length })}</Text>
        </View>
        {/* Round 137: Auto / Grid / Speaker (also its shortcut). */}
        <Pressable onPress={cycleLayout} hitSlop={10} style={[st.pill, { backgroundColor: c.bgElevated, marginRight: 8 }]}
          accessibilityLabel={t('call.layout.label', 'Layout: {{mode}}', { mode: layoutMode === 'grid' ? t('call.layout.gridShort', 'Grid') : layoutMode === 'speaker' ? t('call.layout.speakerShort', 'Speaker') : t('call.layout.autoShort', 'Auto') })}>
          <Feather name={layoutMode === 'grid' ? 'grid' : layoutMode === 'speaker' ? 'user' : 'layout'} size={17} color={c.textSecondary} />
        </Pressable>
        <Pressable onPress={() => setActions(true)} hitSlop={10} style={[st.pill, { backgroundColor: c.bgElevated }]} accessibilityLabel={t('call.more', 'More')}>
          <Feather name="more-vertical" size={18} color={c.textSecondary} />
        </Pressable>
      </View>

      <View style={{ flex: 1 }}>
        <View style={{ flex: 1, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 4, gap: 10 }}>
          {!!picked && <Terminal ring={picked} theme={theme} t={t} />}
          {/* Round 137: the tiles, laid out for the room they have (services/calls/callLayout). */}
          <View style={{ flex: 1, minHeight: 120 }} onLayout={onArea}>
            {layout.tiles.map((tl) => {
              if (tl.key === '+more') {
                return (
                  <Pressable key="+more" onPress={() => setActions(true)} accessibilityRole="button" accessibilityLabel={t('call.morePeople', '{{n}} more in the call', { n: layout.more })}
                    style={[st.tile, st.abs, { left: tl.x, top: tl.y, width: tl.w, height: tl.h, backgroundColor: c.bgElevated, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' }]}>
                    <Text style={{ color: c.textPrimary, fontSize: tl.small ? 18 : 26, fontWeight: '700' }}>+{layout.more}</Text>
                    <Text style={{ color: c.textGhost, fontSize: 12 }}>{t('call.moreInCall', 'more in the call')}</Text>
                  </Pressable>
                );
              }
              const p = tileOf(tl.key);
              if (!p) return null;
              const isMe = p.account === me && p.device === inst?.deviceId;
              return (
                <View key={tl.key} style={[st.abs, { left: tl.x, top: tl.y }]}>
                  <Tile p={p} me={p.account === me} instanceId={instanceId} theme={theme} w={tl.w} h={tl.h}
                    url={urlOf(p, !!p.screenTile)} mirror={isMe && media.cam && media.front && !p.screenTile} t={t}
                    onPress={() => setFocus(focus === tl.key ? null : tl.key)} onLongPress={() => setPerson({ ...p, isMe })}
                    onFull={tl.small ? null : () => setFull(true, tl.key)} />
                </View>
              );
            })}
            {/* Two people: you in a corner, over the other. */}
            {!!layout.pip && (() => {
              const p = people.find(x => keyOfP(x) === layout.pip);
              if (!p) return null;
              const pw = Math.round(Math.min(260, Math.max(96, area.w * (area.w > area.h ? 0.2 : 0.3))));
              const ph = Math.round(area.w > area.h ? pw * 9 / 16 : pw * 4 / 3);
              return (
                <View style={[st.abs, { right: 10, bottom: 10, borderRadius: 14, overflow: 'hidden', borderWidth: 1, borderColor: c.border }]}>
                  <Tile p={p} me instanceId={instanceId} theme={theme} w={pw} h={ph} url={urlOf(p)} mirror={media.cam && media.front} t={t}
                    onPress={() => setFocus(layout.pip)} onLongPress={() => setPerson({ ...p, isMe: true })} />
                </View>
              );
            })()}
            {ringingShown.length > 0 && (
              <View style={[st.ringStrip]} pointerEvents="box-none">
                {ringingShown.map(r => (
                  <Tile key={`ring:${r.account}`} p={{ ...r, mic: false }} instanceId={instanceId} theme={theme} w={120} h={90} ringing t={t} />
                ))}
              </View>
            )}
          </View>
          {!inIt && !!people.length && !leaving && !hostDown && (
            <Pressable onPress={() => act(() => joinCall(roomId, { title }))} style={[st.join, { backgroundColor: live(c) }]}>
              <Feather name="phone" size={18} color="#fff" />
              <Text style={{ color: '#fff', fontWeight: '700', fontSize: 15 }}>{listed ? t('call.rejoin', 'Join again (for sound)') : t('call.join', 'Join the call')}</Text>
            </Pressable>
          )}
          {!mediaAvailable() && (isDesktop() ? (
            // Round 133: a desktop app whose web engine has no WebRTC and no engine of its own (an old
            // build) — the same room opens in the browser. Round 135: the Linux app carries voice,
            // cameras and screens itself, so this is only the fallback.
            <View style={{ alignItems: 'center', gap: 10, paddingHorizontal: 16 }}>
              <Text style={{ color: c.textGhost, fontSize: 12, textAlign: 'center' }}>
                {t('call.noMediaDesktop', "This computer's web engine has no WebRTC, so the app can't use the microphone or camera here.")}
              </Text>
              {!!sharedRoomId(room) && (
                <Pressable onPress={() => openExternal(`https://${WEB_APP_HOSTS[0]}/rooms/${encodeURIComponent(sharedRoomId(room))}/call`)}
                  accessibilityRole="link" style={({ pressed }) => [st.browserBtn, { borderColor: c.border, opacity: pressed ? 0.7 : 1 }]}>
                  <Feather name="external-link" size={15} color={c.text} />
                  <Text style={{ color: c.text, fontWeight: '600', fontSize: 14 }}>{t('call.inBrowser', 'Continue in your browser')}</Text>
                </Pressable>
              )}
            </View>
          ) : (
            <Text style={{ color: c.textGhost, fontSize: 12, textAlign: 'center', paddingHorizontal: 12 }}>
              {t('call.noMediaBuild', 'This build has no audio and video — update the app')}
            </Text>
          ))}
        </View>

        {/* Live captions (round 86): on for everyone in the call; each device writes its own mic. */}
        <ChatPeek lines={recent} theme={theme} t={t} onOpen={openChat} isMine={isMine} maxH={chatMax}
          typing={typing} onToggleTyping={() => setTyping((v) => { if (v) Keyboard.dismiss(); return !v; })} />

        {/* Full screen (round 48 C2): their video over the middle — header and buttons stay; you in the corner. */}
        {!!fullP && (
          <View style={[StyleSheet.absoluteFill, { bottom: 8, backgroundColor: '#000', borderRadius: 18, overflow: 'hidden' }]}>
            <Tile p={focused} me={focused.account === me} instanceId={instanceId} theme={theme} url={urlOf(focused, !!focused.screenTile)} t={t} full
              mirror={focused.account === me && media.cam && media.front && !focused.screenTile} onFull={() => setFull(false)} />
            {!!media.local && myTile && keyOfP(myTile) !== focus && (() => {
              const RTCView = rtcView();
              return RTCView ? (
                <View style={[st.pip, { borderColor: c.border }]}>
                  <RTCView streamURL={media.local} style={StyleSheet.absoluteFill} objectFit="cover" mirror={media.cam && media.front} zOrder={1} />
                </View>
              ) : null;
            })()}
          </View>
        )}
      </View>

      {typing ? (
        <View style={[st.typeRow, { borderColor: c.border }]}>
          <TextInput style={[st.typeInput, { color: c.textPrimary, backgroundColor: c.bgInput || c.bgElevated, borderColor: c.border }]}
            value={draft} onChangeText={(v) => { draftRef.current = v; setDraft(v); }} placeholder={t('call.writeHere', 'Write in the room')} placeholderTextColor={c.textGhost}
            autoFocus multiline maxLength={4000} />
          <Pressable onPress={sendLine} disabled={!draft.trim()} style={[st.sendBtn, { backgroundColor: draft.trim() ? c.accent : c.bgElevated }]} accessibilityLabel={t('call.send', 'Send')}>
            <Feather name="arrow-up" size={18} color={draft.trim() ? '#fff' : c.textGhost} />
          </Pressable>
        </View>
      ) : (
        <View style={st.controls}>
          <CtlBtn icon={media.mic ? 'mic' : 'mic-off'} on={media.mic} halo={media.mic} theme={theme} onPress={() => toggle('mic')} onPressIn={media.mic ? undefined : prewarmMic} disabled={!inIt} label={t('call.mic', 'Microphone')} />
          <CtlBtn icon={media.cam ? 'video' : 'video-off'} on={media.cam} theme={theme} onPress={onCam} disabled={!inIt} label={t('call.camera', 'Camera')} />
          {media.cam && camCount !== 0 && camCount !== 1 && <CtlBtn icon="refresh-cw" theme={theme} onPress={switchCamera} label={t('call.switchCamera', 'Switch camera')} />}
          <CtlBtn icon="monitor" on={media.screen} theme={theme} onPress={() => toggle('screen')} disabled={!inIt} label={t('call.screen', 'Share screen')} />
          <Pressable onPress={inIt ? hangUp : minimize} style={[st.ctl, { backgroundColor: c.danger }]} accessibilityLabel={t('call.leave', 'Leave the call')}>
            <Feather name="phone-off" size={20} color="#fff" />
          </Pressable>
        </View>
      )}
      {/* Round 140: your push-to-talk key, where you look for the microphone (only once you set one). */}
      {!typing && inIt && !media.mic && !!pttKey && (
        <Text style={{ color: c.textGhost, fontSize: 12, textAlign: 'center', marginTop: 6 }}>{t('call.pttHint', 'Hold {{key}} to talk', { key: pttKey })}</Text>
      )}

      <ContextMenu visible={!!camMenu} onClose={() => setCamMenu(null)} position={camMenu ? { x: camMenu.x, y: camMenu.y } : undefined} align="center"
        items={(camMenu?.cams || []).map((cam, i) => ({ id: cam.id, icon: 'video',
          label: cam.facing === 'front' || cam.facing === 'user' ? t('call.frontCamera', 'Front camera')
            : cam.facing === 'environment' || cam.facing === 'back' ? t('call.backCamera', 'Back camera') : (cam.label || t('call.cameraN', 'Camera {{n}}', { n: i + 1 })) }))}
        onSelect={(id) => toggle('cam', { force: true, deviceId: id })} />

      <PersonSheet person={person} onClose={() => setPerson(null)} theme={theme} t={t} mayModerate={mayModerate && inIt} isMe={!!person?.isMe}
        onFocus={() => setFocus(`${person.account}:${person.device}`)}
        onMute={() => act(() => moderate(roomId, person.account, 'mute'))}
        onRemove={() => act(() => moderate(roomId, person.account, 'remove'))}
        onProfile={() => setProfile({ accountId: person.account, name: person.name, instanceId })} />
      {!!profile && <UserProfileSheet person={profile} onClose={() => setProfile(null)} />}

      <CallActions visible={actions} onClose={() => setActions(false)} room={room} server={server} call={call} me={me}
        instanceId={instanceId} theme={theme} t={t} onChat={openChat} />
    </View>
  );
}

function CtlBtn({ icon, on = false, halo = false, theme, onPress, onPressIn, disabled = false, label }) {
  const c = theme.colors;
  return (
    <View style={st.ctlWrap}>
      {halo && <MicHalo color={c.accent} />}
      <Pressable onPress={onPress} onPressIn={onPressIn} disabled={disabled} accessibilityLabel={label}
        style={({ pressed }) => [st.ctl, { backgroundColor: on ? `${c.accent}26` : c.bgElevated, opacity: disabled ? 0.4 : pressed ? 0.75 : 1 }]}>
        <Feather name={icon} size={20} color={on ? c.accent : c.textPrimary} />
      </Pressable>
    </View>
  );
}

/**
 * Your voice, seen (round 134): two soft rings behind the microphone button breathe with what it
 * hears — live proof the microphone is open and picking you up, before anyone answers "I can hear you".
 * Its own level store (useMicLevel), so only this re-renders; native-driver springs.
 */
function MicHalo({ color }) {
  const level = useMicLevel();
  const amp = Math.min(1, Math.sqrt(level) * 1.5);
  const inner = useRef(new Animated.Value(0)).current;
  const outer = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.parallel([
      Animated.timing(inner, { toValue: amp, duration: 140, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(outer, { toValue: amp, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]).start();
  }, [amp, inner, outer]);
  const ring = (v, grow, fade) => ({
    transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, grow] }) }],
    opacity: v.interpolate({ inputRange: [0, 0.05, 1], outputRange: [0, fade * 0.5, fade] }),
  });
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View style={[st.halo, { backgroundColor: color }, ring(outer, 1.75, 0.18)]} />
      <Animated.View style={[st.halo, { backgroundColor: color }, ring(inner, 1.35, 0.32)]} />
    </View>
  );
}

const st = StyleSheet.create({
  fill: { flex: 1 },
  // As a room's top bar (roomStyles.topBar): 8 pt sides, 40 pt pills, its height.
  head: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, gap: 4, height: 52 },
  pill: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10 },
  abs: { position: 'absolute' },
  ringStrip: { position: 'absolute', left: 0, top: 0, flexDirection: 'row', gap: 8 },
  tile: { borderRadius: 18, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
  tag: { position: 'absolute', left: 8, bottom: 8, right: 8, flexDirection: 'row', alignItems: 'center', gap: 5 },
  tagText: { color: '#fff', fontSize: 12.5, fontWeight: '600', textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 3, flexShrink: 1 },
  noShadow: { textShadowRadius: 0, textShadowColor: 'transparent' },
  full: { flex: 1, width: '100%', height: '100%', borderRadius: 0, borderWidth: 0 },
  pip: { position: 'absolute', right: 12, bottom: 12, width: 96, height: 128, borderRadius: 12, overflow: 'hidden', borderWidth: 1, backgroundColor: '#000' },
  grab: { position: 'absolute', top: 0, left: 0, right: 0, height: 34, zIndex: 3 },
  chatBtn: { position: 'absolute', right: 8, bottom: 8, width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  typeRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 12, paddingTop: 6 },
  typeInput: { flex: 1, minHeight: 40, maxHeight: 110, borderWidth: 1, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 9, fontSize: 15 },
  sendBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  fullBtn: { position: 'absolute', top: 8, right: 8, width: 30, height: 30, borderRadius: 15, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  term: { borderWidth: 1, borderRadius: 14, padding: 14, gap: 8 },
  termHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  termText: { fontFamily: 'monospace', fontSize: 14, lineHeight: 21 },
  browserBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth },
  join: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 20, height: 46, borderRadius: 23 },
  chat: { marginHorizontal: 16, marginBottom: 12, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10 },
  controls: { flexDirection: 'row', justifyContent: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 10 },
  ctl: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  ctlWrap: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', left: 0, top: 0, width: 52, height: 52, borderRadius: 26 },
  ringRow: { flexDirection: 'row', justifyContent: 'space-evenly' },
  bigBtn: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center' },
  sheetHead: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingTop: 6, paddingBottom: 12 },
  sheetBtn: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  group: { borderRadius: 14, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 14, paddingVertical: 13 },
  rowIcon: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  section: { fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.4, opacity: 0.6, marginTop: 10, marginBottom: 4, marginLeft: 4 },
  pick: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 10, paddingVertical: 9, borderRadius: 12 },
  check: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
