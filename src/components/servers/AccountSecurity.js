/**
 * YOUR ACCOUNT ON A HOST — ITS ADDRESS AND PASSWORD (round 92, asked for: "account settings from the
 * user sheet: change password, change email verified from the old and the new address, the email shown
 * masked (2 letters); never expose the email in the app"). The same on Vexyline Cloud and on a host of
 * your own. The host only ever sends the address masked.
 *   <AccountSecurity instanceId c t />
 */
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, TextInput, Pressable, ActivityIndicator, StyleSheet } from 'react-native';
import { ActionRow, Fact } from '../sheets/EntitySheetKit';
import { accountSecurity, changePassword, startEmailChange, confirmEmailChange, resendEmailCode, verifyEmailCode } from '../../services/server/serverSync';
import { serverText } from '../../services/server/protocol';
import { notify } from '../../ui/notifyStore';
import Skeleton from '../ui/Skeleton';

function Field({ c, value, onChange, placeholder, secure = false, keyboard = 'default', auto = 'off' }) {
  return (
    <TextInput value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={c.textGhost}
      secureTextEntry={secure} keyboardType={keyboard} autoCapitalize="none" autoCorrect={false} autoComplete={auto}
      style={[st.input, { borderColor: c.border, backgroundColor: c.bgInput || c.bgElevated, color: c.textPrimary }]} />
  );
}

function Button({ c, label, onPress, busy, disabled }) {
  const off = disabled || busy;
  return (
    <Pressable onPress={off ? undefined : onPress} disabled={off} accessibilityRole="button" accessibilityState={{ busy: !!busy, disabled: !!off }}
      style={({ pressed }) => [st.btn, { backgroundColor: c.accent, opacity: off ? 0.55 : pressed ? 0.85 : 1 }]}>
      {busy ? <ActivityIndicator color={c.bgBase} /> : <Text style={{ color: c.bgBase, fontWeight: '800' }}>{label}</Text>}
    </Pressable>
  );
}

