/**
 * Over everything while the app is locked: the logo, "Enter your PIN", the
 * pad. A wrong PIN shakes; after 5 it waits (with a countdown).
 *
 * Resuming used to lag: the whole screen (and 28 looping glyphs) mounted in
 * the same frames the app was waking up. Now it stays mounted (hidden) while
 * a PIN is set, so locking is one style change, and the glyphs start a moment
 * after it shows.
 */
import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Logo from '../brand/Logo';
import MatrixField from '../brand/MatrixField';
import PinPad from './PinPad';
import { unlock, PIN_LENGTH, biometricsAvailable, unlockWithBiometrics } from '../../services/security/appLock';
import { useAppLock } from './useAppLock';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import { setSecureScreen } from '../../../modules/vexy-call';

export default function LockScreen() {
  const lock = useAppLock();
  const theme = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const [pin, setPin] = useState('');
  const [error, setError] = useState(0);
  const [msg, setMsg] = useState('');
  const [now, setNow] = useState(Date.now());

  const waiting = lock.waitUntil > now;
  useEffect(() => {
    if (!waiting) return undefined;
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [waiting]);

  // Locked (round 49): out of screenshots, recordings and the recents preview.
  useEffect(() => {
    if (!lock.locked) return undefined;
    setSecureScreen(true);
    return () => { setSecureScreen(false); };
  }, [lock.locked]);
  // A fresh lock starts clean: no red, no old message.
  useEffect(() => { if (lock.locked) { setPin(''); setMsg(''); } }, [lock.locked]);
  // The decoration waits until the lock is on screen.
  const [field, setField] = useState(false);
  useEffect(() => {
    if (!lock.locked) { setField(false); return undefined; }
    const id = setTimeout(() => setField(true), 400);
    return () => clearTimeout(id);
  }, [lock.locked]);

  // Fingerprint / face: offered when the phone has one; asked once by itself when it locks.
  const [bio, setBio] = useState(false);
  useEffect(() => { biometricsAvailable().then(setBio).catch(() => setBio(false)); }, [lock.enabled]);
  const askBio = React.useCallback(() => {
    unlockWithBiometrics(t('lock.bioPrompt', 'Unlock Vexyline')).then((r) => { if (r.ok) { setPin(''); setMsg(''); } });
  }, [t]);
  useEffect(() => {
    if (!lock.locked || lock.byHand || !bio || lock.waitUntil > Date.now()) return undefined;
    const id = setTimeout(askBio, 350);
    return () => clearTimeout(id);
  }, [lock.locked, bio]);   // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (pin.length !== PIN_LENGTH) return;
    unlock(pin).then((r) => {
      if (r.ok) { setPin(''); setMsg(''); return; }
      setError(e => e + 1);
      setPin('');
      setMsg(r.waitMs ? '' : t('lock.wrong', 'Wrong PIN — {{n}} tries left', { n: r.left }));
      setNow(Date.now());
    });
  }, [pin, t]);

  if (!lock.locked && !lock.enabled) return null;
  const c = theme.colors;
  return (
    <View pointerEvents={lock.locked ? 'auto' : 'none'}
      style={[StyleSheet.absoluteFill, st.wrap, { backgroundColor: c.bgBase, paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }, !lock.locked && st.hidden]}>
      {/* The landing page's floating characters, faint, behind everything. */}
      {field && <MatrixField theme={theme} />}
      <View style={st.head}>
        <Logo size={56} theme={theme} />
        <Text style={[st.title, { color: c.textPrimary }]}>{t('lock.title', 'Enter your PIN')}</Text>
        <Text style={[st.sub, { color: waiting || msg ? c.danger : c.textGhost }]}>
          {waiting
            ? t('lock.wait', 'Too many tries — wait {{s}} s', { s: Math.ceil((lock.waitUntil - now) / 1000) })
            : msg || t('lock.sub', 'Vexyline is locked')}
        </Text>
      </View>
      <PinPad value={pin} onChange={setPin} error={error} disabled={waiting} theme={theme} onBiometric={bio ? askBio : null} keys={lock.locked} />
    </View>
  );
}

const st = StyleSheet.create({
  // Centred as one group: logo and text above the pad, a steady gap.
  wrap: { zIndex: 1000, elevation: 1000, alignItems: 'center', justifyContent: 'center', gap: 44 },
  head: { alignItems: 'center', gap: 10 },
  hidden: { display: 'none' },
  title: { fontSize: 22, fontWeight: '800' },
  sub: { fontSize: 14 },
});
