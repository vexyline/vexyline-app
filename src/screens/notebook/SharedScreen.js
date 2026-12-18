/**
 * /shared/<token> — AN ENTRY SOMEONE SHARED BY LINK (round 87). Opens for anyone, no account
 * needed: the entry is fetched from the host that shared it (services/share/shared) and shown on
 * its own page — the same page as in your Library, as a preview ("Add to my Library" keeps it).
 * The address stays the link's, so reloading the page opens it again.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, ActivityIndicator, Pressable, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useSelector } from 'react-redux';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import { openShared, sharedHost, validToken } from '../../services/share/shared';
import ArtifactScreen from './ArtifactScreen';

export default function SharedScreen({ route, navigation }) {
  const { colors: c } = useTheme();
  const t = useT();
  const token = String(route?.params?.token || '');
  const host = sharedHost(route?.params?.h);
  const [state, setState] = useState({ id: null, error: null, progress: null });
  const there = useSelector(st => (state.id ? (st.notebook?.artifacts || []).some(a => a.id === state.id) : false));

  useEffect(() => {
    let live = true;
    if (!validToken(token)) { setState({ id: null, error: 'gone', progress: null }); return undefined; }
    openShared(host, token, (n, of) => live && setState(s => ({ ...s, progress: `${n}/${of}` })))
      .then(id => live && setState({ id, error: null, progress: null }))
      .catch(e => live && setState({ id: null, error: e?.gone ? 'gone' : e?.people ? e.people : 'net', progress: null }));
    return () => { live = false; };
  }, [host, token]);

  // Back (round 88): opened from a link there is nothing behind it — Back went nowhere. It goes to
  // the Library (a visitor's too, as a guest); opened from inside the app, back as usual.
  const toLibrary = useMemo(() => () => {
    if (navigation.canGoBack?.()) { navigation.goBack(); return; }
    navigation.reset({ index: 0, routes: [{ name: 'Tabs', params: { screen: 'Notebook', params: { screen: 'NotebookMain' } } }] });
  }, [navigation]);
  const nav = useMemo(() => Object.assign(Object.create(navigation), { canGoBack: () => true, goBack: toLibrary }), [navigation, toLibrary]);
  if (state.id && there) return <ArtifactScreen route={{ name: 'ArtifactView', key: `shared-${token}`, params: { artifactId: state.id } }} navigation={nav} />;

  const home = toLibrary;
  return (
    <View style={[st.wrap, { backgroundColor: c.bgBase }]}>
      {state.error ? (
        <>
          <Feather name={state.error === 'net' ? 'wifi-off' : state.error === 'gone' ? 'link-2' : 'lock'} size={36} color={c.textGhost} />
          <Text style={[st.title, { color: c.textPrimary }]}>
            {{ gone: t('share.open.gone', 'This link is not available'), signIn: t('share.open.signIn', 'This is for chosen people'), notForYou: t('share.open.notForYou', 'This link is for other people') }[state.error] || t('share.open.net', 'Couldn\'t reach the host that shared this')}
          </Text>
          <Text style={[st.sub, { color: c.textGhost }]}>
            {{ gone: t('share.open.goneHint', 'It was turned off, it ended, or it never existed.'), signIn: t('share.open.signInHint', 'Sign in to the host it is on with your account, then open the link again.'), notForYou: t('share.open.notForYouHint', 'Ask whoever shared it to add you.') }[state.error] || t('share.open.netHint', 'Check your connection and open the link again.')}
          </Text>
          <Pressable onPress={home} style={[st.btn, { backgroundColor: c.accent }]} accessibilityRole="button">
            <Text style={{ color: c.bgBase, fontWeight: '800' }}>{t('share.open.library', 'Open my Library')}</Text>
          </Pressable>
        </>
      ) : (
        <>
          <ActivityIndicator color={c.accent} />
          <Text style={[st.sub, { color: c.textGhost }]}>
            {state.progress ? t('share.open.files', 'Getting its files… {{n}}', { n: state.progress }) : t('share.open.loading', 'Opening what was shared…')}
          </Text>
        </>
      )}
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  title: { fontSize: 18, fontWeight: '700', textAlign: 'center' },
  sub: { fontSize: 14, textAlign: 'center', maxWidth: 360 },
  btn: { marginTop: 10, paddingHorizontal: 18, paddingVertical: 11, borderRadius: 999 },
});