export default function AccountSecurity({ instanceId, c, t }) {
  const [info, setInfo] = useState(null);
  const [view, setView] = useState('main');      // main | password | email | codes
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({});
  const [sent, setSent] = useState(null);         // { both, old?, new }
  const set = (k) => (v) => setF(x => ({ ...x, [k]: v }));
  const load = useCallback(async () => {
    try { setInfo(await accountSecurity(instanceId)); } catch (e) { setInfo({ error: serverText(e) }); }
  }, [instanceId]);
  useEffect(() => { load(); }, [load]);

  const act = async (fn) => {
    if (busy) return;
    setBusy(true);
    try { await fn(); } catch (e) { notify({ kind: 'error', icon: 'alert-triangle', text: serverText(e) || e?.message || String(e) }); }
    finally { setBusy(false); }
  };
  const savePassword = () => act(async () => {
    if ((f.next || '') !== (f.again || '')) { notify({ kind: 'error', icon: 'alert-triangle', text: t('security.mismatch', 'The two new passwords are not the same') }); return; }
    await changePassword(instanceId, f.current || '', f.next || '');
    notify({ kind: 'ok', icon: 'check', text: t('security.passwordChanged', 'Password changed — your other devices sign in again') });
    setF({}); setView('main');
  });
  const sendCodes = () => act(async () => {
    const r = await startEmailChange(instanceId, f.password || '', f.email || '');
    setSent(r); setF({}); setView('codes');
  });
  const confirm = () => act(async () => {
    const masked = await confirmEmailChange(instanceId, f.oldCode, f.code);
    notify({ kind: 'ok', icon: 'check', text: t('security.emailChanged', 'Your address is {{email}} now', { email: masked || '' }) });
    setF({}); setSent(null); setView('main'); load();
  });

  // Round 96 — "confirmation in Account settings": a code to the address (never shown in full), then it.
  const sendVerify = () => act(async () => {
    const masked = await resendEmailCode(instanceId);
    notify({ kind: 'ok', icon: 'mail', text: t('security.codeSent', 'A code went to {{email}}', { email: masked || '' }) });
    setF({}); setView('verify');
  });
  const verify = () => act(async () => {
    await verifyEmailCode(instanceId, f.vcode);
    notify({ kind: 'ok', icon: 'check', text: t('security.verified', 'Your address is confirmed') });
    setF({}); setView('main'); load();
  });

  if (info === null) return <Skeleton.Rows rows={2} rowH={40} inset={0} />;
  if (info.error) return <Text style={{ color: c.textSecondary }}>{info.error}</Text>;

  if (view === 'password') return (
    <View style={st.gap}>
      <Field c={c} value={f.current || ''} onChange={set('current')} placeholder={t('security.current', 'Current password')} secure auto="current-password" />
      <Field c={c} value={f.next || ''} onChange={set('next')} placeholder={t('security.new', 'New password (8 characters or more)')} secure auto="new-password" />
      <Field c={c} value={f.again || ''} onChange={set('again')} placeholder={t('security.again', 'New password again')} secure auto="new-password" />
      <Button c={c} label={t('security.changePassword', 'Change password')} onPress={savePassword} busy={busy} disabled={!f.current || !f.next || f.next.length < 8} />
      <Pressable onPress={() => { setF({}); setView('main'); }} accessibilityRole="button"><Text style={[st.link, { color: c.textSecondary }]}>{t('common.cancel', 'Cancel')}</Text></Pressable>
    </View>
  );
  if (view === 'email') return (
    <View style={st.gap}>
      <Text style={[st.hint, { color: c.textGhost }]}>{info.emailVerified
        ? t('security.emailHintBoth', 'A code goes to your current address and one to the new address. The address changes only with both.')
        : t('security.emailHintNew', 'A code goes to the new address to confirm it.')}</Text>
      <Field c={c} value={f.email || ''} onChange={set('email')} placeholder={t('security.newEmail', 'New email address')} keyboard="email-address" auto="email" />
      <Field c={c} value={f.password || ''} onChange={set('password')} placeholder={t('security.current', 'Current password')} secure auto="current-password" />
      <Button c={c} label={t('security.sendCodes', 'Send the codes')} onPress={sendCodes} busy={busy} disabled={!f.email || !f.password} />
      <Pressable onPress={() => { setF({}); setView('main'); }} accessibilityRole="button"><Text style={[st.link, { color: c.textSecondary }]}>{t('common.cancel', 'Cancel')}</Text></Pressable>
    </View>
  );
  if (view === 'codes') return (
    <View style={st.gap}>
      {!!sent?.both && <Field c={c} value={f.oldCode || ''} onChange={set('oldCode')} placeholder={t('security.oldCode', 'Code sent to {{email}}', { email: sent?.old || '' })} keyboard="number-pad" auto="one-time-code" />}
      <Field c={c} value={f.code || ''} onChange={set('code')} placeholder={t('security.newCode', 'Code sent to {{email}}', { email: sent?.new || '' })} keyboard="number-pad" auto="one-time-code" />
      <Button c={c} label={t('security.confirm', 'Change the address')} onPress={confirm} busy={busy} disabled={(sent?.both && !f.oldCode) || !f.code} />
      <Pressable onPress={() => { setF({}); setView('main'); }} accessibilityRole="button"><Text style={[st.link, { color: c.textSecondary }]}>{t('common.cancel', 'Cancel')}</Text></Pressable>
    </View>
  );
  if (view === 'verify') return (
    <View style={st.gap}>
      <Text style={[st.hint, { color: c.textSecondary }]}>{t('security.verifyHint', 'Enter the code sent to {{email}}. It works for 30 minutes.', { email: info.email || '' })}</Text>
      <Field c={c} value={f.vcode || ''} onChange={set('vcode')} placeholder={t('security.code', 'Code')} keyboard="number-pad" auto="one-time-code" />
      <Button c={c} label={t('security.verify', 'Confirm the address')} onPress={verify} busy={busy} disabled={!f.vcode} />
      <Pressable onPress={sendVerify} accessibilityRole="button"><Text style={[st.link, { color: c.accent }]}>{t('security.sendAgain', 'Send another code')}</Text></Pressable>
      <Pressable onPress={() => { setF({}); setView('main'); }} accessibilityRole="button"><Text style={[st.link, { color: c.textSecondary }]}>{t('common.cancel', 'Cancel')}</Text></Pressable>
    </View>
  );
  return (
    <View style={st.gap}>
      <Fact c={c} icon="mail">{info.email
        ? `${info.email} · ${info.emailVerified ? t('security.confirmed', 'confirmed') : t('security.notConfirmed', 'not confirmed yet')}`
        : t('security.noEmail', 'No email address yet')}</Fact>
      {!!info.email && !info.emailVerified && info.mail && !info.pendingEmail && <ActionRow c={c} icon="check-circle" label={t('security.confirmEmail', 'Confirm your address')} hint={t('security.confirmEmailHint', 'A code goes to it')} onPress={sendVerify} />}
      {!!info.pendingEmail && <Fact c={c} icon="clock">{t('security.pending', 'Waiting for the codes to move it to {{email}}', { email: info.pendingEmail })}</Fact>}
      {!!info.pendingEmail && <ActionRow c={c} icon="key" label={t('security.enterCodes', 'Enter the codes')} onPress={() => { setSent({ both: !!info.emailVerified, new: info.pendingEmail, old: info.email }); setView('codes'); }} />}
      {info.password && <ActionRow c={c} icon="lock" label={t('security.changePassword', 'Change password')} onPress={() => setView('password')} />}
      {info.mail && info.password && <ActionRow c={c} icon="at-sign" label={info.email ? t('security.changeEmail', 'Change email address') : t('security.addEmail', 'Add an email address')} onPress={() => setView('email')} />}
      {!info.mail && <Text style={[st.hint, { color: c.textGhost }]}>{t('security.noMail', 'This host does not send email, so the address cannot be changed here.')}</Text>}
    </View>
  );
}

const st = StyleSheet.create({
  gap: { gap: 10 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11, fontSize: 15.5 },
  btn: { height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  link: { textAlign: 'center', fontWeight: '700', paddingVertical: 6 },
  hint: { fontSize: 12.5, lineHeight: 18 },
});
