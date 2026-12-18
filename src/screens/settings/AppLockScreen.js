/**
 * Settings → Privacy → App lock: set a 6-digit PIN (twice), change it, or
 * turn it off (needs the current PIN).
 */
import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import SettingsPage from '../../components/settings/SettingsPage';
import { SectionHeader, Card, Row, Footnote } from '../../components/settings/SettingsPrimitives';
import PinPad from '../../components/security/PinPad';
import { useAppLock } from '../../components/security/useAppLock';
import { setPin, verifyPin, removePin, PIN_LENGTH } from '../../services/security/appLock';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import { instantBack } from '../../features/navigation/instantBack';

export default function AppLockScreen({ navigation }) {
  const theme = useTheme();
  const t = useT();
  const c = theme.colors;
  const lock = useAppLock();
  // step: 'menu' | 'current' (then change or remove) | 'new' | 'confirm'
  const [step, setStep] = useState(lock.enabled ? 'menu' : 'new');
  const [intent, setIntent] = useState(null);
  const [pin, setPinText] = useState('');
  const [first, setFirst] = useState('');
  const [error, setError] = useState(0);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    if (pin.length !== PIN_LENGTH) return;
    const next = pin;
    setPinText('');
    (async () => {
      if (step === 'current') {
        const r = intent === 'remove' ? await removePin(next) : await verifyPin(next);
        if (!r.ok) { setError(e => e + 1); setMsg(r.waitMs ? t('lock.waitShort', 'Too many tries — wait a moment') : t('lock.wrongShort', 'Wrong PIN')); return; }
        if (intent === 'remove') { setMsg(''); instantBack(navigation); return; }
        setStep('new'); setMsg('');
      } else if (step === 'new') {
        setFirst(next); setStep('confirm'); setMsg('');
      } else if (step === 'confirm') {
        if (next !== first) { setError(e => e + 1); setStep('new'); setMsg(t('lock.mismatch', "PINs didn't match — start again")); return; }
        await setPin(next);
        instantBack(navigation);
      }
    })();
  }, [pin]);   // eslint-disable-line react-hooks/exhaustive-deps

  const title = {
    current: t('lock.enterCurrent', 'Enter your current PIN'),
    new: t('lock.choose', 'Choose a 6-digit PIN'),
    confirm: t('lock.repeat', 'Enter it again'),
  }[step];

  return (
    <SettingsPage title={t('lock.settingsTitle', 'App lock')} subtitle={t('lock.settingsSub', 'A PIN to open the app')} icon="lock">
      {step === 'menu' ? (
        <>
          {/* The same parts as every settings page: header, card, rows. */}
          <SectionHeader title={t('lock.pinSection', 'PIN code')} />
          <Card>
            <Row icon="refresh-cw" label={t('lock.change', 'Change PIN')} onPress={() => { setIntent('change'); setStep('current'); }} />
            <Row icon="unlock" label={t('lock.remove', 'Turn off app lock')} onPress={() => { setIntent('remove'); setStep('current'); }} />
          </Card>
          <Footnote>
            {t('lock.onNote', 'The app asks for your PIN when it opens, when you tap the lock in a header, and when you come back after a minute away. Only a scrambled form of the PIN is kept, in the phone\'s secure keychain.')}
          </Footnote>
        </>
      ) : (
        <View style={st.pad}>
          <Text style={[st.title, { color: c.textPrimary }]}>{title}</Text>
          <Text style={[st.p, { color: msg ? c.danger : c.textGhost }]}>{msg || (step === 'new' ? t('lock.newNote', 'You will need it every time the app opens.') : ' ')}</Text>
          <PinPad value={pin} onChange={setPinText} error={error} theme={theme} />
        </View>
      )}
    </SettingsPage>
  );
}

const st = StyleSheet.create({
  pad: { alignItems: 'center', paddingTop: 32, paddingBottom: 24, gap: 10 },
  title: { fontSize: 19, fontWeight: '800' },
  p: { fontSize: 13.5, lineHeight: 19, textAlign: 'center', minHeight: 20, marginBottom: 18, paddingHorizontal: 24 },
});
