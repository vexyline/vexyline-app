/**
 * NOTIFICATIONS WHILE THE APP IS CLOSED (round 44 N1) — whether they can
 * work, and a test. Your hosts push to this phone through Expo's push service
 * (→ Firebase on Android, APNs on iPhone); this page checks each link:
 *
 *   this phone   notifications allowed? a push address (token)? — or why not
 *   each host    has it the address? did the push service refuse it last time?
 *   Send a test  the host sends one now; the answer says what happened
 *                (close the app first to see it arrive as it would)
 */
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, ActivityIndicator, Linking, AppState } from 'react-native';
import { fullScreenAllowed, openFullScreenSettings } from '../../../modules/vexy-call';
import Feather from '@expo/vector-icons/Feather';
import SettingsPage from '../../components/settings/SettingsPage';
import { SectionHeader, Card, Row, Footnote } from '../../components/settings/SettingsPrimitives';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import { pushDiagnostics, testPush, pushProblemText, within } from '../../services/notify/hostNotify';
import { serverText } from '../../services/server/protocol';
import { notify } from '../../ui/notifyStore';

export default function NotificationsScreen() {
  const t = useT();
  const c = useTheme().colors;
  // Round 52: the page is there at once — only the answers wait (the whole page behind one
  // spinner looked like "not loading" while Google was asked for the push address).
  const CHECKING = { checking: true, permission: null, token: false, hosts: [] };
  const [d, setD] = useState(CHECKING);
  const [busy, setBusy] = useState(null);
  // Never a spinner for ever (round 51): whatever has not answered in 20 s is shown as not answering.
  const load = useCallback(() => {
    setD(CHECKING);
    within(Promise.resolve().then(pushDiagnostics), 20000, { permission: 'unknown', token: false, problem: 'TokenTimeout', hosts: [], timedOut: true })
      .then(setD).catch(() => setD({ permission: 'unknown', token: false, hosts: [], problem: 'failed' }));
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load]);
  const mark = (ok) => <Feather name={ok ? 'check-circle' : 'alert-circle'} size={18} color={ok ? c.success || c.accent : c.danger} />;
  const test = async (h) => {
    setBusy(h.id);
    try {
      const r = await testPush(h.id, { title: t('notify.test.title', 'Vexyline'), body: t('notify.test.body', 'Notifications from {{host}} work.', { host: h.name }) });
      notify(r?.ok
        ? { kind: 'ok', icon: 'bell', text: t('notify.test.sent', 'Sent — it should appear in a moment (also when the app is closed)') }
        : { kind: 'error', icon: 'alert-triangle', text: pushProblemText(r?.error) || t('notify.test.failed', 'Not sent') });
    } catch (e) { notify({ kind: 'error', icon: 'alert-triangle', text: serverText(e) || e?.message }); }
    finally { setBusy(null); load(); }
  };
  // One line for everyone (round 49): it works, or the one thing to do. The links of the chain
  // (push address, each host) are for whoever runs a host — folded away under "Details".
  const [details, setDetails] = useState(false);
  const [fullScreen, setFullScreen] = useState(() => fullScreenAllowed());
  useEffect(() => { const sub = AppState.addEventListener('change', (st) => { if (st === 'active') setFullScreen(fullScreenAllowed()); }); return () => sub.remove(); }, []);
  const allowed = d?.permission === 'granted';
  const working = !!d && allowed && !!d.token && d.hosts.some(h => h.ok);
  const summary = !d ? '' : d.checking ? t('notify.simple.checking', 'Checking…') : !allowed ? pushProblemText('denied')
    : !d.hosts.length ? t('notify.simple.noHost', 'Only while the app is open — no host linked')
      : !d.token ? t('notify.simple.noPush', 'Only while the app is open — this build cannot receive pushes (see Details)')
        : working ? t('notify.simple.ok', 'On — also when the app is closed')
          : t('notify.simple.unchecked', 'Not checked yet — send a test');
  const firstHost = d?.hosts?.find(h => h.ok) || d?.hosts?.[0] || null;
  return (
    <SettingsPage title={t('settings.nav.notifications', 'Notifications')} subtitle={t('notify.diag.sub', 'Also when the app is closed')} icon="bell">
      {!d ? null : (<>
        <Card>
          <Row icon="bell" label={t('notify.simple.title', 'Notifications')} value={summary}
            right={d.checking ? <ActivityIndicator color={c.accent} /> : mark(working)} onPress={allowed || d.checking ? undefined : () => Linking.openSettings().catch(() => {})} />
          {!!firstHost && allowed && (
            <Row icon="send" label={t('notify.simple.test', 'Send a test notification')} value={t('notify.simple.testHint', 'Then leave the app at once to see it arrive')}
              right={busy === firstHost.id ? <ActivityIndicator color={c.accent} /> : null} onPress={() => test(firstHost)} />
          )}
          {/* Android 14+ asks: calls ring full screen over the lock screen only when allowed (round 50). */}
          <Row icon="phone-incoming" label={t('notify.simple.calls', 'Calls over the lock screen')}
            value={fullScreen ? t('notify.simple.callsOk', 'Allowed — a call shows full screen, also with the app closed') : t('notify.simple.callsOff', 'Not allowed — calls show only as a notification. Tap to allow.')}
            right={mark(fullScreen)} onPress={fullScreen ? undefined : () => { openFullScreenSettings(); }} />
          {!d.checking && (d.timedOut || !d.token) && <Row icon="refresh-cw" label={t('notify.simple.again', 'Check again')} onPress={load} right={<View />} />}
          <Row icon={details ? 'chevron-up' : 'sliders'} label={t('notify.simple.details', 'Details (for hosts you run)')}
            value={details ? null : t('notify.simple.detailsHint', 'Push address, and each host\'s link to this phone')} onPress={() => setDetails(v => !v)} right={<View />} />
        </Card>
        {details && !d.checking && (<>
          <SectionHeader title={t('notify.diag.phone', 'This phone')} />
          <Card>
            <Row icon="bell" label={t('notify.diag.permission', 'Notifications allowed')} value={allowed ? t('common.yes', 'Yes') : pushProblemText('denied')}
              right={mark(allowed)} onPress={allowed ? undefined : () => Linking.openSettings().catch(() => {})} />
            <Row icon="radio" label={t('notify.diag.address', 'Push address')} value={d.token ? t('notify.diag.addressOk', 'Ready — your hosts can reach this phone while the app is closed') : (pushProblemText(d.problem) || t('notify.diag.none', 'None'))}
              right={mark(d.token)} />
          </Card>
          <SectionHeader title={t('notify.diag.hosts', 'Your hosts')} />
          <Card>
            {d.hosts.map(h => (
              <Row key={h.id} icon="server" label={h.name} value={h.ok ? t('notify.diag.hostOk', 'Pushes to this phone') : (pushProblemText(h.error) || t('notify.diag.hostUnknown', 'Not checked yet'))}
                right={busy === h.id ? <ActivityIndicator color={c.accent} /> : mark(h.ok)} onPress={() => test(h)} />
            ))}
            {!d.hosts.length && <Text style={{ padding: 14, color: c.textGhost }}>{t('notify.diag.noHosts', 'No host linked — without one, notifications come only while the app runs.')}</Text>}
          </Card>
          <Footnote>{t('notify.diag.note', 'Tap a host to send a test notification. To see one arrive with the app closed: tap, then leave the app at once. Android builds need Firebase (google-services.json) and the Expo project needs its FCM key — without them there is no push address.')}</Footnote>
        </>)}
      </>)}
    </SettingsPage>
  );
}
