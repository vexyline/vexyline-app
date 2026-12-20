import { PillButton } from '../../components/chrome/BarKit';
/**
 * Settings → About: which build this is and what it runs on — for bug
 * reports and for knowing what you have. "Copy details" puts it all on the
 * clipboard as plain text.
 */
import React, { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import * as Application from 'expo-application';
import { View, Text, Platform, StyleSheet, Linking } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import SettingsPage from '../../components/settings/SettingsPage';
import { SectionHeader, Card, Row, Toggle } from '../../components/settings/SettingsPrimitives';
import { FrameSetting } from '../../components/desktop/WindowFrame';
import Logo from '../../components/brand/Logo';
import MatrixField from '../../components/brand/MatrixField';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import { BUILD_INFO } from '../../generated/buildInfo';
import { MIGRATIONS } from '../../db/migrations';
import { APP_NAME as BRAND_NAME, APP_TAGLINE, TAGLINE_IS_OWN } from '../../constants/brand';
import { PLATFORM, IS_WEB, IS_DESKTOP } from '../../platform/capabilities';
import { updatesSnapshot, subscribeUpdates, checkUpdates, installUpdate, openReleases, updateOffer } from '../../services/desktop/updates';
import { aboutRows } from '../../platform/aboutInfo';

export const SOURCE_URL = 'https://github.com/vexyline/vexyline-app';

export default function AboutScreen() {
  const theme = useTheme();
  const t = useT();
  const c = theme.colors;
  const [copied, setCopied] = useState(false);

  // Read from the installed app itself (round 58): the generated file was only as fresh as the
  // last time its script ran — About said "built in September" on a November build.
  const [updatedAt, setUpdatedAt] = useState(null);
  // The web (round 73): whether the browser keeps this site's data for good.
  const [persisted, setPersisted] = useState(false);
  useEffect(() => {
    let alive = true;
    if (IS_WEB) {
      navigator.storage?.persisted?.().then((p) => { if (alive) setPersisted(!!p); }).catch(() => {});
    } else {
      (Application.getLastUpdateTimeAsync?.() || Promise.resolve(null))
        .catch(() => null).then((d) => { if (alive && d) setUpdatedAt(d); });
    }
    return () => { alive = false; };
  }, []);

  // Each platform says what is true of it (src/platform/aboutInfo.js): the web has no app ID or engine.
  const rows = useMemo(() => aboutRows({
    platform: PLATFORM, t, build: BUILD_INFO, schema: MIGRATIONS.length,
    app: { version: Application.nativeApplicationVersion, buildVersion: Application.nativeBuildVersion, id: Application.applicationId, updatedAt },
    rn: Platform.constants?.reactNativeVersion, hermes: !!global.HermesInternal, osVersion: Platform.Version,
    web: IS_WEB ? { ua: navigator.userAgent, origin: window.location?.origin, persisted } : {},
  }), [t, updatedAt, persisted]);

  const copy = () => {
    Clipboard.setStringAsync(`${BRAND_NAME}\n${rows.map(([, k, v]) => `${k}: ${v}`).join('\n')}`).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <SettingsPage title={t('about.title', 'About')} subtitle={BRAND_NAME} icon="info"
      right={<PillButton theme={theme} icon={copied ? 'check' : 'copy'} label={copied ? t('about.copied', 'Copied') : t('about.copy', 'Copy details')} onPress={copy} />}>
      <View style={st.hero}>
        {/* The landing page's character rain, faint, behind the logo. */}
        <MatrixField theme={theme} height={220} count={18} />
        <Logo size={64} theme={theme} />
        <Text style={[st.name, { color: c.textPrimary }]}>{BRAND_NAME}</Text>
        <Text style={[st.tag, { color: c.textSecondary }]}>
          {TAGLINE_IS_OWN ? APP_TAGLINE : t('about.tagline', 'People and AI assistants, working together.')}
        </Text>
        {/* Round 87: an early version, said plainly. */}
        <View style={[st.beta, { borderColor: c.warning || c.accent }]}>
          <Text style={{ fontSize: 12, fontWeight: '800', letterSpacing: 0.6, color: c.warning || c.accent }}>{t('about.beta', 'BETA')}</Text>
        </View>
        <Text style={[st.tag, { color: c.textGhost }]}>
          {t('about.betaNote', 'An early version: things may change, move or break between updates. Keep your own copies of what matters (export entries from the Library, sync to a host).')}
        </Text>
      </View>

      {IS_DESKTOP ? <DesktopUpdates /> : null}
      {IS_DESKTOP ? <FrameSetting Card={Card} Row={Row} Toggle={Toggle} /> : null}

      <SectionHeader title={t('about.build', 'This build')} />
      <Card>
        {rows.map(([icon, k, v]) => <Row key={k} icon={icon} label={k} value={v} />)}
      </Card>
      {/* Round 118: the app is open source — said here and on the landing page. */}
      <Card>
        <Row icon="github" label={t('about.source', 'Source code')} value={t('about.sourceHint', 'The app is open source (AGPL-3.0): read it, build it, check what it does')}
          onPress={() => Linking.openURL(SOURCE_URL).catch(() => {})} />
      </Card>
    </SettingsPage>
  );
}

/** The desktop app's updates (round 118 — services/desktop/updates.js). */
function DesktopUpdates() {
  const t = useT();
  const u = useSyncExternalStore(subscribeUpdates, updatesSnapshot);
  const offer = updateOffer(u.found);
  let label; let value = null; let onPress = () => { checkUpdates(); }; let icon = 'refresh-cw';
  if (u.installing) {
    icon = 'download'; onPress = null;
    label = t('update.installing', 'Downloading the update…');
    value = u.total ? `${Math.floor((u.done / u.total) * 100)}%` : null;
  } else if (offer?.kind === 'install') {
    icon = 'download'; onPress = () => { installUpdate().catch(() => {}); };
    label = t('update.restartTo', 'Restart to update to {{v}}', { v: offer.version });
  } else if (offer?.kind === 'package') {
    icon = 'download'; onPress = openReleases;
    label = t('update.ready', 'Vexyline {{v}} is out', { v: offer.version });
    value = t('update.package', 'Update it with your package manager, or download it.');
  } else {
    label = u.checking ? t('update.checking', 'Looking for updates…') : t('update.check', 'Check for updates');
    value = u.error ? u.error : u.checkedAt ? t('update.upToDate', 'Up to date') : null;
  }
  return (
    <>
      <SectionHeader title={t('update.title', 'Updates')} />
      <Card>
        <Row icon={icon} label={label} value={value} onPress={onPress} />
      </Card>
    </>
  );
}

const st = StyleSheet.create({
  hero: { alignItems: 'center', gap: 8, paddingTop: 16, paddingBottom: 12, paddingHorizontal: 24, overflow: 'hidden', minHeight: 150 },
  name: { fontSize: 22, fontWeight: '800' },
  tag: { fontSize: 13.5, textAlign: 'center', lineHeight: 19 },
  beta: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  copy: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 9, marginTop: 12 },
});
