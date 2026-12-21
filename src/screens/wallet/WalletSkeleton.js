/**
 * The shape of the wallet, drawn at once (round 99): while its public part is read, and (round 177) on
 * the web and the desktop app while the wallet screen's own code is still arriving — it was a spinner
 * on the first open. Small on purpose: it is part of the first download.
 */
import React from 'react';
import { View, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Skel } from '../../components/wallet/WalletKit';
import { useTheme } from '../../theme';
import { HEADER_H } from '../../features/rooms/roomsStyles';

export function WalletSkeleton({ c }) {
  return (
    <View accessibilityLabel="…">
      <View style={[s.barWrap, s.row, { flexDirection: 'row' }]}>
        <Skel c={c} style={{ width: 38, height: 38, borderRadius: 19 }} />
        {[92, 104, 108].map((w, i) => <Skel key={i} c={c} style={{ width: w, height: 38, borderRadius: 19 }} />)}
      </View>
      <View style={{ paddingHorizontal: 16, gap: 14 }}>
        <View style={[s.skelCard, { borderColor: c.border, backgroundColor: c.bgElevated }]}>
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
            <Skel c={c} style={{ width: 36, height: 36, borderRadius: 18 }} />
            <View style={{ gap: 6, flex: 1 }}><Skel c={c} style={{ width: '40%', height: 14 }} /><Skel c={c} style={{ width: '60%', height: 11 }} /></View>
          </View>
          <Skel c={c} style={{ width: '55%', height: 38, borderRadius: 10 }} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
            {[0, 1, 2, 3].map(i => <Skel key={i} c={c} style={{ width: 46, height: 46, borderRadius: 23 }} />)}
          </View>
        </View>
        <View style={[s.skelCard, { borderColor: c.border, backgroundColor: c.bgElevated, height: 230 }]} />
      </View>
    </View>
  );
}

/** The whole screen while its code arrives: the header's room, then the skeleton. */
export default function WalletPlaceholder() {
  const { colors: c } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: c.bgBase, paddingTop: insets.top }}>
      <View style={{ height: HEADER_H }} />
      <WalletSkeleton c={c} />
    </View>
  );
}

// The strip matches the Library's FolderBar (38 high, radius 19, 8 apart, 16 from the edges).
const s = StyleSheet.create({
  barWrap: { paddingVertical: 6 },
  row: { gap: 8, paddingHorizontal: 16, alignItems: 'center' },
  skelCard: { borderRadius: 20, borderWidth: 1, padding: 18, gap: 14 },
});
