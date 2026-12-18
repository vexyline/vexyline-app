/**
 * A screen that throws while rendering shows THIS instead of closing the app:
 * what happened, Go back, Try again, and Copy details (error, component
 * stack, build) to send with a bug report. Native crashes bypass JavaScript
 * and aren't caught here; render errors — like a worklet capturing something
 * it can't copy — are.
 */
import { buildLabel } from '../../utils/buildLabel';
import { t as tx } from '../../i18n';
import React from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { BUILD_INFO } from '../../generated/buildInfo';

export class ScreenErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null, stack: '', copied: false };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    this.setState({ stack: info?.componentStack || '' });
    if (__DEV__) console.warn('[screen error]', this.props.name, error?.message);
  }

  details() {
    const e = this.state.error;
    return [
      `Screen: ${this.props.name || '?'}`,
      `Build: ${buildLabel()} · schema v${BUILD_INFO.schema}`,
      `Error: ${e?.message || String(e)}`,
      e?.stack ? `\n${String(e.stack).split('\n').slice(0, 8).join('\n')}` : '',
      this.state.stack ? `\nComponents:${this.state.stack.split('\n').slice(0, 12).join('\n')}` : '',
    ].join('\n');
  }

  render() {
    if (!this.state.error) return this.props.children;
    const { navigation } = this.props;
    return (
      <View style={st.wrap}>
        <Text style={st.title}>{tx('common.ui.screenErrorBoundary.thisScreenHitAProblem', 'This screen hit a problem')}</Text>
        <Text style={st.msg} numberOfLines={4}>{this.state.error?.message || String(this.state.error)}</Text>
        <View style={st.row}>
          {navigation?.canGoBack?.() && (
            <Pressable style={[st.btn, st.primary]} onPress={() => navigation.goBack()}>
              <Text style={st.primaryTxt}>{tx('common.ui.screenErrorBoundary.goBack', 'Go back')}</Text>
            </Pressable>
          )}
          <Pressable style={st.btn} onPress={() => this.setState({ error: null, stack: '' })}>
            <Text style={st.btnTxt}>{tx('common.ui.screenErrorBoundary.tryAgain', 'Try again')}</Text>
          </Pressable>
          <Pressable style={st.btn} onPress={() => { Clipboard.setStringAsync(this.details()).catch(() => {}); this.setState({ copied: true }); }}>
            <Text style={st.btnTxt}>{this.state.copied ? tx('common.ui.screenErrorBoundary.copied', 'Copied') : tx('common.ui.screenErrorBoundary.copyDetails', 'Copy details')}</Text>
          </Pressable>
        </View>
        <ScrollView style={st.details}>
          <Text selectable style={st.detailsTxt}>{this.details()}</Text>
        </ScrollView>
      </View>
    );
  }
}

/** Wrap a screen component once (stable identity for the navigator). */
const cache = new Map();
export function guard(Component, name = Component.displayName || Component.name) {
  if (!cache.has(Component)) {
    const Guarded = (props) => (
      <ScreenErrorBoundary name={name} navigation={props.navigation}>
        <Component {...props} />
      </ScreenErrorBoundary>
    );
    Guarded.displayName = `Guarded(${name})`;
    cache.set(Component, Guarded);
  }
  return cache.get(Component);
}

const st = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: '#0C0C0F', padding: 24, paddingTop: 80, gap: 12 },
  title: { color: '#F0EFE8', fontSize: 20, fontWeight: '800' },
  msg: { color: '#B8B8C0', fontSize: 14, lineHeight: 20 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  btn: { borderWidth: 1, borderColor: '#33333A', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10 },
  btnTxt: { color: '#F0EFE8', fontWeight: '600' },
  primary: { backgroundColor: '#00E5A0', borderColor: '#00E5A0' },
  primaryTxt: { color: '#0C0C0F', fontWeight: '800' },
  details: { marginTop: 8, maxHeight: 280 },
  detailsTxt: { color: '#77777F', fontSize: 11.5, fontFamily: 'monospace' },
});
