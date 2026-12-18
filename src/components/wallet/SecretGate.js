/**
 * SECRET GATE (round 99) — before words are shown or money is sent, it is you who asks. Asked for:
 * "when the lock screen appears it should appear on top of the bottom sheet, and when unlocked show
 * the phrase on this bottom sheet". Round 98 locked the whole app (the lock screen came UNDER the
 * sheet and unlocking did nothing for the sheet); now the gate is IN the sheet:
 *   app lock on   fingerprint / face first (the system's prompt, above everything); else the PIN,
 *                 typed right here (the same PIN, the same wrong-guess waits)
 *   no app lock   a plain "make sure no one is looking", then the button
 *   <SecretGate c t title body cta onOpen={() => …} />
 */
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet, Platform } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import PinPad from '../security/PinPad';
import { useTheme } from '../../theme';
import { lockState, verifyPin, biometricsAvailable, confirmWithBiometrics, gateMode, PIN_LENGTH } from '../../services/security/appLock';


// `focus` (round 102): the PIN field takes the keyboard at once only when the gate IS the page (Send,
// the 25 words) — not when it sits under other things (Public keys opened the keyboard for the view key).
export default function SecretGate({ c, t, title, body, cta, icon = 'eye', onOpen, danger = false, focus = true }) {
  const lockOn = !!lockState().enabled;
  const [mode, setMode] = useState(lockOn ? 'pin' : 'confirm');
  const [pin, setPin] = useState('');
  const [msg, setMsg] = useState('');
  const [wrong, setWrong] = useState(0);
  const [asking, setAsking] = useState(false);
  const theme = useTheme();
  const bioOk = useRef(false);
  useEffect(() => {
    if (!lockOn || Platform.OS === 'web') return;
    biometricsAvailable().then(b => { bioOk.current = b; setMode(gateMode({ lockOn, bio: b })); }).catch(() => {});
  }, [lockOn]);

  const bio = async () => {
    if (asking) return;
    setAsking(true);
    const r = await confirmWithBiometrics(title);
    setAsking(false);
    if (r.ok) onOpen(); else setMode('pin');
  };
  const go = () => { if (asking) return; if (mode === 'confirm') onOpen(); else if (mode === 'bio') bio(); };
  const tryPin = async (v) => {
    const d = v.replace(/\D/g, '').slice(0, PIN_LENGTH);
    setPin(d); setMsg('');
    if (d.length < PIN_LENGTH) return;
    setAsking(true);
    const r = await verifyPin(d);
    setAsking(false);
    if (r.ok) { onOpen(); return; }
    setPin('');
    setWrong(w => w + 1);
    setMsg(r.waitMs ? t('wallet.gate.wait', 'Too many tries — wait {{s}} s', { s: Math.ceil(r.waitMs / 1000) }) : t('wallet.gate.wrong', 'Wrong PIN — {{n}} tries left', { n: r.left ?? '' }));
  };

  return (
    <View style={[s.box, { borderColor: c.border, backgroundColor: c.bgElevated }]}>
      <View style={[s.icon, { backgroundColor: danger ? `${c.warning}22` : c.accentMuted }]}><Feather name={mode === 'pin' ? 'lock' : icon} size={18} color={danger ? c.warning : c.accent} /></View>
      <Text style={[s.title, { color: c.textPrimary }]}>{title}</Text>
      {!!body && <Text style={[s.body, { color: c.textSecondary }]}>{body}</Text>}
      {mode === 'pin' ? (
        <View style={{ alignSelf: 'stretch', gap: 8, alignItems: 'center' }}>
          <Text style={[s.small, { color: c.textSecondary }]}>{t('wallet.gate.pin', 'Your app-lock PIN')}</Text>
          {/* Round 108: the app's own number pad, not the phone's keyboard — the keyboard lifted the
              send sheet ("shouldn't cause to elevate bottom sheet"). Keys work too, on a computer. */}
          <PinPad value={pin} onChange={tryPin} error={wrong} disabled={asking} theme={theme} keys={!!focus} compact />
          {!!msg && <Text style={[s.small, { color: c.danger }]}>{msg}</Text>}
          {bioOk.current && (
            <Pressable onPress={bio} hitSlop={8} accessibilityRole="button">
              <Text style={[s.small, { color: c.accent, fontWeight: '600' }]}>{t('wallet.gate.useBio', 'Use fingerprint or face')}</Text>
            </Pressable>
          )}
        </View>
      ) : (
        <Pressable onPress={go} style={[s.btn, { backgroundColor: c.accent, borderColor: c.accent, opacity: asking ? 0.6 : 1 }]} accessibilityRole="button">
          <Feather name={mode === 'bio' ? 'unlock' : icon} size={15} color={c.bgBase} />
          <Text style={[s.btnTxt, { color: c.bgBase }]}>{cta}</Text>
        </Pressable>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  box: { borderRadius: 14, borderWidth: 1, padding: 16, gap: 10, alignItems: 'center' },
  icon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 15, fontWeight: '600', textAlign: 'center' },
  body: { fontSize: 13, lineHeight: 18, textAlign: 'center' },
  small: { fontSize: 12, lineHeight: 17, textAlign: 'center' },
  pin: { width: 180, height: 46, borderRadius: 12, borderWidth: 1, textAlign: 'center', fontSize: 22, letterSpacing: 8 },
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 16, height: 42, borderRadius: 12, borderWidth: 1, alignSelf: 'stretch' },
  btnTxt: { fontSize: 14, fontWeight: '600' },
});
